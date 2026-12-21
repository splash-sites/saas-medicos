import { describe, expect, it } from 'vitest';
import { trocarConsultorioAtivo } from '@/server/acoes';
import { criarMembroDireto, criarUsuario } from '../../auxiliares/cenario';
import { prepararAmbienteAcoes } from '../../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();

describe('trocarConsultorioAtivo', () => {
  it('1 sucesso: membro de dois consultórios troca de um para o outro', async () => {
    const user = await criarUsuario(amb.c.pg, 'medico.dois.lugares@example.com');
    await criarMembroDireto(amb.c.pg, amb.c.A, user, ['medico']);
    await criarMembroDireto(amb.c.pg, amb.c.B, user, ['medico']);
    amb.sessao.entrar(user, amb.c.A);
    expect(await trocarConsultorioAtivo({ consultorioId: amb.c.B })).toEqual({ ok: true, dados: { consultorioId: amb.c.B } });
    expect(amb.sessao.ativo).toBe(amb.c.B);
  });

  it('2 sem login: recusa sem tocar no banco; sem MFA recusa', async () => {
    expect(await trocarConsultorioAtivo({ consultorioId: amb.c.A })).toMatchObject({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } });
    amb.sessao.entrar(amb.c.usuarios.adminA, null, 'aal1');
    expect(await trocarConsultorioAtivo({ consultorioId: amb.c.A })).toMatchObject({ ok: false, erro: { codigo: 'MFA_REQUERIDO' } });
    expect(amb.banco.aberturas).toBe(0);
    expect(amb.sessao.gravacoes).toEqual([]);
  });

  it('3 papel errado: membro DESATIVADO (sem papel nenhum) não escolhe o consultório', async () => {
    const user = await criarUsuario(amb.c.pg, 'ex.membro@example.com');
    await criarMembroDireto(amb.c.pg, amb.c.A, user, ['secretaria'], false);
    amb.sessao.entrar(user, null);
    expect(await trocarConsultorioAtivo({ consultorioId: amb.c.A })).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(amb.sessao.ativo).toBeNull();
  });

  it('4 outro consultório: quem não é membro recebe "não encontrado", igual a consultório inexistente', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    const alheio = await trocarConsultorioAtivo({ consultorioId: amb.c.B });
    const inexistente = await trocarConsultorioAtivo({ consultorioId: '11111111-1111-4111-8111-111111111111' });
    expect(alheio).toMatchObject({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } });
    expect(alheio).toEqual(inexistente);
    expect(amb.sessao.ativo).toBe(amb.c.A);
    expect(amb.sessao.gravacoes).toEqual([]);
  });

  it('5 entrada inválida: id que não é uuid, campos faltando ou extras', async () => {
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    for (const ruim of [undefined, {}, { consultorioId: 'abc' }, { consultorioId: 5 }, { consultorioId: amb.c.A, outro: 1 }, { consultorioId: "x' or 1=1 --" }]) {
      expect(await trocarConsultorioAtivo(ruim), JSON.stringify(ruim)).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });
});
