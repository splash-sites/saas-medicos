import type { Banco, Executor, Identidade } from './tipos';

/**
 * Roda `fn` dentro de UMA transação como o usuário logado: define as claims do token e troca para
 * o papel "authenticated". É o mesmo mecanismo da API do Supabase, então `auth.uid()` e as políticas
 * de RLS funcionam igual em produção e nos testes. `set local` vale só até o fim da transação.
 */
export async function comoUsuario<T>(
  banco: Banco,
  identidade: Identidade,
  fn: (tx: Executor) => Promise<T>,
): Promise<T> {
  const claims = JSON.stringify({
    sub: identidade.sub,
    aal: identidade.aal,
    role: 'authenticated',
    ...(identidade.email ? { email: identidade.email } : {}),
  });
  return banco.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
    await tx.query('set local role authenticated');
    return fn(tx);
  });
}
