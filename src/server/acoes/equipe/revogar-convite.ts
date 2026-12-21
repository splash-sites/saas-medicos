import { revogarConviteEntrada } from '@/lib/validacao/acoes';
import { acao } from '../acao';
import { ErroAcao } from '../resultado';

/**
 * Admin cancela um convite pendente do consultório ativo (grava `revogado_em`). Convite aceito, já revogado
 * ou de outro consultório devolve "não encontrado". A política do banco (M-9) só deixa revogar convite pendente.
 * Acrescentada pelo Caio para a tela da equipe (a fatia de servidor não tinha esta ação).
 */
export const revogarConvite = acao({
  nome: 'revogarConvite',
  entrada: revogarConviteEntrada,
  escopo: 'consultorio',
  papeis: ['admin'],
  executar: async ({ entrada, tx, consultorioId }) => {
    const r = await tx.query<{ id: string }>(
      `update app.convites set revogado_em = now()
        where consultorio_id = $1 and id = $2 and aceito_em is null and revogado_em is null
        returning id`,
      [consultorioId, entrada.conviteId],
    );
    if (r.rows.length === 0) throw new ErroAcao('NAO_ENCONTRADO');
    return { conviteId: entrada.conviteId };
  },
  auditoria: ({ resultado, consultorioId }) => ({
    consultorioId,
    acao: 'alterar',
    entidade: 'convites',
    entidadeId: resultado.conviteId,
    detalhes: { revogado: true },
  }),
});
