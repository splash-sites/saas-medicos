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
 * Conexão da aplicação com o pooler do Supabase (modo transação). `prepare: false` é exigido pelo modo
 * transação. Até 4 conexões por instância: na Vercel uma instância atende várias requisições ao mesmo
 * tempo e cada transação prende uma conexão (I-5). `idle_timeout` fecha as ociosas. (`attachDatabasePool`,
 * da Vercel, exige postgres.js 4: fica para depois da revisão do Rafael.) Com `DATABASE_SSL_CA` o certificado é conferido; sem ela, só cifra (M-2).
 */
export function obterBanco(): Banco {
  if (!banco) {
    const env = lerAmbiente();
    const sql = postgres(env.DATABASE_URL, {
      prepare: false,
      max: 4,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: env.DATABASE_SSL_CA ? { ca: env.DATABASE_SSL_CA, rejectUnauthorized: true } : 'require',
    });
    banco = bancoDePostgres(sql);
  }
  return banco;
}
