import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fachada from '@/app/acoes-equipe';
import { register } from '@/instrumentation';
import { ErroAmbiente } from '@/server/env';

afterEach(() => vi.unstubAllEnvs());

describe('fachada "use server"', () => {
  it('repassa a entrada ao wrapper, que a valida (entrada inválida nunca chega ao banco)', async () => {
    for (const nome of ['criarConsultorio', 'convidarMembro', 'aceitarConvite', 'mudarPapel', 'desativarMembro', 'refazerDoisFatores', 'revogarConvite', 'trocarConsultorioAtivo'] as const) {
      expect(await fachada[nome]({ lixo: true }), nome).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });
});

describe('instrumentation', () => {
  it('em produção (servidor), sem variáveis o app não sobe', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PHASE', '');
    vi.stubEnv('DATABASE_URL', '');
    await expect(register()).rejects.toBeInstanceOf(ErroAmbiente);
  });
  it('fora de produção ou durante o build, não valida', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('NODE_ENV', 'development');
    await expect(register()).resolves.toBeUndefined();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    await expect(register()).resolves.toBeUndefined();
  });
});
