// Valida as variáveis de ambiente quando o servidor sobe: se faltar alguma obrigatória, o app não inicia.
// As opcionais que JÁ têm uso (convite pela Admin API, limite por IP, rotina de limpeza) só geram um aviso com os NOMES
// que faltam, para não descobrir pela reclamação de um admin (R4-6). Nunca imprime valores.
export const OPCIONAIS_COM_USO = ['SUPABASE_SECRET_KEY', 'IP_CHAVE_HASH', 'CRON_SECRET'] as const;

export function variaveisOpcionaisAusentes(fonte: Record<string, string | undefined>): string[] {
  return OPCIONAIS_COM_USO.filter((nome) => !fonte[nome]);
}

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { lerAmbiente } = await import('./server/env');
    lerAmbiente();
    const ausentes = variaveisOpcionaisAusentes(process.env);
    if (ausentes.length > 0) console.warn(JSON.stringify({ nivel: 'aviso', acao: 'ambiente', ausentes }));
  }
}
