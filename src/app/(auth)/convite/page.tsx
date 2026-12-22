import type { Metadata } from 'next';
import { PaginaConviteCliente } from '@/componentes/auth/convite-pagina';

// O token fica depois do "#": nunca chega ao servidor em GET. Sem referrer e fora dos buscadores.
export const metadata: Metadata = { title: 'Convite', referrer: 'no-referrer' };

export default function PaginaConvite() {
  return <PaginaConviteCliente />;
}
