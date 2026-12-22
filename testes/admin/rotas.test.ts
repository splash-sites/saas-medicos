import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RedirecionamentoFalso } from '../auxiliares/navegacao-falsa';

const consultar = vi.fn();
vi.mock('@/server/admin/convite-publico', () => ({ consultarConvitePublico: consultar }));
const verifyOtp = vi.fn();
vi.mock('@/server/auth/cliente-ssr', () => ({ criarClienteSsr: async () => ({ auth: { verifyOtp } }) }));

afterEach(() => {
  consultar.mockReset();
  verifyOtp.mockReset();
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

describe('GET /auth/confirmar', () => {
  const ir = async (url: string) => {
    const { GET } = await import('@/app/auth/confirmar/route');
    try {
      await GET(new NextRequest(url));
    } catch (e) {
      if (e instanceof RedirecionamentoFalso) return e.destino;
      throw e;
    }
    throw new Error('sem redirecionamento');
  };
  const base = 'https://app.exemplo.test/auth/confirmar';

  it('convite: verifyOtp com token_hash e type, e destino FIXO /convite', async () => {
    verifyOtp.mockResolvedValue({ error: null });
    expect(await ir(`${base}?token_hash=abcDEF123_-xyz&type=invite&next=https://evil.example`)).toBe('/convite');
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'invite', token_hash: 'abcDEF123_-xyz' });
  });

  it('recuperação: destino /nova-senha', async () => {
    verifyOtp.mockResolvedValue({ error: null });
    expect(await ir(`${base}?token_hash=abcDEF123_-xyz&type=recovery`)).toBe('/nova-senha');
  });

  it('link vencido ou usado (erro do Supabase) e exceção: convite vai a /entrar, recuperação a /nova-senha (que mostra link inválido)', async () => {
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired' } });
    expect(await ir(`${base}?token_hash=abcDEF123_-xyz&type=invite`)).toBe('/entrar');
    expect(await ir(`${base}?token_hash=abcDEF123_-xyz&type=recovery`)).toBe('/nova-senha');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    verifyOtp.mockRejectedValue(new Error('rede'));
    expect(await ir(`${base}?token_hash=abcDEF123_-xyz&type=invite`)).toBe('/entrar');
  });

  it('parâmetros fora do formato nem chegam ao Supabase', async () => {
    for (const q of ['', '?type=invite', '?token_hash=abc&type=invite', '?token_hash=abcDEF123_-xyz&type=magiclink', '?token_hash=../../x../&type=invite', `?token_hash=${'a'.repeat(600)}&type=invite`]) {
      expect(await ir(base + q)).toBe('/entrar');
    }
    expect(verifyOtp).not.toHaveBeenCalled();
  });
});
