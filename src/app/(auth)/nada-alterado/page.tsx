import type { Metadata } from 'next';
import { CascaAuth } from '@/componentes/ui';
import { AUTH } from '@/lib/textos';

export const metadata: Metadata = { title: 'Nada foi alterado', referrer: 'no-referrer' };

/** Destino de "Não esperava este convite" / "Não fui eu que pedi": o link NÃO é consumido e nada é gravado nem registrado. */
export default async function PaginaNadaAlterado({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { tipo } = await searchParams;
  const t = AUTH.nadaAlterado;
  return (
    <CascaAuth legal>
      <section className="cartao" aria-labelledby="t-nada">
        <h1 id="t-nada">{t.titulo}</h1>
        <p className="lead">{tipo === 'recovery' ? t.textoSenha : t.textoConvite}</p>
      </section>
    </CascaAuth>
  );
}
