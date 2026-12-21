import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FluxoMfaConfigurar } from '@/componentes/auth/mfa';
import { exigirLogin } from '@/server/leituras/pagina';

export const metadata: Metadata = { title: 'Ativar o código de segurança' };

export default async function PaginaConfigurarMfa() {
  const usuario = await exigirLogin();
  if (usuario.aal === 'aal2') redirect('/');
  return <FluxoMfaConfigurar />;
}
