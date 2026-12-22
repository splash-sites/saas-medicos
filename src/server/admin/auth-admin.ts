import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { lerAmbiente } from '../env';

/**
 * Admin API do Supabase Auth (chave de serviço). Só este arquivo conhece a `SUPABASE_SECRET_KEY`, e ela
 * nunca vai para o navegador nem para o log. O cadastro público fica DESLIGADO no painel: a única forma
 * de uma conta nova nascer é por aqui, a partir de um convite de admin.
 */
export type LinkDeConvite = { tipo: 'novo'; tokenHash: string } | { tipo: 'existente' };

export interface AdminAuth {
  /** Cria a conta (sem senha, sem e-mail enviado) e devolve o token do link. Se a conta já existe, `existente`. */
  gerarLinkConvite(email: string): Promise<LinkDeConvite>;
  /** Apaga a conta do Auth (rotina de convites não aceitos). */
  apagarConta(userId: string): Promise<void>;
}

let atual: AdminAuth | null = null;

/** Troca a implementação (testes). `null` volta à real. */
export function definirAdminAuth(novo: AdminAuth | null): void {
  atual = novo;
}

interface ErroGerar {
  code?: string;
  status?: number;
}

function clienteDeServico() {
  const env = lerAmbiente();
  if (!env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_SECRET_KEY ausente');
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function criarAdminAuthReal(): AdminAuth {
  return {
    async gerarLinkConvite(email) {
      const cliente = clienteDeServico();
      const { data, error } = await cliente.auth.admin.generateLink({ type: 'invite', email });
      if (error) {
        const e = error as ErroGerar;
        // Conta já existe e confirmada: o convite segue só com o nosso link. Conta NUNCA confirmada recebe link novo [a confirmar na fumaça].
        if (e.code === 'email_exists' || e.code === 'user_already_exists') return { tipo: 'existente' };
        throw new Error(`generateLink: ${e.code ?? e.status ?? 'falhou'}`);
      }
      const tokenHash = data?.properties?.hashed_token;
      if (!tokenHash) throw new Error('generateLink sem token');
      return { tipo: 'novo', tokenHash };
    },

    async apagarConta(userId) {
      const { error } = await clienteDeServico().auth.admin.deleteUser(userId);
      if (error) throw new Error(`deleteUser: ${(error as ErroGerar).code ?? (error as ErroGerar).status ?? 'falhou'}`);
    },
  };
}

export function obterAdminAuth(): AdminAuth {
  return (atual ??= criarAdminAuthReal());
}
