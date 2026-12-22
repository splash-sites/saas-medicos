import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { ProvedorServicos } from '@/lib/servicos/contexto';
import type { AcoesEquipe, ServicoAuth, Servicos } from '@/lib/servicos/tipos';
import type { Resultado } from '@/server/acoes/resultado';

/** Serviços de teste: cada método é um `vi.fn` já com resposta de sucesso; o teste troca o que precisar. */
export function criarServicosFalsos(): { auth: { [K in keyof ServicoAuth]: ReturnType<typeof vi.fn> }; acoes: { [K in keyof AcoesEquipe]: ReturnType<typeof vi.fn> } } {
  const ok = (dados: unknown) => vi.fn(async () => ({ ok: true, dados }) as Resultado<unknown>);
  return {
    auth: {
      entrar: vi.fn(async () => ({ tipo: 'ok', proximo: 'codigo' })),
      situacaoMfa: vi.fn(async () => 'configurar'),
      prepararMfa: vi.fn(async () => ({ tipo: 'ok', fatorId: 'fator-1', qrCode: 'data:image/svg+xml;utf8,%3Csvg%2F%3E', chave: 'JBSWY3DPEHPK3PXP' })),
      confirmarMfa: vi.fn(async () => ({ tipo: 'ok' })),
      verificarCodigo: vi.fn(async () => ({ tipo: 'ok' })),
      emailDaSessao: vi.fn(async () => 'ma.convidada@exemplo.test'),
      sair: vi.fn(async () => undefined),
      pedirNovaSenha: vi.fn(async () => ({ tipo: 'ok' })),
      validarLinkRecuperacao: vi.fn(async () => 'valido'),
      definirNovaSenha: vi.fn(async () => ({ tipo: 'ok' })),
      definirSenhaConvite: vi.fn(async () => ({ tipo: 'ok' })),
    },
    acoes: {
      criarConsultorio: ok({ consultorioId: 'c1' }),
      convidarMembro: ok({ conviteId: 'cv1', expiraEm: '2026-12-23T12:00:00.000Z', entregue: true }),
      aceitarConvite: ok({ consultorioId: 'c1' }),
      mudarPapel: ok({ membroId: 'm1' }),
      desativarMembro: ok({ membroId: 'm1' }),
      trocarConsultorioAtivo: ok({ consultorioId: 'c1' }),
      refazerDoisFatores: ok({ membroId: 'm1' }),
      revogarConvite: ok({ conviteId: 'cv1' }),
    },
  };
}

export type ServicosFalsos = ReturnType<typeof criarServicosFalsos>;

export function recusa(codigo: string) {
  return { ok: false, erro: { codigo, mensagem: 'texto do servidor, nunca mostrado' } };
}

/** Desenha a tela com os serviços falsos e devolve o `user` (userEvent) para interagir. */
export function desenhar(ui: ReactElement, servicos: ServicosFalsos = criarServicosFalsos()) {
  const user = userEvent.setup();
  const resultado = render(<ProvedorServicos servicos={servicos as unknown as Servicos}>{ui}</ProvedorServicos>);
  return { user, servicos, ...resultado };
}
