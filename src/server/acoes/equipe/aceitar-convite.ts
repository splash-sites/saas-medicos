import { aceitarConviteEntrada } from '@/lib/validacao/acoes';
import { hashToken } from '../../cripto/tokens';
import { acao } from '../acao';

/**
 * Quem recebeu o convite aceita com o token. O banco confere hash, validade, uso, revogação e se o
 * e-mail da conta é o do convite; qualquer falha devolve "não encontrado". Tentativas limitadas por usuário.
 */
export const aceitarConvite = acao({
  nome: 'aceitarConvite',
  entrada: aceitarConviteEntrada,
  escopo: 'usuario',
  limite: () => ({ tipo: 'aceitar_convite', maximo: 10, janelaSegundos: 900 }),
  executar: async ({ entrada, tx }) => {
    const r = await tx.query<{ id: string }>('select app.aceitar_convite($1) as id', [hashToken(entrada.token)]);
    const id = r.rows[0]?.id;
    if (!id) throw new Error('aceitar_convite sem retorno');
    return { consultorioId: id };
  },
  auditoria: ({ resultado }) => ({
    consultorioId: resultado.consultorioId,
    acao: 'alterar',
    entidade: 'convites',
    entidadeId: null,
    detalhes: { aceito: true },
  }),
  aposCommit: async ({ sessao }, resultado) => {
    await sessao.definirConsultorioAtivo(resultado.consultorioId);
    return resultado;
  },
  aposCommitFalhou: (resultado) => resultado,
});
