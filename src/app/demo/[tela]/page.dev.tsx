import { notFound } from 'next/navigation';
import { Demonstracao } from '@/componentes/demo/demonstracao';
import { TELAS_DEMO, type TelaDemo } from '@/componentes/demo/telas';

/** Uma tela da demonstração. Estado pelo endereço: ?estado=vazio. Bloqueada em produção (e nem compilada no build). */
export default async function TelaDemonstracao({ params, searchParams }: { params: Promise<{ tela: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { tela } = await params;
  const { estado } = await searchParams;
  if (!(TELAS_DEMO as readonly string[]).includes(tela)) notFound();
  return <Demonstracao tela={tela as TelaDemo} estado={typeof estado === 'string' ? estado : ''} />;
}
