import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { definirAdminAuth, obterAdminAuth } from '@/server/admin/auth-admin';
import { prepararLinkConvite } from '@/server/admin/convites';
import { consultarConvitePublico, LIMITE_CONSULTA } from '@/server/admin/convite-publico';
import { hashIp, ipDaRequisicao } from '@/server/cripto/ip';
import { hashToken } from '@/server/cripto/tokens';
import { comoServico } from '@/server/db/como-servico';
import { criarCenario, criarConviteDireto, type Cenario } from '../auxiliares/cenario';
import { bancoDePGlite } from '../auxiliares/pglite';

const gerar = vi.fn();
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { admin: { generateLink: gerar } } }) }));

afterEach(() => {
  definirAdminAuth(null);
  gerar.mockReset();
  delete process.env['SUPABASE_SECRET_KEY'];
});

describe('Admin API do Auth (chave de serviço, com dublê)', () => {
  it('sem SUPABASE_SECRET_KEY: falha fechada (o convite fica criado, mas nada é gerado)', async () => {
    await expect(obterAdminAuth().gerarLinkConvite('a@example.com')).rejects.toThrow('SUPABASE_SECRET_KEY ausente');
    expect(gerar).not.toHaveBeenCalled();
  });

  it('conta nova: pede link do tipo "invite" e devolve só o token_hash', async () => {
    process.env['SUPABASE_SECRET_KEY'] = 'chave-de-servico-fake';
    gerar.mockResolvedValue({ data: { properties: { hashed_token: 'hash123' } }, error: null });
    expect(await obterAdminAuth().gerarLinkConvite('a@example.com')).toEqual({ tipo: 'novo', tokenHash: 'hash123' });
    expect(gerar).toHaveBeenCalledWith({ type: 'invite', email: 'a@example.com' });
  });

  it('conta que já existe: "existente"; outro erro ou resposta sem token: exceção sem a mensagem do Supabase', async () => {
    process.env['SUPABASE_SECRET_KEY'] = 'chave-de-servico-fake';
    gerar.mockResolvedValue({ data: null, error: { code: 'email_exists', message: 'A user with this email address has already been registered' } });
    expect(await obterAdminAuth().gerarLinkConvite('a@example.com')).toEqual({ tipo: 'existente' });
    gerar.mockResolvedValue({ data: null, error: { code: 'user_already_exists' } });
    expect(await obterAdminAuth().gerarLinkConvite('a@example.com')).toEqual({ tipo: 'existente' });
    gerar.mockResolvedValue({ data: null, error: { status: 500, message: 'segredo interno' } });
    await expect(obterAdminAuth().gerarLinkConvite('a@example.com')).rejects.toThrow('generateLink: 500');
    gerar.mockResolvedValue({ data: null, error: { message: 'x' } });
    await expect(obterAdminAuth().gerarLinkConvite('a@example.com')).rejects.toThrow('generateLink: falhou');
    gerar.mockResolvedValue({ data: { properties: {} }, error: null });
    await expect(obterAdminAuth().gerarLinkConvite('a@example.com')).rejects.toThrow('generateLink sem token');
  });
});

describe('link do e-mail de convite', () => {
  it('conta nova: passa por /auth/confirmar e o token do convite fica depois do # (nunca em query)', async () => {
    definirAdminAuth({ gerarLinkConvite: async () => ({ tipo: 'novo', tokenHash: 'a b/c' }) });
    const r = await prepararLinkConvite({ token: 'TOKEN_DO_CONVITE', email: 'a@example.com' });
    expect(r.contaNova).toBe(true);
    expect(r.link).toBe('https://app.exemplo.test/auth/confirmar?token_hash=a%20b%2Fc&type=invite#TOKEN_DO_CONVITE');
    expect(new URL(r.link).search).not.toContain('TOKEN_DO_CONVITE');
  });

  it('conta existente: só o nosso link, sem token_hash', async () => {
    definirAdminAuth({ gerarLinkConvite: async () => ({ tipo: 'existente' }) });
    expect(await prepararLinkConvite({ token: 'TOKEN_DO_CONVITE', email: 'a@example.com' })).toEqual({
      link: 'https://app.exemplo.test/convite?existente=1#TOKEN_DO_CONVITE',
      contaNova: false,
    });
  });
});

describe('IP e HMAC', () => {
  it('hash estável, depende da chave e não contém o IP', () => {
    expect(hashIp('203.0.113.9', 'k1')).toBe(hashIp('203.0.113.9', 'k1'));
    expect(hashIp('203.0.113.9', 'k1')).not.toBe(hashIp('203.0.113.9', 'k2'));
    expect(hashIp('203.0.113.9', 'k1')).not.toContain('203');
    expect(hashIp('203.0.113.9', 'k1')).toMatch(/^[0-9a-f]{64}$/);
  });
  it('IP: x-real-ip, depois o primeiro do x-forwarded-for, depois "desconhecido"', () => {
    const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
    expect(ipDaRequisicao(h({ 'x-real-ip': ' 1.1.1.1 ', 'x-forwarded-for': '2.2.2.2' }))).toBe('1.1.1.1');
    expect(ipDaRequisicao(h({ 'x-forwarded-for': '2.2.2.2, 3.3.3.3' }))).toBe('2.2.2.2');
    expect(ipDaRequisicao(h({}))).toBe('desconhecido');
  });
});

describe('consulta pública do convite (banco, papel de serviço, limite por HMAC do IP)', () => {
  let c: Cenario;
  beforeAll(async () => {
    c = await criarCenario();
  });
  const tokenOk = 'T'.repeat(43);
  const chave = 'chave-hmac-de-teste';

  it('token válido: dados do convite com e-mail mascarado; o resto devolve a mesma resposta genérica', async () => {
    await criarConviteDireto(c.pg, c.A, c.usuarios.adminA, 'marina@example.com', ['secretaria'], tokenOk);
    const banco = bancoDePGlite(c.pg);
    const ok = await consultarConvitePublico({ token: tokenOk, ip: '198.51.100.1' }, banco, chave);
    expect(ok).toMatchObject({ tipo: 'ok', papeis: ['secretaria'], email: 'ma***@example.com' });
    expect(JSON.stringify(ok)).not.toContain('marina@');
    expect(await consultarConvitePublico({ token: 'X'.repeat(43), ip: '198.51.100.1' }, banco, chave)).toEqual({ tipo: 'nao-encontrado' });
  });

  it('entrada fora do formato nem chega ao banco; sem IP_CHAVE_HASH falha fechada', async () => {
    const banco = bancoDePGlite(c.pg);
    expect(await consultarConvitePublico({ token: '../../etc/passwd', ip: '1.1.1.1' }, banco, chave)).toEqual({ tipo: 'entrada-invalida' });
    expect(await consultarConvitePublico({ token: 42, ip: '1.1.1.1' }, banco, chave)).toEqual({ tipo: 'entrada-invalida' });
    await expect(consultarConvitePublico({ token: tokenOk, ip: '1.1.1.1' }, banco, undefined)).rejects.toThrow('IP_CHAVE_HASH ausente');
  });

  it('limite: depois de 30 consultas do mesmo IP, a 31ª é barrada (mesmo com token certo); outro IP segue livre; só o HMAC é guardado', async () => {
    const banco = bancoDePGlite(c.pg);
    const ip = '203.0.113.77';
    for (let i = 0; i < LIMITE_CONSULTA.maximo; i++) expect((await consultarConvitePublico({ token: tokenOk, ip }, banco, chave)).tipo).toBe('ok');
    expect(await consultarConvitePublico({ token: tokenOk, ip }, banco, chave)).toEqual({ tipo: 'limite' });
    expect((await consultarConvitePublico({ token: tokenOk, ip: '203.0.113.78' }, banco, chave)).tipo).toBe('ok');
    const k = await c.pg.query<{ chave: string }>(`select chave from app.limites_requisicao where chave like 'convite_publico:%'`);
    expect(k.rows.map((r) => r.chave)).toContain(`convite_publico:${hashIp(ip, chave)}`);
    expect(JSON.stringify(k.rows)).not.toContain(ip);
  });

  it('o papel de serviço NÃO lê as tabelas direto (só as funções liberadas)', async () => {
    const banco = bancoDePGlite(c.pg);
    await expect(comoServico(banco, (tx) => tx.query('select * from app.convites'))).rejects.toMatchObject({ code: '42501' });
    await expect(comoServico(banco, (tx) => tx.query('select * from app.membros'))).rejects.toMatchObject({ code: '42501' });
    expect(hashToken(tokenOk)).toMatch(/^[0-9a-f]{64}$/);
  });
});
