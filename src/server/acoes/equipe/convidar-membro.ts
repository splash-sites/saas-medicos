import { convidarMembroEntrada } from '@/lib/validacao/acoes';
import { literalPapeis } from '@/lib/validacao/comum';
import { prepararLinkConvite } from '../../admin/convites';
import { entregarConvite } from '../../convites/entrega';
import { CONVITE_VALIDADE_HORAS } from '../../convites/validade';
import { gerarToken, hashToken } from '../../cripto/tokens';
import { acao } from '../acao';
import { ErroAcao } from '../resultado';

/**
 * Admin convida alguém por e-mail. O token (256 bits) só existe em memória: no banco vai o SHA-256.
 * Convite pendente anterior para o mesmo e-mail é revogado, e o link do Auth é gerado de novo (conta nunca confirmada
 * recebe link novo; R4-3). Vale 24 h, como o link do Auth. O token NÃO volta para o navegador:
 * segue só para o entregador de e-mail (que ainda depende do SMTP, S7).
 */
export const convidarMembro = acao({
  nome: 'convidarMembro',
  entrada: convidarMembroEntrada,
  escopo: 'consultorio',
  papeis: ['admin'],
  limite: () => ({ tipo: 'convidar_membro' }),
  executar: async ({ entrada, tx, consultorioId }) => {
    // Já é membro ativo: avisar o admin (mudar papel é com `mudarPapel`).
    const ja = await tx.query<{ ja: boolean }>('select app.email_ja_e_membro($1, $2) as ja', [consultorioId, entrada.email]);
    if (ja.rows[0]?.ja) throw new ErroAcao('CONFLITO', 'Esta pessoa já faz parte da equipe. Para mudar o acesso, altere os papéis dela.');
    await tx.query(
      `update app.convites set revogado_em = now()
        where consultorio_id = $1 and email = $2 and aceito_em is null and revogado_em is null`,
      [consultorioId, entrada.email],
    );
    const token = gerarToken();
    const r = await tx.query<{ id: string; expira_em: Date | string }>(
      `insert into app.convites (consultorio_id, email, nome, papeis, token_hash, expira_em)
       values ($1, $2, $3, $4::app.papel_membro[], $5, now() + make_interval(hours => $6))
       returning id, expira_em`,
      [consultorioId, entrada.email, entrada.nome, literalPapeis(entrada.papeis), hashToken(token), CONVITE_VALIDADE_HORAS],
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
    // Conta nova nasce pela Admin API do Supabase (cadastro público desligado); o e-mail é UM só, nosso.
    const { link, contaNova } = await prepararLinkConvite({ token: resultado.token, email: entrada.email });
    const entregue = await entregarConvite({
      token: resultado.token,
      email: entrada.email,
      consultorioId: consultorioId ?? '',
      expiraEm: resultado.expiraEm,
      link,
      contaNova,
    });
    return { conviteId: resultado.conviteId, expiraEm: resultado.expiraEm, entregue };
  },
  // O convite existe; só a entrega falhou. O token nunca vai para a resposta.
  aposCommitFalhou: (resultado) => ({ conviteId: resultado.conviteId, expiraEm: resultado.expiraEm, entregue: false }),
});
