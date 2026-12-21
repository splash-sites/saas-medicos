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

describe('M-1: falha ao gravar o cookie depois do commit', () => {
  it('trocar, criar e aceitar não devolvem erro: a gravação já aconteceu e o cliente recebe o resultado', async () => {
    const { criarConsultorio, aceitarConvite } = await import('@/server/acoes');
    const { criarUsuario: novoUsuario } = await import('../../auxiliares/cenario');
    const espiao = (await import('vitest')).vi.spyOn(console, 'error').mockImplementation(() => undefined);
    amb.sessao.definirConsultorioAtivo = async () => { throw new Error('cookie indisponível'); };
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await trocarConsultorioAtivo({ consultorioId: amb.c.A })).toEqual({ ok: true, dados: { consultorioId: amb.c.A } });
    const u = await novoUsuario(amb.c.pg, 'cookie.falha@example.com');
    amb.sessao.entrar(u);
    const r = await criarConsultorio({ nome: 'Clínica Cookie', slug: 'clinica-cookie' });
    expect(r).toMatchObject({ ok: true });
    await criarConviteParaAceitar(u);
    expect(await aceitarConvite({ token: 'c'.repeat(43) })).toMatchObject({ ok: true });
    expect(espiao.mock.calls.map((c) => String(c[0])).join('')).toContain('apos_commit');
    espiao.mockRestore();
  });
});

async function criarConviteParaAceitar(userId: string) {
  const { criarConviteDireto } = await import('../../auxiliares/cenario');
  const e = await amb.c.pg.query<{ email: string }>('select email from auth.users where id = $1', [userId]);
  await criarConviteDireto(amb.c.pg, amb.c.B, amb.c.usuarios.adminB, e.rows[0]!.email, ['medico'], 'c'.repeat(43));
}
