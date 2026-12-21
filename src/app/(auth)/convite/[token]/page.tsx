import type { Metadata } from 'next';
import { FluxoConvite } from '@/componentes/auth/convite';
import { tokenConvite } from '@/lib/validacao/comum';

// O endereço carrega o token: nada de referrer para outros sites, e a página não é indexada (layout raiz).
export const metadata: Metadata = { title: 'Convite', referrer: 'no-referrer' };

export default async function PaginaConvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valido = tokenConvite.safeParse(token).success;
  // Ainda não há consulta pública do convite (consultório, papel e e-mail antes do login): ver DECISOES.md.
  return <FluxoConvite token={valido ? token : ''} tokenValido={valido} />;
}
