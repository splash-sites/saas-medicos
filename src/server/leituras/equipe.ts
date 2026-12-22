import 'server-only';
import type { ConsultorioResumo, DadosEquipe } from '@/lib/tipos-equipe';
import type { Papel } from '@/lib/validacao/comum';
import { comoUsuario } from '../db/como-usuario';
import type { Banco, Identidade } from '../db/tipos';

/**
 * Leituras das telas (só SELECT, sempre como o usuário, então o RLS decide o que aparece). Não são Server
 * Actions: nada aqui grava. Acrescentadas pelo Caio porque a fatia de servidor só tinha ações de escrita.
 */

const iso = (valor: Date | string | null): string | null => (valor === null ? null : new Date(valor).toISOString());

/** Consultórios em que a pessoa é membro ATIVO, com os papéis dela em cada um. */
export async function consultoriosDoUsuario(banco: Banco, identidade: Identidade): Promise<(ConsultorioResumo & { nomeMembro: string | null })[]> {
  return comoUsuario(banco, identidade, async (tx) => {
    const r = await tx.query<{ id: string; nome: string; papeis: Papel[]; nome_membro: string | null }>(
      `select c.id, c.nome, m.papeis::text[] as papeis, m.nome as nome_membro
         from app.membros m
         join app.consultorios c on c.id = m.consultorio_id
        where m.user_id = (select auth.uid()) and m.ativo and c.excluido_em is null
        order by c.nome, c.id`,
    );
    return r.rows.map((l) => ({ id: l.id, nome: l.nome, papeis: l.papeis, nomeMembro: l.nome_membro }));
  });
}

/** Equipe e convites pendentes do consultório. Convite só aparece para admin (RLS); quem não é admin recebe lista vazia. */
export async function carregarEquipe(banco: Banco, identidade: Identidade, consultorioId: string): Promise<DadosEquipe> {
  return comoUsuario(banco, identidade, async (tx) => {
    const membros = await tx.query<{
      id: string;
      nome: string | null;
      papeis: Papel[];
      ativo: boolean;
      eu_mesmo: boolean;
      refazer_2fa_em: Date | string | null;
    }>(
      `select id, nome, papeis::text[] as papeis, ativo, (user_id = (select auth.uid())) as eu_mesmo, refazer_2fa_em
         from app.membros
        where consultorio_id = $1
        order by ativo desc, lower(coalesce(nome, '')), criado_em, id`,
      [consultorioId],
    );
    const convites = await tx.query<{ id: string; email: string; nome: string | null; papeis: Papel[]; expira_em: Date | string }>(
      `select id, email, nome, papeis::text[] as papeis, expira_em
         from app.convites
        where consultorio_id = $1 and aceito_em is null and revogado_em is null and expira_em > now()
        order by criado_em, id`,
      [consultorioId],
    );
    // E-mail só para admin (a função confere o papel); para os demais volta vazio e a tela segue sem e-mail.
    const emails = await tx.query<{ membro_id: string; email: string }>('select membro_id, email from app.emails_da_equipe($1)', [consultorioId]);
    const emailDe = new Map(emails.rows.map((e) => [e.membro_id, e.email]));
    return {
      membros: membros.rows.map((m) => ({
        id: m.id,
        ...(emailDe.has(m.id) ? { email: emailDe.get(m.id)! } : {}),
        nome: m.nome,
        papeis: m.papeis,
        ativo: m.ativo,
        euMesmo: m.eu_mesmo,
        refazer2faEm: iso(m.refazer_2fa_em),
      })),
      convites: convites.rows.map((c) => ({ id: c.id, email: c.email, nome: c.nome, papeis: c.papeis, expiraEm: iso(c.expira_em) ?? '' })),
      agora: new Date().toISOString(),
    };
  });
}
