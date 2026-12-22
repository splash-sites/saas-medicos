import type { Banco, Executor } from './tipos';

/**
 * Roda `fn` numa transação com o papel `service_role`. Só para código em `src/server/admin/` (server-only),
 * que chama FUNÇÕES do banco liberadas ao serviço (nunca um `select` livre nas tabelas).
 * O papel de conexão precisa poder assumir `service_role` (a conferir na fumaça do Supabase).
 */
export async function comoServico<T>(banco: Banco, fn: (tx: Executor) => Promise<T>): Promise<T> {
  return banco.transaction(async (tx) => {
    await tx.query('set local role service_role');
    return fn(tx);
  });
}
