import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { zerarNavegacao } from './navegacao-falsa';

vi.mock('next/navigation', async () => await import('./navegacao-falsa'));

afterEach(() => {
  cleanup();
  zerarNavegacao();
});
