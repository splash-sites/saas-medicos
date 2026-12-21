import type { ReactNode } from 'react';

// Dinâmico para o Next aplicar o nonce da CSP (middleware) aos próprios scripts.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'saas-medicos',
  robots: { index: false, follow: false },
};

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
