import { desativarMembroEntrada } from '@/lib/validacao/acoes';
import { acao } from '../acao';
import { ErroAcao } from '../resultado';

/**
 * Admin desativa um membro (nada é apagado). O banco recusa desativar o último admin.
 * Auditoria pelo gatilho em `membros`.
 */
export const desativarMembro = acao({
  nome: 'desativarMembro',
  entrada: desativarMembroEntrada,
  escopo: 'consultorio',
  papeis: ['admin'],
  executar: async ({ entrada, tx, consultorioId }) => {
    const r = await tx.query<{ id: string }>(
      `update app.membros set ativo = false
        where consultorio_id = $1 and id = $2 and ativo
        returning id`,
      [consultorioId, entrada.membroId],
    );
    if (r.rows.length === 0) throw new ErroAcao('NAO_ENCONTRADO');
    return { membroId: entrada.membroId };
  },
});
