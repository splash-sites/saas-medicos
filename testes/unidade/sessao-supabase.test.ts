import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Testa a ligação com next/headers e @supabase/ssr usando dublês; o Supabase real fica para a fumaça no projeto dev.
const jar = {
  valores: new Map<string, string>(),
  definidos: [] as { nome: string; valor: string; opcoes: Record<string, unknown> }[],
  falharAoGravar: false,
  getAll() {
    return [...this.valores].map(([name, value]) => ({ name, value }));
  },
  get(nome: string) {
    const v = this.valores.get(nome);
    return v === undefined ? undefined : { name: nome, value: v };
  },
  set(nome: string, valor: string, opcoes: Record<string, unknown>) {
    if (this.falharAoGravar) throw new Error('somente leitura');
    this.definidos.push({ nome, valor, opcoes });
    this.valores.set(nome, valor);
  },
};

let resposta: { data: { claims: Record<string, unknown> } | null; error: unknown };
let opcoesCliente: { cookies: { getAll: () => unknown; setAll: (l: { name: string; value: string; options: Record<string, unknown> }[]) => void } } | undefined;

vi.mock('next/headers', () => ({ cookies: async () => jar }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _chave: string, opcoes: typeof opcoesCliente) => {
    opcoesCliente = opcoes;
    return { auth: { getClaims: async () => resposta } };
  },
}));

const ID = '3f2b8c1e-5d4a-4e9b-8c7d-1a2b3c4d5e6f';

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-ficticio.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'chave-de-teste');
  vi.stubEnv('DATABASE_URL', 'postgres://u:p@localhost:5432/d');
  vi.stubEnv('APP_URL', 'https://app.exemplo.invalid');
  jar.valores.clear();
  jar.definidos = [];
  jar.falharAoGravar = false;
  resposta = { data: { claims: { sub: ID, aal: 'aal2', email: 'pessoa@example.com' } }, error: null };
});
afterEach(() => vi.unstubAllEnvs());

async function fonte() {
  const { criarFonteSessaoSupabase } = await import('@/server/auth/sessao-supabase');
  return criarFonteSessaoSupabase();
}

describe('fonte de sessão do Supabase', () => {
  it('devolve o usuário verificado pelas claims', async () => {
    expect(await (await fonte()).usuario()).toEqual({ userId: ID, aal: 'aal2', email: 'pessoa@example.com' });
  });
  it('sem aal nas claims, assume aal1 (nunca aal2)', async () => {
    resposta = { data: { claims: { sub: ID } }, error: null };
    expect(await (await fonte()).usuario()).toEqual({ userId: ID, aal: 'aal1' });
  });
  it('erro de verificação ou resposta vazia: sem usuário', async () => {
    resposta = { data: null, error: new Error('token inválido') };
    expect(await (await fonte()).usuario()).toBeNull();
    resposta = { data: { claims: { sub: ID } }, error: new Error('x') };
    expect(await (await fonte()).usuario()).toBeNull();
  });
  it('sub que não é uuid: sem usuário', async () => {
    resposta = { data: { claims: { sub: 'admin', aal: 'aal2' } }, error: null };
    expect(await (await fonte()).usuario()).toBeNull();
  });
  it('repassa os cookies ao Supabase e tolera falha ao gravar (Server Component)', async () => {
    await (await fonte()).usuario();
    jar.valores.set('sb-token', 'x');
    expect(opcoesCliente!.cookies.getAll()).toEqual([{ name: 'sb-token', value: 'x' }]);
    opcoesCliente!.cookies.setAll([{ name: 'sb-token', value: 'y', options: {} }]);
    expect(jar.valores.get('sb-token')).toBe('y');
    jar.falharAoGravar = true;
    expect(() => opcoesCliente!.cookies.setAll([{ name: 'sb-token', value: 'z', options: {} }])).not.toThrow();
  });
  it('consultório ativo: lê só uuid válido', async () => {
    const f = await fonte();
    expect(await f.consultorioAtivo()).toBeNull();
    jar.valores.set('consultorio_ativo', 'não-é-uuid');
    expect(await f.consultorioAtivo()).toBeNull();
    jar.valores.set('consultorio_ativo', ID);
    expect(await f.consultorioAtivo()).toBe(ID);
  });
  it('consultório ativo: cookie HttpOnly, SameSite=Lax, Secure em produção', async () => {
    const f = await fonte();
    vi.stubEnv('NODE_ENV', 'production');
    await f.definirConsultorioAtivo(ID);
    expect(jar.definidos[0]).toMatchObject({ nome: 'consultorio_ativo', valor: ID, opcoes: { httpOnly: true, sameSite: 'lax', path: '/', secure: true } });
    vi.stubEnv('NODE_ENV', 'development');
    await f.definirConsultorioAtivo(ID);
    expect(jar.definidos[1]!.opcoes.secure).toBe(false);
  });
});
