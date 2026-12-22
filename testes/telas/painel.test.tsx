// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CascaPainel, ConteudoCarregando } from '@/componentes/casca-painel';
import { PainelInicio } from '@/componentes/painel-inicio';
import { contaExemplo } from '@/componentes/demo/servicos-demo';
import { caminho, roteador } from '../auxiliares/navegacao-falsa';
import { criarServicosFalsos, desenhar, recusa } from '../auxiliares/telas';

const admin = contaExemplo(['admin', 'medico']);
const secretaria = contaExemplo(['secretaria']);

function casca(conta = admin, s = criarServicosFalsos()) {
  return desenhar(
    <CascaPainel conta={conta}>
      <p>conteúdo</p>
    </CascaPainel>,
    s,
  );
}

describe('estrutura do painel (menu, topo e gaveta)', () => {
  it('módulos futuros ficam desativados com "Em breve": não são links e leem "Em breve"', () => {
    casca();
    const modulos = screen.getByRole('navigation', { name: 'Módulos' });
    for (const nome of ['Agenda', 'Pacientes', 'Financeiro', 'Documentos', 'Auditoria']) {
      expect(within(modulos).queryByRole('link', { name: new RegExp(nome) })).toBeNull();
      const item = within(modulos).getByText(nome, { exact: false }).closest('[aria-disabled]');
      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item).toHaveTextContent('Em breve');
    }
    expect(within(modulos).getByRole('link', { name: /Início/ })).toHaveAttribute('aria-current', 'page');
  });

  it('administrador vê "Equipe" (marcada na página da equipe); secretária não vê', () => {
    caminho.atual = '/equipe';
    const { unmount } = casca();
    const link = screen.getByRole('link', { name: /Equipe/ });
    expect(link).toHaveAttribute('href', '/equipe');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Início/ })).not.toHaveAttribute('aria-current');
    unmount();
    casca(secretaria);
    expect(screen.queryByRole('link', { name: /Equipe/ })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Administração' })).toBeNull();
  });

  it('o conteúdo fica em <main id="principal"> (alvo do "Pular para o conteúdo")', () => {
    casca();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'principal');
    expect(screen.getByRole('main')).toHaveTextContent('conteúdo');
  });

  it('gaveta no celular: o botão Menu abre e fecha (aria-expanded) e Esc devolve o foco', async () => {
    const { user } = casca();
    const botao = screen.getByRole('button', { name: 'Menu' });
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    await user.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('lateral')).toHaveClass('aberta');
    await user.keyboard('{Escape}');
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(botao).toHaveFocus();
  });

  it('clicar no fundo escuro fecha a gaveta', async () => {
    const { user, container } = casca();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(container.querySelector('.fundo-menu')!);
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('menu fechado no celular não recebe foco do teclado (inert)', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    casca();
    expect(document.getElementById('lateral')).toHaveAttribute('inert');
    window.matchMedia = original;
  });

  it('seletor de consultório: lista com o ativo marcado; escolher outro troca e recarrega', async () => {
    const s = criarServicosFalsos();
    const { user } = casca(admin, s);
    const botao = screen.getByRole('button', { name: 'Consultório ativo: Consultório Exemplo Saúde. Trocar consultório' });
    await user.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    const grupo = screen.getByRole('group', { name: 'Trocar de consultório' });
    expect(within(grupo).getByRole('button', { name: /Consultório Exemplo Saúde/ })).toHaveAttribute('aria-current', 'true');
    await user.click(within(grupo).getByRole('button', { name: 'Clínica Modelo Centro' }));
    expect(s.acoes.trocarConsultorioAtivo).toHaveBeenCalledWith({ consultorioId: '22222222-2222-4222-8222-222222222222' });
    await waitFor(() => expect(roteador.refresh).toHaveBeenCalled());
  });

  it('trocar para o consultório já ativo não chama o servidor; falha ao trocar mostra aviso', async () => {
    const s = criarServicosFalsos();
    s.acoes.trocarConsultorioAtivo.mockResolvedValue(recusa('NAO_ENCONTRADO'));
    const { user } = casca(admin, s);
    await user.click(screen.getByRole('button', { name: /Consultório ativo/ }));
    await user.click(screen.getByRole('button', { name: /Consultório Exemplo Saúde\s+Ativo/ }));
    expect(s.acoes.trocarConsultorioAtivo).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Consultório ativo/ }));
    await user.click(screen.getByRole('button', { name: 'Clínica Modelo Centro' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível trocar de consultório');
  });

  it('menu da conta: nome, e-mail, papéis, links legais e Sair; Esc fecha e devolve o foco', async () => {
    const s = criarServicosFalsos();
    const { user } = casca(admin, s);
    const botao = screen.getByRole('button', { name: /Menu da conta de Dra\. Helena Prado/ });
    await user.click(botao);
    const grupo = screen.getByRole('group', { name: 'Conta' });
    expect(grupo).toHaveTextContent('helena.prado@exemplo.test');
    expect(grupo).toHaveTextContent('Administrador e Médico');
    expect(within(grupo).getByRole('link', { name: 'Aviso de privacidade' })).toBeInTheDocument();
    expect(within(grupo).getByRole('link', { name: 'Termos de uso' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Conta' })).toBeNull();
    expect(botao).toHaveFocus();
    await user.click(botao);
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(s.auth.sair).toHaveBeenCalled();
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar'));
  });

  it('clicar fora fecha o menu suspenso', async () => {
    const { user } = casca();
    await user.click(screen.getByRole('button', { name: /Menu da conta/ }));
    expect(screen.getByRole('group', { name: 'Conta' })).toBeInTheDocument();
    await user.click(screen.getByText('conteúdo'));
    expect(screen.queryByRole('group', { name: 'Conta' })).toBeNull();
  });
});

describe('início do painel', () => {
  it('administrador: sua conta (papéis e código ativado), "Monte sua equipe" e o estado vazio dos módulos', () => {
    desenhar(<PainelInicio conta={admin} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument();
    expect(screen.getByText('Administrador', { selector: '.etiqueta' })).toBeInTheDocument();
    expect(screen.getByText('Ativado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para Equipe' })).toHaveAttribute('href', '/equipe');
    expect(screen.getByRole('heading', { name: 'Seu painel está pronto' })).toBeInTheDocument();
  });

  it('secretária: sem o cartão da equipe', () => {
    desenhar(<PainelInicio conta={secretaria} />);
    expect(screen.queryByRole('heading', { name: 'Monte sua equipe' })).toBeNull();
    expect(screen.getByText('Secretária', { selector: '.etiqueta' })).toBeInTheDocument();
    // F-3: quem não vê o item Equipe não recebe a promessa de organizar a equipe.
    expect(screen.getByText(/você já pode entrar e usar o painel\./)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/organizar a equipe/);
  });

  it('administrador continua com o texto aprovado ("entrar e organizar a equipe")', () => {
    desenhar(<PainelInicio conta={admin} />);
    expect(screen.getByText(/você já pode entrar e organizar a equipe\./)).toBeInTheDocument();
  });

  it('carregando: esqueleto com texto para leitor de tela', () => {
    desenhar(<ConteudoCarregando />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando o painel');
  });
});
