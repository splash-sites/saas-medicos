import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { carregarEquipe, consultoriosDoUsuario } from '@/server/leituras/equipe';
import { bancoDePGlite } from '../auxiliares/pglite';
import { criarCenario, criarConviteDireto, criarMembroDireto, criarUsuario, type Cenario } from '../auxiliares/cenario';

let c: Cenario;
const banco = () => bancoDePGlite(c.pg);
const como = (sub: string) => ({ sub, aal: 'aal2' });

beforeAll(async () => {
  c = await criarCenario();
});
afterAll(async () => {
  await c.pg.close();
});

describe('leituras das telas (sempre como o usuário, sob RLS)', () => {
  it('consultoriosDoUsuario: só os consultórios em que a pessoa é membro ativo, com os papéis dela', async () => {
    expect(await consultoriosDoUsuario(banco(), como(c.usuarios.adminA))).toEqual([
      { id: c.A, nome: 'Consultório Aurora (fictício)', papeis: ['admin'], nomeMembro: null },
    ]);
    expect(await consultoriosDoUsuario(banco(), como(c.usuarios.sozinho))).toEqual([]);
  });

  it('consultoriosDoUsuario: quem está em dois consultórios vê os dois em ordem de nome; desativado e consultório excluído somem', async () => {
    const u = await criarUsuario(c.pg, 'duas.casas@example.com');
    await criarMembroDireto(c.pg, c.A, u, ['medico']);
    await criarMembroDireto(c.pg, c.B, u, ['secretaria', 'financeiro']);
    const lista = await consultoriosDoUsuario(banco(), como(u));
    expect(lista.map((x) => [x.nome, x.papeis])).toEqual([
      ['Consultório Aurora (fictício)', ['medico']],
      ['Consultório Boreal (fictício)', ['secretaria', 'financeiro']],
    ]);
    await c.pg.query(`update app.membros set ativo = false where consultorio_id = $1 and user_id = $2`, [c.B, u]);
    expect((await consultoriosDoUsuario(banco(), como(u))).map((x) => x.id)).toEqual([c.A]);
    await c.pg.query(`update app.consultorios set excluido_em = now() where id = $1`, [c.A]);
    expect(await consultoriosDoUsuario(banco(), como(u))).toEqual([]);
    await c.pg.query(`update app.consultorios set excluido_em = null where id = $1`, [c.A]);
  });

  it('consultoriosDoUsuario: sem MFA (aal1) o banco não devolve nada', async () => {
    expect(await consultoriosDoUsuario(banco(), { sub: c.usuarios.adminA, aal: 'aal1' })).toEqual([]);
  });

  it('carregarEquipe (admin): membros com "euMesmo", convites pendentes e hora do servidor; sem token nem hash', async () => {
    const dados = await carregarEquipe(banco(), como(c.usuarios.adminA), c.A);
    expect(dados.membros.map((m) => [m.id, m.euMesmo, m.ativo, m.papeis])).toEqual(
      expect.arrayContaining([
        [c.membros.adminA, true, true, ['admin']],
        [c.membros.medicoA, false, true, ['medico']],
      ]),
    );
    expect(dados.membros.length).toBeGreaterThanOrEqual(4);
    expect(dados.convites.length).toBe(1);
    expect(dados.convites[0]).toMatchObject({ id: c.conviteA, email: 'pendente.a@example.com', papeis: ['secretaria'] });
    expect(new Date(dados.agora).getTime()).toBeGreaterThan(Date.now() - 60_000);
    const json = JSON.stringify(dados);
    expect(json).not.toMatch(/token|hash/i);
    expect(json).not.toContain(c.usuarios.adminA);
  });

  it('carregarEquipe: e-mail dos membros (de auth.users) só para admin; os demais papéis recebem a lista sem e-mail', async () => {
    const admin = await carregarEquipe(banco(), como(c.usuarios.adminA), c.A);
    expect(admin.membros.every((m) => typeof m.email === 'string' && m.email.includes('@'))).toBe(true);
    const medico = await carregarEquipe(banco(), como(c.usuarios.medicoA), c.A);
    expect(medico.membros.length).toBeGreaterThanOrEqual(4);
    expect(medico.membros.some((m) => 'email' in m)).toBe(false);
  });

  it('carregarEquipe: convite aceito, revogado ou vencido não aparece; desativado aparece no fim', async () => {
    const adminA = c.usuarios.adminA;
    const aceito = await criarConviteDireto(c.pg, c.A, adminA, 'aceito@example.com', ['medico'], 'token-aceito-xxxxxxxxxxxxxxxxxxxx');
    await c.pg.query(`update app.convites set aceito_em = now() where id = $1`, [aceito]);
    const revogado = await criarConviteDireto(c.pg, c.A, adminA, 'revogado@example.com', ['medico'], 'token-revogado-xxxxxxxxxxxxxxxxxx');
    await c.pg.query(`update app.convites set revogado_em = now() where id = $1`, [revogado]);
    const vencido = await criarConviteDireto(c.pg, c.A, adminA, 'vencido@example.com', ['medico'], 'token-vencido-xxxxxxxxxxxxxxxxxxx');
    await c.pg.query(`update app.convites set criado_em = now() - interval '5 days', expira_em = now() - interval '3 days' where id = $1`, [vencido]);
    const u = await criarUsuario(c.pg, 'saiu@example.com');
    const saiu = await criarMembroDireto(c.pg, c.A, u, ['medico'], false);
    const dados = await carregarEquipe(banco(), como(adminA), c.A);
    expect(dados.convites.map((x) => x.email)).toEqual(['pendente.a@example.com']);
    expect(dados.membros.at(-1)).toMatchObject({ id: saiu, ativo: false });
  });

  it('carregarEquipe: o pedido de refazer o código aparece em ISO', async () => {
    await c.pg.query(`update app.membros set refazer_2fa_em = '2026-12-20T10:00:00Z' where id = $1`, [c.membros.secretariaA]);
    const dados = await carregarEquipe(banco(), como(c.usuarios.adminA), c.A);
    expect(dados.membros.find((m) => m.id === c.membros.secretariaA)?.refazer2faEm).toBe('2026-12-20T10:00:00.000Z');
  });

  it('carregarEquipe: não-admin lê os membros do próprio consultório, mas não vê convite nenhum', async () => {
    const dados = await carregarEquipe(banco(), como(c.usuarios.secretariaA), c.A);
    expect(dados.membros.length).toBeGreaterThan(0);
    expect(dados.convites).toEqual([]);
  });

  it('carregarEquipe: consultório de OUTRA pessoa devolve vazio (nada vaza), nos dois sentidos', async () => {
    expect(await carregarEquipe(banco(), como(c.usuarios.adminB), c.A)).toMatchObject({ membros: [], convites: [] });
    expect(await carregarEquipe(banco(), como(c.usuarios.adminA), c.B)).toMatchObject({ membros: [], convites: [] });
    expect(await carregarEquipe(banco(), como(c.usuarios.sozinho), c.A)).toMatchObject({ membros: [], convites: [] });
  });
});
