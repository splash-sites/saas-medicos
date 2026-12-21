import type { Metadata } from 'next';
import { FormularioEntrar } from '@/componentes/auth/entrar';

export const metadata: Metadata = { title: 'Entrar' };

export default async function PaginaEntrar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sessao } = await searchParams;
  return <FormularioEntrar sessaoEncerrada={sessao === 'encerrada'} />;
}
