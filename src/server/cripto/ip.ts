import { createHmac } from 'node:crypto';

/** HMAC-SHA-256 do IP. O limite de requisições guarda só isto, nunca o IP puro (escopo 4.2). */
export function hashIp(ip: string, chave: string): string {
  return createHmac('sha256', chave).update(ip, 'utf8').digest('hex');
}

/** IP do cliente atrás da Vercel. Sem cabeçalho, todos caem num balde só (mais restritivo, nunca mais frouxo). */
export function ipDaRequisicao(cabecalhos: { get(nome: string): string | null }): string {
  const real = cabecalhos.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  const encaminhado = cabecalhos.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (encaminhado || 'desconhecido').slice(0, 64);
}
