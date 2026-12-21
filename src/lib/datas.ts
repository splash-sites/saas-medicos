const DIA_MS = 86_400_000;

/** Dias inteiros (arredondando para cima) até `expiraEm`, contados a partir de `agora`. Menos de 1 dia conta como 1; vencido, 0. */
export function diasAte(expiraEm: string, agora: string): number {
  const restante = new Date(expiraEm).getTime() - new Date(agora).getTime();
  if (!Number.isFinite(restante) || restante <= 0) return 0;
  return Math.ceil(restante / DIA_MS);
}
