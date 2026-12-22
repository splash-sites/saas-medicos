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

function criarAdminAuthReal(): AdminAuth {
  return {
    async gerarLinkConvite(email) {
      const env = lerAmbiente();
      if (!env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_SECRET_KEY ausente');
      const cliente = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data, error } = await cliente.auth.admin.generateLink({ type: 'invite', email });
      if (error) {
        const e = error as ErroGerar;
        // Conta já existe: o convite segue só com o nosso link. Não repassamos a mensagem do Supabase.
        if (e.code === 'email_exists' || e.code === 'user_already_exists') return { tipo: 'existente' };
        throw new Error(`generateLink: ${e.code ?? e.status ?? 'falhou'}`);
      }
      const tokenHash = data?.properties?.hashed_token;
      if (!tokenHash) throw new Error('generateLink sem token');
      return { tipo: 'novo', tokenHash };
    },
  };
}

export function obterAdminAuth(): AdminAuth {
  return (atual ??= criarAdminAuthReal());
}
