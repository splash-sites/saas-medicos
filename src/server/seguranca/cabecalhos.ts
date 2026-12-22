/** Cabeçalhos de segurança da seção 4.1 do escopo. Funções puras: o middleware só as aplica. */
export type TipoRota = 'equipe' | 'token' | 'api' | 'portal' | 'publico';

export function tipoDaRota(caminho: string): TipoRota {
  if (caminho === '/p' || caminho.startsWith('/p/') || caminho.startsWith('/api/portal')) return 'portal';
  if (caminho.startsWith('/api/publico')) return 'publico';
  if (caminho.startsWith('/api/')) return 'api';
  // Páginas com segredo na URL (convite) ou no retorno do e-mail (nova senha): nada de Referer para outro site.
  if (caminho === '/convite' || caminho.startsWith('/convite/') || caminho === '/nova-senha' || caminho.startsWith('/auth/')) return 'token';
  return 'equipe';
}

export interface OpcoesCabecalhos {
  nonce: string;
  tipo: TipoRota;
  producao: boolean;
  /** NEXT_PUBLIC_SUPABASE_URL: só a origem entra no connect-src. */
  supabaseUrl?: string | undefined;
}

function origem(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function montarCsp({ nonce, producao, supabaseUrl }: Pick<OpcoesCabecalhos, 'nonce' | 'producao' | 'supabaseUrl'>): string {
  const supabase = origem(supabaseUrl);
  const diretivas = [
    `default-src 'self'`,
    // strict-dynamic: só roda script com nonce (e os que ele carregar). Em desenvolvimento o React exige eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${producao ? '' : " 'unsafe-eval'"}`,
    // Produção: estilos só com nonce ou de arquivo próprio. Atributo style="" inline é bloqueado de propósito.
    producao ? `style-src 'self' 'nonce-${nonce}'` : `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self'`,
    `connect-src 'self'${supabase ? ` ${supabase}` : ''}`,
    `frame-ancestors 'none'`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
  ];
  if (producao) diretivas.push('upgrade-insecure-requests');
  return diretivas.join('; ');
}

export function montarCabecalhos(opcoes: OpcoesCabecalhos): Record<string, string> {
  const { tipo, producao } = opcoes;
  const cabecalhos: Record<string, string> = {
    'Content-Security-Policy': montarCsp(opcoes),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': tipo === 'portal' || tipo === 'token' ? 'no-referrer' : 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), accelerometer=(), gyroscope=(), magnetometer=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
  if (producao) cabecalhos['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  // Páginas e APIs com dado nunca ficam em cache. A rota pública do v2 define o próprio cache (s-maxage).
  if (tipo !== 'publico') cabecalhos['Cache-Control'] = 'private, no-store';
  // Sistema interno e portal não devem aparecer em buscadores.
  if (tipo !== 'publico') cabecalhos['X-Robots-Tag'] = 'noindex, nofollow';
  return cabecalhos;
}
