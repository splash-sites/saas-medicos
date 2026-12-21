import type postgres from 'postgres';
import type { Banco, Executor } from './tipos';

/** Liga o driver "postgres" ao contrato `Banco`. Cada transação usa uma conexão do pooler. */
export function bancoDePostgres(sql: postgres.Sql): Banco {
  return {
    async transaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
      const resultado = await sql.begin(async (tx) =>
        fn({
          async query<R>(texto: string, params: unknown[] = []) {
            const linhas = await tx.unsafe(texto, params as postgres.ParameterOrJSON<never>[]);
            return { rows: linhas as unknown as R[] };
          },
        }),
      );
      return resultado as T;
    },
  };
}
