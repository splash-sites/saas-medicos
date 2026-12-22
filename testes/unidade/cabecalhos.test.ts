import { describe, expect, it } from 'vitest';
import { montarCabecalhos, montarCsp, tipoDaRota, type TipoRota } from '@/server/seguranca/cabecalhos';

const NONCE = 'bm9uY2UtZGUtdGVzdGU=';
const base = { nonce: NONCE, supabaseUrl: 'https://projeto-ficticio.supabase.co/auth/v1' };

describe('tipo da rota', () => {
  it.each([
    ['/', 'equipe'],
    ['/equipe', 'equipe'],
    ['/p', 'portal'],
    ['/p/painel', 'portal'],
    ['/pacientes', 'equipe'], // começa com /p mas não é o portal
    ['/api/portal/entrar', 'portal'],
    ['/api/publico/v1/consultorios/x/horarios', 'publico'],
    ['/api/rotinas/limpeza', 'api'],
    ['/convite/abc123', 'token'],
    ['/nova-senha', 'token'],
    ['/convites-antigos', 'equipe'], // começa com /convite mas não é a página do convite
  ] as const)('%s -> %s', (caminho, tipo) => {
    expect(tipoDaRota(caminho)).toBe(tipo);
  });
});

describe('Content-Security-Policy', () => {
  const csp = montarCsp({ ...base, producao: true });
  it('tem nonce por requisição e strict-dynamic, sem unsafe-inline nem unsafe-eval em produção', () => {
    expect(csp).toContain(`script-src 'self' 'nonce-${NONCE}' 'strict-dynamic'`);
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).toContain('upgrade-insecure-requests');
  });
  it('tem as diretivas obrigatórias da seção 4.1', () => {
    for (const d of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", 'img-src \'self\' data: blob:']) {
      expect(csp).toContain(d);
    }
  });
  it('connect-src: o próprio site + só a ORIGEM do Supabase', () => {
    expect(csp).toContain("connect-src 'self' https://projeto-ficticio.supabase.co;");
    expect(csp).not.toContain('/auth/v1');
  });
  it('sem URL do Supabase (ou URL inválida), connect-src fica só com self', () => {
    expect(montarCsp({ nonce: NONCE, producao: true })).toContain("connect-src 'self';");
    expect(montarCsp({ nonce: NONCE, producao: true, supabaseUrl: 'isto não é url' })).toContain("connect-src 'self';");
  });
  it('em desenvolvimento libera o que o React exige e não força https', () => {
    const dev = montarCsp({ ...base, producao: false });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("style-src 'self' 'unsafe-inline'");
    expect(dev).not.toContain('upgrade-insecure-requests');
  });
});

describe('cabeçalhos por tipo de rota', () => {
  const tipos: TipoRota[] = ['equipe', 'api', 'portal', 'publico'];

  it.each(tipos)('%s: cabeçalhos comuns presentes', (tipo) => {
    const h = montarCabecalhos({ ...base, tipo, producao: true });
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(h['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains; preload');
    expect(h['Permissions-Policy']).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/);
    expect(h['Content-Security-Policy']).toContain(NONCE);
  });

  it('HSTS só em produção', () => {
    expect(montarCabecalhos({ ...base, tipo: 'equipe', producao: false })['Strict-Transport-Security']).toBeUndefined();
  });

  it.each(['equipe', 'api', 'portal'] as const)('%s: páginas e APIs com dado não ficam em cache e não são indexadas', (tipo) => {
    const h = montarCabecalhos({ ...base, tipo, producao: true });
    expect(h['Cache-Control']).toBe('private, no-store');
    expect(h['X-Robots-Tag']).toBe('noindex, nofollow');
  });

  it('portal: Referrer-Policy no-referrer; demais: strict-origin-when-cross-origin', () => {
    expect(montarCabecalhos({ ...base, tipo: 'portal', producao: true })['Referrer-Policy']).toBe('no-referrer');
    // F-7: páginas com token (convite e nova senha) também saem sem Referer, por cabeçalho (não só pela meta).
    expect(montarCabecalhos({ ...base, tipo: 'token', producao: true })['Referrer-Policy']).toBe('no-referrer');
    expect(montarCabecalhos({ ...base, tipo: 'token', producao: true })['Cache-Control']).toBe('private, no-store');
    for (const tipo of ['equipe', 'api', 'publico'] as const) {
      expect(montarCabecalhos({ ...base, tipo, producao: true })['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    }
  });

  it('rota pública (v2) não impõe Cache-Control: ela define o próprio s-maxage', () => {
    const h = montarCabecalhos({ ...base, tipo: 'publico', producao: true });
    expect(h['Cache-Control']).toBeUndefined();
    expect(h['X-Robots-Tag']).toBeUndefined();
  });
});
