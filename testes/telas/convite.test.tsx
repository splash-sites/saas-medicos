// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FluxoConvite } from '@/componentes/auth/convite';
import { roteador } from '../auxiliares/navegacao-falsa';
import { criarServicosFalsos, desenhar, recusa } from '../auxiliares/telas';

const TOKEN = 'A'.repeat(43);
const CONVITE = { consultorio: 'Consultório Exemplo Saúde', papeis: ['secretaria' as const], email: 'ma***@exemplo.test' };

async function preencherSenha(user: ReturnType<typeof desenhar>['user'], senha = 'cafe com leite as sete', repeticao = senha) {
  await user.type(screen.getByLabelText('Crie uma senha'), senha);
  await user.type(screen.getByLabelText('Repita a senha'), repeticao);
}

describe('aceitar convite', () => {
  it('convite inválido (token fora do formato): uma tela só, sem dizer o motivo', () => {
    desenhar(<FluxoConvite token="" tokenValido={false} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Este convite não está mais válido');
    expect(screen.getByText(/ter vencido, já ter sido usado ou ter sido cancelado/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Já tenho conta: entrar' })).toHaveAttribute('href', '/entrar');
  });

  it('passo 1 com dados do convite: consultório, papel, e-mail travado, ciência do aviso de privacidade antes do botão', () => {
    desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Você foi convidado(a) para o Consultório Exemplo Saúde');
    expect(screen.getByText('Secretária', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail do convite')).toHaveAttribute('readonly');
    expect(screen.queryByLabelText(/nome/i)).toBeNull();
    const ciencia = screen.getByText(/Ao criar sua conta, você confirma que leu o/);
    expect(ciencia).toHaveTextContent('Aviso de privacidade e os Termos de uso');
    const botao = screen.getByRole('button', { name: 'Continuar' });
    expect(ciencia.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Passos do convite' })).toHaveTextContent('1. Sua senha');
    expect(screen.getByText('[CONTATO]')).toBeInTheDocument();
  });

  it('e-mail do convite aparece mascarado; sem dados do convite: título genérico e nenhum campo de e-mail', () => {
    const a = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />);
    expect(screen.getByLabelText('E-mail do convite')).toHaveValue('ma***@exemplo.test');
    a.unmount();
    desenhar(<FluxoConvite token={TOKEN} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Você recebeu um convite');
    expect(screen.queryByLabelText('E-mail do convite')).toBeNull();
  });

  it('requisitos da senha marcam sozinhos; senha curta ou diferente mostra erro e não chama o servidor', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    const requisitos = screen.getByText('Pelo menos 12 caracteres').closest('li')!;
    expect(requisitos).not.toHaveClass('ok');
    await preencherSenha(user, 'curta', 'curta');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revise a senha.Use pelo menos 12 caracteres e digite a mesma senha nos dois campos.');
    expect(s.auth.definirSenhaConvite).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText('Crie uma senha'));
    await user.type(screen.getByLabelText('Crie uma senha'), 'uma frase bem longa');
    expect(requisitos).toHaveClass('ok');
    expect(screen.getByText('As duas senhas são iguais').closest('li')).not.toHaveClass('ok');
  });

  it('carregando: botão "Salvando..." desativado enquanto cria a conta', async () => {
    const s = criarServicosFalsos();
    s.auth.definirSenhaConvite.mockImplementation(() => new Promise(() => undefined));
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    await preencherSenha(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    const ocupado = await screen.findByRole('button', { name: 'Salvando...' });
    expect(ocupado).toBeDisabled();
    expect(ocupado).toHaveAttribute('aria-busy', 'true');
  });

  it('conta criada: vai ao passo 2; código certo aceita o convite com o token e vai ao início', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    await preencherSenha(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(s.auth.definirSenhaConvite).toHaveBeenCalledWith('cafe com leite as sete');
    expect(await screen.findByRole('heading', { level: 1, name: 'Ative o código de segurança' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Passos do convite' })).toHaveTextContent('2. Código de segurança');
    await screen.findByAltText(/QR code/);
    expect(s.auth.situacaoMfa).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Ativar e entrar no painel' }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/'));
    expect(s.acoes.aceitarConvite).toHaveBeenCalledWith({ token: TOKEN });
  });

  it('servidor recusa o convite (não encontrado): cai na tela única de convite inválido', async () => {
    const s = criarServicosFalsos();
    s.acoes.aceitarConvite.mockResolvedValue(recusa('NAO_ENCONTRADO'));
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    await preencherSenha(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByAltText(/QR code/);
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Ativar e entrar no painel' }));
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este convite não está mais válido');
    expect(roteador.replace).not.toHaveBeenCalled();
  });

  it('outro erro ao aceitar (limite, falha): mensagem genérica, sem navegar', async () => {
    const s = criarServicosFalsos();
    s.acoes.aceitarConvite.mockResolvedValue(recusa('LIMITE_EXCEDIDO'));
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    await preencherSenha(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByAltText(/QR code/);
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(screen.getByRole('button', { name: 'Ativar e entrar no painel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível continuar.');
    expect(roteador.replace).not.toHaveBeenCalled();
  });

  it('sem sessão do link (não passou por /auth/confirmar): pede para abrir o link do e-mail de novo e fica no passo 1', async () => {
    const s = criarServicosFalsos();
    s.auth.definirSenhaConvite.mockResolvedValue({ tipo: 'sem-sessao' });
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    await preencherSenha(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Abra o link do e-mail de novo.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Você foi convidado(a)');
  });

  it('conta que já existe: com sessão e código ativo aceita direto, sem pedir senha', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('pronto');
    desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} existente />, s);
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/'));
    expect(s.acoes.aceitarConvite).toHaveBeenCalledWith({ token: TOKEN });
    expect(s.auth.definirSenhaConvite).not.toHaveBeenCalled();
  });

  it('logado com OUTRA conta: o aceite nem é tentado e aparece "Este convite é para outro e-mail"; o botão sai da conta', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('pronto');
    s.auth.emailDaSessao.mockResolvedValue('outra.pessoa@exemplo.test');
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} existente />, s);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este convite é para outro e-mail.');
    expect(screen.getByText('Você entrou com uma conta diferente da do convite. Saia e entre com o e-mail que recebeu o convite.')).toBeInTheDocument();
    expect(s.acoes.aceitarConvite).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Sair e entrar com outra conta' }));
    expect(s.auth.sair).toHaveBeenCalled();
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar'));
  });

  it('logado sem e-mail legível (sessão estranha): trata como outra conta, nunca aceita', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('pronto');
    s.auth.emailDaSessao.mockResolvedValue(null);
    desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} existente />, s);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este convite é para outro e-mail.');
    expect(s.acoes.aceitarConvite).not.toHaveBeenCalled();
  });

  it('a frase "já tem uma conta" (Vera): texto final com a saída "Peça um novo convite"', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('sem-sessao');
    desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} existente />, s);
    expect(await screen.findByText(/O e-mail deste convite já tem uma conta\. Entre com a sua senha e o código de segurança\./)).toHaveTextContent('Não encontra o e-mail? Peça um novo convite a quem convidou você.');
    expect(s.auth.emailDaSessao).not.toHaveBeenCalled();
  });

  it('conta que já existe, sem sessão (ou convite recusado): manda entrar primeiro e nunca troca a senha', async () => {
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('sem-sessao');
    const a = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} existente />, s);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Entre na sua conta para aceitar o convite.');
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
    expect(s.auth.definirSenhaConvite).not.toHaveBeenCalled();
    a.unmount();
    const s2 = criarServicosFalsos();
    s2.auth.situacaoMfa.mockResolvedValue('pronto');
    s2.acoes.aceitarConvite.mockResolvedValue(recusa('LIMITE_EXCEDIDO'));
    desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} existente />, s2);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Entre na sua conta para aceitar o convite.');
  });

  it('falha ao criar a conta: mensagem fixa', async () => {
    const s = criarServicosFalsos();
    s.auth.definirSenhaConvite.mockResolvedValue({ tipo: 'erro' });
    const { user } = desenhar(<FluxoConvite token={TOKEN} convite={CONVITE} />, s);
    await preencherSenha(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível continuar.Tente de novo em instantes.');
  });
});
