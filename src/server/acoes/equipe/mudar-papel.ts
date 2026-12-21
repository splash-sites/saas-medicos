import { mudarPapelEntrada } from '@/lib/validacao/acoes';
import { literalPapeis } from '@/lib/validacao/comum';
import { acao } from '../acao';
import { ErroAcao } from '../resultado';

/**
 * Admin troca os papéis de um membro do consultório ativo. O banco recusa deixar o consultório sem admin.
 * A auditoria desta mudança vem do gatilho em `membros` (não dá para esquecer nem pular).
 */
export const mudarPapel = acao({
  nome: 'mudarPapel',
  entrada: mudarPapelEntrada,
  escopo: 'consultorio',
  papeis: ['admin'],
  executar: async ({ entrada, tx, consultorioId }) => {
    const r = await tx.query<{ id: string }>(
      `update app.membros set papeis = $3::app.papel_membro[]
        where consultorio_id = $1 and id = $2
        returning id`,
      [consultorioId, entrada.membroId, literalPapeis(entrada.papeis)],
    );
    if (r.rows.length === 0) throw new ErroAcao('NAO_ENCONTRADO');
    return { membroId: entrada.membroId };
  },
});
