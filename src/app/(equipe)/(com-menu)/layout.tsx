import type { ReactNode } from 'react';
import { CascaPainel } from '@/componentes/casca-painel';
import { carregarConta } from '@/server/leituras/pagina';

export default async function LayoutComMenu({ children }: { children: ReactNode }) {
  const conta = await carregarConta();
  return <CascaPainel conta={conta}>{children}</CascaPainel>;
}
