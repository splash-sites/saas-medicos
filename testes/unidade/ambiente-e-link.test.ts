import { afterEach, describe, expect, it, vi } from 'vitest';
import { mascararEmail } from '@/lib/email-mascara';
import { DESTINO_LINK, DESTINO_LINK_FALHA, linkAuthEntrada } from '@/lib/validacao/link-auth';
import { register, variaveisOpcionaisAusentes } from '@/instrumentation';
import { lerAmbiente } from '@/server/env';

const BASE = { NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.invalid', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pk', DATABASE_URL: 'postgres://u:p@h/d', APP_URL: 'https://app.exemplo.test' };

describe('máscara do e-mail (navegador)', () => {
  it('1 letra até 3 caracteres, 2 acima, "***" fixo e domínio inteiro', () => {
    expect(mascararEmail('a@x.com')).toBe('a***@x.com');
    expect(mascararEmail('abc@x.com')).toBe('a***@x.com');
    expect(mascararEmail('abcd@x.com')).toBe('ab***@x.com');
    expect(mascararEmail('marina.oliveira@x.com')).toBe('ma***@x.com');
    expect(mascararEmail('sem-arroba')).toBe('se***@');
  });
});

describe('parâmetros do link do e-mail', () => {
  it('destinos fixos e validação estrita', () => {
    expect(DESTINO_LINK).toEqual({ invite: '/convite', recovery: '/nova-senha' });
    expect(DESTINO_LINK_FALHA).toEqual({ invite: '/link-vencido', recovery: '/nova-senha' });
    expect(linkAuthEntrada.safeParse({ token_hash: 'abcDEF123_-', type: 'invite' }).success).toBe(true);
    expect(linkAuthEntrada.safeParse({ token_hash: 'abcDEF123_-', type: 'invite', next: '/x' }).success).toBe(false);
  });
});

describe('ambiente', () => {
  it('CONVITE_RETENCAO_DIAS: opcional, número inteiro de 1 a 3650', () => {
    expect(lerAmbiente({ ...BASE }).CONVITE_RETENCAO_DIAS).toBeUndefined();
    expect(lerAmbiente({ ...BASE, CONVITE_RETENCAO_DIAS: '90' }).CONVITE_RETENCAO_DIAS).toBe(90);
    for (const ruim of ['0', '3651', 'abc', '1.5']) expect(() => lerAmbiente({ ...BASE, CONVITE_RETENCAO_DIAS: ruim })).toThrow();
  });

  it('R4-6: só os NOMES das opcionais em uso que faltam', () => {
    expect(variaveisOpcionaisAusentes({})).toEqual(['SUPABASE_SECRET_KEY', 'IP_CHAVE_HASH', 'CRON_SECRET']);
    expect(variaveisOpcionaisAusentes({ SUPABASE_SECRET_KEY: 'x', IP_CHAVE_HASH: 'y', CRON_SECRET: 'z' })).toEqual([]);
  });

  describe('register() em produção', () => {
    const original = { ...process.env };
    afterEach(() => {
      process.env = { ...original };
      vi.restoreAllMocks();
    });

    it('avisa os nomes que faltam (sem valores) e não avisa fora de produção', async () => {
      const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      Object.assign(process.env, BASE, { NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production', SUPABASE_SECRET_KEY: 'valor-secreto-nao-logar' });
      delete process.env['NEXT_PHASE'];
      delete process.env['IP_CHAVE_HASH'];
      delete process.env['CRON_SECRET'];
      await register();
      expect(JSON.parse(aviso.mock.calls[0]![0] as string)).toEqual({ nivel: 'aviso', acao: 'ambiente', ausentes: ['IP_CHAVE_HASH', 'CRON_SECRET'] });
      expect(JSON.stringify(aviso.mock.calls)).not.toContain('valor-secreto');
      aviso.mockClear();
      Object.assign(process.env, { NODE_ENV: 'test' });
      await register();
      expect(aviso).not.toHaveBeenCalled();
    });

    it('sem nada faltando não avisa; ambiente inválido derruba a subida', async () => {
      const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      Object.assign(process.env, BASE, { NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production', SUPABASE_SECRET_KEY: 'a', IP_CHAVE_HASH: 'b', CRON_SECRET: 'c' });
      delete process.env['NEXT_PHASE'];
      await register();
      expect(aviso).not.toHaveBeenCalled();
      delete process.env['DATABASE_URL'];
      await expect(register()).rejects.toThrow('DATABASE_URL');
    });
  });
});
