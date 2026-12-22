import type { Metadata } from 'next';
import { FormularioNovaSenha } from '@/componentes/auth/recuperar';

export const metadata: Metadata = { title: 'Nova senha', referrer: 'no-referrer' };

/** O link do e-mail passa antes por /auth/confirmar (servidor), que grava a sessão de recuperação. */
export default function PaginaNovaSenha() {
  return <FormularioNovaSenha />;
}
