import { afterEach, describe, expect, it } from 'vitest';
import { definirEntregador, entregarConvite } from '@/server/convites/entrega';

afterEach(() => definirEntregador(null));
const convite = { token: 't', email: 'a@example.com', consultorioId: 'c', expiraEm: '2026-12-23T00:00:00.000Z', link: 'https://app.exemplo.test/convite?existente=1#t', contaNova: false };

describe('entrega do convite', () => {
  it('sem SMTP configurado, o padrão não envia nada e informa "não entregue"', async () => {
    expect(await entregarConvite(convite)).toBe(false);
  });
  it('usa o entregador configurado', async () => {
    const recebidos: unknown[] = [];
    definirEntregador(async (c) => {
      recebidos.push(c);
      return true;
    });
    expect(await entregarConvite(convite)).toBe(true);
    expect(recebidos).toEqual([convite]);
  });
});
