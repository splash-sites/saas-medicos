import type { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { hashToken } from '@/server/cripto/tokens';
import { criarBancoDeTeste } from './pglite';

/**
 * Cenário fictício: dois consultórios (A e B) e pessoas inventadas (e-mails em example.com).
 * Semeado como dono do banco (superusuário do PGlite), que ignora RLS; os gatilhos continuam valendo.
 */
export interface Cenario {
  pg: PGlite;
  A: string;
  B: string;
  usuarios: { adminA: string; medicoA: string; secretariaA: string; financeiroA: string; adminB: string; sozinho: string };
  membros: { adminA: string; medicoA: string; secretariaA: string; financeiroA: string; adminB: string };
  profissionalA: string;
  conviteA: string;
}

export async function criarUsuario(pg: PGlite, email: string, confirmado = true, convidado = false): Promise<string> {
  const id = randomUUID();
  await pg.query('insert into auth.users (id, email, email_confirmed_at, invited_at) values ($1, $2, $3, $4)', [id, email, confirmado ? new Date() : null, convidado ? new Date() : null]);
  return id;
}

export async function criarConsultorioDireto(pg: PGlite, nome: string, slug: string): Promise<string> {
  const r = await pg.query<{ id: string }>('insert into app.consultorios (nome, slug) values ($1, $2) returning id', [nome, slug]);
  return r.rows[0]!.id;
}

export async function criarMembroDireto(pg: PGlite, consultorioId: string, userId: string, papeis: string[], ativo = true): Promise<string> {
  const r = await pg.query<{ id: string }>(
    'insert into app.membros (consultorio_id, user_id, papeis, ativo) values ($1, $2, $3::app.papel_membro[], $4) returning id',
    [consultorioId, userId, `{${papeis.join(',')}}`, ativo],
  );
  return r.rows[0]!.id;
}

export async function criarConviteDireto(
  pg: PGlite,
  consultorioId: string,
  criadoPor: string,
  email: string,
  papeis: string[],
  token: string,
  extras: { expiraEmSql?: string } = {},
): Promise<string> {
  const r = await pg.query<{ id: string }>(
    `insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por, expira_em)
     values ($1, $2, $3::app.papel_membro[], $4, $5, ${extras.expiraEmSql ?? "now() + interval '24 hours'"}) returning id`,
    [consultorioId, email, `{${papeis.join(',')}}`, hashToken(token), criadoPor],
  );
  return r.rows[0]!.id;
}

export async function criarCenario(): Promise<Cenario> {
  const pg = await criarBancoDeTeste();
  const A = await criarConsultorioDireto(pg, 'Consultório Aurora (fictício)', 'aurora-ficticio');
  const B = await criarConsultorioDireto(pg, 'Consultório Boreal (fictício)', 'boreal-ficticio');
  const usuarios = {
    adminA: await criarUsuario(pg, 'admin.a@example.com'),
    medicoA: await criarUsuario(pg, 'medico.a@example.com'),
    secretariaA: await criarUsuario(pg, 'secretaria.a@example.com'),
    financeiroA: await criarUsuario(pg, 'financeiro.a@example.com'),
    adminB: await criarUsuario(pg, 'admin.b@example.com'),
    sozinho: await criarUsuario(pg, 'sozinho@example.com'),
  };
  const membros = {
    adminA: await criarMembroDireto(pg, A, usuarios.adminA, ['admin']),
    medicoA: await criarMembroDireto(pg, A, usuarios.medicoA, ['medico']),
    secretariaA: await criarMembroDireto(pg, A, usuarios.secretariaA, ['secretaria']),
    financeiroA: await criarMembroDireto(pg, A, usuarios.financeiroA, ['financeiro']),
    adminB: await criarMembroDireto(pg, B, usuarios.adminB, ['admin']),
  };
  const prof = await pg.query<{ id: string }>(
    `insert into app.profissionais (consultorio_id, membro_id, nome_exibicao, crm, uf_crm)
     values ($1, $2, 'Dra. Fictícia', '123456', 'SP') returning id`,
    [A, membros.medicoA],
  );
  const conviteA = await criarConviteDireto(pg, A, usuarios.adminA, 'pendente.a@example.com', ['secretaria'], 'token-de-teste-a');
  await pg.query(`insert into app.limites_requisicao (chave, contagem) values ('chave-de-teste', 1)`);
  return { pg, A, B, usuarios, membros, profissionalA: prof.rows[0]!.id, conviteA };
}
