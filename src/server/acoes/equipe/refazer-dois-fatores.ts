import { refazerDoisFatoresEntrada } from '@/lib/validacao/acoes';
import { acao } from '../acao';
import { ErroAcao } from '../resultado';

/**
 * Admin pede para um membro refazer o 2FA (celular perdido). Aqui o banco só MARCA (`refazer_2fa_em`)
 * e o gatilho de `membros` audita. A remoção real do fator no Supabase Auth é feita por rotina de servidor
 * (chave de serviço, `src/server/admin/`) na fumaça com o Supabase dev. O admin não faz isso em si mesmo:
 * para o próprio admin vale o processo com a Splash (escopo 4.3).
 */
export const refazerDoisFatores = acao({
  nome: 'refazerDoisFatores',
  entrada: refazerDoisFatoresEntrada,
  escopo: 'consultorio',
  papeis: ['admin'],
  executar: async ({ entrada, tx, consultorioId }) => {
    const r = await tx.query<{ id: string }>(
      `update app.membros set refazer_2fa_em = now()
        where consultorio_id = $1 and id = $2 and ativo and user_id <> (select auth.uid())
        returning id`,
      [consultorioId, entrada.membroId],
    );
    if (r.rows.length === 0) throw new ErroAcao('NAO_ENCONTRADO');
    return { membroId: entrada.membroId };
  },
});
