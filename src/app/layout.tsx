import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AUTH, NOME_PRODUTO } from '@/lib/textos';
import './estilos.css';

// Dinâmico para o Next aplicar o nonce da CSP (proxy) aos próprios scripts.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: NOME_PRODUTO, template: `%s | ${NOME_PRODUTO}` },
  robots: { index: false, follow: false },
};

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <a className="pular-conteudo" href="#principal">
          {AUTH.pular}
        </a>
        {children}
      </body>
    </html>
  );
}
