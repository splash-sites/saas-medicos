/** Erros que o cliente pode ver. Mensagens fixas: nada de detalhe interno, SQL ou nome de tabela. */
export type CodigoErro =
  | 'ENTRADA_INVALIDA'
  | 'NAO_AUTENTICADO'
  | 'MFA_REQUERIDO'
  | 'SEM_PERMISSAO'
  | 'NAO_ENCONTRADO'
  | 'CONFLITO'
  | 'LIMITE_EXCEDIDO'
  | 'ERRO_INTERNO';

export const MENSAGENS: Record<CodigoErro, string> = {
  ENTRADA_INVALIDA: 'Os dados enviados não são válidos.',
  NAO_AUTENTICADO: 'Entre na sua conta para continuar.',
  MFA_REQUERIDO: 'Confirme o código de verificação em duas etapas para continuar.',
  SEM_PERMISSAO: 'Você não tem permissão para fazer isso.',
  NAO_ENCONTRADO: 'Não encontrado.',
  CONFLITO: 'Não foi possível concluir: já existe um registro com estes dados.',
  LIMITE_EXCEDIDO: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
  ERRO_INTERNO: 'Não foi possível concluir. Tente novamente em instantes.',
};

export interface ErroPublico {
  codigo: CodigoErro;
  mensagem: string;
  /** Só para ENTRADA_INVALIDA: nomes dos campos com problema (nunca os valores). */
  campos?: string[];
}

export type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: ErroPublico };

/** Erro de regra de negócio, seguro para o cliente. A mensagem é sempre texto fixo do código-fonte. */
export class ErroAcao extends Error {
  constructor(
    public readonly codigo: CodigoErro,
    mensagem?: string,
  ) {
    super(mensagem ?? MENSAGENS[codigo]);
    this.name = 'ErroAcao';
  }
}

export function falha(codigo: CodigoErro, campos?: string[]): Resultado<never> {
  return { ok: false, erro: { codigo, mensagem: MENSAGENS[codigo], ...(campos ? { campos } : {}) } };
}
