import { vi } from 'vitest';

/** Dublê de `next/navigation` para os testes de tela: registra navegações e deixa `redirect`/`notFound` lançarem como o Next. */
export const roteador = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() };
export const caminho = { atual: '/' };

export class RedirecionamentoFalso extends Error {
  constructor(public readonly destino: string) {
    super(`REDIRECT:${destino}`);
  }
}
export class NaoEncontradoFalso extends Error {}

export const useRouter = () => roteador;
export const usePathname = () => caminho.atual;
export function redirect(destino: string): never {
  throw new RedirecionamentoFalso(destino);
}
export function notFound(): never {
  throw new NaoEncontradoFalso('NOT_FOUND');
}

export function zerarNavegacao() {
  for (const f of Object.values(roteador)) f.mockReset();
  caminho.atual = '/';
}
