// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormularioNovaSenha, FormularioPedidoSenha } from '@/componentes/auth/recuperar';
import { criarServicosFalsos, desenhar } from '../auxiliares/telas';

const TEXTO_ENVIADO = 'Se esse e-mail estiver cadastrado, você vai receber uma mensagem em alguns minutos, com o link para criar uma nova senha.';

describe('pedir nova senha', () => {
  it('e-mail inválido: erro no campo, só valida o formato, não chama o servidor', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FormularioPedidoSenha />, s);
    await user.type(screen.getByLabelText('E-mail'), 'sem-arroba');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Digite um e-mail válido, como nome@clinica.com.br.')).toBeInTheDocument();
    expect(s.auth.pedirNovaSenha).not.toHaveBeenCalled();
  });

  it('carregando: "Enviando..." desativado', async () => {
    const s = criarServicosFalsos();
    s.auth.pedirNovaSenha.mockImplementation(() => new Promise(() => undefined));
    const { user } = desenhar(<FormularioPedidoSenha />, s);
    await user.type(screen.getByLabelText('E-mail'), 'helena@exemplo.test');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(await screen.findByRole('button', { name: 'Enviando...' })).toBeDisabled();
  });

  it('resposta sempre igual, com o mesmo texto, seja qual for o e-mail digitado', async () => {
    const textos: (string | null)[] = [];
    for (const email of ['existe@exemplo.test', 'nao-existe@exemplo.test']) {
      const { user, unmount } = desenhar(<FormularioPedidoSenha />);
      await user.type(screen.getByLabelText('E-mail'), email);
      await user.click(screen.getByRole('button', { name: 'Enviar link' }));
      const aviso = await screen.findByRole('status');
      textos.push(aviso.textContent);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Confira seu e-mail');
      unmount();
    }
    expect(textos[0]).toBe(textos[1]);
    expect(textos[0]).toContain(TEXTO_ENVIADO);
  });

  it('pede o e-mail em minúsculas; falha de rede mostra erro fixo', async () => {
    const s = criarServicosFalsos();
    s.auth.pedirNovaSenha.mockResolvedValue({ tipo: 'erro' });
    const { user } = desenhar(<FormularioPedidoSenha />, s);
    await user.type(screen.getByLabelText('E-mail'), 'Helena@Exemplo.TEST');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível continuar.');
    expect(s.auth.pedirNovaSenha).toHaveBeenCalledWith('helena@exemplo.test');
  });
});

describe('nova senha', () => {
  it('verificando o link: mostra "Conferindo o link..." (role status)', () => {
    const s = criarServicosFalsos();
    s.auth.validarLinkRecuperacao.mockImplementation(() => new Promise(() => undefined));
    desenhar(<FormularioNovaSenha codigo="abc" />, s);
    expect(screen.getByRole('status')).toHaveTextContent('Conferindo o link...');
  });

  it('link inválido (vencido, usado ou sem código): uma tela só, com "Pedir novo link"', async () => {
    const s = criarServicosFalsos();
    s.auth.validarLinkRecuperacao.mockResolvedValue('invalido');
    desenhar(<FormularioNovaSenha codigo={null} />, s);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este link não está mais válido');
    expect(screen.getByRole('link', { name: 'Pedir novo link' })).toHaveAttribute('href', '/recuperar-senha');
    expect(s.auth.validarLinkRecuperacao).toHaveBeenCalledWith(null);
  });

  it('senhas diferentes ou curtas: erro e nada é salvo', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FormularioNovaSenha codigo="abc" />, s);
    await screen.findByLabelText('Nova senha');
    await user.type(screen.getByLabelText('Nova senha'), 'uma senha bem longa');
    await user.type(screen.getByLabelText('Repita a nova senha'), 'outra senha bem longa');
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revise a senha.');
    expect(s.auth.definirNovaSenha).not.toHaveBeenCalled();
  });

  it('salva e avisa que o código do aplicativo continua sendo exigido', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FormularioNovaSenha codigo="abc" />, s);
    await screen.findByLabelText('Nova senha');
    await user.type(screen.getByLabelText('Nova senha'), 'uma senha bem longa');
    await user.type(screen.getByLabelText('Repita a nova senha'), 'uma senha bem longa');
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Senha alterada.Entre com a nova senha. Você ainda vai precisar do código do aplicativo autenticador.');
    expect(screen.getByRole('link', { name: 'Ir para a entrada' })).toHaveAttribute('href', '/entrar');
    expect(s.auth.definirNovaSenha).toHaveBeenCalledWith('uma senha bem longa');
  });

  it('sessão de recuperação vencida ao salvar: vira a tela de link inválido; erro comum mostra falha fixa', async () => {
    const s = criarServicosFalsos();
    s.auth.definirNovaSenha.mockResolvedValueOnce({ tipo: 'erro' }).mockResolvedValueOnce({ tipo: 'invalido' });
    const { user } = desenhar(<FormularioNovaSenha codigo="abc" />, s);
    await screen.findByLabelText('Nova senha');
    await user.type(screen.getByLabelText('Nova senha'), 'uma senha bem longa');
    await user.type(screen.getByLabelText('Repita a nova senha'), 'uma senha bem longa');
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível continuar.');
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este link não está mais válido');
  });
});
