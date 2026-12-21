import type * as fachada from '@/app/acoes-equipe';

/** Server Actions da fatia 1, como a tela as enxerga (a fachada "use server" é a única porta). */
export type AcoesEquipe = typeof fachada;

export type PassoMfa = 'codigo' | 'configurar';

export type ResultadoEntrar = { tipo: 'ok'; proximo: PassoMfa } | { tipo: 'credenciais' } | { tipo: 'limite' } | { tipo: 'erro' };

export type SituacaoMfa = 'sem-sessao' | 'configurar' | 'codigo' | 'pronto';

export type ResultadoPrepararMfa = { tipo: 'ok'; fatorId: string; qrCode: string; chave: string } | { tipo: 'erro' };

export type ResultadoCodigo = { tipo: 'ok' } | { tipo: 'codigo' } | { tipo: 'limite' } | { tipo: 'erro' };

export type ResultadoCriarConta = { tipo: 'ok' } | { tipo: 'confirmar-email' } | { tipo: 'erro' };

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
  sair(): Promise<void>;
  /** Sempre "ok" para o usuário, exista a conta ou não; "erro" só se o pedido nem saiu do navegador. */
  pedirNovaSenha(email: string): Promise<{ tipo: 'ok' } | { tipo: 'erro' }>;
  /** Troca o código do link do e-mail por uma sessão de recuperação. */
  validarLinkRecuperacao(codigo: string | null): Promise<'valido' | 'invalido'>;
  definirNovaSenha(senha: string): Promise<ResultadoNovaSenha>;
  criarConta(dados: { nome: string; email: string; senha: string }): Promise<ResultadoCriarConta>;
}

export interface Servicos {
  auth: ServicoAuth;
  acoes: AcoesEquipe;
}
