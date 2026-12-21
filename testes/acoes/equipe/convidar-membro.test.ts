import { describe, expect, it } from 'vitest';
import { convidarMembro } from '@/server/acoes';
import { hashToken } from '@/server/cripto/tokens';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();

describe('convidarMembro', () => {
  it('1 sucesso: admin convida; só o hash vai ao banco; o token não volta ao navegador; fica na auditoria', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await convidarMembro({ email: 'Nova.Pessoa@Example.com', papeis: ['medico'] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.dados.entregue).toBe(true);
    expect(Object.keys(r.dados).sort()).toEqual(['conviteId', 'entregue', 'expiraEm']);
    expect(JSON.stringify(r)).not.toContain('token');
    const token = amb.entregues[0]!.token;
    expect(amb.entregues[0]).toMatchObject({ email: 'nova.pessoa@example.com', consultorioId: amb.c.A });
    const linha = await amb.c.pg.query<{ token_hash: string; papeis: string[] }>(`select token_hash, papeis::text[] as papeis from app.convites where id = $1`, [r.dados.conviteId]);
    expect(linha.rows[0]).toEqual({ token_hash: hashToken(token), papeis: ['medico'] });
    expect(await contar(amb.c, `select 1 from app.convites where token_hash = $1`, [token])).toBe(0);
    const aud = await amb.c.pg.query<{ acao: string; entidade: string; ator_user_id: string; detalhes: unknown }>(
      `select acao, entidade, ator_user_id, detalhes from app.auditoria where entidade = 'convites' and entidade_id = $1`, [r.dados.conviteId]);
    expect(aud.rows).toEqual([{ acao: 'criar', entidade: 'convites', ator_user_id: amb.c.usuarios.adminA, detalhes: { papeis: ['medico'] } }]);
    expect(JSON.stringify(aud.rows)).not.toContain('nova.pessoa');
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA também', async () => {
    expect(await convidarMembro({ email: 'a@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A, 'aal1');
    expect(await convidarMembro({ email: 'a@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(amb.entregues).toEqual([]);
  });

  it('3 papel errado: médico, secretária e financeiro recebem recusa e nada é criado', async () => {
    for (const quem of [amb.c.usuarios.medicoA, amb.c.usuarios.secretariaA, amb.c.usuarios.financeiroA]) {
      amb.sessao.entrar(quem, amb.c.A);
      expect(await convidarMembro({ email: 'intruso@example.com', papeis: ['admin'] })).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
    }
    expect(await contar(amb.c, `select 1 from app.convites where email = 'intruso@example.com'`)).toBe(0);
    expect(amb.entregues).toEqual([]);
  });

  it('4 outro consultório: admin de B com o consultório A "ativo" forjado, e admin de A com B, recebem "não encontrado"', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminB, amb.c.A);
    expect(await convidarMembro({ email: 'alheio@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.B);
    expect(await convidarMembro({ email: 'alheio@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, null);
    expect(await convidarMembro({ email: 'alheio@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await contar(amb.c, `select 1 from app.convites where email = 'alheio@example.com'`)).toBe(0);
  });

  it('5 entrada inválida: e-mail ruim, papéis vazios, repetidos ou desconhecidos, campos extras', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const ruins: unknown[] = [
      undefined, {}, { email: 'sem-arroba', papeis: ['medico'] }, { email: 'a@example.com', papeis: [] },
      { email: 'a@example.com', papeis: ['medico', 'medico'] }, { email: 'a@example.com', papeis: ['dono'] },
      { email: 'a@example.com', papeis: 'admin' }, { email: 'a@example.com', papeis: ['medico'], consultorioId: amb.c.B },
      { email: 5, papeis: ['medico'] }, { email: 'a'.repeat(250) + '@example.com', papeis: ['medico'] },
    ];
    for (const ruim of ruins) expect(await convidarMembro(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    expect(amb.banco.aberturas).toBe(0);
  });

  it('convidar de novo o mesmo e-mail revoga o convite pendente anterior', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const a = await convidarMembro({ email: 'repetida@example.com', papeis: ['medico'] });
    const b = await convidarMembro({ email: 'repetida@example.com', papeis: ['secretaria'] });
    expect(a.ok && b.ok).toBe(true);
    expect(await contar(amb.c, `select 1 from app.convites where email = 'repetida@example.com' and revogado_em is null`)).toBe(1);
    expect(await contar(amb.c, `select 1 from app.convites where email = 'repetida@example.com' and revogado_em is not null`)).toBe(1);
  });
});
