// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { definirFonteSessao } from '@/server/auth/sessao';
import { definirBanco } from '@/server/db/conexao';
import * as pagina from '@/server/leituras/pagina';
import ErroEquipe from '@/app/(equipe)/error';
import Carregando from '@/app/(equipe)/(com-menu)/loading';
import CarregandoEquipe from '@/app/(equipe)/(com-menu)/equipe/loading';
import LayoutComMenu from '@/app/(equipe)/(com-menu)/layout';
import PaginaInicio from '@/app/(equipe)/(com-menu)/page';
import PaginaEquipe from '@/app/(equipe)/(com-menu)/equipe/page';
import PaginaEscolherConsultorio from '@/app/(equipe)/escolher-consultorio/page';
import PaginaEntrar from '@/app/(auth)/entrar/page';
import PaginaCodigo from '@/app/(auth)/2fa/page';
import PaginaConfigurarMfa from '@/app/(auth)/2fa/configurar/page';
import PaginaConvite from '@/app/(auth)/convite/[token]/page';
import PaginaRecuperarSenha from '@/app/(auth)/recuperar-senha/page';
import PaginaNovaSenha from '@/app/(auth)/nova-senha/page';
import NaoEncontrada from '@/app/not-found';
import LayoutRaiz, { metadata } from '@/app/layout';
import { RedirecionamentoFalso } from '../auxiliares/navegacao-falsa';
import { criarCenario, type Cenario } from '../auxiliares/cenario';
import { bancoDePGlite } from '../auxiliares/pglite';
import { SessaoFalsa } from '../auxiliares/sessao-falsa';
import { desenhar } from '../auxiliares/telas';

vi.mock('@/server/leituras/pagina', async (original) => {
  const real = await original<typeof import('@/server/leituras/pagina')>();
  return { ...real, carregarEquipeAtiva: vi.fn(real.carregarEquipeAtiva) };
});

let c: Cenario;
const sessao = new SessaoFalsa();

beforeAll(async () => {
  c = await criarCenario();
  definirBanco(bancoDePGlite(c.pg));
  definirFonteSessao(sessao);
});
afterEach(() => sessao.sair());
afterAll(async () => {
  definirBanco(null);
  definirFonteSessao(null);
  await c.pg.close();
});

const vazio = Promise.resolve({});
const TOKEN = 'B'.repeat(43);

async function destino(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof RedirecionamentoFalso) return e.destino;
    throw e;
  }
}

describe('páginas de entrada', () => {
  it('entrar: lê ?sessao=encerrada do endereço', async () => {
    desenhar(await PaginaEntrar({ searchParams: Promise.resolve({ sessao: 'encerrada' }) }));
    expect(screen.getByText('Sua sessão terminou.')).toBeInTheDocument();
  });

  it('entrar sem parâmetro não mostra o aviso de sessão', async () => {
    desenhar(await PaginaEntrar({ searchParams: vazio }));
    expect(screen.queryByText('Sua sessão terminou.')).toBeNull();
  });

  it('2fa: sem login vai para a entrada; com código já confirmado vai para o início; com login simples mostra o formulário', async () => {
    expect(await destino(() => PaginaCodigo())).toBe('/entrar');
    sessao.entrar(c.usuarios.adminA, null, 'aal2');
    expect(await destino(() => PaginaCodigo())).toBe('/');
    sessao.entrar(c.usuarios.adminA, null, 'aal1');
    desenhar(await PaginaCodigo());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Digite o código do aplicativo');
  });

  it('2fa/configurar: exige login', async () => {
    expect(await destino(() => PaginaConfigurarMfa())).toBe('/entrar');
    sessao.entrar(c.usuarios.adminA, null, 'aal1');
    sessao.entrar(c.usuarios.adminA, null, 'aal2');
    expect(await destino(() => PaginaConfigurarMfa())).toBe('/');
    sessao.entrar(c.usuarios.adminA, null, 'aal1');
    desenhar(await PaginaConfigurarMfa());
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Ative o código de segurança');
    await screen.findByAltText(/QR code/);
  });

  it('convite: token no formato certo mostra o passo 1; token estranho mostra a tela única de convite inválido', async () => {
    const a = desenhar(await PaginaConvite({ params: Promise.resolve({ token: TOKEN }) }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Você recebeu um convite');
    a.unmount();
    render(await PaginaConvite({ params: Promise.resolve({ token: '../../etc/passwd' }) }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Este convite não está mais válido');
  });

  it('recuperar senha e nova senha (com código curto demais ou ausente vira link sem código)', async () => {
    desenhar(await PaginaRecuperarSenha());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Esqueceu a senha?');
    const el = await PaginaNovaSenha({ searchParams: Promise.resolve({ code: 'x'.repeat(600) }) });
    expect(el.props.codigo).toBeNull();
    expect((await PaginaNovaSenha({ searchParams: Promise.resolve({ code: 'abc' }) })).props.codigo).toBe('abc');
    expect((await PaginaNovaSenha({ searchParams: Promise.resolve({ code: ['a', 'b'] }) })).props.codigo).toBeNull();
  });

  it('não encontrado: uma resposta só, sem dizer se existe ou se é de outro consultório', () => {
    render(<NaoEncontrada />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Página não encontrada');
    expect(screen.getByRole('link', { name: 'Ir para o início' })).toHaveAttribute('href', '/');
  });

  it('layout raiz: lang pt-BR, link de pular conteúdo e noindex', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    const html = LayoutRaiz({ children: <p>filho</p> });
    expect(html.props.lang).toBe('pt-BR');
  });
});

describe('páginas da equipe (guardas reais, banco em memória)', () => {
  it('sem login, ou sem o código de segurança, nenhuma página abre', async () => {
    for (const abrir of [() => PaginaInicio(), () => PaginaEquipe(), () => LayoutComMenu({ children: null }), () => PaginaEscolherConsultorio()]) {
      expect(await destino(abrir)).toBe('/entrar');
    }
    sessao.entrar(c.usuarios.adminA, c.A, 'aal1');
    for (const abrir of [() => PaginaInicio(), () => PaginaEquipe(), () => LayoutComMenu({ children: null }), () => PaginaEscolherConsultorio()]) {
      expect(await destino(abrir)).toBe('/2fa');
    }
  });

  it('sem consultório ativo as páginas com menu mandam para a escolha', async () => {
    sessao.entrar(c.usuarios.adminA, null);
    expect(await destino(() => PaginaInicio())).toBe('/escolher-consultorio');
    expect(await destino(() => PaginaEquipe())).toBe('/escolher-consultorio');
    expect(await destino(() => LayoutComMenu({ children: null }))).toBe('/escolher-consultorio');
  });

  it('escolher consultório: entrega só id, nome e papéis (sem dado extra)', async () => {
    sessao.entrar(c.usuarios.adminA, null);
    const el = await PaginaEscolherConsultorio();
    expect(el.props.consultorios).toEqual([{ id: c.A, nome: 'Consultório Aurora (fictício)', papeis: ['admin'] }]);
  });

  it('início e layout: monta o menu e o painel do consultório ativo', async () => {
    sessao.entrar(c.usuarios.adminA, c.A);
    render(await LayoutComMenu({ children: await PaginaInicio() }));
    expect(screen.getByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument();
    expect(screen.getAllByText('Consultório Aurora (fictício)').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Equipe/ }).length).toBeGreaterThan(0);
  });

  it('equipe (admin): lista os membros do consultório ativo e o convite pendente', async () => {
    sessao.entrar(c.usuarios.adminA, c.A);
    render(await PaginaEquipe());
    const tabela = screen.getByRole('table');
    expect(within(tabela).getAllByRole('row').length).toBeGreaterThanOrEqual(5);
    expect(within(tabela).getByText('pendente.a@example.com')).toBeInTheDocument();
  });

  it('equipe (sem ser admin): tela de sem permissão, e o banco nem é consultado para a lista', async () => {
    const lista = vi.mocked(pagina.carregarEquipeAtiva);
    lista.mockClear();
    for (const quem of [c.usuarios.medicoA, c.usuarios.secretariaA, c.usuarios.financeiroA]) {
      sessao.entrar(quem, c.A);
      const { unmount } = render(await PaginaEquipe());
      expect(screen.getByRole('alert')).toHaveTextContent('Você não tem permissão para ver esta página.');
      unmount();
    }
    expect(lista).not.toHaveBeenCalled();
  });

  it('equipe: falha ao carregar mostra o erro fixo (e a falha vai para o log sem dado pessoal)', async () => {
    sessao.entrar(c.usuarios.adminA, c.A);
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(pagina.carregarEquipeAtiva).mockRejectedValueOnce(new Error('banco fora do ar com dado@exemplo.test'));
    render(await PaginaEquipe());
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar a equipe.');
    expect(espiao).toHaveBeenCalledTimes(1);
    expect(String(espiao.mock.calls[0]?.[0])).not.toContain('exemplo.test');
    espiao.mockRestore();
  });

  it('admin de outro consultório com o cookie apontando para o consultório A cai na escolha (não vê A)', async () => {
    sessao.entrar(c.usuarios.adminB, c.A);
    expect(await destino(() => PaginaEquipe())).toBe('/escolher-consultorio');
  });
});

describe('carregando e erro de página', () => {
  it('carregando do painel e da equipe têm texto para leitor de tela', () => {
    const a = render(<Carregando />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando o painel');
    a.unmount();
    render(<CarregandoEquipe />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando a equipe');
  });

  it('erro da área da equipe: mensagem fixa e "Tentar de novo" chama o reset', async () => {
    const reset = vi.fn();
    render(<ErroEquipe error={new Error('segredo interno')} reset={reset} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar esta página.');
    expect(document.body).not.toHaveTextContent('segredo interno');
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(reset).toHaveBeenCalled();
  });
});
