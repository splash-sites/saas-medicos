import type { Metadata } from 'next';
import { FormularioPedidoSenha } from '@/componentes/auth/recuperar';

export const metadata: Metadata = { title: 'Recuperar senha' };

export default function PaginaRecuperarSenha() {
  return <FormularioPedidoSenha />;
}
