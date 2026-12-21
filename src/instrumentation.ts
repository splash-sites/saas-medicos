// Valida as variáveis de ambiente quando o servidor sobe: se faltar alguma, o app não inicia.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { lerAmbiente } = await import('./server/env');
    lerAmbiente();
  }
}
