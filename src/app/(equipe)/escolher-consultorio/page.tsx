import type { Metadata } from 'next';
import { EscolherConsultorio } from '@/componentes/consultorio';
import { carregarContexto } from '@/server/leituras/pagina';

export const metadata: Metadata = { title: 'Escolher consultório' };

export default async function PaginaEscolherConsultorio() {
  const { consultorios } = await carregarContexto();
  return <EscolherConsultorio consultorios={consultorios.map((c) => ({ id: c.id, nome: c.nome, papeis: c.papeis }))} />;
}
