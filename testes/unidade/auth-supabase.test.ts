import { describe, expect, it, vi } from 'vitest';
import { criarServicoAuth, sessaoVeioDoConvite } from '@/lib/servicos/auth-supabase';

type Resp = Record<string, unknown>;
interface Fake {
  signInWithPassword: ReturnType<typeof vi.fn>;
  getSession: ReturnType<typeof vi.fn>;
  getClaims: ReturnType<typeof vi.fn>;
  signOut: ReturnType<typeof vi.fn>;
  resetPasswordForEmail: ReturnType<typeof vi.fn>;
  exchangeCodeForSession: ReturnType<typeof vi.fn>;
  updateUser: ReturnType<typeof vi.fn>;
  signUp: ReturnType<typeof vi.fn>;
  mfa: { getAuthenticatorAssuranceLevel: ReturnType<typeof vi.fn>; listFactors: ReturnType<typeof vi.fn>; enroll: ReturnType<typeof vi.fn>; unenroll: ReturnType<typeof vi.fn>; challengeAndVerify: ReturnType<typeof vi.fn> };
}

function cliente(sobrescrever: Partial<Record<keyof Fake | 'mfa', unknown>> = {}) {
  const auth: Fake = {
    signInWithPassword: vi.fn(async () => ({ data: {}, error: null })),
    getSession: vi.fn(async () => ({ data: { session: { x: 1 } } })),
    getClaims: vi.fn(async () => ({ data: { claims: { email: 'Ma.Convidada@Exemplo.test', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - 30 }] } }, error: null })),
    signOut: vi.fn(async () => ({ error: null })),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    exchangeCodeForSession: vi.fn(async () => ({ data: {}, error: null })),
    updateUser: vi.fn(async () => ({ data: {}, error: null })),
    signUp: vi.fn(async () => ({ data: { session: { x: 1 } }, error: null })),
    mfa: {
      getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal2' } })),
      listFactors: vi.fn(async () => ({ data: { all: [], totp: [{ id: 'f1' }] }, error: null })),
      enroll: vi.fn(async () => ({ data: { id: 'novo', totp: { qr_code: 'data:image/svg+xml;utf8,x', secret: 'SEGREDO', uri: 'otpauth://x' } }, error: null })),
      unenroll: vi.fn(async () => ({ error: null })),
      challengeAndVerify: vi.fn(async () => ({ data: {}, error: null })),
    },
    ...(sobrescrever as object),
  };
  const servico = criarServicoAuth(() => ({ auth }) as never, () => 'https://app.exemplo.test');
  return { auth, servico };
}

describe('serviço de autenticação (Supabase, com cliente falso)', () => {
  it('entrar: sucesso leva ao código (fator já ativado) ou à configuração (sem fator)', async () => {
    const a = cliente();
    expect(await a.servico.entrar('a@exemplo.test', 'senha')).toEqual({ tipo: 'ok', proximo: 'codigo' });
    expect(a.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@exemplo.test', password: 'senha' });
    const b = cliente();
    b.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } });
    expect(await b.servico.entrar('a@exemplo.test', 'senha')).toEqual({ tipo: 'ok', proximo: 'configurar' });
  });

  it('entrar: qualquer erro de credencial vira o mesmo "credenciais"; limite vira "limite"; exceção vira "erro"', async () => {
    for (const erro of [{ status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' }, { status: 400, code: 'user_not_found', message: 'User not found' }, { status: 400, code: 'email_not_confirmed', message: 'x' }]) {
      const a = cliente();
      a.auth.signInWithPassword.mockResolvedValue({ data: {}, error: erro });
      expect(await a.servico.entrar('a@exemplo.test', 'x')).toEqual({ tipo: 'credenciais' });
    }
    for (const erro of [{ status: 429, message: 'x' }, { status: 400, code: 'over_request_rate_limit', message: 'x' }]) {
      const a = cliente();
      a.auth.signInWithPassword.mockResolvedValue({ data: {}, error: erro });
      expect(await a.servico.entrar('a@exemplo.test', 'x')).toEqual({ tipo: 'limite' });
    }
    const c = cliente();
    c.auth.signInWithPassword.mockRejectedValue(new Error('rede'));
    expect(await c.servico.entrar('a@exemplo.test', 'x')).toEqual({ tipo: 'erro' });
  });

  it('situacaoMfa: sem sessão, código a digitar, a configurar ou já confirmado', async () => {
    const a = cliente();
    a.auth.getSession.mockResolvedValue({ data: { session: null } });
    expect(await a.servico.situacaoMfa()).toBe('sem-sessao');
    const b = cliente();
    expect(await b.servico.situacaoMfa()).toBe('codigo');
    b.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } });
    expect(await b.servico.situacaoMfa()).toBe('configurar');
    b.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' } });
    expect(await b.servico.situacaoMfa()).toBe('pronto');
  });

  it('prepararMfa: apaga fator TOTP não confirmado de tentativa anterior e devolve QR e chave', async () => {
    const a = cliente();
    a.auth.mfa.listFactors.mockResolvedValue({ data: { all: [{ id: 'velho', factor_type: 'totp', status: 'unverified' }, { id: 'bom', factor_type: 'totp', status: 'verified' }], totp: [] }, error: null });
    expect(await a.servico.prepararMfa()).toEqual({ tipo: 'ok', fatorId: 'novo', qrCode: 'data:image/svg+xml;utf8,x', chave: 'SEGREDO' });
    expect(a.auth.mfa.unenroll).toHaveBeenCalledTimes(1);
    expect(a.auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'velho' });
    const b = cliente();
    b.auth.mfa.enroll.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await b.servico.prepararMfa()).toEqual({ tipo: 'erro' });
    const c = cliente();
    c.auth.mfa.listFactors.mockRejectedValue(new Error('rede'));
    expect(await c.servico.prepararMfa()).toEqual({ tipo: 'erro' });
  });

  it('confirmarMfa e verificarCodigo: certo, errado (mesma resposta para qualquer motivo), limite e exceção', async () => {
    const a = cliente();
    expect(await a.servico.confirmarMfa('f1', '123456')).toEqual({ tipo: 'ok' });
    expect(a.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '123456' });
    a.auth.mfa.challengeAndVerify.mockResolvedValue({ data: null, error: { status: 422, code: 'mfa_verification_failed', message: 'x' } });
    expect(await a.servico.confirmarMfa('f1', '000000')).toEqual({ tipo: 'codigo' });
    a.auth.mfa.challengeAndVerify.mockResolvedValue({ data: null, error: { status: 429, message: 'x' } });
    expect(await a.servico.verificarCodigo('000000')).toEqual({ tipo: 'limite' });
    a.auth.mfa.challengeAndVerify.mockRejectedValue(new Error('rede'));
    expect(await a.servico.confirmarMfa('f1', '000000')).toEqual({ tipo: 'erro' });
    expect(await a.servico.verificarCodigo('000000')).toEqual({ tipo: 'erro' });
  });

  it('verificarCodigo usa o fator já ativado; sem fator, responde "código errado"', async () => {
    const a = cliente();
    expect(await a.servico.verificarCodigo('123456')).toEqual({ tipo: 'ok' });
    expect(a.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '123456' });
    const b = cliente();
    b.auth.mfa.listFactors.mockResolvedValue({ data: { all: [], totp: [] }, error: null });
    expect(await b.servico.verificarCodigo('123456')).toEqual({ tipo: 'codigo' });
  });

  it('sair não falha nem sem rede', async () => {
    const a = cliente();
    await a.servico.sair();
    expect(a.auth.signOut).toHaveBeenCalled();
    a.auth.signOut.mockRejectedValue(new Error('rede'));
    await expect(a.servico.sair()).resolves.toBeUndefined();
  });

  it('pedirNovaSenha: resposta igual com ou sem conta (o erro do Supabase é descartado); usa o endereço do app; só exceção vira "erro"', async () => {
    const a = cliente();
    expect(await a.servico.pedirNovaSenha('a@exemplo.test')).toEqual({ tipo: 'ok' });
    expect(a.auth.resetPasswordForEmail).toHaveBeenCalledWith('a@exemplo.test', { redirectTo: 'https://app.exemplo.test/nova-senha' });
    a.auth.resetPasswordForEmail.mockResolvedValue({ data: null, error: { status: 429, message: 'rate limit' } });
    expect(await a.servico.pedirNovaSenha('a@exemplo.test')).toEqual({ tipo: 'ok' });
    a.auth.resetPasswordForEmail.mockRejectedValue(new Error('rede'));
    expect(await a.servico.pedirNovaSenha('a@exemplo.test')).toEqual({ tipo: 'erro' });
  });

  it('validarLinkRecuperacao: com sessão (criada por /auth/confirmar) é válido; sem sessão ou exceção é inválido', async () => {
    const a = cliente();
    expect(await a.servico.validarLinkRecuperacao()).toBe('valido');
    expect(a.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    a.auth.getSession.mockResolvedValue({ data: { session: null } });
    expect(await a.servico.validarLinkRecuperacao()).toBe('invalido');
    a.auth.getSession.mockRejectedValue(new Error('rede'));
    expect(await a.servico.validarLinkRecuperacao()).toBe('invalido');
  });

  it('definirNovaSenha: sucesso encerra a sessão de recuperação; 401/403 é link inválido; outro erro é falha', async () => {
    const a = cliente();
    expect(await a.servico.definirNovaSenha('nova senha longa')).toEqual({ tipo: 'ok' });
    expect(a.auth.updateUser).toHaveBeenCalledWith({ password: 'nova senha longa' });
    expect(a.auth.signOut).toHaveBeenCalled();
    a.auth.updateUser.mockResolvedValue({ data: {}, error: { status: 401, message: 'x' } });
    expect(await a.servico.definirNovaSenha('x'.repeat(12))).toEqual({ tipo: 'invalido' });
    a.auth.updateUser.mockResolvedValue({ data: {}, error: { status: 422, message: 'x' } });
    expect(await a.servico.definirNovaSenha('x'.repeat(12))).toEqual({ tipo: 'erro' });
    a.auth.updateUser.mockRejectedValue(new Error('rede'));
    expect(await a.servico.definirNovaSenha('x'.repeat(12))).toEqual({ tipo: 'erro' });
  });

  it('sessaoVeioDoConvite: só "otp"/"invite" recente e sem senha; formato estranho recusa (R4-4)', () => {
    const agora = 1_800_000_000;
    expect(sessaoVeioDoConvite({ amr: [{ method: 'otp', timestamp: agora - 60 }] }, agora)).toBe(true);
    expect(sessaoVeioDoConvite({ amr: [{ method: 'invite', timestamp: agora - 3600 }] }, agora)).toBe(true);
    expect(sessaoVeioDoConvite({ amr: [{ method: 'otp', timestamp: agora - 3601 }] }, agora)).toBe(false); // velha
    expect(sessaoVeioDoConvite({ amr: [{ method: 'otp', timestamp: agora - 60 }, { method: 'password', timestamp: agora - 10 }] }, agora)).toBe(false);
    expect(sessaoVeioDoConvite({ amr: [{ method: 'password', timestamp: agora }] }, agora)).toBe(false);
    expect(sessaoVeioDoConvite({ amr: [{ method: 'otp' }] }, agora)).toBe(false); // sem hora
    expect(sessaoVeioDoConvite({ amr: [] }, agora)).toBe(false);
    expect(sessaoVeioDoConvite({ amr: 'otp' }, agora)).toBe(false);
    expect(sessaoVeioDoConvite({}, agora)).toBe(false);
    expect(sessaoVeioDoConvite(null, agora)).toBe(false);
    expect(sessaoVeioDoConvite({ amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] })).toBe(true); // hora real
  });

  it('definirSenhaConvite: só com sessão nascida do link do convite troca a senha; conta que entrou por senha NUNCA; erro e exceção viram "erro"', async () => {
    const a = cliente();
    expect(await a.servico.definirSenhaConvite('senha longa 123')).toEqual({ tipo: 'ok' });
    expect(a.auth.updateUser).toHaveBeenCalledWith({ password: 'senha longa 123' });
    expect(a.auth.signUp).not.toHaveBeenCalled(); // cadastro público desligado: o app nunca chama signUp
    a.auth.updateUser.mockClear();
    a.auth.getClaims.mockResolvedValue({ data: { claims: { amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] } }, error: null });
    expect(await a.servico.definirSenhaConvite('senha longa 123')).toEqual({ tipo: 'sem-sessao' });
    a.auth.getClaims.mockResolvedValue({ data: null, error: { message: 'sem sessão' } });
    expect(await a.servico.definirSenhaConvite('senha longa 123')).toEqual({ tipo: 'sem-sessao' });
    expect(a.auth.updateUser).not.toHaveBeenCalled();
    a.auth.getClaims.mockResolvedValue({ data: { claims: { amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] } }, error: null });
    a.auth.updateUser.mockResolvedValue({ data: {}, error: { message: 'x' } as Resp });
    expect(await a.servico.definirSenhaConvite('senha longa 123')).toEqual({ tipo: 'erro' });
    a.auth.updateUser.mockRejectedValue(new Error('rede'));
    expect(await a.servico.definirSenhaConvite('senha longa 123')).toEqual({ tipo: 'erro' });
    a.auth.getClaims.mockRejectedValue(new Error('rede'));
    expect(await a.servico.definirSenhaConvite('senha longa 123')).toEqual({ tipo: 'erro' });
  });

  it('emailDaSessao: e-mail das claims em minúsculas; sem sessão, sem e-mail ou exceção dão null', async () => {
    const a = cliente();
    expect(await a.servico.emailDaSessao()).toBe('ma.convidada@exemplo.test');
    a.auth.getClaims.mockResolvedValue({ data: { claims: {} }, error: null });
    expect(await a.servico.emailDaSessao()).toBeNull();
    a.auth.getClaims.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await a.servico.emailDaSessao()).toBeNull();
    a.auth.getClaims.mockRejectedValue(new Error('rede'));
    expect(await a.servico.emailDaSessao()).toBeNull();
  });
});
