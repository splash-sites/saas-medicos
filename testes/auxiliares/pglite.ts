import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Banco, Executor } from '@/server/db/tipos';

const RAIZ = join(__dirname, '..', '..');

/** Cria um Postgres em memória (PGlite), aplica o auth falso do Supabase e TODAS as migrations do zero. */
export async function criarBancoDeTeste(): Promise<PGlite> {
  const pg = await PGlite.create();
  await pg.exec(readFileSync(join(RAIZ, 'supabase', 'testes', 'base-supabase.sql'), 'utf8'));
  const pasta = join(RAIZ, 'supabase', 'migrations');
  for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(join(pasta, arquivo), 'utf8'));
  }
  return pg;
}

/** Liga o PGlite ao contrato `Banco` usado pela aplicação (mesma interface do driver de produção). */
export function bancoDePGlite(pg: PGlite): Banco {
  return {
    transaction: (fn) =>
      pg.transaction((tx) =>
        fn({
          query: (sql: string, params?: unknown[]) => tx.query(sql, params as unknown[]),
        } as Executor),
      ),
  };
}

/** Banco que conta quantas transações foram abertas (para provar "recusa sem tocar no banco"). */
export function bancoComContagem(banco: Banco): Banco & { aberturas: number } {
  const envoltorio = {
    aberturas: 0,
    transaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
      envoltorio.aberturas += 1;
      return banco.transaction(fn);
    },
  };
  return envoltorio;
}

export type PerfilBanco = { sub: string | null; aal: string; papel: 'authenticated' | 'anon' | 'service_role' | 'app_publico' | 'app_rotina' };

export interface ResultadoTentativa {
  permitido: boolean;
  /** "ok" = linhas devolvidas; "zero" = nenhuma linha afetada/visível; "erro" = o banco recusou. */
  motivo: 'ok' | 'zero' | 'erro';
  codigo?: string;
  mensagem?: string;
  linhas: number;
}

/**
 * Executa UMA instrução com a identidade do perfil e DESFAZ tudo no fim (rollback),
 * para a matriz poder testar escrita sem alterar o cenário.
 */
export async function tentar(pg: PGlite, perfil: PerfilBanco, sql: string, params: unknown[] = []): Promise<ResultadoTentativa> {
  return pg.transaction(async (tx) => {
    const claims = perfil.sub ? { sub: perfil.sub, aal: perfil.aal, role: perfil.papel } : { aal: perfil.aal, role: perfil.papel };
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${perfil.papel}`);
    let saida: ResultadoTentativa;
    try {
      const r = await tx.query(sql, params);
      const linhas = r.rows.length;
      saida = { permitido: linhas > 0, motivo: linhas > 0 ? 'ok' : 'zero', linhas };
    } catch (e) {
      const erro = e as { code?: string; message?: string };
      saida = { permitido: false, motivo: 'erro', linhas: 0, ...(erro.code ? { codigo: erro.code } : {}), ...(erro.message ? { mensagem: erro.message } : {}) };
    }
    await tx.rollback();
    return saida;
  });
}

/** Igual a `tentar`, mas COM efeito (commit) e devolvendo as linhas. Erros sobem. */
export async function comoPerfil<T>(pg: PGlite, perfil: PerfilBanco, fn: (tx: Executor) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    const claims = perfil.sub ? { sub: perfil.sub, aal: perfil.aal, role: perfil.papel } : { aal: perfil.aal, role: perfil.papel };
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${perfil.papel}`);
    return fn({ query: (sql: string, params?: unknown[]) => tx.query(sql, params as unknown[]) } as Executor);
  });
}

export const comoAnonimo = <T>(pg: PGlite, fn: (tx: Executor) => Promise<T>) =>
  comoPerfil(pg, { sub: null, aal: 'aal1', papel: 'anon' }, fn);
export const comoServico = <T>(pg: PGlite, fn: (tx: Executor) => Promise<T>) =>
  comoPerfil(pg, { sub: null, aal: 'aal2', papel: 'service_role' }, fn);
export const comoPublico = <T>(pg: PGlite, fn: (tx: Executor) => Promise<T>) =>
  comoPerfil(pg, { sub: null, aal: 'aal1', papel: 'app_publico' }, fn);
export const comoRotina = <T>(pg: PGlite, fn: (tx: Executor) => Promise<T>) =>
  comoPerfil(pg, { sub: null, aal: 'aal1', papel: 'app_rotina' }, fn);
