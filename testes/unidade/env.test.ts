import { describe, expect, it } from 'vitest';
import { ErroAmbiente, lerAmbiente } from '@/server/env';

const valido = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://exemplo.invalid',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'valor-de-teste',
  DATABASE_URL: 'postgres://usuario:senha-de-teste@localhost:5432/banco',
  APP_URL: 'https://app.exemplo.invalid',
};

describe('variáveis de ambiente', () => {
  it('aceita o conjunto mínimo', () => {
    expect(lerAmbiente(valido).APP_URL).toBe('https://app.exemplo.invalid');
  });
  it('falha listando só os NOMES das variáveis com problema, nunca os valores', () => {
    let erro: unknown;
    try {
      lerAmbiente({ ...valido, DATABASE_URL: '', APP_URL: 'não é url', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined });
    } catch (e) {
      erro = e;
    }
    expect(erro).toBeInstanceOf(ErroAmbiente);
    const e = erro as ErroAmbiente;
    expect(e.variaveis.sort()).toEqual(['APP_URL', 'DATABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY']);
    expect(e.message).not.toContain('não é url');
    expect(e.message).not.toContain('senha-de-teste');
  });
  it('usa process.env por padrão', () => {
    expect(() => lerAmbiente({})).toThrow(ErroAmbiente);
  });
});
