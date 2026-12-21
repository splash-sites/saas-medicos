import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const raiz = (caminho: string) => fileURLToPath(new URL(caminho, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': raiz('./src'),
      // Fora do Next, "server-only" lança erro ao ser importado; nos testes ele é neutro.
      'server-only': raiz('./testes/auxiliares/server-only-vazio.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['testes/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts'],
      reporter: ['text', 'text-summary', 'json-summary'],
      // Seção 5.4 do escopo técnico.
      thresholds: {
        lines: 80,
        'src/server/**': { lines: 90 },
        'src/lib/**': { lines: 90 },
      },
    },
  },
});
