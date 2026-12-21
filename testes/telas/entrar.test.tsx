// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormularioEntrar } from '@/componentes/auth/entrar';
import { roteador } from '../auxiliares/navegacao-falsa';
import { criarServicosFalsos, desenhar } from '../auxiliares/telas';

async function preencher(user: ReturnType<typeof desenhar>['user'], email = 'helena@exemplo.test', senha = 'senha-de-teste-1') {
  await user.type(screen.getByLabelText('E-mail'), email);
  await user.type(screen.getByLabelText('Senha'), senha);
}

describe('tela de entrar', () => {
  it('estado normal: campos com rótulo, link de senha, aviso do código, rodapé legal e marcadores visíveis', () => {
    desenhar(<FormularioEntrar />);
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute('href', '/recuperar-senha');
    expect(screen.getByText(/Depois da senha, pedimos um código/)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Informações legais' })).toBeInTheDocument();
    expect(screen.getByText('[CONTATO]')).toBeInTheDocument();
    expect(screen.getByText('[PENDENTE: advogado e Selso]')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mostrar e ocultar a senha (aria-pressed)', async () => {
    const { user } = desenhar(<FormularioEntrar />);
    const botao = screen.getByRole('button', { name: 'Mostrar ou ocultar a senha' });
    expect(botao).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
    await user.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
  });

  it('sucesso com código já cadastrado vai para /2fa', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FormularioEntrar />, s);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/2fa'));
    expect(s.auth.entrar).toHaveBeenCalledWith('helena@exemplo.test', 'senha-de-teste-1');
  });

  it('sucesso sem código cadastrado vai para /2fa/configurar', async () => {
    const s = criarServicosFalsos();
    s.auth.entrar.mockResolvedValue({ tipo: 'ok', proximo: 'configurar' });
    const { user } = desenhar(<FormularioEntrar />, s);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/2fa/configurar'));
  });

  it('carregando: botão desativado com aria-busy e texto "Entrando..."; não envia duas vezes', async () => {
    const s = criarServicosFalsos();
    s.auth.entrar.mockImplementation(() => new Promise(() => undefined));
    const { user } = desenhar(<FormularioEntrar />, s);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    const botao = await screen.findByRole('button', { name: 'Entrando...' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-busy', 'true');
    await user.click(botao);
    expect(s.auth.entrar).toHaveBeenCalledTimes(1);
  });

  it('erro: a mesma mensagem genérica para qualquer recusa (conta inexistente, senha errada, falha de rede)', async () => {
    for (const resposta of [{ tipo: 'credenciais' }, { tipo: 'erro' }]) {
      const s = criarServicosFalsos();
      s.auth.entrar.mockResolvedValue(resposta);
      const { user, unmount } = desenhar(<FormularioEntrar />, s);
      await preencher(user);
      await user.click(screen.getByRole('button', { name: 'Entrar' }));
      const alerta = await screen.findByRole('alert');
      expect(alerta).toHaveTextContent('Não foi possível entrar.E-mail ou senha incorretos. Confira os dados e tente de novo.');
      expect(roteador.replace).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('campos vazios: mesma mensagem genérica, sem chamar o servidor', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FormularioEntrar />, s);
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos');
    expect(s.auth.entrar).not.toHaveBeenCalled();
  });

  it('bloqueio por tentativas: texto próprio, que não confirma a conta', async () => {
    const s = criarServicosFalsos();
    s.auth.entrar.mockResolvedValue({ tipo: 'limite' });
    const { user } = desenhar(<FormularioEntrar />, s);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Muitas tentativas.Por segurança, aguarde alguns minutos e tente de novo.');
    expect(alerta).not.toHaveTextContent(/incorretos|conta/i);
  });

  it('sessão encerrada: aviso informativo (role status), não de erro', () => {
    desenhar(<FormularioEntrar sessaoEncerrada />);
    expect(screen.getByRole('status')).toHaveTextContent('Sua sessão terminou.Por segurança, entre de novo para continuar.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
