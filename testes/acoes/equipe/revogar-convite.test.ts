import { describe, expect, it } from 'vitest';
import { revogarConvite } from '@/server/acoes';
import { criarConviteDireto } from '../../auxiliares/cenario';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();
let n = 0;
async function novoConvite(consultorio = amb.c.A, criador = amb.c.usuarios.adminA) {
  return criarConviteDireto(amb.c.pg, consultorio, criador, `revogar.${++n}@example.com`, ['secretaria'], `token-revogar-${n}-${'x'.repeat(10)}`);
}
const revogadoEm = async (id: string) => (await amb.c.pg.query<{ r: Date | null }>('select revogado_em as r from app.convites where id = $1', [id])).rows[0]!.r;

describe('revogarConvite', () => {
  it('1 sucesso: admin cancela convite pendente; fica revogado e na auditoria', async () => {
    const id = await novoConvite();
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await revogarConvite({ conviteId: id })).toEqual({ ok: true, dados: { conviteId: id } });
    expect(await revogadoEm(id)).not.toBeNull();
    expect(await contar(amb.c, `select 1 from app.auditoria where entidade = 'convites' and entidade_id = $1 and acao = 'alterar' and ator_user_id = $2`, [id, amb.c.usuarios.adminA])).toBe(1);
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA também', async () => {
    const id = await novoConvite();
    expect(await revogarConvite({ conviteId: id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A, 'aal1');
    expect(await revogarConvite({ conviteId: id })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(await revogadoEm(id)).toBeNull();
  });

  it('3 papel errado: médico, secretária e financeiro não cancelam convite', async () => {
    const id = await novoConvite();
    for (const quem of [amb.c.usuarios.medicoA, amb.c.usuarios.secretariaA, amb.c.usuarios.financeiroA]) {
      amb.sessao.entrar(quem, amb.c.A);
      expect(await revogarConvite({ conviteId: id })).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
    }
    expect(await revogadoEm(id)).toBeNull();
  });

  it('4 outro consultório: convite de B por id direto, ou consultório A forjado por admin de B, dá "não encontrado"', async () => {
    const deB = await novoConvite(amb.c.B, amb.c.usuarios.adminB);
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await revogarConvite({ conviteId: deB })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    const deA = await novoConvite();
    amb.sessao.entrar(amb.c.usuarios.adminB, amb.c.A);
    expect(await revogarConvite({ conviteId: deA })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await revogadoEm(deA)).toBeNull();
    expect(await revogadoEm(deB)).toBeNull();
  });

  it('5 entrada inválida: sem id, id fora do formato, campo extra', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    for (const ruim of [undefined, {}, { conviteId: 'x' }, { conviteId: 123 }, { conviteId: amb.c.conviteA, consultorioId: amb.c.B }]) {
      expect(await revogarConvite(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(amb.banco.aberturas).toBe(0);
  });

  it('regra: convite já revogado não é revogado de novo (não encontrado)', async () => {
    const id = await novoConvite();
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect((await revogarConvite({ conviteId: id })).ok).toBe(true);
    expect(await revogarConvite({ conviteId: id })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
  });
});
