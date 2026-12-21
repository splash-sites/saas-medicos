import { describe, expect, it } from 'vitest';
import { tokenConvite } from '@/lib/validacao/comum';
import { gerarToken, hashToken } from '@/server/cripto/tokens';

describe('tokens de convite', () => {
  it('gera 43 caracteres base64url, sempre diferentes', () => {
    const lote = new Set(Array.from({ length: 200 }, () => gerarToken()));
    expect(lote.size).toBe(200);
    for (const t of lote) expect(tokenConvite.safeParse(t).success).toBe(true);
  });
  it('hash é SHA-256 em hexadecimal, determinístico e diferente do token', () => {
    const t = gerarToken();
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).not.toBe(hashToken(gerarToken()));
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
