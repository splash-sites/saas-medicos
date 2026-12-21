import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config, middleware } from '@/middleware';

afterEach(() => vi.unstubAllEnvs());

function chamar(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return middleware(new NextRequest(url, init));
}

describe('middleware de cabeçalhos', () => {
  it('põe os cabeçalhos de segurança na resposta da equipe', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-ficticio.supabase.co');
    const r = chamar('https://app.exemplo.invalid/equipe');
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(r.headers.get('content-security-policy')).toContain('https://projeto-ficticio.supabase.co');
    expect(r.headers.get('strict-transport-security')).toContain('max-age=63072000');
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  });

  it('portal: no-referrer, no-store e noindex', () => {
    const r = chamar('https://app.exemplo.invalid/p/painel');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  it('o nonce muda a cada requisição e a CSP carrega o mesmo nonce', () => {
    const a = chamar('https://app.exemplo.invalid/');
    const b = chamar('https://app.exemplo.invalid/');
    const nonce = (r: ReturnType<typeof chamar>) => /'nonce-([^']+)'/.exec(r.headers.get('content-security-policy') ?? '')?.[1];
    expect(nonce(a)).toBeTruthy();
    expect(nonce(a)).not.toBe(nonce(b));
    expect(nonce(a)!.length).toBeGreaterThanOrEqual(22); // 128 bits em base64
  });

  it('repassa o nonce à aplicação pelos cabeçalhos da requisição', () => {
    const r = chamar('https://app.exemplo.invalid/');
    // O Next lista os cabeçalhos de requisição alterados em x-middleware-override-headers.
    expect(r.headers.get('x-middleware-override-headers')).toMatch(/x-nonce/);
    expect(r.headers.get('x-middleware-request-x-nonce')).toBeTruthy();
    expect(r.headers.get('x-middleware-request-content-security-policy')).toContain(r.headers.get('x-middleware-request-x-nonce')!);
  });

  it('um x-nonce enviado pelo cliente é sobrescrito', () => {
    const r = chamar('https://app.exemplo.invalid/', { headers: { 'x-nonce': 'forjado' } });
    expect(r.headers.get('x-middleware-request-x-nonce')).not.toBe('forjado');
  });

  it('não autoriza nem redireciona: sempre segue a requisição (NextResponse.next)', () => {
    for (const url of ['/', '/p', '/api/portal/entrar', '/equipe/auditoria']) {
      const r = chamar(`https://app.exemplo.invalid${url}`);
      expect(r.status).toBe(200);
      expect(r.headers.get('x-middleware-next')).toBe('1');
      expect(r.headers.get('location')).toBeNull();
    }
  });

  it('o matcher exclui arquivos estáticos e prefetch', () => {
    const [m] = config.matcher;
    expect(m!.source).toContain('_next/static');
    expect(m!.source).toContain('_next/image');
    expect(m!.missing!.some((x) => x.key === 'next-router-prefetch')).toBe(true);
  });
});
