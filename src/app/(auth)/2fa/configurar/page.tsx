import type { Metadata } from 'next';
import { FluxoMfaConfigurar } from '@/componentes/auth/mfa';
import { exigirLogin } from '@/server/leituras/pagina';

export const metadata: Metadata = { title: 'Ativar o código de segurança' };

export default async function PaginaConfigurarMfa() {
  await exigirLogin();
  return <FluxoMfaConfigurar />;
}
