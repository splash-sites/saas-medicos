import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const consultar = vi.fn();
vi.mock('@/server/admin/convite-publico', () => ({ consultarConvitePublico: consultar }));
const limpar = vi.fn();
vi.mock('@/server/admin/limpeza-convites', () => ({ limparContasDeConvites: limpar, RETENCAO_PADRAO_DIAS: 30 }));
const verifyOtp = vi.fn();
vi.mock('@/server/auth/cliente-ssr', () => ({ criarClienteSsr: async () => ({ auth: { verifyOtp } }) }));

afterEach(() => {
  consultar.mockReset();
  verifyOtp.mockReset();
  limpar.mockReset();
  vi.restoreAllMocks();
});

const post = (corpo: unknown, bruto = false) =>
  new NextRequest('https://app.exemplo.test/api/convite/consultar', { method: 'POST', body: bruto ? (corpo as string) : JSON.stringify(corpo), headers: { 'x-real-ip': '198.51.100.5' } });

describe('POST /api/convite/consultar', () => {
  it('convite válido: devolve só consultório, papéis e e-mail mascarado, sem cache', async () => {
    const { POST } = await import('@/app/api/convite/consultar/route');
    consultar.mockResolvedValue({ tipo: 'ok', consultorio: 'Consultório Exemplo', papeis: ['medico'], email: 'ma***@example.com' });
    const r = await POST(post({ token: 'T'.repeat(43) }));
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(await r.json()).toEqual({ convite: { consultorio: 'Consultório Exemplo', papeis: ['medico'], email: 'ma***@example.com' } });
    expect(consultar).toHaveBeenCalledWith({ token: 'T'.repeat(43), ip: '198.51.100.5' });
  });

  it('não encontrado: 200 com { convite: null }, a mesma resposta para qualquer motivo', async () => {
    const { POST } = await import('@/app/api/convite/consultar/route');
    consultar.mockResolvedValue({ tipo: 'nao-encontrado' });
    const r = await POST(post({ token: 'T'.repeat(43) }));
    expect([r.status, await r.json()]).toEqual([200, { convite: null }]);
  });

  it('limite 429; entrada inválida e corpo que não é JSON 400; falha interna 500 sem detalhe e sem dado no log', async () => {
    const { POST } = await import('@/app/api/convite/consultar/route');
    consultar.mockResolvedValue({ tipo: 'limite' });
    expect((await POST(post({ token: 'T'.repeat(43) }))).status).toBe(429);
    consultar.mockResolvedValue({ tipo: 'entrada-invalida' });
    expect((await POST(post({ token: 'x' }))).status).toBe(400);
    expect((await POST(post('nao e json', true))).status).toBe(400);
    expect(await (await POST(post(null))).json()).toEqual({ erro: 'ENTRADA_INVALIDA' });
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    consultar.mockRejectedValue(Object.assign(new Error('senha=segredo host=db'), { code: 'XX000' }));
    const r = await POST(post({ token: 'T'.repeat(43) }));
    expect([r.status, await r.json()]).toEqual([500, { erro: 'ERRO_INTERNO' }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain('segredo');
    consultar.mockRejectedValue('texto solto');
    expect((await POST(post({ token: 'T'.repeat(43) }))).status).toBe(500);
  });
});

describe('POST /auth/confirmar/verificar (R4-2: a verificação só roda no clique)', () => {
  const enviar = (corpo: unknown, origem: string | null = 'https://app.exemplo.test', bruto = false) =>
    new NextRequest('https://app.exemplo.test/auth/confirmar/verificar', {
      method: 'POST',
      body: bruto ? (corpo as string) : JSON.stringify(corpo),
      headers: origem === null ? {} : { origin: origem },
    });
  const ok = { token_hash: 'abcDEF123_-xyz', type: 'invite' };

  it('convite: verifyOtp com token_hash e type; destino FIXO /convite', async () => {
    const { POST } = await import('@/app/auth/confirmar/verificar/route');
    verifyOtp.mockResolvedValue({ error: null });
    const r = await POST(enviar(ok));
    expect(await r.json()).toEqual({ destino: '/convite' });
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'invite', token_hash: 'abcDEF123_-xyz' });
  });

  it('recuperação: /nova-senha, e também /nova-senha quando o link falha (a tela mostra link inválido)', async () => {
    const { POST } = await import('@/app/auth/confirmar/verificar/route');
    verifyOtp.mockResolvedValue({ error: null });
    expect(await (await POST(enviar({ ...ok, type: 'recovery' }))).json()).toEqual({ destino: '/nova-senha' });
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired' } });
    expect(await (await POST(enviar({ ...ok, type: 'recovery' }))).json()).toEqual({ destino: '/nova-senha' });
  });

  it('convite vencido ou usado (R4-3) e exceção: vai para /link-vencido, não para /entrar', async () => {
    const { POST } = await import('@/app/auth/confirmar/verificar/route');
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired' } });
    expect(await (await POST(enviar(ok))).json()).toEqual({ destino: '/link-vencido' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    verifyOtp.mockRejectedValue(new Error('rede'));
    expect(await (await POST(enviar(ok))).json()).toEqual({ destino: '/link-vencido' });
  });

  it('origem de outro site (403), corpo que não é JSON e campos fora do formato (400) nem chegam ao Supabase', async () => {
    const { POST } = await import('@/app/auth/confirmar/verificar/route');
    expect((await POST(enviar(ok, 'https://evil.example'))).status).toBe(403);
    expect((await POST(enviar('nao e json', 'https://app.exemplo.test', true))).status).toBe(400);
    for (const ruim of [{}, { ...ok, type: 'magiclink' }, { ...ok, token_hash: 'curto' }, { ...ok, token_hash: '../../x../' }, { ...ok, token_hash: 'a'.repeat(600) }, { ...ok, next: 'https://evil.example' }, null]) {
      expect((await POST(enviar(ruim))).status, JSON.stringify(ruim)).toBe(400);
    }
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it('sem cabeçalho Origin (chamada de servidor, não de navegador) segue para a validação normal', async () => {
    const { POST } = await import('@/app/auth/confirmar/verificar/route');
    verifyOtp.mockResolvedValue({ error: null });
    expect((await POST(enviar(ok, null))).status).toBe(200);
  });
});

describe('GET /api/rotinas/limpar-convites', () => {
  const chamar = (auth: string | null) => new NextRequest('https://app.exemplo.test/api/rotinas/limpar-convites', { headers: auth ? { authorization: auth } : {} });

  it('sem CRON_SECRET configurado, sem cabeçalho ou com segredo errado: 401 igual, e a limpeza nem roda', async () => {
    const { GET } = await import('@/app/api/rotinas/limpar-convites/route');
    expect((await GET(chamar('Bearer qualquer'))).status).toBe(401); // sem CRON_SECRET no ambiente
    process.env['CRON_SECRET'] = 'segredo-de-teste-123';
    expect((await GET(chamar(null))).status).toBe(401);
    expect((await GET(chamar('Bearer errado'))).status).toBe(401);
    expect((await GET(chamar('segredo-de-teste-123'))).status).toBe(401);
    expect((await GET(chamar('Bearer segredo-de-teste-124'))).status).toBe(401);
    expect(limpar).not.toHaveBeenCalled();
    delete process.env['CRON_SECRET'];
  });

  it('com o segredo certo roda com o prazo padrão (30) ou o configurado, e devolve só contagens', async () => {
    const { GET } = await import('@/app/api/rotinas/limpar-convites/route');
    process.env['CRON_SECRET'] = 'segredo-de-teste-123';
    limpar.mockResolvedValue({ candidatas: 2, apagadas: 2, falhas: 0 });
    const r = await GET(chamar('Bearer segredo-de-teste-123'));
    expect([r.status, await r.json()]).toEqual([200, { candidatas: 2, apagadas: 2, falhas: 0 }]);
    expect(limpar).toHaveBeenLastCalledWith(30);
    process.env['CONVITE_RETENCAO_DIAS'] = '90';
    await GET(chamar('Bearer segredo-de-teste-123'));
    expect(limpar).toHaveBeenLastCalledWith(90);
    delete process.env['CONVITE_RETENCAO_DIAS'];
    delete process.env['CRON_SECRET'];
  });

  it('?modo=listar: só a contagem, sem apagar, e também exige o segredo', async () => {
    const { GET } = await import('@/app/api/rotinas/limpar-convites/route');
    const lista = (auth: string | null) => new NextRequest('https://app.exemplo.test/api/rotinas/limpar-convites?modo=listar', { headers: auth ? { authorization: auth } : {} });
    process.env['CRON_SECRET'] = 'segredo-de-teste-123';
    expect((await GET(lista(null))).status).toBe(401);
    expect(limpar).not.toHaveBeenCalled();
    limpar.mockResolvedValue({ modo: 'listar', candidatas: 3 });
    const r = await GET(lista('Bearer segredo-de-teste-123'));
    expect([r.status, await r.json()]).toEqual([200, { modo: 'listar', candidatas: 3 }]);
    expect(limpar).toHaveBeenCalledWith(30, undefined, undefined, true);
    delete process.env['CRON_SECRET'];
  });

  it('falha interna: 500 sem detalhe', async () => {
    const { GET } = await import('@/app/api/rotinas/limpar-convites/route');
    process.env['CRON_SECRET'] = 'segredo-de-teste-123';
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    limpar.mockRejectedValue(Object.assign(new Error('senha=x'), { code: 'XX000' }));
    const r = await GET(chamar('Bearer segredo-de-teste-123'));
    expect([r.status, await r.json()]).toEqual([500, { erro: 'ERRO_INTERNO' }]);
    limpar.mockRejectedValue('texto');
    expect((await GET(chamar('Bearer segredo-de-teste-123'))).status).toBe(500);
    delete process.env['CRON_SECRET'];
  });

  it('prazo fora da faixa no ambiente deixa o app sem ambiente válido: 401 (falha fechada)', async () => {
    const { GET } = await import('@/app/api/rotinas/limpar-convites/route');
    process.env['CRON_SECRET'] = 'segredo-de-teste-123';
    process.env['CONVITE_RETENCAO_DIAS'] = '0';
    expect((await GET(chamar('Bearer segredo-de-teste-123'))).status).toBe(401);
    delete process.env['CONVITE_RETENCAO_DIAS'];
    delete process.env['CRON_SECRET'];
  });
});
