import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { zerarNavegacao } from './navegacao-falsa';

// Ambiente FICTÍCIO para o código que lê variáveis (nenhuma rede, nenhuma chave real).
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://projeto-teste.supabase.invalid',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'chave-publica-de-teste',
  DATABASE_URL: 'postgres://teste:teste@localhost:5432/teste',
  APP_URL: 'https://app.exemplo.test',
});

vi.mock('next/navigation', async () => await import('./navegacao-falsa'));

afterEach(() => {
  cleanup();
  zerarNavegacao();
});
