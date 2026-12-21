import { NextResponse, type NextRequest } from 'next/server';
import { montarCabecalhos, tipoDaRota } from './server/seguranca/cabecalhos';

/**
 * Proxy do Next 16 (antes "middleware"). Só põe cabeçalhos de segurança (CSP com nonce por requisição). NÃO autoriza nada:
 * toda página, Server Action e rota confere login, MFA e papel por conta própria, e o RLS confere de novo.
 */
export function proxy(request: NextRequest): NextResponse {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...bytes));
  const cabecalhos = montarCabecalhos({
    nonce,
    tipo: tipoDaRota(request.nextUrl.pathname),
    producao: process.env.NODE_ENV === 'production',
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });

  // O Next lê o nonce na CSP da REQUISIÇÃO para aplicá-lo aos próprios scripts.
  const requisicao = new Headers(request.headers);
  requisicao.set('x-nonce', nonce);
  requisicao.set('content-security-policy', cabecalhos['Content-Security-Policy'] ?? '');

  const resposta = NextResponse.next({ request: { headers: requisicao } });
  for (const [nome, valor] of Object.entries(cabecalhos)) resposta.headers.set(nome, valor);
  return resposta;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
