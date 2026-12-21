import { describe, expect, it } from 'vitest';
import { mudarPapel } from '@/server/acoes';
import { criarMembroDireto, criarUsuario } from '../../auxiliares/cenario';
import { contar, prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();
let n = 0;
async function novoMembro(papeis = ['medico']) {
  const user = await criarUsuario(amb.c.pg, `membro.papel.${++n}@example.com`);
  return { user, id: await criarMembroDireto(amb.c.pg, amb.c.A, user, papeis) };
}
const papeisDe = async (id: string) =>
  (await amb.c.pg.query<{ papeis: string[] }>(`select papeis::text[] as papeis from app.membros where id = $1`, [id])).rows[0]!.papeis;

describe('mudarPapel', () => {
  it('1 sucesso: admin troca os papéis; a auditoria vem do gatilho com o admin como ator', async () => {
    const m = await novoMembro();
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await mudarPapel({ membroId: m.id, papeis: ['medico', 'financeiro'] })).toEqual({ ok: true, dados: { membroId: m.id } });
    expect(await papeisDe(m.id)).toEqual(['medico', 'financeiro']);
    expect(await contar(amb.c, `select 1 from app.auditoria where entidade = 'membros' and entidade_id = $1 and acao = 'alterar' and ator_user_id = $2`, [m.id, amb.c.usuarios.adminA])).toBe(1);
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA também', async () => {
    const m = await novoMembro();
    expect(await mudarPapel({ membroId: m.id, papeis: ['admin'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A, 'aal1');
    expect(await mudarPapel({ membroId: m.id, papeis: ['admin'] })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(await papeisDe(m.id)).toEqual(['medico']);
  });

  it('3 papel errado: médico, secretária e financeiro não conseguem se promover nem mexer em ninguém', async () => {
    const alvo = await novoMembro();
    for (const quem of [amb.c.usuarios.medicoA, amb.c.usuarios.secretariaA, amb.c.usuarios.financeiroA]) {
      amb.sessao.entrar(quem, amb.c.A);
      expect(await mudarPapel({ membroId: alvo.id, papeis: ['admin'] })).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
    }
    expect(await papeisDe(alvo.id)).toEqual(['medico']);
    expect(await papeisDe(amb.c.membros.secretariaA)).toEqual(['secretaria']);
  });

  it('4 outro consultório: membro de B por id direto, ou consultório A forjado por admin de B, dá "não encontrado" e nada muda', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await mudarPapel({ membroId: amb.c.membros.adminB, papeis: ['medico'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    const alvo = await novoMembro();
    amb.sessao.entrar(amb.c.usuarios.adminB, amb.c.A);
    expect(await mudarPapel({ membroId: alvo.id, papeis: ['admin'] })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(await papeisDe(amb.c.membros.adminB)).toEqual(['admin']);
    expect(await papeisDe(alvo.id)).toEqual(['medico']);
  });

  it('5 entrada inválida: id fora do formato, papéis vazios, repetidos ou desconhecidos, campo extra', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const id = amb.c.membros.medicoA;
    for (const ruim of [undefined, {}, { membroId: 'x', papeis: ['admin'] }, { membroId: id, papeis: [] }, { membroId: id, papeis: ['admin', 'admin'] }, { membroId: id, papeis: ['root'] }, { membroId: id }, { membroId: id, papeis: ['admin'], ativo: false }]) {
      expect(await mudarPapel(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(amb.banco.aberturas).toBe(0);
  });

  it('regra: o último admin não pode ser rebaixado (conflito com mensagem clara) e nada muda', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const r = await mudarPapel({ membroId: amb.c.membros.adminA, papeis: ['medico'] });
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'CONFLITO' } });
    expect(JSON.stringify(r)).toContain('administrador');
    expect(await papeisDe(amb.c.membros.adminA)).toEqual(['admin']);
  });

  it('regra: com outro admin ativo no consultório, um admin pode ser rebaixado', async () => {
    const outro = await novoMembro(['admin']);
    amb.sessao.entrar(outro.user, amb.c.A);
    const r = await mudarPapel({ membroId: outro.id, papeis: ['medico'] });
    expect(r.ok).toBe(true); // adminA continua como admin ativo
    expect(await papeisDe(outro.id)).toEqual(['medico']);
  });
});
