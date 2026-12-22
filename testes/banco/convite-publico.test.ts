import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashToken } from '@/server/cripto/tokens';
import { criarCenario, criarConviteDireto, type Cenario } from '../auxiliares/cenario';
import { comoAnonimo, comoPerfil, comoServico, tentar } from '../auxiliares/pglite';

let c: Cenario;
let pg: PGlite;
beforeAll(async () => {
  c = await criarCenario();
  pg = c.pg;
});
afterAll(async () => pg.close());

const consulta = (hash: string) => comoServico(pg, (tx) => tx.query<{ consultorio_nome: string; papeis: string[]; email_mascarado: string }>('select consultorio_nome, papeis::text[] as papeis, email_mascarado from app.convite_publico($1)', [hash]));

describe('app.convite_publico (lacuna 1)', () => {
  it('convite válido: nome do consultório, papéis e e-mail MASCARADO (nunca o e-mail inteiro)', async () => {
    await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'marina.oliveira@example.com', ['secretaria', 'financeiro'], 'token-publico-valido-aaaaaaaaaaaaaaaaaaa');
    const r = await consulta(hashToken('token-publico-valido-aaaaaaaaaaaaaaaaaaa'));
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.email_mascarado).toBe('ma***@example.com');
    expect(r.rows[0]!.papeis.sort()).toEqual(['financeiro', 'secretaria']);
    expect(r.rows[0]!.consultorio_nome).toEqual(expect.any(String));
    expect(JSON.stringify(r.rows)).not.toContain('marina.oliveira');
  });

  it('nome curto antes do @ mostra só 1 letra', async () => {
    await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'ana@example.com', ['medico'], 'token-publico-curto-aaaaaaaaaaaaaaaaaaaaa');
    expect((await consulta(hashToken('token-publico-curto-aaaaaaaaaaaaaaaaaaaaa'))).rows[0]!.email_mascarado).toBe('a***@example.com');
  });

  it('inexistente, usado, revogado, vencido e consultório excluído: as MESMAS zero linhas', async () => {
    const usado = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'u@example.com', ['medico'], 'token-usado-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await pg.query(`update app.convites set aceito_em = now() where id = $1`, [usado]);
    const rev = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'r@example.com', ['medico'], 'token-revog-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await pg.query(`update app.convites set revogado_em = now() where id = $1`, [rev]);
    const venc = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'v@example.com', ['medico'], 'token-venc-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await pg.query(`update app.convites set criado_em = now() - interval '5 days', expira_em = now() - interval '3 days' where id = $1`, [venc]);
    for (const t of ['token-que-nao-existe-aaaaaaaaaaaaaaaaaaaaa', 'token-usado-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'token-revog-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'token-venc-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']) {
      expect((await consulta(hashToken(t))).rows).toEqual([]);
    }
    await criarConviteDireto(pg, c.B, c.usuarios.adminB, 'x@example.com', ['medico'], 'token-excl-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await pg.query(`update app.consultorios set excluido_em = now() where id = $1`, [c.B]);
    expect((await consulta(hashToken('token-excl-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'))).rows).toEqual([]);
    await pg.query(`update app.consultorios set excluido_em = null where id = $1`, [c.B]);
  });

  it('só o service_role executa: anônimo e usuário logado (com aal2) são recusados', async () => {
    const h = hashToken('token-publico-valido-aaaaaaaaaaaaaaaaaaa');
    await expect(comoAnonimo(pg, (tx) => tx.query('select * from app.convite_publico($1)', [h]))).rejects.toMatchObject({ code: '42501' });
    const r = await tentar(pg, { sub: c.usuarios.adminA, aal: 'aal2', papel: 'authenticated' }, 'select * from app.convite_publico($1)', [h]);
    expect(r).toMatchObject({ permitido: false, motivo: 'erro', codigo: '42501' });
  });
});

describe('app.emails_da_equipe (lacuna 2)', () => {
  const emails = (sub: string, cid: string, aal = 'aal2') =>
    comoPerfil(pg, { sub, aal, papel: 'authenticated' }, (tx) => tx.query<{ membro_id: string; email: string }>('select membro_id, email from app.emails_da_equipe($1)', [cid]));

  it('admin do consultório vê o e-mail de todos os membros, vindo de auth.users', async () => {
    const r = await emails(c.usuarios.adminA, c.A);
    expect(r.rows.length).toBeGreaterThanOrEqual(4);
    const doAdmin = await pg.query<{ id: string; email: string }>(`select m.id, u.email::text as email from app.membros m join auth.users u on u.id = m.user_id where m.user_id = $1 and m.consultorio_id = $2`, [c.usuarios.adminA, c.A]);
    expect(r.rows).toContainEqual({ membro_id: doAdmin.rows[0]!.id, email: doAdmin.rows[0]!.email });
  });

  it('não-admin, admin de outro consultório e aal1 recebem lista vazia (sem erro, sem vazar)', async () => {
    expect((await emails(c.usuarios.medicoA, c.A)).rows).toEqual([]);
    expect((await emails(c.usuarios.secretariaA, c.A)).rows).toEqual([]);
    expect((await emails(c.usuarios.financeiroA, c.A)).rows).toEqual([]);
    expect((await emails(c.usuarios.adminB, c.A)).rows).toEqual([]);
    expect((await emails(c.usuarios.adminA, c.A, 'aal1')).rows).toEqual([]);
  });

  it('anônimo é recusado e "membros" não ganhou coluna de e-mail', async () => {
    await expect(comoAnonimo(pg, (tx) => tx.query('select * from app.emails_da_equipe($1)', [c.A]))).rejects.toMatchObject({ code: '42501' });
    const col = await pg.query(`select 1 from information_schema.columns where table_schema = 'app' and table_name = 'membros' and column_name ilike '%mail%'`);
    expect(col.rows).toEqual([]);
  });
});
