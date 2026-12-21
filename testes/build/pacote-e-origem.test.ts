import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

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

  it.todo('E2E: POST com Origin de outro site para uma Server Action real é recusado (precisa da 1ª tela que importe as ações)');
});
