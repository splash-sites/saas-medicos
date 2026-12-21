import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarCenario, type Cenario } from '../auxiliares/cenario';
import { tentar, type PerfilBanco } from '../auxiliares/pglite';

/**
 * Matriz de RLS: tabela x perfil x operação -> permitido ou negado. É o espelho da seção 2.5 do escopo.
 * Qualquer mudança de permissão começa por esta tabela. O primeiro teste garante que NENHUMA célula ficou
 * sem expectativa (100% das células); os demais executam cada uma contra o banco de verdade.
 */
const TABELAS = ['consultorios', 'membros', 'convites', 'profissionais', 'auditoria', 'limites_requisicao'] as const;
const PERFIS = ['admin', 'medico', 'secretaria', 'financeiro', 'admin_sem_aal2', 'admin_de_outro_consultorio', 'anon', 'service_role'] as const;
const OPS = ['L', 'C', 'A', 'E'] as const;

type Tabela = (typeof TABELAS)[number];
type Perfil = (typeof PERFIS)[number];
type Op = (typeof OPS)[number];

/** Operações permitidas por perfil e tabela. Tudo o que não está listado é NEGADO. */
const PERMITIDO: Record<Tabela, Partial<Record<Perfil, readonly Op[]>>> = {
  consultorios: { admin: ['L', 'A'], medico: ['L'], secretaria: ['L'], financeiro: ['L'] },
  membros: { admin: ['L', 'A'], medico: ['L'], secretaria: ['L'], financeiro: ['L'] },
  convites: { admin: ['L', 'C', 'A'] },
  profissionais: { admin: ['L', 'C', 'A'], medico: ['L'], secretaria: ['L'], financeiro: ['L'] },
  auditoria: { admin: ['L'] },
  limites_requisicao: {},
};

let c: Cenario;
let ids: { novoUsuario: string };

beforeAll(async () => {
  c = await criarCenario();
  ids = { novoUsuario: c.usuarios.sozinho };
});
afterAll(async () => {
  await c.pg.close();
});

function perfil(p: Perfil): PerfilBanco {
  switch (p) {
    case 'admin':
      return { sub: c.usuarios.adminA, aal: 'aal2', papel: 'authenticated' };
    case 'medico':
      return { sub: c.usuarios.medicoA, aal: 'aal2', papel: 'authenticated' };
    case 'secretaria':
      return { sub: c.usuarios.secretariaA, aal: 'aal2', papel: 'authenticated' };
    case 'financeiro':
      return { sub: c.usuarios.financeiroA, aal: 'aal2', papel: 'authenticated' };
    case 'admin_sem_aal2':
      return { sub: c.usuarios.adminA, aal: 'aal1', papel: 'authenticated' };
    case 'admin_de_outro_consultorio':
      return { sub: c.usuarios.adminB, aal: 'aal2', papel: 'authenticated' };
    case 'anon':
      return { sub: null, aal: 'aal1', papel: 'anon' };
    case 'service_role':
      return { sub: null, aal: 'aal2', papel: 'service_role' };
  }
}

/** Uma instrução por célula, SEMPRE sobre dados do consultório A. */
function instrucao(t: Tabela, op: Op): { sql: string; params: unknown[] } {
  const hash = 'a'.repeat(64);
  const mapa: Record<Tabela, Record<Op, { sql: string; params: unknown[] }>> = {
    consultorios: {
      L: { sql: 'select id from app.consultorios where id = $1', params: [c.A] },
      C: { sql: `insert into app.consultorios (nome, slug) values ('Novo Fictício', 'novo-ficticio') returning id`, params: [] },
      A: { sql: `update app.consultorios set nome = 'Renomeado' where id = $1 returning id`, params: [c.A] },
      E: { sql: 'delete from app.consultorios where id = $1 returning id', params: [c.A] },
    },
    membros: {
      L: { sql: 'select id from app.membros where consultorio_id = $1', params: [c.A] },
      C: {
        sql: `insert into app.membros (consultorio_id, user_id, papeis) values ($1, $2, '{medico}') returning id`,
        params: [c.A, ids.novoUsuario],
      },
      A: { sql: 'update app.membros set ve_agenda_de_todos = true where id = $1 returning id', params: [c.membros.medicoA] },
      E: { sql: 'delete from app.membros where id = $1 returning id', params: [c.membros.secretariaA] },
    },
    convites: {
      L: { sql: 'select id from app.convites where consultorio_id = $1', params: [c.A] },
      C: {
        sql: `insert into app.convites (consultorio_id, email, papeis, token_hash) values ($1, 'novo@example.com', '{medico}', $2) returning id`,
        params: [c.A, hash],
      },
      A: { sql: 'update app.convites set revogado_em = now() where id = $1 returning id', params: [c.conviteA] },
      E: { sql: 'delete from app.convites where id = $1 returning id', params: [c.conviteA] },
    },
    profissionais: {
      L: { sql: 'select id from app.profissionais where consultorio_id = $1', params: [c.A] },
      C: { sql: `insert into app.profissionais (consultorio_id, nome_exibicao) values ($1, 'Dr. Inventado') returning id`, params: [c.A] },
      A: { sql: 'update app.profissionais set ativo = false where id = $1 returning id', params: [c.profissionalA] },
      E: { sql: 'delete from app.profissionais where id = $1 returning id', params: [c.profissionalA] },
    },
    auditoria: {
      L: { sql: 'select id from app.auditoria where consultorio_id = $1', params: [c.A] },
      C: {
        sql: `insert into app.auditoria (consultorio_id, ator_tipo, acao, entidade) values ($1, 'membro', 'criar', 'teste') returning id`,
        params: [c.A],
      },
      A: { sql: `update app.auditoria set entidade = 'adulterado' where consultorio_id = $1 returning id`, params: [c.A] },
      E: { sql: 'delete from app.auditoria where consultorio_id = $1 returning id', params: [c.A] },
    },
    limites_requisicao: {
      L: { sql: 'select chave from app.limites_requisicao', params: [] },
      C: { sql: `insert into app.limites_requisicao (chave, contagem) values ('outra-chave', 1) returning chave`, params: [] },
      A: { sql: `update app.limites_requisicao set contagem = 99 where chave = 'chave-de-teste' returning chave`, params: [] },
      E: { sql: `delete from app.limites_requisicao where chave = 'chave-de-teste' returning chave`, params: [] },
    },
  };
  return mapa[t][op];
}

describe('matriz de RLS', () => {
  it('cobre 100% das células tabela x perfil x operação (nenhuma sem expectativa)', () => {
    let celulas = 0;
    for (const t of TABELAS) {
      expect(Object.keys(PERMITIDO[t]).every((p) => (PERFIS as readonly string[]).includes(p))).toBe(true);
      for (const p of PERFIS) {
        for (const op of OPS) {
          expect(instrucao(t, op)).toBeDefined();
          celulas += 1;
        }
        void p;
      }
    }
    expect(celulas).toBe(TABELAS.length * PERFIS.length * OPS.length);
    expect(celulas).toBe(192);
  });

  for (const t of TABELAS) {
    describe(`app.${t}`, () => {
      for (const p of PERFIS) {
        for (const op of OPS) {
          const esperado = (PERMITIDO[t][p] ?? []).includes(op);
          it(`${p} ${op}: ${esperado ? 'permitido' : 'negado'}`, async () => {
            const { sql, params } = instrucao(t, op);
            const r = await tentar(c.pg, perfil(p), sql, params);
            expect(r.permitido, `${t} ${p} ${op}: ${r.motivo} ${r.mensagem ?? ''}`).toBe(esperado);
            // M-4: negado só vale se for "zero linhas" ou permissão negada (42501), nunca um erro qualquer.
            if (!esperado) expect(r.motivo === 'zero' || r.codigo === '42501', `${t} ${p} ${op}: recusa por motivo errado (${r.codigo} ${r.mensagem})`).toBe(true);
          });
        }
      }
    });
  }

  it('o cenário não foi alterado pela matriz (tudo desfeito com rollback)', async () => {
    const r = await c.pg.query<{ n: number }>('select count(*)::int as n from app.membros');
    expect(r.rows[0]!.n).toBe(5);
    const a = await c.pg.query<{ n: number }>(`select count(*)::int as n from app.auditoria where entidade = 'adulterado'`);
    expect(a.rows[0]!.n).toBe(0);
  });

  it('usuário comum (aal2) com sub desconhecido não vê nada', async () => {
    const r = await tentar(c.pg, { sub: randomUUID(), aal: 'aal2', papel: 'authenticated' }, 'select id from app.consultorios');
    expect(r.permitido).toBe(false);
  });

  // M-5: colunas sem grant. O admin é o perfil mais forte e mesmo assim não altera estas.
  const COLUNAS_PROIBIDAS: [string, string, unknown[]][] = [
    ['consultorios.slug', `update app.consultorios set slug = 'trocado' where id = $1 returning id`, [() => c.A]],
    ['consultorios.excluido_em', `update app.consultorios set excluido_em = now() where id = $1 returning id`, [() => c.A]],
    ['consultorios.id', `update app.consultorios set id = gen_random_uuid() where id = $1 returning id`, [() => c.A]],
    ['membros.user_id', `update app.membros set user_id = $2 where id = $1 returning id`, [() => c.membros.medicoA, () => c.usuarios.sozinho]],
    ['membros.consultorio_id', `update app.membros set consultorio_id = $2 where id = $1 returning id`, [() => c.membros.medicoA, () => c.B]],
    ['convites.token_hash', `update app.convites set token_hash = $2 where id = $1 returning id`, [() => c.conviteA, () => 'b'.repeat(64)]],
    ['convites.aceito_em', `update app.convites set aceito_em = now() where id = $1 returning id`, [() => c.conviteA]],
    ['convites.consultorio_id', `update app.convites set consultorio_id = $2 where id = $1 returning id`, [() => c.conviteA, () => c.B]],
    ['profissionais.consultorio_id', `update app.profissionais set consultorio_id = $2 where id = $1 returning id`, [() => c.profissionalA, () => c.B]],
  ];
  for (const [rotulo, sql, params] of COLUNAS_PROIBIDAS) {
    it(`admin A em coluna sem permissão: ${rotulo} -> 42501`, async () => {
      const valores = params.map((p) => (typeof p === 'function' ? (p as () => unknown)() : p));
      const r = await tentar(c.pg, perfil('admin'), sql, valores);
      expect(r.codigo, `${rotulo}: ${r.mensagem}`).toBe('42501');
    });
  }
});
