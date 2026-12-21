/**
 * Sessão da equipe. A fonte devolve o usuário JÁ VERIFICADO (assinatura do token conferida),
 * o consultório ativo escolhido na tela e sabe gravar essa escolha.
 * Nenhuma autorização depende do middleware: quem decide é `acao` + RLS.
 */
export interface UsuarioVerificado {
  userId: string;
  aal: string;
  email?: string;
}

export interface FonteSessao {
  usuario(): Promise<UsuarioVerificado | null>;
  consultorioAtivo(): Promise<string | null>;
  definirConsultorioAtivo(consultorioId: string): Promise<void>;
}

let fonte: FonteSessao | null = null;

/** Troca a fonte (usado pelos testes). Passar `null` volta ao padrão do Supabase. */
export function definirFonteSessao(nova: FonteSessao | null): void {
  fonte = nova;
}

export async function obterFonteSessao(): Promise<FonteSessao> {
  if (!fonte) {
    // Import dinâmico: só carrega next/headers e o Supabase quando a fonte real é necessária.
    const { criarFonteSessaoSupabase } = await import('./sessao-supabase');
    fonte = criarFonteSessaoSupabase();
  }
  return fonte;
}
