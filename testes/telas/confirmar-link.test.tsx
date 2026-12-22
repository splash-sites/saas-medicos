// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PaginaConfirmar from '@/app/auth/confirmar/page';
import PaginaLinkVencido from '@/app/(auth)/link-vencido/page';
import PaginaNadaAlterado from '@/app/(auth)/nada-alterado/page';
import { ConfirmarLink } from '@/componentes/auth/confirmar-link';
import { RedirecionamentoFalso } from '../auxiliares/navegacao-falsa';
import { desenhar } from '../auxiliares/telas';

const resposta = (corpo: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => corpo }) as Response);

describe('página do link do e-mail (R4-2)', () => {
  it('o GET só mostra o botão "Continuar": nada é verificado ao abrir a página', async () => {
    const buscar = resposta({ destino: '/convite' });
    desenhar(<ConfirmarLink tokenHash="abcDEF123_-xyz" tipo="invite" buscar={buscar as unknown as typeof fetch} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Continuar para o convite');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();
    expect(buscar).not.toHaveBeenCalled();
  });

  it('clique: POST com token_hash e type no CORPO e navega para o destino, somando o # do convite que só o navegador tem', async () => {
    window.history.replaceState(null, '', '/auth/confirmar?token_hash=abcDEF123_-xyz&type=invite#TOKEN_DO_CONVITE');
    const buscar = resposta({ destino: '/convite' });
    const ir = vi.fn();
    const { user } = desenhar(<ConfirmarLink tokenHash="abcDEF123_-xyz" tipo="invite" buscar={buscar as unknown as typeof fetch} ir={ir} />);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(ir).toHaveBeenCalledWith('/convite#TOKEN_DO_CONVITE'));
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/auth/confirmar/verificar');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ token_hash: 'abcDEF123_-xyz', type: 'invite' });
    expect(JSON.stringify(init.body)).not.toContain('TOKEN_DO_CONVITE');
    window.history.replaceState(null, '', '/');
  });

  it('recuperação: destino /nova-senha sem somar nada; link vencido vai para /link-vencido', async () => {
    const ir = vi.fn();
    const a = desenhar(<ConfirmarLink tokenHash="abcDEF123_-xyz" tipo="recovery" buscar={resposta({ destino: '/nova-senha' }) as unknown as typeof fetch} ir={ir} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Continuar para criar a nova senha');
    expect(screen.getByRole('link', { name: 'Não fui eu que pedi' })).toHaveAttribute('href', '/nada-alterado?tipo=recovery');
    await a.user.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(ir).toHaveBeenCalledWith('/nova-senha'));
    a.unmount();
    const b = desenhar(<ConfirmarLink tokenHash="abcDEF123_-xyz" tipo="invite" buscar={resposta({ destino: '/link-vencido' }) as unknown as typeof fetch} ir={ir} />);
    expect(screen.getByRole('link', { name: 'Não esperava este convite' })).toHaveAttribute('href', '/nada-alterado?tipo=invite');
    expect(screen.queryByRole('link', { name: 'Não fui eu que pedi' })).toBeNull();
    await b.user.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(ir).toHaveBeenLastCalledWith('/link-vencido'));
  });

  it('rede fora, erro do servidor ou destino estranho (outro site): aviso fixo, sem navegar', async () => {
    for (const buscar of [vi.fn(async () => Promise.reject(new Error('rede'))), resposta({ erro: 'X' }, false), resposta({ destino: 'https://evil.example' }), resposta({ destino: '//evil.example' }), resposta({})]) {
      const ir = vi.fn();
      const { user, unmount } = desenhar(<ConfirmarLink tokenHash="abcDEF123_-xyz" tipo="invite" buscar={buscar as unknown as typeof fetch} ir={ir} />);
      await user.click(screen.getByRole('button', { name: 'Continuar' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível continuar.');
      expect(ir).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('a página (servidor) valida os parâmetros: formato ruim vai para /link-vencido, bom mostra o botão', async () => {
    const el = await PaginaConfirmar({ searchParams: Promise.resolve({ token_hash: 'abcDEF123_-xyz', type: 'recovery' }) });
    expect(el.props).toMatchObject({ tokenHash: 'abcDEF123_-xyz', tipo: 'recovery' });
    for (const ruim of [{}, { token_hash: 'abc', type: 'invite' }, { token_hash: 'abcDEF123_-xyz', type: 'x' }, { token_hash: ['a', 'b'], type: 'invite' }, { token_hash: 'abcDEF123_-xyz', type: 'invite', extra: '1' }]) {
      await expect(PaginaConfirmar({ searchParams: Promise.resolve(ruim) })).rejects.toThrow(RedirecionamentoFalso);
    }
  });

  it('página "link vencido": uma tela só, sem dizer o motivo, com saída para entrar', () => {
    desenhar(<PaginaLinkVencido />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Este link não está mais válido.');
    expect(screen.getByText('Ele pode ter vencido (o link do convite vale por 24 horas), já ter sido usado ou ter sido cancelado. Peça um novo convite a quem convidou você.')).toBeInTheDocument();
    expect(screen.queryByText(/venceu\./)).toBeNull(); // não afirma a causa
    expect(screen.getByRole('link', { name: 'Já tenho conta: entrar' })).toHaveAttribute('href', '/entrar');
  });

  it('destino do botão "não esperava": "Tudo certo, nada foi alterado." sem tocar no servidor, com o texto certo por tipo', async () => {
    const a = desenhar(await PaginaNadaAlterado({ searchParams: Promise.resolve({ tipo: 'invite' }) }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tudo certo, nada foi alterado.');
    expect(screen.getByText('O convite não foi aceito. Você pode fechar esta página.')).toBeInTheDocument();
    a.unmount();
    const b = desenhar(await PaginaNadaAlterado({ searchParams: Promise.resolve({ tipo: 'recovery' }) }));
    expect(screen.getByText(/Sua senha continua a mesma\. Você pode fechar esta página\. Se receber vários pedidos assim, avise um administrador do consultório\./)).toBeInTheDocument();
    b.unmount();
    desenhar(await PaginaNadaAlterado({ searchParams: Promise.resolve({ tipo: ['x', 'y'] }) })); // valor estranho: texto do convite, nada quebra
    expect(screen.getByText('O convite não foi aceito. Você pode fechar esta página.')).toBeInTheDocument();
  });
});
