import { describe, expect, it, vi } from 'vitest';
import { registrarFalha } from '@/server/log';

describe('log técnico', () => {
  it('grava só nome da ação e código, em JSON', () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    registrarFalha('convidarMembro', '57014');
    expect(espiao).toHaveBeenCalledWith('{"nivel":"erro","acao":"convidarMembro","codigo":"57014"}');
    espiao.mockRestore();
  });
});
