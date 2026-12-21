import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarCenario, type Cenario } from '../auxiliares/cenario';
import { comoPerfil, tentar, type PerfilBanco } from '../auxiliares/pglite';

let c: Cenario;
const como = (sub: string, aal = 'aal2'): PerfilBanco => ({ sub, aal, papel: 'authenticated' });

beforeAll(async () => {
  c = await criarCenario();
  // dados também no consultório B, para a prova ter o que vazar
  await c.pg.query(
    `insert into app.profissionais (consultorio_id, nome_exibicao) values ($1, 'Dr. do Boreal')`,
    [c.B],
  );
  await c.pg.query(
    `insert into app.convites (consultorio_id, email, papeis, token_hash, criado_por)
     values ($1, 'pendente.b@example.com', '{medico}', $2, $3)`,
    [c.B, 'b'.repeat(64), c.usuarios.adminB],
  );
});
afterAll(async () => {
  await c.pg.close();
});

const TABELAS_COM_CONSULTORIO = ['membros', 'convites', 'profissionais', 'auditoria'] as const;

describe('consultório A nunca vê B (e B nunca vê A)', () => {
  for (const [rotulo, usuario, meu, outro] of [
    ['admin de A', () => c.usuarios.adminA, () => c.A, () => c.B],
    ['médico de A', () => c.usuarios.medicoA, () => c.A, () => c.B],
    ['admin de B', () => c.usuarios.adminB, () => c.B, () => c.A],
  ] as const) {
    it(`${rotulo}: nenhuma tabela devolve linha do outro consultório`, async () => {
      for (const t of TABELAS_COM_CONSULTORIO) {
        const r = await comoPerfil(c.pg, como(usuario()), (tx) =>
          tx.query<{ consultorio_id: string }>(`select consultorio_id from app.${t}`),
        );
        for (const linha of r.rows) expect(linha.consultorio_id, t).toBe(meu());
      }
      const cs = await comoPerfil(c.pg, como(usuario()), (tx) => tx.query<{ id: string }>('select id from app.consultorios'));
      expect(cs.rows.map((x) => x.id)).toEqual([meu()]);
    });

    it(`${rotulo}: busca direta por id do outro consultório devolve vazio`, async () => {
      const r1 = await tentar(c.pg, como(usuario()), 'select id from app.consultorios where id = $1', [outro()]);
      const r2 = await tentar(c.pg, como(usuario()), 'select id from app.membros where consultorio_id = $1', [outro()]);
      expect(r1.permitido).toBe(false);
      expect(r2.permitido).toBe(false);
    });
  }

  it('admin de A não altera nem apaga dados de B, nem grava dentro de B', async () => {
    const perfil = como(c.usuarios.adminA);
    expect((await tentar(c.pg, perfil, `update app.membros set ativo = false where id = $1 returning id`, [c.membros.adminB])).permitido).toBe(false);
    expect((await tentar(c.pg, perfil, `update app.consultorios set nome = 'x' where id = $1 returning id`, [c.B])).permitido).toBe(false);
    const ins = await tentar(
      c.pg,
      perfil,
      `insert into app.convites (consultorio_id, email, papeis, token_hash) values ($1, 'x@example.com', '{admin}', $2) returning id`,
      [c.B, 'c'.repeat(64)],
    );
    expect(ins.permitido).toBe(false);
    expect(ins.motivo).toBe('erro');
  });

  it('não dá para "mover" um registro de A para B trocando o consultorio_id', async () => {
    const r = await tentar(c.pg, como(c.usuarios.adminA), `update app.profissionais set consultorio_id = $2 where id = $1 returning id`, [c.profissionalA, c.B]);
    expect(r.motivo).toBe('erro'); // coluna sem permissão de update
  });

  it('a chave estrangeira composta impede profissional de A ligado a membro de B (nem como dono do banco)', async () => {
    await expect(
      c.pg.query(`insert into app.profissionais (consultorio_id, membro_id, nome_exibicao) values ($1, $2, 'Misturado')`, [c.A, c.membros.adminB]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('sem aal2 (só senha) não lê nenhuma tabela, mesmo sendo admin do próprio consultório', async () => {
    const perfil = como(c.usuarios.adminA, 'aal1');
    for (const t of ['consultorios', 'membros', 'convites', 'profissionais', 'auditoria'] as const) {
      const r = await comoPerfil(c.pg, perfil, (tx) => tx.query(`select 1 from app.${t}`));
      expect(r.rows.length, t).toBe(0);
    }
    const f = await comoPerfil(c.pg, perfil, (tx) => tx.query<{ a: boolean; b: boolean }>(`select app.eh_membro($1) as a, app.tem_papel($1, '{admin}') as b`, [c.A]));
    expect(f.rows[0]).toEqual({ a: false, b: false });
  });

  it('sem aal nenhum nas claims também não lê', async () => {
    const r = await comoPerfil(c.pg, { sub: c.usuarios.adminA, aal: '', papel: 'authenticated' }, (tx) => tx.query('select 1 from app.membros'));
    expect(r.rows.length).toBe(0);
  });

  it('membro desativado perde o acesso na hora', async () => {
    const extra = await c.pg.query<{ id: string }>(
      `insert into app.membros (consultorio_id, user_id, papeis) values ($1, $2, '{secretaria}') returning id`,
      [c.A, c.usuarios.sozinho],
    );
    const perfil = como(c.usuarios.sozinho);
    expect((await comoPerfil(c.pg, perfil, (tx) => tx.query('select 1 from app.membros'))).rows.length).toBeGreaterThan(0);
    await c.pg.query('update app.membros set ativo = false where id = $1', [extra.rows[0]!.id]);
    expect((await comoPerfil(c.pg, perfil, (tx) => tx.query('select 1 from app.membros'))).rows.length).toBe(0);
    await c.pg.query('update app.membros set ativo = true where id = $1', [extra.rows[0]!.id]);
  });

  it('consultório excluído (soft delete) some para os membros', async () => {
    const novo = await c.pg.query<{ id: string }>(`insert into app.consultorios (nome, slug) values ('Para Excluir', 'para-excluir') returning id`);
    const id = novo.rows[0]!.id;
    await c.pg.query(`insert into app.membros (consultorio_id, user_id, papeis) values ($1, $2, '{admin}')`, [id, c.usuarios.sozinho]);
    const perfil = como(c.usuarios.sozinho);
    expect((await comoPerfil(c.pg, perfil, (tx) => tx.query('select id from app.consultorios where id = $1', [id]))).rows.length).toBe(1);
    await c.pg.query('update app.consultorios set excluido_em = now() where id = $1', [id]);
    expect((await comoPerfil(c.pg, perfil, (tx) => tx.query('select id from app.consultorios where id = $1', [id]))).rows.length).toBe(0);
  });
});
