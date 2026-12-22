import 'server-only';
import type { Papel } from '@/lib/validacao/comum';
import { tokenConvite } from '@/lib/validacao/comum';
import { hashToken } from '../cripto/tokens';
import { hashIp } from '../cripto/ip';
import { comoPublico } from '../db/como-papel';
import { obterBanco } from '../db/conexao';
import type { Banco } from '../db/tipos';
import { lerAmbiente } from '../env';

/** Limite da consulta pública do convite: por HMAC(IP), 30 consultas a cada 15 minutos. */
export const LIMITE_CONSULTA = { maximo: 30, janelaSegundos: 900 } as const;

export type ConsultaConvite =
  | { tipo: 'ok'; consultorio: string; papeis: Papel[]; email: string }
  | { tipo: 'nao-encontrado' }
  | { tipo: 'limite' }
  | { tipo: 'entrada-invalida' };

/**
 * Consulta pública do convite (antes do login). Chamada só pelo servidor, com o papel mínimo `app_publico`, que só
 * executa duas funções do banco (R4-1). Token inexistente, usado, revogado ou vencido: a mesma resposta.
 * O e-mail volta MASCARADO. A chave do HMAC do IP vem do ambiente.
 */
export async function consultarConvitePublico(
  dados: { token: unknown; ip: string },
  banco: Banco = obterBanco(),
  chaveIp: string | undefined = lerAmbiente().IP_CHAVE_HASH,
): Promise<ConsultaConvite> {
  const token = tokenConvite.safeParse(dados.token);
  if (!token.success) return { tipo: 'entrada-invalida' };
  if (!chaveIp) throw new Error('IP_CHAVE_HASH ausente');

  return comoPublico(banco, async (tx) => {
    const lim = await tx.query<{ ok: boolean }>('select app.consumir_limite($1, $2, $3) as ok', [
      `convite_publico:${hashIp(dados.ip, chaveIp)}`,
      LIMITE_CONSULTA.maximo,
      LIMITE_CONSULTA.janelaSegundos,
    ]);
    if (lim.rows[0]?.ok !== true) return { tipo: 'limite' } as const;

    const r = await tx.query<{ consultorio_nome: string; papeis: Papel[]; email_mascarado: string }>(
      'select consultorio_nome, papeis::text[] as papeis, email_mascarado from app.convite_publico($1)',
      [hashToken(token.data)],
    );
    const linha = r.rows[0];
    if (!linha) return { tipo: 'nao-encontrado' } as const;
    return { tipo: 'ok', consultorio: linha.consultorio_nome, papeis: linha.papeis, email: linha.email_mascarado } as const;
  });
}
