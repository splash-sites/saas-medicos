import { criarConsultorioEntrada } from '@/lib/validacao/acoes';
import { acao } from '../acao';

/**
 * Cria um consultório; quem cria vira admin. Qualquer usuário logado com MFA pode criar
 * (no máximo 5 por hora). O consultório novo vira o ativo.
 */
export const criarConsultorio = acao({
  nome: 'criarConsultorio',
  entrada: criarConsultorioEntrada,
  escopo: 'usuario',
  limite: () => ({ tipo: 'criar_consultorio', maximo: 5, janelaSegundos: 3600 }),
  executar: async ({ entrada, tx }) => {
    const r = await tx.query<{ id: string }>('select app.criar_consultorio($1, $2, $3, $4) as id', [
      entrada.nome,
      entrada.slug,
      entrada.fuso,
      entrada.nomeAdmin ?? null,
    ]);
    const id = r.rows[0]?.id;
    if (!id) throw new Error('criar_consultorio sem retorno');
    return { consultorioId: id };
  },
  auditoria: ({ resultado }) => ({
    consultorioId: resultado.consultorioId,
    acao: 'criar',
    entidade: 'consultorios',
    entidadeId: resultado.consultorioId,
  }),
  aposCommit: async ({ sessao }, resultado) => {
    await sessao.definirConsultorioAtivo(resultado.consultorioId);
    return resultado;
  },
  aposCommitFalhou: (resultado) => resultado,
});
