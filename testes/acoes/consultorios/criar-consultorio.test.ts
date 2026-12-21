import { describe, expect, it } from 'vitest';
import { criarConsultorio } from '@/server/acoes';
import { criarUsuario } from '../../auxiliares/cenario';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();
const entrada = (slug: string) => ({ nome: 'Clínica Horizonte (fictícia)', slug, fuso: 'America/Sao_Paulo' });
let n = 0;
const slugNovo = () => `horizonte-${++n}-${Math.random().toString(36).slice(2, 7)}`;

describe('criarConsultorio', () => {
  it('1 sucesso: cria o consultório, quem criou vira admin, vira o ativo e fica na auditoria', async () => {
    const user = await criarUsuario(amb.c.pg, 'nova.dona@example.com');
    amb.sessao.entrar(user);
    const r = await criarConsultorio(entrada(slugNovo()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const id = r.dados.consultorioId;
    expect(amb.sessao.ativo).toBe(id);
    const m = await amb.c.pg.query<{ papeis: string[]; ativo: boolean }>(`select papeis::text[] as papeis, ativo from app.membros where consultorio_id = $1 and user_id = $2`, [id, user]);
    expect(m.rows).toEqual([{ papeis: ['admin'], ativo: true }]);
    const aud = await amb.c.pg.query<{ acao: string; entidade: string; ator_user_id: string }>(
      `select acao, entidade, ator_user_id from app.auditoria where consultorio_id = $1 and entidade = 'consultorios'`,
      [id],
    );
    expect(aud.rows).toEqual([{ acao: 'criar', entidade: 'consultorios', ator_user_id: user }]);
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA (aal1) também recusa', async () => {
    expect(await criarConsultorio(entrada(slugNovo()))).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    const user = await criarUsuario(amb.c.pg, 'sem.mfa@example.com');
    amb.sessao.entrar(user, null, 'aal1');
    expect(await criarConsultorio(entrada(slugNovo()))).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
  });

  it('3 papel errado: a ação não depende de papel; papel baixo em outro consultório não muda nada nele, e o limite de 5 por hora vale', async () => {
    amb.sessao.entrar(amb.c.usuarios.secretariaA);
    expect((await criarConsultorio(entrada(slugNovo()))).ok).toBe(true);
    const papeisNoA = await amb.c.pg.query<{ papeis: string[] }>(`select papeis::text[] as papeis from app.membros where id = $1`, [amb.c.membros.secretariaA]);
    expect(papeisNoA.rows[0]!.papeis).toEqual(['secretaria']);
    const oks: boolean[] = [];
    for (let i = 0; i < 4; i++) oks.push((await criarConsultorio(entrada(slugNovo()))).ok);
    expect(oks.every(Boolean)).toBe(true);
    expect(await criarConsultorio(entrada(slugNovo()))).toMatchObject({ ok: false, erro: { codigo: 'LIMITE_EXCEDIDO' } });
  });

  it('4 outro consultório: endereço já usado por outro consultório dá conflito, sem revelar nem alterar o dono', async () => {
    const user = await criarUsuario(amb.c.pg, 'curioso@example.com');
    amb.sessao.entrar(user);
    const antes = await contar(amb.c, 'select id from app.consultorios');
    const r = await criarConsultorio(entrada('aurora-ficticio'));
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'CONFLITO' } });
    expect(JSON.stringify(r)).not.toContain(amb.c.A);
    expect(await contar(amb.c, 'select id from app.consultorios')).toBe(antes);
    expect(amb.sessao.ativo).toBeNull();
    expect(await contar(amb.c, 'select id from app.membros where user_id = $1', [user])).toBe(0);
  });

  it('5 entrada inválida: nome curto, endereço ruim, fuso falso, campo extra, tipos errados', async () => {
    amb.sessao.entrar(amb.c.usuarios.sozinho);
    const ruins: unknown[] = [
      undefined, null, 'texto', {},
      { nome: 'x', slug: 'ok-slug' },
      { nome: 'Clínica', slug: 'Slug Ruim' },
      { nome: 'Clínica', slug: 'ok-slug', fuso: 'Marte/Olympus' },
      { nome: 'Clínica', slug: 'ok-slug', admin: true },
      { nome: 123, slug: 'ok-slug' },
      { nome: 'a'.repeat(121), slug: 'ok-slug' },
      { nome: 'Clínica', slug: "'; drop table app.membros; --" },
    ];
    for (const ruim of ruins) {
      expect(await criarConsultorio(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(amb.banco.aberturas).toBe(0);
  });

  it('fuso padrão: America/Sao_Paulo quando não informado', async () => {
    const user = await criarUsuario(amb.c.pg, 'fuso.padrao@example.com');
    amb.sessao.entrar(user);
    const r = await criarConsultorio({ nome: 'Clínica Sem Fuso', slug: slugNovo() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const f = await amb.c.pg.query<{ fuso: string }>('select fuso from app.consultorios where id = $1', [r.dados.consultorioId]);
    expect(f.rows[0]!.fuso).toBe('America/Sao_Paulo');
  });
});

describe('criarConsultorio: nome do administrador', () => {
  it('o nome informado fica na linha do membro (coluna própria)', async () => {
    const user = await criarUsuario(amb.c.pg, 'admin.com.nome@example.com');
    amb.sessao.entrar(user);
    const r = await criarConsultorio({ nome: 'Clínica Com Nome', slug: `com-nome-${Math.random().toString(36).slice(2, 7)}`, nomeAdmin: 'Dra. Exemplo' });
    expect(r.ok).toBe(true);
    expect(await contar(amb.c, `select 1 from app.membros where user_id = $1 and nome = 'Dra. Exemplo'`, [user])).toBe(1);
    expect(await criarConsultorio({ nome: 'Clínica', slug: 'outro-slug-ok', nomeAdmin: 'x' })).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
  });
});
