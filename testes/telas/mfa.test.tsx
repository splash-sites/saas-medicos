// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FluxoMfaConfigurar, FormularioCodigo } from '@/componentes/auth/mfa';
import { roteador } from '../auxiliares/navegacao-falsa';
import { criarServicosFalsos, desenhar } from '../auxiliares/telas';

describe('ativar o código de segurança (2FA)', () => {
  it('carregando: mostra "preparando" e segura o botão até o QR code chegar', async () => {
    const s = criarServicosFalsos();
    s.auth.prepararMfa.mockImplementation(() => new Promise(() => undefined));
    desenhar(<FluxoMfaConfigurar />, s);
    expect(await screen.findByText('Preparando seu QR code...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ativar código de segurança' })).toBeDisabled();
  });

  it('normal: explicação sem promessa absoluta, 3 passos, QR com texto alternativo, chave agrupada e [CONTATO] visível', async () => {
    desenhar(<FluxoMfaConfigurar />);
    expect(await screen.findByAltText(/QR code para adicionar esta conta/)).toBeInTheDocument();
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    expect(screen.getByText(/O código é só seu: não passe para ninguém\./)).toBeInTheDocument();
    expect(screen.queryByText(/só quem está com o seu celular/i)).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Instale um aplicativo autenticador',
      'Adicione esta conta no aplicativo',
      'Digite o código que aparece no aplicativo',
    ]);
    expect(screen.getByText('[CONTATO]')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /pular/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /pular/i })).toBeNull();
  });

  it('sem sessão volta para a entrada; já com código vai para /2fa', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValueOnce('sem-sessao');
    desenhar(<FluxoMfaConfigurar />, s);
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar'));
    expect(s.auth.prepararMfa).not.toHaveBeenCalled();
  });

  it('já com código cadastrado vai para /2fa; já confirmado vai para o início', async () => {
    for (const [situacao, destino] of [['codigo', '/2fa'], ['pronto', '/']] as const) {
      const s = criarServicosFalsos();
      s.auth.situacaoMfa.mockResolvedValue(situacao);
      const { unmount } = desenhar(<FluxoMfaConfigurar />, s);
      await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith(destino));
      unmount();
    }
  });

  it('erro ao preparar: alerta fixo e "Tentar de novo" refaz o pedido', async () => {
    const s = criarServicosFalsos();
    s.auth.prepararMfa.mockResolvedValueOnce({ tipo: 'erro' });
    const { user } = desenhar(<FluxoMfaConfigurar />, s);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível preparar o código de segurança.');
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByAltText(/QR code/)).toBeInTheDocument();
    expect(s.auth.prepararMfa).toHaveBeenCalledTimes(2);
  });

  it('código com formato errado: erro no campo ligado por aria-describedby, sem chamar o servidor', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FluxoMfaConfigurar />, s);
    await screen.findByAltText(/QR code/);
    await user.type(screen.getByLabelText('Código de 6 números'), '12a3');
    expect(screen.getByLabelText('Código de 6 números')).toHaveValue('123');
    await user.click(screen.getByRole('button', { name: 'Ativar código de segurança' }));
    const campo = screen.getByLabelText('Código de 6 números');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Digite os 6 números que aparecem no aplicativo.')).toHaveAttribute('id', expect.stringContaining('erro'));
    expect(s.auth.confirmarMfa).not.toHaveBeenCalled();
  });

  it('código errado e bloqueio mostram os textos da Vera', async () => {
    const s = criarServicosFalsos();
    s.auth.confirmarMfa.mockResolvedValueOnce({ tipo: 'codigo' }).mockResolvedValueOnce({ tipo: 'limite' });
    const { user } = desenhar(<FluxoMfaConfigurar />, s);
    await screen.findByAltText(/QR code/);
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Ativar código de segurança' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto ou vencido.Digite o código que está aparecendo agora. Se continuar errando, confira se a hora do celular está certa.');
    await user.click(screen.getByRole('button', { name: 'Ativar código de segurança' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas.Aguarde alguns minutos e tente de novo.');
  });

  it('código certo (página): mostra "Tudo pronto" com o botão Continuar', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FluxoMfaConfigurar />, s);
    await screen.findByAltText(/QR code/);
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Ativar código de segurança' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Código de segurança ativado.');
    expect(screen.getByRole('link', { name: 'Continuar' })).toHaveAttribute('href', '/');
    expect(s.auth.confirmarMfa).toHaveBeenCalledWith('fator-1', '123456');
  });

  it('modo convite: chama o callback depois do código; se ele falhar, mostra a falha', async () => {
    const aoAtivar = vi.fn(async () => false);
    const { user } = desenhar(<FluxoMfaConfigurar modo="convite" aoAtivar={aoAtivar} />);
    await screen.findByAltText(/QR code/);
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Ativar e entrar no painel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível continuar.');
    expect(aoAtivar).toHaveBeenCalledTimes(1);
  });

  it('copiar a chave: grava a chave sem espaços e avisa por role status', async () => {
    const { user } = desenhar(<FluxoMfaConfigurar />);
    const escrever = vi.spyOn(navigator.clipboard, 'writeText');
    await screen.findByAltText(/QR code/);
    await user.click(screen.getByRole('button', { name: 'Copiar chave' }));
    expect(escrever).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP');
    expect(await screen.findByText('Chave copiada.')).toBeInTheDocument();
  });
});

describe('digitar o código (entradas seguintes)', () => {
  it('normal: foco no campo, aviso "nunca informe", ajuda de quem perdeu o celular e [CONTATO]', async () => {
    desenhar(<FormularioCodigo />);
    expect(screen.getByLabelText('Código de 6 números')).toHaveFocus();
    expect(screen.getByLabelText('Código de 6 números')).toHaveAttribute('autocomplete', 'one-time-code');
    expect(screen.getByText('Nunca informe este código a ninguém, nem a quem disser que é do suporte.')).toBeInTheDocument();
    expect(screen.getByText('[CONTATO]')).toBeInTheDocument();
  });

  it('sucesso vai ao início; carregando segura o botão; erro e bloqueio têm textos próprios', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('codigo');
    s.auth.verificarCodigo.mockResolvedValueOnce({ tipo: 'codigo' }).mockResolvedValueOnce({ tipo: 'limite' }).mockImplementationOnce(() => new Promise(() => undefined));
    const { user } = desenhar(<FormularioCodigo />, s);
    const campo = screen.getByLabelText('Código de 6 números');
    await user.type(campo, '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto ou vencido.Digite o código que está aparecendo agora e tente de novo.');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas.');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    const ocupado = await screen.findByRole('button', { name: 'Confirmando...' });
    expect(ocupado).toBeDisabled();
    expect(roteador.replace).not.toHaveBeenCalledWith('/');
  });

  it('código certo leva ao início; sair volta para a entrada', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('codigo');
    const { user } = desenhar(<FormularioCodigo />, s);
    await user.type(screen.getByLabelText('Código de 6 números'), '654321');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/'));
    await user.click(screen.getByRole('button', { name: 'Sair e entrar com outra conta' }));
    expect(s.auth.sair).toHaveBeenCalled();
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar'));
  });

  it('formato errado não chega ao servidor; sem sessão ou sem fator cadastrado, redireciona', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('configurar');
    const { user } = desenhar(<FormularioCodigo />, s);
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/2fa/configurar'));
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByLabelText('Código de 6 números')).toHaveAttribute('aria-invalid', 'true');
    expect(s.auth.verificarCodigo).not.toHaveBeenCalled();
  });

  it('sem sessão manda para a entrada', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('sem-sessao');
    desenhar(<FormularioCodigo />, s);
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar'));
  });
});
