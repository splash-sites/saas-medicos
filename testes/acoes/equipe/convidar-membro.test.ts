import { describe, expect, it, vi } from 'vitest';
import { convidarMembro } from '@/server/acoes';
import { hashToken } from '@/server/cripto/tokens';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();

describe('convidarMembro', () => {
  it('1 sucesso: admin convida; só o hash vai ao banco; o token não volta ao navegador; fica na auditoria', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await convidarMembro({ nome: 'Pessoa Teste', email: 'Nova.Pessoa@Example.com', papeis: ['medico'] });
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
    expect(await convidarMembro({ nome: 'Pessoa Teste', email: 'a@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A, 'aal1');
    expect(await convidarMembro({ nome: 'Pessoa Teste', email: 'a@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(amb.entregues).toEqual([]);
  });

  it('3 papel errado: médico, secretária e financeiro recebem recusa e nada é criado', async () => {
    for (const quem of [amb.c.usuarios.medicoA, amb.c.usuarios.secretariaA, amb.c.usuarios.financeiroA]) {
      amb.sessao.entrar(quem, amb.c.A);
      expect(await convidarMembro({ nome: 'Pessoa Teste', email: 'intruso@example.com', papeis: ['admin'] })).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
    }
    expect(await contar(amb.c, `select 1 from app.convites where email = 'intruso@example.com'`)).toBe(0);
    expect(amb.entregues).toEqual([]);
  });

  it('4 outro consultório: admin de B com o consultório A "ativo" forjado, e admin de A com B, recebem "não encontrado"', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminB, amb.c.A);
    expect(await convidarMembro({ nome: 'Pessoa Teste', email: 'alheio@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.B);
    expect(await convidarMembro({ nome: 'Pessoa Teste', email: 'alheio@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, null);
    expect(await convidarMembro({ nome: 'Pessoa Teste', email: 'alheio@example.com', papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await contar(amb.c, `select 1 from app.convites where email = 'alheio@example.com'`)).toBe(0);
  });

  it('5 entrada inválida: e-mail ruim, papéis vazios, repetidos ou desconhecidos, campos extras', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const ruins: unknown[] = [
      undefined, {}, { email: 'a@example.com', papeis: ['medico'] }, { nome: 'x', email: 'a@example.com', papeis: ['medico'] }, { nome: 'Pessoa Teste', email: 'sem-arroba', papeis: ['medico'] }, { nome: 'Pessoa Teste', email: 'a@example.com', papeis: [] },
      { nome: 'Pessoa Teste', email: 'a@example.com', papeis: ['medico', 'medico'] }, { nome: 'Pessoa Teste', email: 'a@example.com', papeis: ['dono'] },
      { nome: 'Pessoa Teste', email: 'a@example.com', papeis: 'admin' }, { nome: 'Pessoa Teste', email: 'a@example.com', papeis: ['medico'], consultorioId: amb.c.B },
      { nome: 'Pessoa Teste', email: 5, papeis: ['medico'] }, { nome: 'Pessoa Teste', email: 'a'.repeat(250) + '@example.com', papeis: ['medico'] },
    ];
    for (const ruim of ruins) expect(await convidarMembro(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    expect(amb.banco.aberturas).toBe(0);
  });

  it('convidar de novo o mesmo e-mail revoga o convite pendente anterior', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const a = await convidarMembro({ nome: 'Pessoa Teste', email: 'repetida@example.com', papeis: ['medico'] });
    const b = await convidarMembro({ nome: 'Pessoa Teste', email: 'repetida@example.com', papeis: ['secretaria'] });
    expect(a.ok && b.ok).toBe(true);
    expect(await contar(amb.c, `select 1 from app.convites where email = 'repetida@example.com' and revogado_em is null`)).toBe(1);
    expect(await contar(amb.c, `select 1 from app.convites where email = 'repetida@example.com' and revogado_em is not null`)).toBe(1);
  });
});

describe('convidarMembro: pontos do review e da Maya', () => {
  it('o nome do convidado fica em coluna própria do convite (e não no token nem na auditoria)', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await convidarMembro({ nome: 'Marina Exemplo', email: 'marina.exemplo@example.com', papeis: ['secretaria'] });
    expect(r.ok).toBe(true);
    expect(await contar(amb.c, `select 1 from app.convites where email = 'marina.exemplo@example.com' and nome = 'Marina Exemplo'`)).toBe(1);
    expect(await contar(amb.c, `select 1 from app.auditoria where detalhes::text ilike '%Marina%'`)).toBe(0);
  });

  it('e-mail de quem já é membro ATIVO: conflito com aviso claro, e nada é criado (I-3)', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await convidarMembro({ nome: 'Medico Atual', email: 'medico.a@example.com', papeis: ['financeiro'] });
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'CONFLITO' } });
    expect(JSON.stringify(r)).toContain('já faz parte da equipe');
    expect(await contar(amb.c, `select 1 from app.convites where email = 'medico.a@example.com'`)).toBe(0);
  });

  it('M-1: se o envio do e-mail falhar depois do commit, o convite existe e a resposta diz entregue:false (sem erro)', async () => {
    const { definirEntregador } = await import('@/server/convites/entrega');
    definirEntregador(async () => { throw new Error('smtp fora do ar com dado pessoal'); });
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await convidarMembro({ nome: 'Sem Email', email: 'sem.entrega@example.com', papeis: ['medico'] });
    espiao.mockRestore();
    definirEntregador(async (c) => { amb.entregues.push(c); return true; });
    expect(r).toMatchObject({ ok: true, dados: { entregue: false } });
    expect(JSON.stringify(r)).not.toContain('token');
    expect(await contar(amb.c, `select 1 from app.convites where email = 'sem.entrega@example.com'`)).toBe(1);
  });
});

describe('convidarMembro: validade e reconvite (R4-3)', () => {
  it('o convite vale 24 h, a mesma validade do link do Auth', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await convidarMembro({ nome: 'Pessoa Teste', email: 'validade@example.com', papeis: ['medico'] });
    expect(r.ok).toBe(true);
    const horas = await amb.c.pg.query<{ h: number }>(`select extract(epoch from (expira_em - criado_em)) / 3600 as h from app.convites where email = 'validade@example.com'`);
    expect(Math.round(Number(horas.rows[0]!.h))).toBe(24);
  });

  it('reconvite gera um link NOVO do Auth a cada convite (conta nunca confirmada não fica com link vencido) e a entrega usa o link novo', async () => {
    const { definirAdminAuth } = await import('@/server/admin/auth-admin');
    const hashes: string[] = [];
    definirAdminAuth({ gerarLinkConvite: async () => ({ tipo: 'novo', tokenHash: `hash_novo_${hashes.push('x')}_0123456789` }), apagarConta: async () => undefined });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    await convidarMembro({ nome: 'Pessoa Teste', email: 'reconvite@example.com', papeis: ['medico'] });
    await convidarMembro({ nome: 'Pessoa Teste', email: 'reconvite@example.com', papeis: ['medico'] });
    definirAdminAuth({ gerarLinkConvite: async () => ({ tipo: 'novo', tokenHash: 'hash_de_teste_0123456789' }), apagarConta: async () => undefined });
    expect(hashes).toHaveLength(2);
    expect(amb.entregues.map((e) => e.link)).toEqual([
      expect.stringContaining('token_hash=hash_novo_1_0123456789'),
      expect.stringContaining('token_hash=hash_novo_2_0123456789'),
    ]);
    expect(amb.entregues[0]!.link).not.toBe(amb.entregues[1]!.link);
  });
});
