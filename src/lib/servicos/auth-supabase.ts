import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ResultadoCodigo, ServicoAuth, SituacaoMfa } from './tipos';

/**
 * Implementação real do `ServicoAuth` com @supabase/ssr (cookies de sessão). Ainda NÃO foi testada contra um
 * projeto Supabase de verdade (falta a fumaça do S3): os testes usam um cliente falso com a mesma forma.
 * Mensagens do Supabase nunca saem daqui: só os tipos fixos de `tipos.ts`.
 */
export type CriarCliente = () => Pick<SupabaseClient, 'auth'>;

const clientePadrao: CriarCliente = () =>
  createBrowserClient(process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '', process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] ?? '');

interface ErroAuth {
  status?: number;
  code?: string;
}

function limite(erro: ErroAuth | null | undefined): boolean {
  return !!erro && (erro.status === 429 || erro.code === 'over_request_rate_limit' || erro.code === 'over_email_send_rate_limit');
}

export function criarServicoAuth(criarCliente: CriarCliente = clientePadrao, origem: () => string = () => window.location.origin): ServicoAuth {
  let cliente: Pick<SupabaseClient, 'auth'> | null = null;
  const sb = () => (cliente ??= criarCliente());

  async function proximoPasso(): Promise<'codigo' | 'configurar'> {
    const { data } = await sb().auth.mfa.getAuthenticatorAssuranceLevel();
    return data?.nextLevel === 'aal2' ? 'codigo' : 'configurar';
  }

  async function confirmarCodigo(fatorId: string, codigo: string): Promise<ResultadoCodigo> {
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: fatorId, code: codigo });
    if (!error) return { tipo: 'ok' };
    if (limite(error)) return { tipo: 'limite' };
    // Código errado, vencido ou fator inexistente: a mesma resposta.
    return { tipo: 'codigo' };
  }

  return {
    async entrar(email, senha) {
      try {
        const { error } = await sb().auth.signInWithPassword({ email, password: senha });
        if (limite(error)) return { tipo: 'limite' };
        if (error) return { tipo: 'credenciais' };
        return { tipo: 'ok', proximo: await proximoPasso() };
      } catch {
        return { tipo: 'erro' };
      }
    },

    async situacaoMfa(): Promise<SituacaoMfa> {
      const { data: sessao } = await sb().auth.getSession();
      if (!sessao.session) return 'sem-sessao';
      const { data } = await sb().auth.mfa.getAuthenticatorAssuranceLevel();
      if (data?.currentLevel === 'aal2') return 'pronto';
      return data?.nextLevel === 'aal2' ? 'codigo' : 'configurar';
    },

    async prepararMfa() {
      try {
        // Fator de tentativa anterior que nunca foi confirmado atrapalha um novo cadastro: remover.
        const lista = await sb().auth.mfa.listFactors();
        for (const f of lista.data?.all ?? []) {
          if (f.factor_type === 'totp' && f.status === 'unverified') await sb().auth.mfa.unenroll({ factorId: f.id });
        }
        const { data, error } = await sb().auth.mfa.enroll({ factorType: 'totp', friendlyName: `Painel ${Date.now()}` });
        if (error || !data) return { tipo: 'erro' };
        return { tipo: 'ok', fatorId: data.id, qrCode: data.totp.qr_code, chave: data.totp.secret };
      } catch {
        return { tipo: 'erro' };
      }
    },

    async confirmarMfa(fatorId, codigo) {
      try {
        return await confirmarCodigo(fatorId, codigo);
      } catch {
        return { tipo: 'erro' };
      }
    },

    async verificarCodigo(codigo) {
      try {
        const { data, error } = await sb().auth.mfa.listFactors();
        const fator = data?.totp[0];
        if (error || !fator) return { tipo: 'codigo' };
        return await confirmarCodigo(fator.id, codigo);
      } catch {
        return { tipo: 'erro' };
      }
    },

    async sair() {
      try {
        await sb().auth.signOut();
      } catch {
        // Sem rede: o cookie some na próxima resposta do servidor. A tela segue para a entrada de qualquer jeito.
      }
    },

    async pedirNovaSenha(email) {
      try {
        // A resposta ao digitador é sempre a mesma (conta existente, inexistente ou limite de envio): o erro do
        // Supabase é descartado de propósito. Só uma falha de rede (exceção) vira "erro".
        await sb().auth.resetPasswordForEmail(email, { redirectTo: `${origem()}/nova-senha` });
        return { tipo: 'ok' };
      } catch {
        return { tipo: 'erro' };
      }
    },

    async validarLinkRecuperacao(codigo) {
      try {
        if (!codigo) return 'invalido';
        const { error } = await sb().auth.exchangeCodeForSession(codigo);
        return error ? 'invalido' : 'valido';
      } catch {
        return 'invalido';
      }
    },

    async definirNovaSenha(senha) {
      try {
        const { error } = await sb().auth.updateUser({ password: senha });
        if (error) return error.status === 401 || error.status === 403 ? { tipo: 'invalido' } : { tipo: 'erro' };
        // A sessão de recuperação não serve para entrar no painel: a pessoa entra de novo, com o código do app.
        await sb().auth.signOut();
        return { tipo: 'ok' };
      } catch {
        return { tipo: 'erro' };
      }
    },

    async criarConta({ nome, email, senha }) {
      try {
        const { data, error } = await sb().auth.signUp({ email, password: senha, options: { data: { nome } } });
        if (error) return { tipo: 'erro' };
        // Sem sessão: o projeto exige confirmar o e-mail antes de entrar.
        return data.session ? { tipo: 'ok' } : { tipo: 'confirmar-email' };
      } catch {
        return { tipo: 'erro' };
      }
    },
  };
}
