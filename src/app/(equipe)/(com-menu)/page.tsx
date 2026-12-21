import type { Metadata } from 'next';
import { PainelInicio } from '@/componentes/painel-inicio';
import { carregarConta } from '@/server/leituras/pagina';

export const metadata: Metadata = { title: 'Início' };

export default async function PaginaInicio() {
  const conta = await carregarConta();
  return <PainelInicio conta={conta} />;
}
