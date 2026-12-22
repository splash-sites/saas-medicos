// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contaExemplo, equipeExemplo, equipeSoVoce } from '@/componentes/demo/servicos-demo';
import { ErroCargaEquipe, EsqueletoEquipe, SemPermissaoEquipe, TelaEquipe } from '@/componentes/equipe/tela-equipe';
import type { DadosEquipe } from '@/lib/tipos-equipe';
import { roteador } from '../auxiliares/navegacao-falsa';
import { criarServicosFalsos, desenhar, recusa } from '../auxiliares/telas';

const conta = contaExemplo();
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function tela(dados: DadosEquipe = equipeExemplo(), s = criarServicosFalsos()) {
  return desenhar(<TelaEquipe conta={conta} dados={dados} />, s);
}
const linha = (nome: string | RegExp) => screen.getByRole('row', { name: nome });

describe('equipe: lista', () => {
  it('tabela com legenda, cabeçalhos e uma linha por pessoa (membros, convite pendente e desativado)', () => {
    tela();
    const tabela = screen.getByRole('table');
    expect(within(tabela).getByText('6 pessoas', { selector: 'caption' })).toBeInTheDocument();
    expect(within(tabela).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Nome', 'Papéis', 'Situação', 'Ações']);
    expect(within(tabela).getAllByRole('row')).toHaveLength(7);
    expect(linha(/Helena Prado/)).toHaveTextContent('(você)');
    expect(linha(/Helena Prado/)).toHaveTextContent('AdministradorMédico');
    expect(linha(/Camila Duarte/)).toHaveTextContent('Convite pendente');
    expect(linha(/Camila Duarte/)).toHaveTextContent('Convite enviado, vence em 2 dias');
    expect(linha(/Sérgio Lima/)).toHaveTextContent('Desativado');
    expect(linha(/Sérgio Lima/)).toHaveTextContent('Sem acesso');
    expect(within(linha(/Sérgio Lima/)).queryByRole('button')).toBeNull();
  });

  it('botões de ação têm nome completo (com a pessoa); o próprio admin não vê "Refazer código"', () => {
    tela();
    expect(screen.getByRole('button', { name: 'Desativar André Nunes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mudar papéis de André Nunes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refazer o código de segurança de André Nunes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar convite de camila.duarte@exemplo.test' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refazer o código de segurança de Helena/ })).toBeNull();
  });

  it('vazio: só o próprio admin, sem convite: orientação de "só o papel de que ela precisa"', () => {
    tela(equipeSoVoce());
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Você é a única pessoa por aqui' })).toBeInTheDocument();
    expect(screen.getByText(/ativar o código de segurança\. Dê a cada pessoa só o papel de que ela precisa\./)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '+ Convidar pessoa' }).length).toBeGreaterThan(0);
  });

  it('membro sem nome cadastrado mostra "Nome não informado"; pedido de refazer o código vira etiqueta', () => {
    const dados = equipeExemplo();
    dados.membros[1] = { ...dados.membros[1]!, nome: null, email: undefined, refazer2faEm: '2026-12-20T10:00:00.000Z' };
    tela(dados);
    expect(screen.getByText('Nome não informado')).toBeInTheDocument();
    expect(screen.getByText('Código a refazer')).toBeInTheDocument();
  });

  it('carregando, erro de carga e sem permissão têm textos próprios', async () => {
    const { unmount } = desenhar(<EsqueletoEquipe />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando a equipe');
    unmount();
    const erro = desenhar(<ErroCargaEquipe />);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar a equipe.Tente de novo em instantes.');
    await erro.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(roteador.refresh).toHaveBeenCalled();
    erro.unmount();
    desenhar(<SemPermissaoEquipe />);
    expect(screen.getByRole('alert')).toHaveTextContent('Você não tem permissão para ver esta página.Se precisa dela, fale com um administrador do consultório.');
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
  });
});

describe('equipe: convidar', () => {
  async function abrir(s = criarServicosFalsos(), dados?: DadosEquipe) {
    const r = tela(dados, s);
    await r.user.click(screen.getAllByRole('button', { name: '+ Convidar pessoa' })[0]!);
    return r;
  }

  it('janela com nome, e-mail e os 4 papéis com a descrição da Vera; nenhum papel marcado de partida (menor privilégio) e foco no nome', async () => {
    await abrir();
    const janela = screen.getByRole('dialog', { name: 'Convidar pessoa' });
    expect(within(janela).getByLabelText('Nome da pessoa')).toBeInTheDocument();
    for (const caixa of within(janela).getAllByRole('checkbox')) expect(caixa).not.toBeChecked();
    expect(within(janela).getByLabelText('Nome da pessoa')).toHaveFocus();
    expect(within(janela).getByRole('checkbox', { name: 'Administrador' })).toHaveAccessibleDescription(/Não vê os documentos dos pacientes/);
    expect(within(janela).getByRole('checkbox', { name: 'Financeiro' })).toHaveAccessibleDescription('Cuida de todo o financeiro. Dos pacientes, vê apenas o nome. A agenda é só para consulta: não pode alterar.');
    expect(within(janela).getByText(/O convite vale por 48 horas\./)).toBeInTheDocument();
  });

  it('validações: nome curto, e-mail inválido e nenhum papel; nada é enviado', async () => {
    const s = criarServicosFalsos();
    const { user } = await abrir(s);
    const janela = screen.getByRole('dialog');
    await user.type(within(janela).getByLabelText('E-mail da pessoa'), 'sem-arroba');
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(within(janela).getByText('Digite o nome da pessoa, com pelo menos 2 letras.')).toBeInTheDocument();
    expect(within(janela).getByText('Digite um e-mail válido, como nome@clinica.com.br.')).toBeInTheDocument();
    expect(within(janela).getByText('Escolha pelo menos um papel.')).toBeInTheDocument();
    expect(within(janela).getByLabelText('E-mail da pessoa')).toHaveAttribute('aria-invalid', 'true');
    expect(s.acoes.convidarMembro).not.toHaveBeenCalled();
    // F-2: erros anunciados e foco no primeiro campo com erro.
    for (const alerta of within(janela).getAllByRole('alert')) expect(alerta).toHaveClass('erro-campo');
    expect(within(janela).getAllByRole('alert')).toHaveLength(3);
    expect(within(janela).getByLabelText('Nome da pessoa')).toHaveFocus();
    expect(within(janela).getByLabelText('Nome da pessoa')).toHaveAccessibleDescription('Digite o nome da pessoa, com pelo menos 2 letras.');
  });

  it('só o papel falta: o foco vai para a primeira opção de papel e o erro descreve o grupo', async () => {
    const s = criarServicosFalsos();
    const { user } = await abrir(s);
    const janela = screen.getByRole('dialog');
    await user.type(within(janela).getByLabelText('Nome da pessoa'), 'Pessoa Teste');
    await user.type(within(janela).getByLabelText('E-mail da pessoa'), 'pessoa@exemplo.test');
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(within(janela).getByRole('checkbox', { name: 'Administrador' })).toHaveFocus();
    expect(within(janela).getByRole('group', { name: /Papéis/ })).toHaveAccessibleDescription(/Escolha pelo menos um papel/);
    expect(s.acoes.convidarMembro).not.toHaveBeenCalled();
  });

  async function preencher(user: ReturnType<typeof desenhar>['user']) {
    const janela = screen.getByRole('dialog');
    await user.type(within(janela).getByLabelText('Nome da pessoa'), 'Pessoa Teste');
    await user.type(within(janela).getByLabelText('E-mail da pessoa'), 'Pessoa.Teste@Exemplo.test');
    await user.click(within(janela).getByRole('checkbox', { name: 'Secretária' }));
    return janela;
  }

  it('sucesso: chama a ação com nome, e-mail em minúsculas e papéis; fecha, avisa e recarrega a lista', async () => {
    const s = criarServicosFalsos();
    const { user } = await abrir(s);
    const janela = await preencher(user);
    await user.click(within(janela).getByRole('checkbox', { name: 'Médico' }));
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    await waitFor(() => expect(s.acoes.convidarMembro).toHaveBeenCalledWith({ nome: 'Pessoa Teste', email: 'pessoa.teste@exemplo.test', papeis: ['medico', 'secretaria'] }));
    expect(await screen.findByText('Convite enviado para pessoa.teste@exemplo.test. Vale por 48 horas.')).toBeInTheDocument();
    expect(roteador.refresh).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('carregando: botão "Enviando..." desativado', async () => {
    const s = criarServicosFalsos();
    s.acoes.convidarMembro.mockImplementation(() => new Promise(() => undefined));
    const { user } = await abrir(s);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(await screen.findByRole('button', { name: 'Enviando...' })).toBeDisabled();
  });

  it('erros do servidor: já na equipe (conflito), limite e falha geral, cada um com o seu texto', async () => {
    const s = criarServicosFalsos();
    s.acoes.convidarMembro.mockResolvedValueOnce(recusa('CONFLITO')).mockResolvedValueOnce(recusa('LIMITE_EXCEDIDO')).mockResolvedValueOnce(recusa('ERRO_INTERNO'));
    const { user } = await abrir(s);
    const janela = await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Este e-mail já faz parte da equipe.Para mudar o papel, use "Mudar papéis" na lista.');
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    await waitFor(() => expect(within(janela).getByRole('alert')).toHaveTextContent('Muitas tentativas.'));
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    await waitFor(() => expect(within(janela).getByRole('alert')).toHaveTextContent('Não foi possível enviar o convite.'));
  });

  it('convite criado mas e-mail não entregue (SMTP ainda não ligado): aviso na página, sem dizer "enviado"', async () => {
    const s = criarServicosFalsos();
    s.acoes.convidarMembro.mockResolvedValue({ ok: true, dados: { conviteId: 'x', expiraEm: '2026-12-23T00:00:00.000Z', entregue: false } });
    const { user } = await abrir(s);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(await screen.findByText('O convite foi criado, mas o e-mail não foi enviado.')).toBeInTheDocument();
    expect(screen.getByText(/Cancele esse convite e envie outro em alguns minutos\. Se continuar, escreva para a Splash em \[CONTATO\]\./)).toBeInTheDocument();
    expect(screen.queryByText(/Convite enviado para/)).toBeNull();
  });

  it('entrada recusada pelo servidor marca o campo de e-mail; sessão vencida leva à entrada', async () => {
    const s = criarServicosFalsos();
    s.acoes.convidarMembro.mockResolvedValueOnce(recusa('ENTRADA_INVALIDA')).mockResolvedValueOnce(recusa('NAO_AUTENTICADO'));
    const { user } = await abrir(s);
    const janela = await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    await waitFor(() => expect(within(janela).getByLabelText('E-mail da pessoa')).toHaveAttribute('aria-invalid', 'true'));
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar?sessao=encerrada'));
  });

  it('Cancelar e Esc fecham a janela sem enviar', async () => {
    const s = criarServicosFalsos();
    const { user } = await abrir(s);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getAllByRole('button', { name: '+ Convidar pessoa' })[0]!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // O jsdom não dispara "cancel" com a tecla Esc como o navegador faz: simulamos o evento nativo.
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(document.querySelector('dialog[open]')).toBeNull());
    expect(s.acoes.convidarMembro).not.toHaveBeenCalled();
  });
});

describe('equipe: mudar papéis', () => {
  it('abre com os papéis atuais marcados; salvar manda a lista na ordem fixa', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Mudar papéis de André Nunes' }));
    const janela = screen.getByRole('dialog', { name: 'Mudar papéis de André Nunes' });
    expect(within(janela).getByRole('checkbox', { name: 'Médico' })).toBeChecked();
    expect(within(janela).queryByRole('alert')).toBeNull();
    await user.click(within(janela).getByRole('checkbox', { name: 'Financeiro' }));
    await user.click(within(janela).getByRole('checkbox', { name: 'Administrador' }));
    await user.click(screen.getByRole('button', { name: 'Salvar papéis' }));
    await waitFor(() => expect(s.acoes.mudarPapel).toHaveBeenCalledWith({ membroId: ID(2), papeis: ['admin', 'medico', 'financeiro'] }));
    expect(await screen.findByText('Papéis atualizados.')).toBeInTheDocument();
  });

  it('nenhum papel marcado: erro no campo e nada é enviado', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Mudar papéis de André Nunes' }));
    await user.click(screen.getByRole('checkbox', { name: 'Médico' }));
    await user.click(screen.getByRole('button', { name: 'Salvar papéis' }));
    expect(screen.getByText('Escolha pelo menos um papel.')).toBeInTheDocument();
    expect(s.acoes.mudarPapel).not.toHaveBeenCalled();
  });

  it('último administrador: aviso, e o botão fica desativado enquanto o papel de admin estiver desmarcado', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Mudar papéis de Helena Prado' }));
    const janela = screen.getByRole('dialog');
    expect(within(janela).getByRole('alert')).toHaveTextContent('Este é o único administrador.');
    expect(screen.getByRole('button', { name: 'Salvar papéis' })).toBeEnabled();
    await user.click(within(janela).getByRole('checkbox', { name: 'Administrador' }));
    expect(screen.getByRole('button', { name: 'Salvar papéis' })).toBeDisabled();
    expect(s.acoes.mudarPapel).not.toHaveBeenCalled();
  });

  it('com dois administradores, não há aviso de último', async () => {
    const dados = equipeExemplo();
    dados.membros[1] = { ...dados.membros[1]!, papeis: ['admin'] };
    const { user } = tela(dados);
    await user.click(screen.getByRole('button', { name: 'Mudar papéis de Helena Prado' }));
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull();
  });

  it('o banco recusa por último admin (conflito): mostra o aviso; "não encontrado" atualiza a lista', async () => {
    const s = criarServicosFalsos();
    s.acoes.mudarPapel.mockResolvedValueOnce(recusa('CONFLITO')).mockResolvedValueOnce(recusa('NAO_ENCONTRADO'));
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Mudar papéis de André Nunes' }));
    await user.click(screen.getByRole('button', { name: 'Salvar papéis' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Este é o único administrador.');
    await user.click(screen.getByRole('button', { name: 'Salvar papéis' }));
    expect(await screen.findByText('Esta pessoa não está mais na equipe. A lista foi atualizada.')).toBeInTheDocument();
    expect(roteador.refresh).toHaveBeenCalled();
  });
});

describe('equipe: desativar', () => {
  it('confirmação com o texto da Vera; confirmar chama a ação e avisa', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Desativar André Nunes' }));
    const janela = screen.getByRole('dialog', { name: 'Desativar André Nunes?' });
    expect(janela).toHaveTextContent('A pessoa perde o acesso ao painel agora. O registro do que a pessoa fez no painel continua guardado, por segurança e para fins de auditoria, e não é apagado.');
    expect(janela).not.toHaveTextContent(/tudo o que ela fez/i);
    await user.click(within(janela).getByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(s.acoes.desativarMembro).toHaveBeenCalledWith({ membroId: ID(2) }));
    expect(await screen.findByText('Pessoa desativada.')).toBeInTheDocument();
  });

  it('último administrador: aviso com o caminho e botão de confirmar desativado', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Desativar Helena Prado' }));
    const janela = screen.getByRole('dialog');
    expect(within(janela).getByRole('alert')).toHaveTextContent('Não é possível desativar o único administrador.');
    expect(within(janela).getByRole('button', { name: 'Desativar' })).toBeDisabled();
    expect(s.acoes.desativarMembro).not.toHaveBeenCalled();
  });

  it('falha geral aparece dentro da janela', async () => {
    const s = criarServicosFalsos();
    s.acoes.desativarMembro.mockResolvedValueOnce(recusa('ERRO_INTERNO'));
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Desativar André Nunes' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument();
  });

  it('botão mostra "Desativando..." desativado enquanto espera', async () => {
    const s = criarServicosFalsos();
    s.acoes.desativarMembro.mockImplementation(() => new Promise(() => undefined));
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Desativar André Nunes' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }));
    expect(await screen.findByRole('button', { name: 'Desativando...' })).toBeDisabled();
  });
});

describe('equipe: refazer o código de segurança e cancelar convite', () => {
  it('refazer: confirma com o aviso de segurança e registra o pedido', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Refazer o código de segurança de Marina Oliveira' }));
    const janela = screen.getByRole('dialog');
    expect(janela).toHaveTextContent('Nunca peça a senha nem o código da pessoa.');
    await user.click(within(janela).getByRole('button', { name: 'Registrar pedido' }));
    await waitFor(() => expect(s.acoes.refazerDoisFatores).toHaveBeenCalledWith({ membroId: ID(3) }));
    expect(await screen.findByText('Pedido registrado. A Splash vai refazer o código depois de confirmar o pedido com você.')).toBeInTheDocument();
  });

  it('refazer: recusa do servidor mostra falha e permite tentar de novo', async () => {
    const s = criarServicosFalsos();
    s.acoes.refazerDoisFatores.mockResolvedValueOnce(recusa('ERRO_INTERNO'));
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Refazer o código de segurança de Marina Oliveira' }));
    await user.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar pedido' })).toBeEnabled();
  });

  it('cancelar convite: confirma com o e-mail no texto, chama a revogação e avisa', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Cancelar convite de camila.duarte@exemplo.test' }));
    const janela = screen.getByRole('dialog', { name: 'Cancelar o convite?' });
    expect(janela).toHaveTextContent('O link enviado para camila.duarte@exemplo.test deixa de funcionar.');
    await user.click(within(janela).getByRole('button', { name: 'Cancelar convite' }));
    await waitFor(() => expect(s.acoes.revogarConvite).toHaveBeenCalledWith({ conviteId: ID(5) }));
    expect(await screen.findByText('Convite cancelado.')).toBeInTheDocument();
  });

  it('cancelar convite que já não existe: aviso de lista atualizada', async () => {
    const s = criarServicosFalsos();
    s.acoes.revogarConvite.mockResolvedValue(recusa('NAO_ENCONTRADO'));
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Cancelar convite de camila.duarte@exemplo.test' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar convite' }));
    expect(await screen.findByText('Esta pessoa não está mais na equipe. A lista foi atualizada.')).toBeInTheDocument();
  });

  it('"Voltar" fecha sem cancelar', async () => {
    const s = criarServicosFalsos();
    const { user } = tela(equipeExemplo(), s);
    await user.click(screen.getByRole('button', { name: 'Cancelar convite de camila.duarte@exemplo.test' }));
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(s.acoes.revogarConvite).not.toHaveBeenCalled();
  });
});
