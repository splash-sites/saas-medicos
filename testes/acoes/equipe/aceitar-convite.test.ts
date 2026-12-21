import { describe, expect, it } from 'vitest';
import { aceitarConvite, convidarMembro } from '@/server/acoes';
import { gerarToken } from '@/server/cripto/tokens';
import { criarConviteDireto, criarUsuario } from '../../auxiliares/cenario';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();

async function convidar(email: string, papeis: ('admin' | 'medico' | 'secretaria' | 'financeiro')[] = ['secretaria']) {
  amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
  const r = await convidarMembro({ nome: 'Pessoa Convidada', email, papeis });
  expect(r.ok).toBe(true);
  const token = amb.entregues.at(-1)!.token;
  amb.sessao.sair();
  return token;
}

describe('aceitarConvite', () => {
  it('1 sucesso: o convidado entra com os papéis do convite, o consultório vira o ativo e fica na auditoria', async () => {
    const email = 'convidada.nova@example.com';
    const token = await convidar(email, ['secretaria', 'financeiro']);
    const user = await criarUsuario(amb.c.pg, email);
    amb.sessao.entrar(user, null);
    const r = await aceitarConvite({ token });
    expect(r).toEqual({ ok: true, dados: { consultorioId: amb.c.A } });
    expect(amb.sessao.ativo).toBe(amb.c.A);
    const m = await amb.c.pg.query<{ papeis: string[]; ativo: boolean }>(`select papeis::text[] as papeis, ativo from app.membros where consultorio_id = $1 and user_id = $2`, [amb.c.A, user]);
    expect(m.rows).toEqual([{ papeis: ['secretaria', 'financeiro'], ativo: true }]);
    expect(await contar(amb.c, `select 1 from app.convites where email = $1 and aceito_em is not null`, [email])).toBe(1);
    expect(await contar(amb.c, `select 1 from app.auditoria where entidade = 'convites' and acao = 'alterar' and ator_user_id = $1`, [user])).toBe(1);
    expect(await contar(amb.c, `select 1 from app.auditoria where entidade = 'membros' and acao = 'criar' and ator_user_id = $1`, [user])).toBe(1);
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA também', async () => {
    const token = gerarToken();
    expect(await aceitarConvite({ token })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.sozinho, null, 'aal1');
    expect(await aceitarConvite({ token })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
  });

  it('3 papel errado (aqui: e-mail errado): quem não é o convidado recebe o mesmo "não encontrado" de um token inexistente', async () => {
    const token = await convidar('destinataria@example.com');
    const intruso = await criarUsuario(amb.c.pg, 'intruso.convite@example.com');
    amb.sessao.entrar(intruso, null);
    const errado = await aceitarConvite({ token });
    const inexistente = await aceitarConvite({ token: gerarToken() });
    expect(errado).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(errado).toEqual(inexistente);
    expect(await contar(amb.c, 'select 1 from app.membros where user_id = $1', [intruso])).toBe(0);
    expect(amb.sessao.ativo).toBeNull();
  });

  it('4 outro consultório: convite do consultório B não abre nada para quem não é o destinatário', async () => {
    const tokenB = gerarToken();
    await criarConviteDireto(amb.c.pg, amb.c.B, amb.c.usuarios.adminB, 'so.do.b@example.com', ['admin'], tokenB);
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await aceitarConvite({ token: tokenB })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await contar(amb.c, 'select 1 from app.membros where user_id = $1 and consultorio_id = $2', [amb.c.usuarios.adminA, amb.c.B])).toBe(0);
    expect(await contar(amb.c, `select 1 from app.convites where consultorio_id = $1 and aceito_em is null`, [amb.c.B])).toBe(1);
  });

  it('5 entrada inválida: token curto, longo, com símbolo, tipo errado ou campo extra', async () => {
    amb.sessao.entrar(amb.c.usuarios.sozinho, null);
    for (const ruim of [undefined, {}, { token: '' }, { token: 'curto' }, { token: 'A'.repeat(44) }, { token: 'A'.repeat(42) + '!' }, { token: 7 }, { token: gerarToken(), extra: 1 }]) {
      expect(await aceitarConvite(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(amb.banco.aberturas).toBe(0);
  });

  it('convite usado, revogado ou expirado não vale', async () => {
    const email = 'varios.estados@example.com';
    const user = await criarUsuario(amb.c.pg, email);
    const usado = await convidar(email);
    amb.sessao.entrar(user, null);
    expect((await aceitarConvite({ token: usado })).ok).toBe(true);
    expect(await aceitarConvite({ token: usado })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });

    const user2 = await criarUsuario(amb.c.pg, 'revogado.expirado@example.com');
    const revogado = await convidar('revogado.expirado@example.com');
    await amb.c.pg.query(`update app.convites set revogado_em = now() where email = 'revogado.expirado@example.com'`);
    amb.sessao.entrar(user2, null);
    expect(await aceitarConvite({ token: revogado })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });

    const tokenExp = gerarToken();
    await criarConviteDireto(amb.c.pg, amb.c.A, amb.c.usuarios.adminA, 'revogado.expirado@example.com', ['medico'], tokenExp);
    await amb.c.pg.query(`update app.convites set expira_em = now() - interval '1 hour', criado_em = now() - interval '3 hours' where email = 'revogado.expirado@example.com' and revogado_em is null`);
    expect(await aceitarConvite({ token: tokenExp })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
  });

  it('limite: depois de 10 tentativas em 15 minutos, a 11ª é barrada mesmo com token certo', async () => {
    const email = 'forca.bruta@example.com';
    const token = await convidar(email);
    const user = await criarUsuario(amb.c.pg, email);
    amb.sessao.entrar(user, null);
    for (let i = 0; i < 10; i++) expect(await aceitarConvite({ token: gerarToken() })).toMatchObject({ erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await aceitarConvite({ token })).toMatchObject({ ok: false, erro: { codigo: 'LIMITE_EXCEDIDO' } });
    expect(await contar(amb.c, 'select 1 from app.membros where user_id = $1', [user])).toBe(0);
  });
});

describe('aceitarConvite: reconvite e membro ativo', () => {
  it('I-3: quem já é membro ATIVO não tem os papéis trocados por um convite (recusa igual a token inexistente)', async () => {
    const email = 'ativo.com.convite@example.com';
    const user = await criarUsuario(amb.c.pg, email);
    const { criarMembroDireto } = await import('../../auxiliares/cenario');
    const membro = await criarMembroDireto(amb.c.pg, amb.c.A, user, ['admin', 'medico']);
    await criarConviteDireto(amb.c.pg, amb.c.A, amb.c.usuarios.adminA, email, ['secretaria'], 'a'.repeat(43));
    amb.sessao.entrar(user, null);
    expect(await aceitarConvite({ token: 'a'.repeat(43) })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    const p = await amb.c.pg.query<{ papeis: string[] }>(`select papeis::text[] as papeis from app.membros where id = $1`, [membro]);
    expect(p.rows[0]!.papeis).toEqual(['admin', 'medico']);
  });

  it('reconvite: membro desativado é convidado de novo e volta com os papéis e o nome do convite (sem quebrar o unique)', async () => {
    const email = 'volta.pelo.convite@example.com';
    const user = await criarUsuario(amb.c.pg, email);
    const { criarMembroDireto } = await import('../../auxiliares/cenario');
    const membro = await criarMembroDireto(amb.c.pg, amb.c.A, user, ['financeiro'], false);
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const conv = await convidarMembro({ nome: 'Volta Nova', email, papeis: ['secretaria'] });
    expect(conv.ok).toBe(true); // desativado não conta como membro ativo
    const token = amb.entregues.at(-1)!.token;
    amb.sessao.entrar(user, null);
    expect((await aceitarConvite({ token })).ok).toBe(true);
    const m = await amb.c.pg.query<{ papeis: string[]; ativo: boolean; nome: string; id: string }>(
      `select id, papeis::text[] as papeis, ativo, nome from app.membros where consultorio_id = $1 and user_id = $2`, [amb.c.A, user]);
    expect(m.rows).toEqual([{ id: membro, papeis: ['secretaria'], ativo: true, nome: 'Volta Nova' }]); // mesma linha, reativada
  });

  it('o nome do convite vira o nome do membro', async () => {
    const email = 'nome.do.convite@example.com';
    const token = await convidar(email);
    const user = await criarUsuario(amb.c.pg, email);
    amb.sessao.entrar(user, null);
    expect((await aceitarConvite({ token })).ok).toBe(true);
    expect(await contar(amb.c, `select 1 from app.membros where user_id = $1 and nome = 'Pessoa Convidada'`, [user])).toBe(1);
  });
});
