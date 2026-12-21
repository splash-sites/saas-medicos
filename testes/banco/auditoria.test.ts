import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarCenario, type Cenario } from '../auxiliares/cenario';
import { comoAnonimo, comoPerfil, comoServico, tentar, type PerfilBanco } from '../auxiliares/pglite';

let c: Cenario;
const como = (sub: string, aal = 'aal2'): PerfilBanco => ({ sub, aal, papel: 'authenticated' });

beforeAll(async () => {
  c = await criarCenario();
});
afterAll(async () => {
  await c.pg.close();
});

describe('auditoria é append-only', () => {
  it('o cenário gerou registros automáticos pelo gatilho de membros', async () => {
    const r = await c.pg.query<{ n: number }>(`select count(*)::int as n from app.auditoria where entidade = 'membros' and acao = 'criar'`);
    expect(r.rows[0]!.n).toBe(5);
  });

  it('update é recusado por gatilho até para o dono do banco (superusuário)', async () => {
    await expect(c.pg.query(`update app.auditoria set entidade = 'x'`)).rejects.toMatchObject({ code: 'AU001' });
  });
  it('delete é recusado por gatilho até para o dono do banco', async () => {
    await expect(c.pg.query('delete from app.auditoria')).rejects.toMatchObject({ code: 'AU001' });
  });
  it('truncate é recusado por gatilho até para o dono do banco', async () => {
    await expect(c.pg.query('truncate app.auditoria')).rejects.toMatchObject({ code: 'AU001' });
  });

  it('nenhum papel (anon, authenticated, service_role, public) tem insert, update, delete ou truncate', async () => {
    for (const papel of ['anon', 'authenticated', 'service_role', 'public']) {
      for (const priv of ['insert', 'update', 'delete', 'truncate']) {
        const r = await c.pg.query<{ ok: boolean }>(`select has_table_privilege($1, 'app.auditoria', $2) as ok`, [papel, priv]);
        expect(r.rows[0]!.ok, `${papel} ${priv}`).toBe(false);
      }
    }
  });

  it('admin, anon e service_role recebem "permission denied" ao tentar alterar ou apagar', async () => {
    const admin = como(c.usuarios.adminA);
    for (const sql of [`update app.auditoria set entidade = 'x'`, 'delete from app.auditoria', 'truncate app.auditoria']) {
      const r = await tentar(c.pg, admin, sql);
      expect(r.codigo, sql).toBe('42501');
    }
    await expect(comoServico(c.pg, (tx) => tx.query('delete from app.auditoria'))).rejects.toMatchObject({ code: '42501' });
    await expect(comoAnonimo(c.pg, (tx) => tx.query('select 1 from app.auditoria'))).rejects.toMatchObject({ code: '42501' });
  });

  it('só o admin do consultório lê a auditoria, e só a do próprio consultório', async () => {
    const admin = await comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query<{ consultorio_id: string }>('select consultorio_id from app.auditoria'));
    expect(admin.rows.length).toBeGreaterThan(0);
    expect(new Set(admin.rows.map((x) => x.consultorio_id))).toEqual(new Set([c.A]));
    for (const quem of [c.usuarios.medicoA, c.usuarios.secretariaA, c.usuarios.financeiroA]) {
      const r = await comoPerfil(c.pg, como(quem), (tx) => tx.query('select 1 from app.auditoria'));
      expect(r.rows.length).toBe(0);
    }
  });
});

describe('app.registrar_auditoria', () => {
  it('membro registra evento no próprio consultório; o ator vem do token', async () => {
    await comoPerfil(c.pg, como(c.usuarios.medicoA), (tx) =>
      tx.query(`select app.registrar_auditoria($1, 'ver', 'teste', null, '{"origem":"teste"}'::jsonb)`, [c.A]),
    );
    const r = await c.pg.query<{ ator_user_id: string; ator_tipo: string }>(`select ator_user_id, ator_tipo from app.auditoria where entidade = 'teste'`);
    expect(r.rows).toEqual([{ ator_user_id: c.usuarios.medicoA, ator_tipo: 'membro' }]);
  });

  it('recusa quem não é membro do consultório informado', async () => {
    await expect(
      comoPerfil(c.pg, como(c.usuarios.adminB), (tx) => tx.query(`select app.registrar_auditoria($1, 'ver', 'x', null)`, [c.A])),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('recusa sem aal2', async () => {
    await expect(
      comoPerfil(c.pg, como(c.usuarios.adminA, 'aal1'), (tx) => tx.query(`select app.registrar_auditoria($1, 'ver', 'x', null)`, [c.A])),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('recusa chaves de dado pessoal em "detalhes"', async () => {
    for (const chave of ['nome', 'cpf', 'email', 'telefone', 'token', 'senha', 'conteudo']) {
      await expect(
        comoPerfil(c.pg, como(c.usuarios.adminA), (tx) =>
          tx.query(`select app.registrar_auditoria($1, 'ver', 'x', null, jsonb_build_object($2::text, 'x'))`, [c.A, chave]),
        ),
        chave,
      ).rejects.toMatchObject({ code: '22023' });
    }
  });

  it('recusa ação fora da lista de 6 (inclusive login_falhou e portal_*) e consultório nulo (I-2)', async () => {
    for (const acao of ['inventada', 'login_falhou', 'mfa_falhou', 'portal_acesso', 'portal_falhou', 'portal_bloqueado', 'login']) {
      await expect(
        comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query(`select app.registrar_auditoria($1, $2, 'x', null)`, [c.A, acao])),
        acao,
      ).rejects.toMatchObject({ code: '22023' });
    }
    await expect(
      comoPerfil(c.pg, como(c.usuarios.sozinho), (tx) => tx.query(`select app.registrar_auditoria(null, 'excluir', 'qualquer', null)`)),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('evento sem consultório só entra pela função do serviço', async () => {
    await expect(
      comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query(`select app.registrar_auditoria_sistema(null, 'sistema', 'login_falhou', 'sessao', null)`)),
    ).rejects.toMatchObject({ code: '42501' });
    await comoServico(c.pg, (tx) => tx.query(`select app.registrar_auditoria_sistema(null, 'sistema', 'login_falhou', 'sessao', null, '{"origem":"teste"}')`));
    const r = await c.pg.query<{ ator_tipo: string; ator_user_id: string | null; consultorio_id: string | null }>(`select ator_tipo, ator_user_id, consultorio_id from app.auditoria where acao = 'login_falhou'`);
    expect(r.rows).toEqual([{ ator_tipo: 'sistema', ator_user_id: null, consultorio_id: null }]);
    await expect(comoServico(c.pg, (tx) => tx.query(`select app.registrar_auditoria_sistema(null, 'membro', 'login_falhou', 'sessao', null)`))).rejects.toMatchObject({ code: '22023' });
    // nenhum consultório lê evento sem consultório
    const lido = await comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query(`select 1 from app.auditoria where acao = 'login_falhou'`));
    expect(lido.rows).toHaveLength(0);
  });

  it('anon não executa as funções de auditoria', async () => {
    await expect(comoAnonimo(c.pg, (tx) => tx.query(`select app.registrar_auditoria(null, 'ver', 'x', null)`))).rejects.toMatchObject({ code: '42501' });
  });
});

describe('gatilho de auditoria em membros', () => {
  it('registra criar, alterar (só nomes de campos) e excluir', async () => {
    const u = c.usuarios.sozinho;
    const m = await c.pg.query<{ id: string }>(`insert into app.membros (consultorio_id, user_id, papeis) values ($1, $2, '{financeiro}') returning id`, [c.A, u]);
    const id = m.rows[0]!.id;
    await comoPerfil(c.pg, como(c.usuarios.adminA), (tx) => tx.query(`update app.membros set papeis = '{medico}', ativo = false where id = $1`, [id]));
    await c.pg.query('delete from app.membros where id = $1', [id]);
    const r = await c.pg.query<{ acao: string; detalhes: Record<string, unknown>; ator_tipo: string; ator_user_id: string | null }>(
      `select acao, detalhes, ator_tipo, ator_user_id from app.auditoria where entidade = 'membros' and entidade_id = $1 order by id`,
      [id],
    );
    expect(r.rows.map((x) => x.acao)).toEqual(['criar', 'alterar', 'excluir']);
    expect(r.rows[1]!.detalhes).toMatchObject({ campos: ['papeis', 'ativo'] });
    expect(r.rows[1]!.ator_user_id).toBe(c.usuarios.adminA);
    expect(r.rows[0]!.ator_tipo).toBe('sistema'); // semeado pelo dono, sem usuário
  });

  it('alteração sem mudança relevante não gera registro', async () => {
    const antes = await c.pg.query<{ n: number }>('select count(*)::int as n from app.auditoria');
    await c.pg.query(`update app.membros set atualizado_em = now() where id = $1`, [c.membros.medicoA]);
    const depois = await c.pg.query<{ n: number }>('select count(*)::int as n from app.auditoria');
    expect(depois.rows[0]!.n).toBe(antes.rows[0]!.n);
  });
});
