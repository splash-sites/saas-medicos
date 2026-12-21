import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { definirFonteSessao } from '@/server/auth/sessao';
import { definirBanco } from '@/server/db/conexao';
import { carregarConta, carregarContexto, carregarEquipeAtiva, exigirEquipe, exigirLogin } from '@/server/leituras/pagina';
import { RedirecionamentoFalso } from '../auxiliares/navegacao-falsa';
import { criarCenario, criarMembroDireto, criarUsuario, type Cenario } from '../auxiliares/cenario';
import { bancoComContagem, bancoDePGlite } from '../auxiliares/pglite';
import { SessaoFalsa } from '../auxiliares/sessao-falsa';

let c: Cenario;
const sessao = new SessaoFalsa();
let banco: ReturnType<typeof bancoComContagem>;

beforeAll(async () => {
  c = await criarCenario();
  banco = bancoComContagem(bancoDePGlite(c.pg));
  definirBanco(banco);
  definirFonteSessao(sessao);
});
afterEach(() => {
  sessao.sair();
  banco.aberturas = 0;
});
afterAll(async () => {
  definirBanco(null);
  definirFonteSessao(null);
  await c.pg.close();
});

async function destino(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof RedirecionamentoFalso) return e.destino;
    throw e;
  }
}

describe('guardas das páginas (cada página confere por conta própria)', () => {
  it('sem login: exigirLogin e exigirEquipe mandam para a entrada, sem tocar no banco', async () => {
    expect(await destino(exigirLogin)).toBe('/entrar');
    expect(await destino(exigirEquipe)).toBe('/entrar');
    expect(await destino(carregarConta)).toBe('/entrar');
    expect(banco.aberturas).toBe(0);
  });

  it('login sem o código de segurança (aal1): exigirLogin deixa passar, exigirEquipe manda para /2fa, e o banco não é tocado', async () => {
    sessao.entrar(c.usuarios.adminA, c.A, 'aal1');
    expect(await destino(exigirLogin)).toBeNull();
    expect(await destino(exigirEquipe)).toBe('/2fa');
    expect(await destino(carregarContexto)).toBe('/2fa');
    expect(banco.aberturas).toBe(0);
  });

  it('sem consultório ativo (cookie vazio) ou com consultório que não é seu: vai para a escolha', async () => {
    sessao.entrar(c.usuarios.adminA, null);
    expect(await destino(carregarConta)).toBe('/escolher-consultorio');
    sessao.entrar(c.usuarios.adminA, c.B);
    expect(await destino(carregarConta)).toBe('/escolher-consultorio');
    sessao.entrar(c.usuarios.sozinho, c.A);
    expect(await destino(carregarConta)).toBe('/escolher-consultorio');
  });

  it('carregarContexto mostra todos os consultórios mesmo sem ativo (para a tela de escolha)', async () => {
    const u = await criarUsuario(c.pg, 'contexto.dois@example.com');
    await criarMembroDireto(c.pg, c.A, u, ['medico']);
    await criarMembroDireto(c.pg, c.B, u, ['admin']);
    sessao.entrar(u, null);
    const ctx = await carregarContexto();
    expect(ctx.ativo).toBeNull();
    expect(ctx.consultorios).toHaveLength(2);
  });

  it('com consultório ativo válido: monta a conta (nome do membro ou parte do e-mail, papéis, consultórios)', async () => {
    const u = await criarUsuario(c.pg, 'ana.exemplo@example.com');
    await criarMembroDireto(c.pg, c.A, u, ['secretaria']);
    sessao.entrar(u, c.A);
    sessao.usuarioAtual = { userId: u, aal: 'aal2', email: 'ana.exemplo@example.com' };
    const conta = await carregarConta();
    expect(conta).toMatchObject({ nome: 'ana.exemplo', email: 'ana.exemplo@example.com', papeis: ['secretaria'] });
    expect(conta.consultorio).toEqual({ id: c.A, nome: 'Consultório Aurora (fictício)', papeis: ['secretaria'] });

    await c.pg.query(`update app.membros set nome = 'Ana Souza' where consultorio_id = $1 and user_id = $2`, [c.A, u]);
    expect((await carregarConta()).nome).toBe('Ana Souza');
  });

  it('sem e-mail no token e sem nome: usa "Sua conta"', async () => {
    sessao.entrar(c.usuarios.medicoA, c.A);
    expect((await carregarConta()).nome).toBe('Sua conta');
  });

  it('carregarEquipeAtiva devolve a equipe do consultório ativo', async () => {
    sessao.entrar(c.usuarios.adminA, c.A);
    const conta = await carregarConta();
    const dados = await carregarEquipeAtiva(conta);
    expect(dados.membros.length).toBeGreaterThanOrEqual(4);
  });
});
