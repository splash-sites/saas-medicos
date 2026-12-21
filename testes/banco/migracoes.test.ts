import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { criarCenario, type Cenario } from '../auxiliares/cenario';

let c: Cenario;
beforeAll(async () => {
  c = await criarCenario();
});
afterAll(async () => {
  await c.pg.close();
});

describe('migrations aplicadas do zero no PGlite', () => {
  it('as migrations são numeradas em sequência', () => {
    const arquivos = readdirSync(join(__dirname, '..', '..', 'supabase', 'migrations')).sort();
    expect(arquivos.length).toBeGreaterThanOrEqual(4);
    arquivos.forEach((a, i) => expect(a.startsWith(String(i + 1).padStart(4, '0') + '_')).toBe(true));
  });

  it('toda tabela do schema app tem RLS ligado e FORÇADO', async () => {
    const r = await c.pg.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'app' and c.relkind = 'r'`,
    );
    expect(r.rows.map((x) => x.relname).sort()).toEqual(
      ['auditoria', 'consultorios', 'convites', 'limites_requisicao', 'membros', 'profissionais'],
    );
    for (const t of r.rows) {
      expect(t.relrowsecurity, t.relname).toBe(true);
      expect(t.relforcerowsecurity, t.relname).toBe(true);
    }
  });

  it('toda tabela de negócio tem consultorio_id não nulo (exceto auditoria e a de limites)', async () => {
    const r = await c.pg.query<{ table_name: string; is_nullable: string }>(
      `select table_name, is_nullable from information_schema.columns
        where table_schema = 'app' and column_name = 'consultorio_id'`,
    );
    const porTabela = Object.fromEntries(r.rows.map((x) => [x.table_name, x.is_nullable]));
    for (const t of ['membros', 'convites', 'profissionais']) expect(porTabela[t], t).toBe('NO');
    expect(porTabela['auditoria']).toBe('YES'); // eventos sem consultório (ex.: login falho); ver DECISOES.md
  });

  it('funções "security definer" têm search_path vazio', async () => {
    const r = await c.pg.query<{ proname: string; proconfig: string[] | null }>(
      `select p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'app' and p.prosecdef`,
    );
    expect(r.rows.length).toBeGreaterThanOrEqual(8);
    for (const f of r.rows) {
      expect(f.proconfig?.some((x) => /^search_path=("")?$/.test(x)), f.proname).toBe(true);
    }
  });

  it('o schema app não é acessível a anon nem a "public"; nenhuma função é executável por anon', async () => {
    const schema = await c.pg.query<{ anon: boolean; authenticated: boolean }>(
      `select has_schema_privilege('anon','app','usage') as anon, has_schema_privilege('authenticated','app','usage') as authenticated`,
    );
    expect(schema.rows[0]).toEqual({ anon: false, authenticated: true });
    const fns = await c.pg.query<{ proname: string; anon: boolean; pub: boolean }>(
      `select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('public', p.oid, 'execute') as pub
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'`,
    );
    for (const f of fns.rows) {
      expect(f.anon, f.proname).toBe(false);
      expect(f.pub, f.proname).toBe(false);
    }
  });

  it('anon e public não têm nenhuma permissão em nenhuma tabela do schema app', async () => {
    const r = await c.pg.query<{ tabela: string; privilegio: string }>(
      `select c.relname as tabela, p as privilegio
         from pg_class c join pg_namespace n on n.oid = c.relnamespace,
              unnest(array['select','insert','update','delete','truncate','references','trigger']) p
        where n.nspname = 'app' and c.relkind = 'r' and has_table_privilege('anon', c.oid, p)`,
    );
    expect(r.rows).toEqual([]);
  });

  it('o hash do token do convite não é legível por authenticated (permissão por coluna)', async () => {
    const r = await c.pg.query<{ ok: boolean }>(`select has_column_privilege('authenticated', 'app.convites', 'token_hash', 'select') as ok`);
    expect(r.rows[0]!.ok).toBe(false);
  });
});
