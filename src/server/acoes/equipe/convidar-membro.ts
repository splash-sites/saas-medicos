import { convidarMembroEntrada } from '@/lib/validacao/acoes';
import { literalPapeis } from '@/lib/validacao/comum';
import { entregarConvite } from '../../convites/entrega';
import { gerarToken, hashToken } from '../../cripto/tokens';
import { acao } from '../acao';

/**
 * Admin convida alguém por e-mail. O token (256 bits) só existe em memória: no banco vai o SHA-256.
 * Convite pendente anterior para o mesmo e-mail é revogado. O token NÃO volta para o navegador:
 * segue só para o entregador de e-mail (que ainda depende do SMTP, S7).
 */
export const convidarMembro = acao({
  nome: 'convidarMembro',
  entrada: convidarMembroEntrada,
  escopo: 'consultorio',
  papeis: ['admin'],
  limite: ({ userId }) => ({ chave: `convidar_membro:${userId}`, maximo: 50, janelaSegundos: 3600 }),
  executar: async ({ entrada, tx, consultorioId }) => {
    await tx.query(
      `update app.convites set revogado_em = now()
        where consultorio_id = $1 and email = $2 and aceito_em is null and revogado_em is null`,
      [consultorioId, entrada.email],
    );
    const token = gerarToken();
    const r = await tx.query<{ id: string; expira_em: Date | string }>(
      `insert into app.convites (consultorio_id, email, papeis, token_hash)
       values ($1, $2, $3::app.papel_membro[], $4)
       returning id, expira_em`,
      [consultorioId, entrada.email, literalPapeis(entrada.papeis), hashToken(token)],
    );
    const linha = r.rows[0];
    if (!linha) throw new Error('convite sem retorno');
    return { conviteId: linha.id, expiraEm: new Date(linha.expira_em).toISOString(), token };
  },
  auditoria: ({ entrada, resultado, consultorioId }) => ({
    consultorioId,
    acao: 'criar',
    entidade: 'convites',
    entidadeId: resultado.conviteId,
    detalhes: { papeis: entrada.papeis },
  }),
  aposCommit: async ({ entrada, consultorioId }, resultado) => {
    const entregue = await entregarConvite({
      token: resultado.token,
      email: entrada.email,
      consultorioId: consultorioId ?? '',
      expiraEm: resultado.expiraEm,
    });
    return { conviteId: resultado.conviteId, expiraEm: resultado.expiraEm, entregue };
  },
});
