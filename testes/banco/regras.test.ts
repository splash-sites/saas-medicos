import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashToken } from '@/server/cripto/tokens';
import { criarCenario, criarConviteDireto, criarMembroDireto, criarUsuario, type Cenario } from '../auxiliares/cenario';
import { comoAnonimo, comoPerfil, type PerfilBanco } from '../auxiliares/pglite';

let c: Cenario;
const como = (sub: string, aal = 'aal2'): PerfilBanco => ({ sub, aal, papel: 'authenticated' });

beforeAll(async () => {
  c = await criarCenario();
});
afterAll(async () => {
  await c.pg.close();
});

/** Consultório novo e isolado para cada teste de regra, para um não atrapalhar o outro. */
async function consultorioNovo(admins = 1) {
  const sufixo = randomUUID().slice(0, 8);
  const r = await c.pg.query<{ id: string }>(`insert into app.consultorios (nome, slug) values ('Teste Regra', $1) returning id`, [`regra-${sufixo}`]);
  const cid = r.rows[0]!.id;
  const donos: { user: string; membro: string }[] = [];
  for (let i = 0; i < admins; i++) {
    const user = await criarUsuario(c.pg, `admin.${sufixo}.${i}@example.com`);
    donos.push({ user, membro: await criarMembroDireto(c.pg, cid, user, ['admin']) });
  }
  return { cid, donos };
}

describe('o último admin não pode sair', () => {
  it('não pode ser rebaixado', async () => {
    const { donos } = await consultorioNovo();
    await expect(c.pg.query(`update app.membros set papeis = '{medico}' where id = $1`, [donos[0]!.membro])).rejects.toMatchObject({ code: 'AD001' });
  });
  it('não pode ser desativado', async () => {
    const { donos } = await consultorioNovo();
    await expect(c.pg.query('update app.membros set ativo = false where id = $1', [donos[0]!.membro])).rejects.toMatchObject({ code: 'AD001' });
  });
  it('não pode ser apagado (nem pelo dono do banco)', async () => {
    const { donos } = await consultorioNovo();
    await expect(c.pg.query('delete from app.membros where id = $1', [donos[0]!.membro])).rejects.toMatchObject({ code: 'AD001' });
  });
  it('com dois admins, um pode sair; o segundo, não', async () => {
    const { donos } = await consultorioNovo(2);
    await c.pg.query(`update app.membros set papeis = '{medico}' where id = $1`, [donos[0]!.membro]);
    await expect(c.pg.query('update app.membros set ativo = false where id = $1', [donos[1]!.membro])).rejects.toMatchObject({ code: 'AD001' });
  });
  it('admin desativado não conta como "outro admin"', async () => {
    const { cid, donos } = await consultorioNovo();
    const extra = await criarUsuario(c.pg, `extra.${randomUUID().slice(0, 6)}@example.com`);
    await criarMembroDireto(c.pg, cid, extra, ['admin'], false);
    await expect(c.pg.query(`update app.membros set papeis = '{medico}' where id = $1`, [donos[0]!.membro])).rejects.toMatchObject({ code: 'AD001' });
  });
  it('quem tem admin + médico pode perder o médico (continua admin)', async () => {
    const { donos } = await consultorioNovo();
    await c.pg.query(`update app.membros set papeis = '{admin,medico}' where id = $1`, [donos[0]!.membro]);
    await c.pg.query(`update app.membros set papeis = '{admin}' where id = $1`, [donos[0]!.membro]);
  });
  it('rebaixar quem não é admin nunca é bloqueado', async () => {
    await c.pg.query(`update app.membros set papeis = '{financeiro}' where id = $1`, [c.membros.medicoA]);
    await c.pg.query(`update app.membros set papeis = '{medico}' where id = $1`, [c.membros.medicoA]);
  });
  it('papéis vazios ou repetidos são recusados pelo banco', async () => {
    await expect(c.pg.query(`update app.membros set papeis = '{}' where id = $1`, [c.membros.medicoA])).rejects.toMatchObject({ code: '23514' });
    await expect(c.pg.query(`update app.membros set papeis = '{medico,medico}' where id = $1`, [c.membros.medicoA])).rejects.toMatchObject({ code: '23514' });
  });
  it('um usuário só tem um vínculo por consultório', async () => {
    await expect(criarMembroDireto(c.pg, c.A, c.usuarios.medicoA, ['medico'])).rejects.toMatchObject({ code: '23505' });
  });
});

describe('app.criar_consultorio', () => {
  it('cria o consultório e torna quem criou admin', async () => {
    const u = await criarUsuario(c.pg, `novo.${randomUUID().slice(0, 6)}@example.com`);
    const id = await comoPerfil(c.pg, como(u), async (tx) => {
      const r = await tx.query<{ id: string }>(`select app.criar_consultorio('Clínica Nova Fictícia', $1, 'America/Sao_Paulo') as id`, [`nova-${randomUUID().slice(0, 8)}`]);
      return r.rows[0]!.id;
    });
    const m = await c.pg.query<{ papeis: string[]; ativo: boolean }>(`select papeis::text[] as papeis, ativo from app.membros where consultorio_id = $1 and user_id = $2`, [id, u]);
    expect(m.rows).toEqual([{ papeis: ['admin'], ativo: true }]);
    const aud = await c.pg.query<{ ator_user_id: string }>(`select ator_user_id from app.auditoria where consultorio_id = $1 and entidade = 'membros'`, [id]);
    expect(aud.rows).toEqual([{ ator_user_id: u }]);
  });

  it('recusa sem login, sem aal2 e para anon', async () => {
    const u = await criarUsuario(c.pg, `semmfa.${randomUUID().slice(0, 6)}@example.com`);
    const sql = `select app.criar_consultorio('X Fictício', 'x-ficticio-${randomUUID().slice(0, 4)}', 'America/Sao_Paulo')`;
    await expect(comoPerfil(c.pg, como(u, 'aal1'), (tx) => tx.query(sql))).rejects.toMatchObject({ code: '42501' });
    await expect(comoPerfil(c.pg, { sub: null, aal: 'aal2', papel: 'authenticated' }, (tx) => tx.query(sql))).rejects.toMatchObject({ code: '42501' });
    await expect(comoAnonimo(c.pg, (tx) => tx.query(sql))).rejects.toMatchObject({ code: '42501' });
  });

  it('recusa endereço repetido, endereço inválido e fuso inexistente', async () => {
    const u = c.usuarios.sozinho;
    const chamar = (nome: string, slug: string, fuso: string) =>
      comoPerfil(c.pg, como(u), (tx) => tx.query('select app.criar_consultorio($1, $2, $3)', [nome, slug, fuso]));
    await expect(chamar('Duplicado', 'aurora-ficticio', 'America/Sao_Paulo')).rejects.toMatchObject({ code: '23505' });
    await expect(chamar('Inválido', 'Slug Inválido!', 'America/Sao_Paulo')).rejects.toMatchObject({ code: '23514' });
    await expect(chamar('Fuso', 'fuso-ruim', 'Marte/Olympus')).rejects.toMatchObject({ code: '22023' });
    await expect(chamar('x', 'nome-curto', 'America/Sao_Paulo')).rejects.toMatchObject({ code: '23514' });
  });
});

describe('convites', () => {
  async function conviteDe(email: string, papeis = ['medico'], extras: { expiraEmSql?: string } = {}) {
    const token = `token-${randomUUID()}`;
    const { cid, donos } = await consultorioNovo();
    await criarConviteDireto(c.pg, cid, donos[0]!.user, email, papeis, token, extras);
    return { cid, token };
  }
  const aceitar = (quem: string, token: string, aal = 'aal2') =>
    comoPerfil(c.pg, como(quem, aal), async (tx) => (await tx.query<{ id: string }>('select app.aceitar_convite($1) as id', [hashToken(token)])).rows[0]!.id);

  it('aceita com o e-mail certo e cria o vínculo com os papéis do convite', async () => {
    const email = `aceita.${randomUUID().slice(0, 6)}@example.com`;
    const u = await criarUsuario(c.pg, email);
    const { cid, token } = await conviteDe(email, ['medico', 'financeiro']);
    expect(await aceitar(u, token)).toBe(cid);
    const m = await c.pg.query<{ papeis: string[] }>(`select papeis::text[] as papeis from app.membros where consultorio_id = $1 and user_id = $2`, [cid, u]);
    expect(m.rows[0]!.papeis).toEqual(['medico', 'financeiro']);
    const cv = await c.pg.query<{ aceito_em: Date | null }>(`select aceito_em from app.convites where token_hash = $1`, [hashToken(token)]);
    expect(cv.rows[0]!.aceito_em).not.toBeNull();
  });

  it('o mesmo token não vale duas vezes', async () => {
    const email = `usado.${randomUUID().slice(0, 6)}@example.com`;
    const u = await criarUsuario(c.pg, email);
    const { token } = await conviteDe(email);
    await aceitar(u, token);
    await expect(aceitar(u, token)).rejects.toMatchObject({ code: 'AC404' });
  });

  it('recusa e-mail diferente, e-mail não confirmado, expirado, revogado, token errado, sem aal2, sem login', async () => {
    const email = `alvo.${randomUUID().slice(0, 6)}@example.com`;
    const outro = await criarUsuario(c.pg, `outro.${randomUUID().slice(0, 6)}@example.com`);
    const naoConfirmado = await criarUsuario(c.pg, email, false);
    const { token } = await conviteDe(email);
    await expect(aceitar(outro, token)).rejects.toMatchObject({ code: 'AC404' });
    await expect(aceitar(naoConfirmado, token)).rejects.toMatchObject({ code: 'AC404' });
    await expect(aceitar(outro, 'token-que-nao-existe')).rejects.toMatchObject({ code: 'AC404' });

    const alvo = await criarUsuario(c.pg, `alvo2.${randomUUID().slice(0, 6)}@example.com`);
    const email2 = (await c.pg.query<{ email: string }>('select email from auth.users where id = $1', [alvo])).rows[0]!.email;
    const expirado = await conviteDe(email2, ['medico'], { expiraEmSql: "now() + interval '1 second'" });
    await c.pg.query(`update app.convites set expira_em = now() - interval '1 hour', criado_em = now() - interval '2 hours' where token_hash = $1`, [hashToken(expirado.token)]);
    await expect(aceitar(alvo, expirado.token)).rejects.toMatchObject({ code: 'AC404' });

    const revogado = await conviteDe(email2);
    await c.pg.query('update app.convites set revogado_em = now() where token_hash = $1', [hashToken(revogado.token)]);
    await expect(aceitar(alvo, revogado.token)).rejects.toMatchObject({ code: 'AC404' });

    const valido = await conviteDe(email2);
    await expect(aceitar(alvo, valido.token, 'aal1')).rejects.toMatchObject({ code: '42501' });
    await expect(comoPerfil(c.pg, { sub: null, aal: 'aal2', papel: 'authenticated' }, (tx) => tx.query('select app.aceitar_convite($1)', [hashToken(valido.token)]))).rejects.toMatchObject({ code: '42501' });
    await expect(comoAnonimo(c.pg, (tx) => tx.query('select app.aceitar_convite($1)', [hashToken(valido.token)]))).rejects.toMatchObject({ code: '42501' });
  });

  it('recusa convite de consultório excluído', async () => {
    const email = `excl.${randomUUID().slice(0, 6)}@example.com`;
    const u = await criarUsuario(c.pg, email);
    const { cid, token } = await conviteDe(email);
    await c.pg.query('update app.consultorios set excluido_em = now() where id = $1', [cid]);
    await expect(aceitar(u, token)).rejects.toMatchObject({ code: 'AC404' });
  });

  it('quem foi desativado volta a ser membro ao aceitar novo convite, com os papéis do convite', async () => {
    const email = `volta.${randomUUID().slice(0, 6)}@example.com`;
    const u = await criarUsuario(c.pg, email);
    const { cid, token } = await conviteDe(email, ['secretaria']);
    await criarMembroDireto(c.pg, cid, u, ['financeiro'], false);
    await aceitar(u, token);
    const m = await c.pg.query<{ papeis: string[]; ativo: boolean }>(`select papeis::text[] as papeis, ativo from app.membros where consultorio_id = $1 and user_id = $2`, [cid, u]);
    expect(m.rows).toEqual([{ papeis: ['secretaria'], ativo: true }]);
  });

  it('o token nunca é gravado: só aceita hash SHA-256 em hexadecimal', async () => {
    await expect(
      c.pg.query(`insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por) values ($1, 'x@example.com', '{medico}', 'token-em-claro', $2)`, [c.A, c.usuarios.adminA]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('e-mail precisa estar em minúsculas; expiração no passado é recusada; só um convite pendente por e-mail', async () => {
    const base = (email: string, hash: string, expira = "now() + interval '1 day'") =>
      c.pg.query(`insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por, expira_em) values ($1, $2, '{medico}', $3, $4, ${expira})`, [c.A, email, hash, c.usuarios.adminA]);
    await expect(base('Maiusculo@Example.com', 'd'.repeat(64))).rejects.toMatchObject({ code: '23514' });
    await expect(base('passado@example.com', 'e'.repeat(64), "now() - interval '1 day'")).rejects.toMatchObject({ code: '23514' });
    await base('duplo@example.com', 'f'.repeat(64));
    await expect(base('duplo@example.com', '0'.repeat(64))).rejects.toMatchObject({ code: '23505' });
  });

  it('o admin não consegue criar convite com validade maior que 7 dias, nem em nome de outra pessoa, nem já aceito', async () => {
    const admin = como(c.usuarios.adminA);
    const inserir = (extra: string, vals: unknown[]) =>
      comoPerfil(c.pg, admin, (tx) =>
        tx.query(`insert into app.convites (consultorio_id, email, papeis, token_hash, ${extra}) values ($1, 'y@example.com', '{medico}', $2, $3)`, [c.A, '1'.repeat(64), ...vals]),
      );
    await expect(inserir('expira_em', [new Date(Date.now() + 8 * 86400_000)])).rejects.toMatchObject({ code: '42501' });
    await expect(inserir('criado_por', [c.usuarios.medicoA])).rejects.toMatchObject({ code: '42501' });
    await expect(inserir('aceito_em', [new Date()])).rejects.toMatchObject({ code: '42501' }); // coluna sem permissão de insert
  });

  it('o admin lê os convites mas não o hash do token', async () => {
    const ok = await comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query('select id, email, papeis from app.convites'));
    expect(ok.rows.length).toBeGreaterThan(0);
    await expect(comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query('select token_hash from app.convites'))).rejects.toMatchObject({ code: '42501' });
    await expect(comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query('select * from app.convites'))).rejects.toMatchObject({ code: '42501' });
  });
});

describe('profissionais', () => {
  it('CRM e UF seguem o formato', async () => {
    const ins = (crm: string | null, uf: string | null) =>
      c.pg.query(`insert into app.profissionais (consultorio_id, nome_exibicao, crm, uf_crm) values ($1, 'Dr. Formato', $2, $3)`, [c.A, crm, uf]);
    await expect(ins('12ab', 'SP')).rejects.toMatchObject({ code: '23514' });
    await expect(ins('123', 'sp')).rejects.toMatchObject({ code: '23514' });
    await ins(null, null);
  });

  it('app.meus_profissionais devolve só os do usuário, e nada sem aal2', async () => {
    const meu = await comoPerfil(c.pg, como(c.usuarios.medicoA), (tx) => tx.query<{ meus_profissionais: string }>('select * from app.meus_profissionais($1)', [c.A]));
    expect(meu.rows.map((r) => r.meus_profissionais)).toEqual([c.profissionalA]);
    const outro = await comoPerfil(c.pg, como(c.usuarios.secretariaA), (tx) => tx.query('select * from app.meus_profissionais($1)', [c.A]));
    expect(outro.rows).toEqual([]);
    const semMfa = await comoPerfil(c.pg, como(c.usuarios.medicoA, 'aal1'), (tx) => tx.query('select * from app.meus_profissionais($1)', [c.A]));
    expect(semMfa.rows).toEqual([]);
  });
});

describe('limites de requisição (I-1)', () => {
  const dono = (chave: string, max: number, janela: number) =>
    c.pg.query<{ ok: boolean }>('select app.consumir_limite($1, $2, $3) as ok', [chave, max, janela]).then((r) => r.rows[0]!.ok);
  const usuario = (quem: string, tipo: string, aal = 'aal2') =>
    comoPerfil(c.pg, como(quem, aal), async (tx) => (await tx.query<{ ok: boolean }>('select app.consumir_limite_usuario($1) as ok', [tipo])).rows[0]!.ok);

  it('função interna (chave livre): permite até o máximo, bloqueia depois, e reinicia a janela vencida', async () => {
    const chave = `teste-${randomUUID()}`;
    expect([await dono(chave, 3, 60), await dono(chave, 3, 60), await dono(chave, 3, 60), await dono(chave, 3, 60)]).toEqual([true, true, true, false]);
    await c.pg.query(`update app.limites_requisicao set janela_inicio = now() - interval '2 minutes' where chave = $1`, [chave]);
    expect(await dono(chave, 3, 60)).toBe(true);
    expect((await c.pg.query<{ contagem: number }>('select contagem from app.limites_requisicao where chave = $1', [chave])).rows[0]!.contagem).toBe(1);
  });

  it('função interna: chaves independentes e parâmetros inválidos recusados', async () => {
    const a = `teste-${randomUUID()}`;
    expect(await dono(a, 1, 60)).toBe(true);
    expect(await dono(a, 1, 60)).toBe(false);
    expect(await dono(`teste-${randomUUID()}`, 1, 60)).toBe(true);
    await expect(dono('x', 0, 60)).rejects.toMatchObject({ code: '22023' });
    await expect(dono('x', 1, 0)).rejects.toMatchObject({ code: '22023' });
  });

  it('o usuário NÃO executa a função de chave livre (nem com aal2): não dá para queimar o limite de outra pessoa', async () => {
    await expect(
      comoPerfil(c.pg, como(c.usuarios.sozinho), (tx) => tx.query(`select app.consumir_limite($1, 1, 3600)`, [`aceitar_convite:${c.usuarios.adminA}`])),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(comoAnonimo(c.pg, (tx) => tx.query(`select app.consumir_limite('x', 1, 1)`))).rejects.toMatchObject({ code: '42501' });
  });

  it('a função do usuário monta a chave com o PRÓPRIO id e usa máximo e janela FIXOS por tipo (R2-2)', async () => {
    const resultados: boolean[] = [];
    for (let i = 0; i < 11; i++) resultados.push(await usuario(c.usuarios.medicoA, 'aceitar_convite')); // máximo fixo: 10
    expect(resultados.slice(0, 10).every(Boolean)).toBe(true);
    expect(resultados[10]).toBe(false);
    expect(await usuario(c.usuarios.secretariaA, 'aceitar_convite')).toBe(true); // outro usuário, contador próprio
    const chaves = await c.pg.query<{ chave: string }>(`select chave from app.limites_requisicao where chave like 'aceitar_convite:%'`);
    expect(chaves.rows.map((x) => x.chave).sort()).toEqual([`aceitar_convite:${c.usuarios.medicoA}`, `aceitar_convite:${c.usuarios.secretariaA}`].sort());
  });

  it('quem chama não escolhe mais máximo nem janela: a assinatura antiga deixou de existir', async () => {
    await expect(
      comoPerfil(c.pg, como(c.usuarios.medicoA), (tx) => tx.query(`select app.consumir_limite_usuario('criar_consultorio', 100000, 1)`)),
    ).rejects.toMatchObject({ code: '42883' });
  });

  it('a função do usuário exige aal2, login e um tipo da lista fixa', async () => {
    await expect(usuario(c.usuarios.medicoA, 'aceitar_convite', 'aal1')).rejects.toMatchObject({ code: '42501' });
    await expect(comoPerfil(c.pg, { sub: null, aal: 'aal2', papel: 'authenticated' }, (tx) => tx.query(`select app.consumir_limite_usuario('aceitar_convite')`))).rejects.toMatchObject({ code: '42501' });
    await expect(usuario(c.usuarios.medicoA, 'chave-inventada')).rejects.toMatchObject({ code: '22023' });
    await expect(comoAnonimo(c.pg, (tx) => tx.query(`select app.consumir_limite_usuario('aceitar_convite')`))).rejects.toMatchObject({ code: '42501' });
  });

  it('limpeza: só o serviço executa e só apaga janelas vencidas', async () => {
    const velha = `velha-${randomUUID()}`;
    const nova = `nova-${randomUUID()}`;
    await dono(velha, 5, 60);
    await dono(nova, 5, 60);
    await c.pg.query(`update app.limites_requisicao set janela_inicio = now() - interval '3 days' where chave = $1`, [velha]);
    await expect(comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query('select app.limpar_limites_requisicao()'))).rejects.toMatchObject({ code: '42501' });
    await expect(comoPerfil(c.pg, { sub: null, aal: 'aal2', papel: 'service_role' }, (tx) => tx.query('select app.limpar_limites_requisicao(30)'))).rejects.toMatchObject({ code: '22023' });
    const r = await comoPerfil(c.pg, { sub: null, aal: 'aal2', papel: 'service_role' }, (tx) => tx.query<{ n: number }>('select app.limpar_limites_requisicao() as n'));
    expect(r.rows[0]!.n).toBeGreaterThanOrEqual(1);
    expect((await c.pg.query('select 1 from app.limites_requisicao where chave = $1', [velha])).rows).toHaveLength(0);
    expect((await c.pg.query('select 1 from app.limites_requisicao where chave = $1', [nova])).rows).toHaveLength(1);
  });
});

describe('convite: sem mexer em membro ativo e sem desfazer revogação (I-3, M-9)', () => {
  it('aceitar convite NÃO troca os papéis de quem já é membro ativo (admin continua admin)', async () => {
    const email = `ativo.${randomUUID().slice(0, 6)}@example.com`;
    const u = await criarUsuario(c.pg, email);
    const { cid, donos } = await consultorioNovo();
    await criarMembroDireto(c.pg, cid, u, ['admin']);
    const token = `token-${randomUUID()}`;
    await criarConviteDireto(c.pg, cid, donos[0]!.user, email, ['secretaria'], token);
    await expect(
      comoPerfil(c.pg, como(u), (tx) => tx.query('select app.aceitar_convite($1)', [hashToken(token)])),
    ).rejects.toMatchObject({ code: 'AC404' });
    const p = await c.pg.query<{ papeis: string[] }>(`select papeis::text[] as papeis from app.membros where consultorio_id = $1 and user_id = $2`, [cid, u]);
    expect(p.rows[0]!.papeis).toEqual(['admin']);
  });

  it('o admin revoga convite pendente, mas não desfaz a revogação nem mexe em convite aceito', async () => {
    const admin = como(c.usuarios.adminA);
    const aceito = await c.pg.query<{ id: string }>(
      `insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por, aceito_em) values ($1, 'ja.aceito@example.com', '{medico}', $2, $3, now()) returning id`,
      [c.A, '7'.repeat(64), c.usuarios.adminA]);
    const upd = (id: string, sql: string) => comoPerfil(c.pg, admin, (tx) => tx.query(`update app.convites set ${sql} where id = $1 returning id`, [id]));
    expect((await upd(aceito.rows[0]!.id, 'revogado_em = now()')).rows).toHaveLength(0);
    const pend = await c.pg.query<{ id: string }>(
      `insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por) values ($1, 'revogavel@example.com', '{medico}', $2, $3) returning id`,
      [c.A, '8'.repeat(64), c.usuarios.adminA]);
    expect((await upd(pend.rows[0]!.id, 'revogado_em = now()')).rows).toHaveLength(1);
    expect((await upd(pend.rows[0]!.id, 'revogado_em = null')).rows).toHaveLength(0);
  });
});

describe('nome do membro, refazer 2FA e e-mail já membro', () => {
  it('nome e refazer_2fa_em são colunas do membro e o admin altera; o gatilho registra só o NOME do campo', async () => {
    const { cid, donos } = await consultorioNovo();
    const outro = await criarUsuario(c.pg, `nome.${randomUUID().slice(0, 6)}@example.com`);
    const id = await criarMembroDireto(c.pg, cid, outro, ['medico']);
    await comoPerfil(c.pg, como(donos[0]!.user), (tx) => tx.query(`update app.membros set nome = 'Fulana Fictícia', refazer_2fa_em = now() where id = $1`, [id]));
    const aud = await c.pg.query<{ detalhes: { campos: string[] } }>(`select detalhes from app.auditoria where entidade_id = $1 and acao = 'alterar'`, [id]);
    expect(aud.rows[0]!.detalhes.campos).toEqual(['nome', 'refazer_2fa']);
    expect(JSON.stringify(aud.rows)).not.toContain('Fulana');
    await expect(comoPerfil(c.pg, como(outro), (tx) => tx.query(`update app.membros set nome = 'x' where id = $1`, [id]))).resolves.toMatchObject({ rows: [] });
  });

  it('app.email_ja_e_membro: só o admin recebe resposta verdadeira, e só para membro ATIVO', async () => {
    const f = (quem: string) => comoPerfil(c.pg, como(quem), async (tx) => (await tx.query<{ ja: boolean }>(`select app.email_ja_e_membro($1, 'medico.a@example.com') as ja`, [c.A])).rows[0]!.ja);
    expect(await f(c.usuarios.adminA)).toBe(true);
    expect(await f(c.usuarios.medicoA)).toBe(false);
    expect(await f(c.usuarios.adminB)).toBe(false);
  });
});
