import { describe, expect, it } from 'vitest';
import { desativarMembro, trocarConsultorioAtivo } from '@/server/acoes';
import { criarMembroDireto, criarUsuario } from '../../auxiliares/cenario';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();
let n = 0;
async function novoMembro(papeis = ['secretaria']) {
  const user = await criarUsuario(amb.c.pg, `membro.desativar.${++n}@example.com`);
  return { user, id: await criarMembroDireto(amb.c.pg, amb.c.A, user, papeis) };
}
const ativoDe = async (id: string) => (await amb.c.pg.query<{ ativo: boolean }>('select ativo from app.membros where id = $1', [id])).rows[0]!.ativo;

describe('desativarMembro', () => {
  it('1 sucesso: admin desativa; o membro perde o acesso na hora; auditoria pelo gatilho', async () => {
    const m = await novoMembro();
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await desativarMembro({ membroId: m.id })).toEqual({ ok: true, dados: { membroId: m.id } });
    expect(await ativoDe(m.id)).toBe(false);
    expect(await contar(amb.c, `select 1 from app.auditoria where entidade = 'membros' and entidade_id = $1 and acao = 'alterar' and ator_user_id = $2`, [m.id, amb.c.usuarios.adminA])).toBe(1);
    amb.sessao.entrar(m.user, null);
    expect(await trocarConsultorioAtivo({ consultorioId: amb.c.A })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA também', async () => {
    const m = await novoMembro();
    expect(await desativarMembro({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A, 'aal1');
    expect(await desativarMembro({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(await ativoDe(m.id)).toBe(true);
  });

  it('3 papel errado: médico, secretária e financeiro recebem recusa', async () => {
    const m = await novoMembro();
    for (const quem of [amb.c.usuarios.medicoA, amb.c.usuarios.secretariaA, amb.c.usuarios.financeiroA]) {
      amb.sessao.entrar(quem, amb.c.A);
      expect(await desativarMembro({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
    }
    expect(await ativoDe(m.id)).toBe(true);
  });

  it('4 outro consultório: admin de A não desativa membro de B; admin de B com A forjado não desativa membro de A', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await desativarMembro({ membroId: amb.c.membros.adminB })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    const m = await novoMembro();
    amb.sessao.entrar(amb.c.usuarios.adminB, amb.c.A);
    expect(await desativarMembro({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await ativoDe(amb.c.membros.adminB)).toBe(true);
    expect(await ativoDe(m.id)).toBe(true);
  });

  it('5 entrada inválida: id fora do formato, vazio ou com campo extra', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    for (const ruim of [undefined, {}, { membroId: 'abc' }, { membroId: 3 }, { membroId: amb.c.membros.medicoA, motivo: 'x' }, { membroId: "1'; --" }]) {
      expect(await desativarMembro(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(amb.banco.aberturas).toBe(0);
  });

  it('regras: o último admin não é desativado; quem já está desativado dá "não encontrado"', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await desativarMembro({ membroId: amb.c.membros.adminA });
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'CONFLITO' } });
    expect(await ativoDe(amb.c.membros.adminA)).toBe(true);
    const m = await novoMembro();
    expect((await desativarMembro({ membroId: m.id })).ok).toBe(true);
    expect(await desativarMembro({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
  });
});
