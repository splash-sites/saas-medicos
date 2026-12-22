import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { criarClienteSsr } from '@/server/auth/cliente-ssr';
import { registrarFalha } from '@/server/log';

/**
 * GET /auth/confirmar?token_hash=...&type=invite|recovery
 * Link do e-mail (convite e recuperação de senha), tratado NO SERVIDOR: confirma com `verifyOtp` e grava a
 * sessão em cookie. Funciona em outro aparelho (não depende de PKCE do navegador que pediu). O destino é
 * fixo por tipo: nenhum parâmetro decide para onde a pessoa vai (sem redirecionamento aberto). Se o link
 * traz um `#` (token do convite), o navegador o mantém no redirecionamento.
 */
const DESTINO = { invite: '/convite', recovery: '/nova-senha' } as const;
const FALHA = { invite: '/entrar', recovery: '/nova-senha' } as const;

const consulta = z.object({
  token_hash: z.string().min(8).max(512).regex(/^[A-Za-z0-9_-]+$/),
  type: z.enum(['invite', 'recovery']),
});

export async function GET(requisicao: NextRequest): Promise<never> {
  const parametros = consulta.safeParse(Object.fromEntries(requisicao.nextUrl.searchParams));
  if (!parametros.success) redirect('/entrar');
  const { token_hash, type } = parametros.data;

  let confirmou = false;
  try {
    const supabase = await criarClienteSsr();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    confirmou = !error;
  } catch {
    registrarFalha('confirmarLink', 'excecao');
  }
  // redirect() lança de propósito: fica fora do try.
  redirect(confirmou ? DESTINO[type] : FALHA[type]);
}
