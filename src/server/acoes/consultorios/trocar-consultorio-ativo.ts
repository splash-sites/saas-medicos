import { trocarConsultorioEntrada } from '@/lib/validacao/acoes';
import { acao } from '../acao';
import { ErroAcao } from '../resultado';

/** Troca o consultório ativo. Só vale para consultório do qual o usuário é membro ATIVO. */
export const trocarConsultorioAtivo = acao({
  nome: 'trocarConsultorioAtivo',
  entrada: trocarConsultorioEntrada,
  escopo: 'usuario',
  executar: async ({ entrada, tx }) => {
    const r = await tx.query(
      `select 1 from app.membros where consultorio_id = $1 and user_id = (select auth.uid()) and ativo`,
      [entrada.consultorioId],
    );
    // Não é membro, foi desativado ou o consultório não existe: a resposta é a mesma.
    if (r.rows.length === 0) throw new ErroAcao('NAO_ENCONTRADO');
    return { consultorioId: entrada.consultorioId };
  },
  aposCommit: async ({ sessao }, resultado) => {
    await sessao.definirConsultorioAtivo(resultado.consultorioId);
    return resultado;
  },
  aposCommitFalhou: (resultado) => resultado,
});
