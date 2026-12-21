import type postgres from 'postgres';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { definirBanco, obterBanco } from '@/server/db/conexao';
import { comoUsuario } from '@/server/db/como-usuario';
import { bancoDePostgres } from '@/server/db/postgres';
import { definirFonteSessao, obterFonteSessao } from '@/server/auth/sessao';

afterEach(() => {
  definirBanco(null);
  definirFonteSessao(null);
  vi.unstubAllEnvs();
});

/** Dublê do driver "postgres": registra o que foi enviado, sem abrir conexão. */
function sqlFalso() {
  const chamadas: { texto: string; params: unknown[] }[] = [];
  const tx = {
    unsafe: async (texto: string, params: unknown[]) => {
      chamadas.push({ texto, params });
      return [{ ok: true }];
    },
  };
  const sql = { begin: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as postgres.Sql;
  return { sql, chamadas };
}

describe('adaptador do driver postgres', () => {
  it('comoUsuario define as claims e o papel dentro da MESMA transação, antes da consulta', async () => {
    const { sql, chamadas } = sqlFalso();
    const banco = bancoDePostgres(sql);
    const r = await comoUsuario(banco, { sub: 'id-de-teste', aal: 'aal2', email: 'a@example.com' }, (tx) => tx.query('select 1 as ok'));
    expect(r.rows).toEqual([{ ok: true }]);
    expect(chamadas.map((c) => c.texto)).toEqual([`select set_config('request.jwt.claims', $1, true)`, 'set local role authenticated', 'select 1 as ok']);
    expect(JSON.parse(chamadas[0]!.params[0] as string)).toEqual({ sub: 'id-de-teste', aal: 'aal2', role: 'authenticated', email: 'a@example.com' });
  });

  it('as claims não incluem e-mail quando ele não existe', async () => {
    const { sql, chamadas } = sqlFalso();
    await comoUsuario(bancoDePostgres(sql), { sub: 'x', aal: 'aal1' }, async () => 1);
    expect(JSON.parse(chamadas[0]!.params[0] as string)).toEqual({ sub: 'x', aal: 'aal1', role: 'authenticated' });
  });

  it('obterBanco valida o ambiente e reaproveita a mesma instância (sem abrir conexão até a 1ª consulta)', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-ficticio.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'chave-de-teste');
    vi.stubEnv('DATABASE_URL', 'postgres://usuario:senha-de-teste@localhost:5432/banco');
    vi.stubEnv('APP_URL', 'https://app.exemplo.invalid');
    const a = obterBanco();
    expect(obterBanco()).toBe(a);
  });

  it('obterBanco sem DATABASE_URL falha (o app não sobe com ambiente incompleto)', () => {
    vi.stubEnv('DATABASE_URL', '');
    expect(() => obterBanco()).toThrow(/DATABASE_URL/);
  });

  it('definirBanco substitui a conexão', () => {
    const falso = { transaction: async () => undefined as never };
    definirBanco(falso);
    expect(obterBanco()).toBe(falso);
  });
});

describe('registro da fonte de sessão', () => {
  it('usa a fonte definida e, sem ela, carrega a do Supabase sob demanda', async () => {
    const minha = { usuario: async () => null, consultorioAtivo: async () => null, definirConsultorioAtivo: async () => undefined };
    definirFonteSessao(minha);
    expect(await obterFonteSessao()).toBe(minha);
    definirFonteSessao(null);
    vi.doMock('next/headers', () => ({ cookies: async () => ({}) }));
    const padrao = await obterFonteSessao();
    expect(typeof padrao.usuario).toBe('function');
    expect(await obterFonteSessao()).toBe(padrao);
  });
});
