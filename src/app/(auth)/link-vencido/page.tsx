import type { Metadata } from 'next';
import { CascaAuth } from '@/componentes/ui';
import { AUTH } from '@/lib/textos';

export const metadata: Metadata = { title: 'Link vencido', referrer: 'no-referrer' };

/** Link do convite vencido, usado ou fora do formato. Uma tela só, sem dizer o motivo (R4-3). */
export default function PaginaLinkVencido() {
  const t = AUTH.linkVencidoConvite;
  return (
    <CascaAuth legal>
      <section className="cartao" aria-labelledby="t-venc">
        <h1 id="t-venc">{t.titulo}</h1>
        <p className="lead">{t.texto}</p>
        <a className="botao secundario cheio" href="/entrar">
          {t.entrar}
        </a>
      </section>
    </CascaAuth>
  );
}
