import 'server-only';
import postgres from 'postgres';
import { lerAmbiente } from '../env';
import { bancoDePostgres } from './postgres';
import type { Banco } from './tipos';

let banco: Banco | null = null;

/** Troca o banco (usado pelos testes, que passam um PGlite). */
export function definirBanco(novo: Banco | null): void {
  banco = novo;
}

/**
 * Conexão da aplicação com o pooler do Supabase (modo transação). `prepare: false` é exigido
 * pelo modo transação. Uma conexão por instância serverless; o pooler divide o resto.
 */
export function obterBanco(): Banco {
  if (!banco) {
    const sql = postgres(lerAmbiente().DATABASE_URL, {
      prepare: false,
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: 'require',
    });
    banco = bancoDePostgres(sql);
  }
  return banco;
}
