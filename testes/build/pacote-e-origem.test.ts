import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * M-6 do review (escopo 4.5 e 4.8). Faz um build de produção de verdade com valores-sentinela nas
 * variáveis secretas e confere (1) que nenhum segredo nem nome de variável de servidor chega ao pacote do
 * navegador e (2) que a checagem de origem das Server Actions não foi afrouxada.
 */
const RAIZ = join(__dirname, '..', '..');
const NEXT = join(RAIZ, 'node_modules', 'next', 'dist', 'bin', 'next');
const PORTA = 4619;
const SENTINELAS = {
  DATABASE_URL: 'postgres://sentinela-usuario:SENTINELA-SENHA-DB@localhost:5432/banco',
  SUPABASE_SECRET_KEY: 'SENTINELA-CHAVE-DE-SERVICO',
  CPF_CHAVE_CIFRA_V1: 'SENTINELA-CHAVE-CIFRA',
  CPF_CHAVE_HASH: 'SENTINELA-CHAVE-HASH-CPF',
  PORTAL_CHAVE_HASH: 'SENTINELA-CHAVE-PORTAL',
  IP_CHAVE_HASH: 'SENTINELA-CHAVE-IP',
  CRON_SECRET: 'SENTINELA-CRON',
};
const AMBIENTE = {
  ...process.env,
  ...SENTINELAS,
  // Hermético: um .env.local do desenvolvedor (com valores vazios) não pode derrubar a subida do servidor de teste.
  DATABASE_SSL_CA: 'ca-ficticia',
  SUPABASE_JWT_ISSUER: 'https://projeto-ficticio.supabase.co/auth/v1',
  SUPABASE_JWKS_URL: 'https://projeto-ficticio.supabase.co/auth/v1/.well-known/jwks.json',
  CPF_CHAVE_CIFRA_ATUAL: 'v1',
  PORTAL_URL: 'http://localhost:4619',
  NEXT_PUBLIC_SUPABASE_URL: 'https://projeto-ficticio.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'chave-publica-de-teste',
  APP_URL: `http://localhost:${PORTA}`,
  NEXT_TELEMETRY_DISABLED: '1',
  NODE_ENV: 'production',
} as NodeJS.ProcessEnv;

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

beforeAll(() => {
  execFileSync(process.execPath, [NEXT, 'build'], { cwd: RAIZ, env: AMBIENTE, stdio: 'pipe', timeout: 170_000 });
}, 240_000);

describe('pacote do navegador (4.5)', () => {
  it('nenhum valor secreto nem nome de variável de servidor aparece em .next/static', () => {
    const lista = arquivos(join(RAIZ, '.next', 'static'));
    expect(lista.length).toBeGreaterThan(0);
    const proibidos = [...Object.values(SENTINELAS), 'SENTINELA', ...Object.keys(SENTINELAS), 'SUPABASE_SECRET_KEY', 'service_role'];
    for (const arquivo of lista) {
      const texto = readFileSync(arquivo, 'latin1');
      for (const p of proibidos) expect(texto.includes(p), `${arquivo} contém ${p}`).toBe(false);
    }
  });
});

describe('Server Actions: checagem de origem (4.8)', () => {
  // O Next só registra uma Server Action no build quando alguma página a importa. Nesta fatia não há tela,
  // então não existe ação para testar de ponta a ponta (comprovado: o manifesto sai vazio). Por isso aqui
  // ficam as garantias estáticas, e o teste real entra com a primeira tela do Caio (ver o "todo" abaixo).
  it('a configuração não desliga nem afrouxa a checagem (sem allowedOrigins e sem serverActions)', () => {
    const config = readFileSync(join(RAIZ, 'next.config.ts'), 'utf8');
    expect(config).not.toMatch(/allowedOrigins/);
    expect(config).not.toMatch(/serverActions/);
  });

  it('as Server Actions ficam só na fachada "use server", que recebe `unknown` e valida com zod', () => {
    const fachada = readFileSync(join(RAIZ, 'src', 'app', 'acoes-equipe.ts'), 'utf8');
    expect(fachada.startsWith("'use server';")).toBe(true);
    expect([...fachada.matchAll(/\(entrada: (\w+)\)/g)].every((m) => m[1] === 'unknown')).toBe(true);
  });

  it('o Next está com versão fixa (sem ^ nem ~): atualização de segurança é decisão revisada', () => {
    const pacote = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pacote.dependencies['next']).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('Server Actions: E2E contra o servidor de produção (4.8)', () => {
  const BASE = `http://localhost:${PORTA}`;
  let servidor: ChildProcess | undefined;
  let ids: string[] = [];

  beforeAll(async () => {
    servidor = spawn(process.execPath, [NEXT, 'start', '-p', String(PORTA)], { cwd: RAIZ, env: AMBIENTE, stdio: 'ignore' });
    for (let i = 0; i < 60; i += 1) {
      try {
        await fetch(`${BASE}/entrar`);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    const manifesto = JSON.parse(readFileSync(join(RAIZ, '.next', 'server', 'server-reference-manifest.json'), 'utf8')) as { node: Record<string, unknown> };
    ids = Object.keys(manifesto.node);
  }, 120_000);

  afterAll(() => {
    if (!servidor?.pid) return;
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(servidor.pid), '/T', '/F'], { stdio: 'ignore' });
    else servidor.kill();
  });

  const chamar = (id: string, origem: string | null) =>
    fetch(`${BASE}/entrar`, {
      method: 'POST',
      headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component', ...(origem ? { Origin: origem, Host: new URL(BASE).host } : {}) },
      body: JSON.stringify([{ lixo: true }]),
    });

  it('o build registra as ações da fachada', () => {
    expect(ids.length).toBeGreaterThanOrEqual(8);
  });

  it('POST da mesma origem chega a CADA ação (entrada inválida recusada por ela, sem tocar no banco)', async () => {
    for (const id of ids) {
      const r = await chamar(id, BASE);
      expect(r.status, id).toBe(200);
      expect(await r.text(), id).toContain('ENTRADA_INVALIDA');
    }
  });

  it('POST com Origin de outro site é recusado para TODAS as ações', async () => {
    for (const id of ids) {
      const r = await chamar(id, 'https://site-malicioso.example');
      const corpo = await r.text();
      expect(r.status, id).not.toBe(200);
      expect(corpo, id).not.toContain('ENTRADA_INVALIDA');
    }
  });

  it('as páginas saem com CSP de produção (sem unsafe-inline) e sem atributo style no HTML', async () => {
    for (const caminho of ['/entrar', '/recuperar-senha', '/convite/' + 'A'.repeat(43)]) {
      const r = await fetch(`${BASE}${caminho}`);
      expect(r.status, caminho).toBe(200);
      const csp = r.headers.get('content-security-policy') ?? '';
      expect(csp).toMatch(/style-src 'self' 'nonce-[^']+'/);
      expect(csp).not.toMatch(/style-src[^;]*unsafe-inline/);
      expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
      expect(await r.text(), caminho).not.toMatch(/\sstyle="/);
    }
  });

  it('a demonstração não existe no build de produção (404)', async () => {
    for (const caminho of ['/demo', '/demo/entrar', '/demo/equipe']) {
      expect((await fetch(`${BASE}${caminho}`)).status, caminho).toBe(404);
    }
  });

  it('páginas da equipe sem login mandam para a entrada', async () => {
    for (const caminho of ['/', '/equipe', '/escolher-consultorio', '/2fa']) {
      const r = await fetch(`${BASE}${caminho}`, { redirect: 'manual' });
      expect([302, 303, 307, 308], caminho).toContain(r.status);
      expect(r.headers.get('location'), caminho).toContain('/entrar');
    }
  });
});
