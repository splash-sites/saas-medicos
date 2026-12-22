import type * as fachada from '@/app/acoes-equipe';

/** Server Actions da fatia 1, como a tela as enxerga (a fachada "use server" é a única porta). */
export type AcoesEquipe = typeof fachada;

export type PassoMfa = 'codigo' | 'configurar';

export type ResultadoEntrar = { tipo: 'ok'; proximo: PassoMfa } | { tipo: 'credenciais' } | { tipo: 'limite' } | { tipo: 'erro' };

export type SituacaoMfa = 'sem-sessao' | 'configurar' | 'codigo' | 'pronto';

export type ResultadoPrepararMfa = { tipo: 'ok'; fatorId: string; qrCode: string; chave: string } | { tipo: 'erro' };

export type ResultadoCodigo = { tipo: 'ok' } | { tipo: 'codigo' } | { tipo: 'limite' } | { tipo: 'erro' };

export type ResultadoSenhaConvite = { tipo: 'ok' } | { tipo: 'sem-sessao' } | { tipo: 'erro' };

export type ResultadoNovaSenha = { tipo: 'ok' } | { tipo: 'invalido' } | { tipo: 'erro' };

/**
 * Tudo o que a tela faz com o Supabase Auth, num lugar só (isolado para testar com dublês).
 * Nenhum método devolve a mensagem original do Supabase: ela pode distinguir "conta não existe" de "senha errada".
 */
export interface ServicoAuth {
  entrar(email: string, senha: string): Promise<ResultadoEntrar>;
  situacaoMfa(): Promise<SituacaoMfa>;
  prepararMfa(): Promise<ResultadoPrepararMfa>;
  /** Confirma o primeiro código do fator que `prepararMfa` criou. */
  confirmarMfa(fatorId: string, codigo: string): Promise<ResultadoCodigo>;
  /** Código das entradas seguintes (fator já ativado). */
  verificarCodigo(codigo: string): Promise<ResultadoCodigo>;
  /** E-mail da conta que está logada agora (minúsculas), ou null sem sessão. Só para comparar com o convite na tela. */
  emailDaSessao(): Promise<string | null>;
  sair(): Promise<void>;
  /** Sempre "ok" para o usuário, exista a conta ou não; "erro" só se o pedido nem saiu do navegador. */
  pedirNovaSenha(email: string): Promise<{ tipo: 'ok' } | { tipo: 'erro' }>;
  /** O link do e-mail já foi confirmado no servidor (/auth/confirmar, token_hash + verifyOtp): aqui só se vê se há sessão de recuperação. */
  validarLinkRecuperacao(): Promise<'valido' | 'invalido'>;
  definirNovaSenha(senha: string): Promise<ResultadoNovaSenha>;
  /**
   * Conta NOVA do convite: o servidor já a criou (Admin API) e confirmou o e-mail, com sessão. Aqui só se define a senha.
   * Só vale se a sessão acabou de nascer do link do convite (método "otp"/"invite" no `amr` do token, recente e sem
   * login por senha): quem já tem conta e abre o convite sem passar pelo link NUNCA troca a senha (R4-4).
   * Sem isso: `sem-sessao`.
   */
  definirSenhaConvite(senha: string): Promise<ResultadoSenhaConvite>;
}

export interface Servicos {
  auth: ServicoAuth;
  acoes: AcoesEquipe;
}
