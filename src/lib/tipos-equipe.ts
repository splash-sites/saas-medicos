import type { Papel } from './validacao/comum';

/** Tipos das telas da equipe. Só dados que a pessoa pode ver: nada de id de usuário, hash ou token. */
export interface ConsultorioResumo {
  id: string;
  nome: string;
  papeis: Papel[];
}

export interface MembroLinha {
  id: string;
  nome: string | null;
  /** O e-mail do membro não está em `membros` (fica no Auth): só aparece quando o servidor souber entregá-lo. */
  email?: string;
  papeis: Papel[];
  ativo: boolean;
  euMesmo: boolean;
  /** Admin já pediu para refazer o código de segurança (ISO) e a rotina ainda não concluiu. */
  refazer2faEm: string | null;
}

export interface ConviteLinha {
  id: string;
  email: string;
  nome: string | null;
  papeis: Papel[];
  expiraEm: string;
}

export interface DadosEquipe {
  membros: MembroLinha[];
  convites: ConviteLinha[];
  /** Hora do servidor (ISO), para o texto "vence em N dias" sair igual no servidor e no navegador. */
  agora: string;
}

export interface ContaNaTela {
  nome: string;
  email: string;
  papeis: Papel[];
  consultorio: ConsultorioResumo;
  consultorios: ConsultorioResumo[];
}
