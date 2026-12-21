import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FormularioCodigo } from '@/componentes/auth/mfa';
import { exigirLogin } from '@/server/leituras/pagina';

export const metadata: Metadata = { title: 'Código de segurança' };

export default async function PaginaCodigo() {
  const usuario = await exigirLogin();
  if (usuario.aal === 'aal2') redirect('/');
  return <FormularioCodigo />;
}
