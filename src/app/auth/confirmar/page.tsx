import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ConfirmarLink } from '@/componentes/auth/confirmar-link';
import { linkAuthEntrada } from '@/lib/validacao/link-auth';

export const metadata: Metadata = { title: 'Continuar', referrer: 'no-referrer' };

/**
 * Link do e-mail (convite e recuperação de senha). O GET NÃO consome o token: só mostra o botão "Continuar".
 * A verificação acontece no POST (/auth/confirmar/verificar), para robôs de e-mail não queimarem o link (R4-2).
 */
export default async function PaginaConfirmar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const parametros = linkAuthEntrada.safeParse(await searchParams);
  if (!parametros.success) redirect('/link-vencido');
  return <ConfirmarLink tokenHash={parametros.data.token_hash} tipo={parametros.data.type} />;
}
