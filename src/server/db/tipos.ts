/** Contrato mínimo de acesso ao banco. Produção usa o driver "postgres"; os testes usam PGlite. */
export interface Executor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Banco {
  transaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T>;
}

/** Identidade já VERIFICADA (token validado), nunca lida crua do cookie. */
export interface Identidade {
  sub: string;
  aal: string;
  email?: string;
}
