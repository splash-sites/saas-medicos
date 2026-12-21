// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EscolherConsultorio } from '@/componentes/consultorio';
import { roteador } from '../auxiliares/navegacao-falsa';
import { criarServicosFalsos, desenhar, recusa } from '../auxiliares/telas';

const A = { id: '11111111-1111-4111-8111-111111111111', nome: 'Consultório Exemplo Saúde', papeis: ['admin' as const, 'medico' as const] };
const B = { id: '22222222-2222-4222-8222-222222222222', nome: 'Clínica Modelo Centro', papeis: ['medico' as const] };

describe('escolher consultório', () => {
  it('mais de um: lista com o papel de cada um; escolher chama a ação e abre o painel', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<EscolherConsultorio consultorios={[A, B]} />, s);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Em qual consultório você vai trabalhar?');
    expect(screen.getByRole('list', { name: 'Seus consultórios' })).toBeInTheDocument();
    expect(screen.getByText('Seu papel: Administrador e Médico')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clínica Modelo Centro/ }));
    expect(s.acoes.trocarConsultorioAtivo).toHaveBeenCalledWith({ consultorioId: B.id });
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/'));
    expect(roteador.refresh).toHaveBeenCalled();
  });

  it('um só: abre direto, mostrando o carregando', async () => {
    const s = criarServicosFalsos();
    desenhar(<EscolherConsultorio consultorios={[A]} />, s);
    expect(screen.getByRole('status', { name: 'Carregando seus consultórios' })).toBeInTheDocument();
    await waitFor(() => expect(s.acoes.trocarConsultorioAtivo).toHaveBeenCalledWith({ consultorioId: A.id }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/'));
  });

  it('nenhum: explica e pede ao administrador (estado vazio)', () => {
    desenhar(<EscolherConsultorio consultorios={[]} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sua conta ainda não está em nenhum consultório');
    expect(screen.getByText(/Peça a um administrador do consultório para convidar você/)).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('erro ao abrir: alerta fixo e "Tentar de novo" repete o último pedido', async () => {
    const s = criarServicosFalsos();
    s.acoes.trocarConsultorioAtivo.mockResolvedValueOnce(recusa('ERRO_INTERNO'));
    const { user } = desenhar(<EscolherConsultorio consultorios={[A, B]} />, s);
    await user.click(screen.getByRole('button', { name: /Consultório Exemplo Saúde/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível abrir este consultório.');
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/'));
    expect(s.acoes.trocarConsultorioAtivo).toHaveBeenCalledTimes(2);
  });

  it('sessão vencida ao escolher: volta para a entrada com o aviso de sessão encerrada', async () => {
    const s = criarServicosFalsos();
    s.acoes.trocarConsultorioAtivo.mockResolvedValue(recusa('MFA_REQUERIDO'));
    const { user } = desenhar(<EscolherConsultorio consultorios={[A, B]} />, s);
    await user.click(screen.getByRole('button', { name: /Consultório Exemplo Saúde/ }));
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar?sessao=encerrada'));
  });

  it('sair encerra a sessão e vai para a entrada', async () => {
    const s = criarServicosFalsos();
    const { user } = desenhar(<EscolherConsultorio consultorios={[]} />, s);
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(s.auth.sair).toHaveBeenCalled();
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith('/entrar'));
  });
});
