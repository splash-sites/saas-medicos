import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashToken } from '@/server/cripto/tokens';
import { criarCenario, criarConviteDireto, criarMembroDireto, criarUsuario, type Cenario } from '../auxiliares/cenario';
import { comoAnonimo, comoPerfil, comoPublico, comoRotina, comoServico, tentar } from '../auxiliares/pglite';

let c: Cenario;
let pg: PGlite;
beforeAll(async () => {
  c = await criarCenario();
  pg = c.pg;
});
afterAll(async () => pg.close());

const consulta = (hash: string) => comoPublico(pg, (tx) => tx.query<{ consultorio_nome: string; papeis: string[]; email_mascarado: string }>('select consultorio_nome, papeis::text[] as papeis, email_mascarado from app.convite_publico($1)', [hash]));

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

  it('só o app_publico executa: anônimo, usuário logado (com aal2) e até o service_role são recusados', async () => {
    const h = hashToken('token-publico-valido-aaaaaaaaaaaaaaaaaaa');
    await expect(comoAnonimo(pg, (tx) => tx.query('select * from app.convite_publico($1)', [h]))).rejects.toMatchObject({ code: '42501' });
    const r = await tentar(pg, { sub: c.usuarios.adminA, aal: 'aal2', papel: 'authenticated' }, 'select * from app.convite_publico($1)', [h]);
    expect(r).toMatchObject({ permitido: false, motivo: 'erro', codigo: '42501' });
    await expect(comoServico(pg, (tx) => tx.query('select * from app.convite_publico($1)', [h]))).rejects.toMatchObject({ code: '42501' });
  });

  it('nome curto antes do @: até 3 caracteres mostra 1; com 4 mostra 2 (a máscara não entrega o e-mail curto)', async () => {
    await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'abcd@example.com', ['medico'], 'token-publico-quatro-aaaaaaaaaaaaaaaaaaaa');
    await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'ab@example.com', ['medico'], 'token-publico-dois-aaaaaaaaaaaaaaaaaaaaaa');
    expect((await consulta(hashToken('token-publico-quatro-aaaaaaaaaaaaaaaaaaaa'))).rows[0]!.email_mascarado).toBe('ab***@example.com');
    expect((await consulta(hashToken('token-publico-dois-aaaaaaaaaaaaaaaaaaaaaa'))).rows[0]!.email_mascarado).toBe('a***@example.com');
  });
});

describe('papéis mínimos do servidor (R4-1)', () => {
  it('app_publico e app_rotina não têm login, bypassrls nem herança', async () => {
    const r = await pg.query<{ rolname: string; rolcanlogin: boolean; rolbypassrls: boolean; rolinherit: boolean; rolsuper: boolean }>(
      `select rolname, rolcanlogin, rolbypassrls, rolinherit, rolsuper from pg_roles where rolname in ('app_publico','app_rotina') order by 1`,
    );
    expect(r.rows).toEqual([
      { rolname: 'app_publico', rolcanlogin: false, rolbypassrls: false, rolinherit: false, rolsuper: false },
      { rolname: 'app_rotina', rolcanlogin: false, rolbypassrls: false, rolinherit: false, rolsuper: false },
    ]);
  });

  it('app_publico NÃO lê nenhuma tabela do schema app nem de auth, e não chama outras funções', async () => {
    const tabelas = await pg.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'app' and table_type = 'BASE TABLE'`);
    expect(tabelas.rows.length).toBeGreaterThan(5);
    for (const { table_name } of tabelas.rows) {
      const r = await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_publico' }, `select * from app.${table_name} limit 1`);
      expect(r, table_name).toMatchObject({ permitido: false, motivo: 'erro', codigo: '42501' });
    }
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_publico' }, 'select * from auth.users limit 1')).toMatchObject({ codigo: '42501' });
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_publico' }, `select app.registrar_auditoria_sistema(null, 'sistema', 'criar', 'x', null)`)).toMatchObject({ codigo: '42501' });
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_publico' }, 'select * from app.emails_da_equipe($1)', [c.A])).toMatchObject({ codigo: '42501' });
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_publico' }, 'select * from app.contas_de_convites_vencidos(30)')).toMatchObject({ codigo: '42501' });
  });

  it('app_publico consome limite (única escrita que faz) e app_rotina não consome', async () => {
    const chave = `teste-publico-${Date.now()}`;
    expect(await comoPublico(pg, async (tx) => (await tx.query<{ ok: boolean }>('select app.consumir_limite($1, 1, 60) as ok', [chave])).rows[0]!.ok)).toBe(true);
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_rotina' }, 'select app.consumir_limite($1, 1, 60)', [chave])).toMatchObject({ codigo: '42501' });
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_rotina' }, 'select * from app.convites')).toMatchObject({ codigo: '42501' });
    expect(await tentar(pg, { sub: null, aal: 'aal1', papel: 'app_rotina' }, 'select * from app.convite_publico($1)', ['0'.repeat(64)])).toMatchObject({ codigo: '42501' });
  });
});

describe('limpeza de contas de convites não aceitos (Vera C.1)', () => {
  const candidatos = (dias: number) =>
    comoRotina(pg, (tx) => tx.query<{ user_id: string; consultorio_id: string; convite_id: string }>('select * from app.contas_de_convites_vencidos($1)', [dias]));
  const venceHa = (convite: string, dias: number) =>
    pg.query(`update app.convites set criado_em = now() - make_interval(days => $2 + 5), expira_em = now() - make_interval(days => $2) where id = $1`, [convite, dias]);

  it('lista só conta sem vínculo, sem convite pendente ou aceito e com o último convite vencido há mais de N dias', async () => {
    const velha = await criarUsuario(pg, 'convidada.velha@example.com', true, true);
    const recente = await criarUsuario(pg, 'convidada.recente@example.com', true, true);
    const comVinculo = await criarUsuario(pg, 'convidada.vinculada@example.com', true, true);
    const comPendente = await criarUsuario(pg, 'convidada.pendente@example.com', true, true);
    const aceita = await criarUsuario(pg, 'convidada.aceita@example.com', true, true);
    const a = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'convidada.velha@example.com', ['medico'], 'tk-limpeza-velha-aaaaaaaaaaaaaaaaaaaaaaaaaa');
    const b = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'convidada.recente@example.com', ['medico'], 'tk-limpeza-recente-aaaaaaaaaaaaaaaaaaaaaaa');
    const d = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'convidada.vinculada@example.com', ['medico'], 'tk-limpeza-vinc-aaaaaaaaaaaaaaaaaaaaaaaaaa');
    await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'convidada.pendente@example.com', ['medico'], 'tk-limpeza-pend-aaaaaaaaaaaaaaaaaaaaaaaaaa');
    const e = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'convidada.aceita@example.com', ['medico'], 'tk-limpeza-acei-aaaaaaaaaaaaaaaaaaaaaaaaaa');
    await venceHa(a, 40);
    await venceHa(b, 10);
    await venceHa(d, 40);
    await venceHa(e, 40);
    await pg.query(`update app.convites set aceito_em = criado_em + interval '1 hour' where id = $1`, [e]);
    await criarMembroDireto(pg, c.A, comVinculo, ['medico']);
    void comPendente;
    void aceita;
    void recente;

    const r = await candidatos(30);
    expect(r.rows).toEqual([{ user_id: velha, consultorio_id: c.A, convite_id: a }]);
    expect((await candidatos(5)).rows.map((x) => x.user_id).sort()).toEqual([velha, recente].sort());
  });

  it('R5-1: conta que NÃO nasceu de convite (invited_at vazio) nunca entra na lista, mesmo com convite vencido e sem vínculo', async () => {
    const criadaAMao = await criarUsuario(pg, 'criada.a.mao@example.com', true, false);
    const id = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'criada.a.mao@example.com', ['medico'], 'tk-limpeza-mao-aaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await venceHa(id, 100);
    expect((await candidatos(30)).rows.map((x) => x.user_id)).not.toContain(criadaAMao);
    await pg.query(`update auth.users set invited_at = now() where id = $1`, [criadaAMao]);
    expect((await candidatos(30)).rows.map((x) => x.user_id)).toContain(criadaAMao);
  });

  it('prazo e limite fora da faixa são recusados; anônimo e usuário logado não executam', async () => {
    await expect(candidatos(0)).rejects.toMatchObject({ code: '22023' });
    await expect(candidatos(99999)).rejects.toMatchObject({ code: '22023' });
    await expect(comoRotina(pg, (tx) => tx.query('select * from app.contas_de_convites_vencidos(30, 0)'))).rejects.toMatchObject({ code: '22023' });
    await expect(comoAnonimo(pg, (tx) => tx.query('select * from app.contas_de_convites_vencidos(30)'))).rejects.toMatchObject({ code: '42501' });
    await expect(comoPerfil(pg, { sub: c.usuarios.adminA, aal: 'aal2', papel: 'authenticated' }, (tx) => tx.query('select * from app.contas_de_convites_vencidos(30)'))).rejects.toMatchObject({ code: '42501' });
  });

  it('app_rotina registra auditoria de sistema (sem e-mail) e nada além disso', async () => {
    const id = await criarConviteDireto(pg, c.A, c.usuarios.adminA, 'x.auditoria@example.com', ['medico'], 'tk-limpeza-aud-aaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await comoRotina(pg, (tx) => tx.query(`select app.registrar_auditoria_sistema($1, 'sistema', 'excluir', 'contas_de_convite', $2, '{"motivo":"convite_nao_aceito"}'::jsonb)`, [c.A, id]));
    const a = await pg.query(`select ator_tipo, acao, detalhes from app.auditoria where entidade = 'contas_de_convite' and entidade_id = $1`, [id]);
    expect(a.rows).toEqual([{ ator_tipo: 'sistema', acao: 'excluir', detalhes: { motivo: 'convite_nao_aceito' } }]);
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

describe('validade de 24 h em todo caminho e índice por e-mail (Vera R4-3, R5-2)', () => {
  it('insert sem expira_em grava 24 h (o default de 48 h da 0004 foi trocado na 0006)', async () => {
    const r = await pg.query<{ h: number }>(
      `insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por) values ($1, 'default.24h@example.com', '{medico}', $2, $3)
       returning round(extract(epoch from (expira_em - criado_em)) / 3600)::int as h`,
      [c.A, 'd'.repeat(64), c.usuarios.adminA],
    );
    expect(r.rows[0]!.h).toBe(24);
  });

  it('existe índice em convites(email)', async () => {
    const r = await pg.query(`select 1 from pg_indexes where schemaname = 'app' and tablename = 'convites' and indexname = 'convites_email_idx' and indexdef like '%(email)%'`);
    expect(r.rows).toHaveLength(1);
  });
});
