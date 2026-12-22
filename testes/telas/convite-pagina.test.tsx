// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaginaConviteCliente } from '@/componentes/auth/convite-pagina';
import { criarServicosFalsos, desenhar } from '../auxiliares/telas';

const TOKEN = 'B'.repeat(43);
const resposta = (corpo: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => corpo }) as Response);

afterEach(() => window.history.replaceState(null, '', '/'));

describe('página do convite (token no #)', () => {
  it('lê o token do #, apaga-o da barra de endereços, manda por POST (nunca na URL) e mostra o convite', async () => {
    window.history.replaceState(null, '', `/convite#${TOKEN}`);
    const buscar = resposta({ convite: { consultorio: 'Consultório Exemplo', papeis: ['medico'], email: 'ma***@example.com' } });
    desenhar(<PaginaConviteCliente buscar={buscar as unknown as typeof fetch} />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Você foi convidado(a) para o Consultório Exemplo'));
    expect(window.location.hash).toBe('');
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/convite/consultar');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ token: TOKEN });
    expect(url).not.toContain(TOKEN);
    expect(screen.getByLabelText('E-mail do convite')).toHaveValue('ma***@example.com');
  });

  it('sem # ou token fora do formato: tela única de convite inválido, sem chamar o servidor', async () => {
    const buscar = resposta({});
    window.history.replaceState(null, '', '/convite#../../x');
    const a = desenhar(<PaginaConviteCliente buscar={buscar as unknown as typeof fetch} />);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este convite não está mais válido');
    a.unmount();
    window.history.replaceState(null, '', '/convite');
    desenhar(<PaginaConviteCliente buscar={buscar as unknown as typeof fetch} />);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Este convite não está mais válido');
    expect(buscar).not.toHaveBeenCalled();
  });

  it('convite nulo, resposta de erro (429) ou rede fora: a mesma tela única', async () => {
    for (const buscar of [resposta({ convite: null }), resposta({ erro: 'LIMITE_EXCEDIDO' }, false), vi.fn(async () => Promise.reject(new Error('rede')))]) {
      window.history.replaceState(null, '', `/convite#${TOKEN}`);
      const a = desenhar(<PaginaConviteCliente buscar={buscar as unknown as typeof fetch} />);
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Este convite não está mais válido'));
      a.unmount();
    }
  });

  it('?existente=1 é mantido na barra de endereços e liga o modo "conta que já existe"', async () => {
    window.history.replaceState(null, '', `/convite?existente=1#${TOKEN}`);
    const s = criarServicosFalsos();
    s.auth.situacaoMfa.mockResolvedValue('sem-sessao');
    const buscar = resposta({ convite: { consultorio: 'Consultório Exemplo', papeis: ['medico'], email: 'ma***@example.com' } });
    desenhar(<PaginaConviteCliente buscar={buscar as unknown as typeof fetch} />, s);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Entre na sua conta para aceitar o convite.'));
    expect(window.location.search).toBe('?existente=1');
    expect(window.location.hash).toBe('');
  });

  it('?existente=1 com token inválido, vencido ou usado: a MESMA tela genérica, sem a frase "já tem uma conta" (Vera)', async () => {
    const generico = 'Este convite não está mais válido';
    const casos: [string, ReturnType<typeof resposta>][] = [
      ['/convite?existente=1#../../x', resposta({})],
      ['/convite?existente=1', resposta({})],
      [`/convite?existente=1#${TOKEN}`, resposta({ convite: null })],
      [`/convite?existente=1#${TOKEN}`, resposta({ erro: 'LIMITE_EXCEDIDO' }, false)],
    ];
    for (const [url, buscar] of casos) {
      window.history.replaceState(null, '', url);
      const s = criarServicosFalsos();
      const a = desenhar(<PaginaConviteCliente buscar={buscar as unknown as typeof fetch} />, s);
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(generico));
      expect(screen.queryByText(/já tem uma conta/)).toBeNull();
      expect(s.auth.situacaoMfa).not.toHaveBeenCalled();
      a.unmount();
    }
  });
});
