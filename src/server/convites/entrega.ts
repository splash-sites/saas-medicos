/**
 * Entrega do convite (e-mail com o link). O envio real depende do SMTP (S7 do escopo, ainda não
 * decidido) e de aprovação de custo. Até lá, o entregador padrão NÃO envia nada e informa "não entregue".
 * O token e o link nunca voltam para o navegador de quem convidou: só passam por este entregador.
 */
export interface ConviteParaEntregar {
  token: string;
  email: string;
  consultorioId: string;
  expiraEm: string;
  /** Link ÚNICO do e-mail, já montado (conta nova: passa por /auth/confirmar; conta existente: /convite). */
  link: string;
  contaNova: boolean;
}

export type Entregador = (convite: ConviteParaEntregar) => Promise<boolean>;

const entregadorPadrao: Entregador = async () => false;

let atual: Entregador = entregadorPadrao;

export function definirEntregador(entregador: Entregador | null): void {
  atual = entregador ?? entregadorPadrao;
}

export function entregarConvite(convite: ConviteParaEntregar): Promise<boolean> {
  return atual(convite);
}
