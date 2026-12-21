import { describe, expect, it } from 'vitest';
import { refazerDoisFatores } from '@/server/acoes';
import { criarMembroDireto, criarUsuario } from '../../auxiliares/cenario';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();
let n = 0;
async function novoMembro(ativo = true) {
  const user = await criarUsuario(amb.c.pg, `membro.2fa.${++n}@example.com`);
  return { user, id: await criarMembroDireto(amb.c.pg, amb.c.A, user, ['medico'], ativo) };
}
const marcado = async (id: string) =>
  (await amb.c.pg.query<{ refazer_2fa_em: Date | null }>('select refazer_2fa_em from app.membros where id = $1', [id])).rows[0]!.refazer_2fa_em !== null;

describe('refazerDoisFatores', () => {
  it('1 sucesso: admin marca o membro; o gatilho audita com o admin como ator (o reset real fica para a fumaça)', async () => {
    const m = await novoMembro();
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await refazerDoisFatores({ membroId: m.id })).toEqual({ ok: true, dados: { membroId: m.id } });
    expect(await marcado(m.id)).toBe(true);
    const aud = await amb.c.pg.query<{ detalhes: { campos: string[] }; ator_user_id: string }>(
      `select detalhes, ator_user_id from app.auditoria where entidade = 'membros' and entidade_id = $1 and acao = 'alterar'`, [m.id]);
    expect(aud.rows).toHaveLength(1);
    expect(aud.rows[0]!.detalhes.campos).toEqual(['refazer_2fa']);
    expect(aud.rows[0]!.ator_user_id).toBe(amb.c.usuarios.adminA);
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA também', async () => {
    const m = await novoMembro();
    expect(await refazerDoisFatores({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A, 'aal1');
    expect(await refazerDoisFatores({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(await marcado(m.id)).toBe(false);
  });

  it('3 papel errado: médico, secretária e financeiro recebem recusa', async () => {
    const m = await novoMembro();
    for (const quem of [amb.c.usuarios.medicoA, amb.c.usuarios.secretariaA, amb.c.usuarios.financeiroA]) {
      amb.sessao.entrar(quem, amb.c.A);
      expect(await refazerDoisFatores({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
    }
    expect(await marcado(m.id)).toBe(false);
  });

  it('4 outro consultório: membro de B (ou A visto por admin de B) dá "não encontrado" e nada é marcado', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await refazerDoisFatores({ membroId: amb.c.membros.adminB })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    const m = await novoMembro();
    amb.sessao.entrar(amb.c.usuarios.adminB, amb.c.A);
    expect(await refazerDoisFatores({ membroId: m.id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await marcado(m.id)).toBe(false);
    expect(await marcado(amb.c.membros.adminB)).toBe(false);
  });

  it('5 entrada inválida: id fora do formato ou campo extra', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    for (const ruim of [undefined, {}, { membroId: 'x' }, { membroId: 9 }, { membroId: amb.c.membros.medicoA, extra: true }]) {
      expect(await refazerDoisFatores(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(amb.banco.aberturas).toBe(0);
  });

  it('regras: o admin não pede para si mesmo (vale o processo com a Splash) nem para membro desativado', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await refazerDoisFatores({ membroId: amb.c.membros.adminA })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    const inativo = await novoMembro(false);
    expect(await refazerDoisFatores({ membroId: inativo.id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await contar(amb.c, 'select 1 from app.membros where refazer_2fa_em is not null and id in ($1, $2)', [amb.c.membros.adminA, inativo.id])).toBe(0);
  });
});
