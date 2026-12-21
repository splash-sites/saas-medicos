import type { Metadata } from 'next';
import { FormularioNovaSenha } from '@/componentes/auth/recuperar';

export const metadata: Metadata = { title: 'Nova senha', referrer: 'no-referrer' };

export default async function PaginaNovaSenha({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { code } = await searchParams;
  return <FormularioNovaSenha codigo={typeof code === 'string' && code.length > 0 && code.length <= 512 ? code : null} />;
}
