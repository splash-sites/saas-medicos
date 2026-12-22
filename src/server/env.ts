import { z } from 'zod';

/**
 * Variáveis de ambiente validadas com zod. Só os nomes aparecem aqui; os valores vêm do ambiente
 * (Vercel e painel do Supabase). Nenhum valor é lido ou impresso fora desta função.
 * Variáveis das fatias seguintes (CPF, portal, IP, cron) entram como opcionais até a sua fatia.
 */
const esquema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  APP_URL: z.url(),
  /** CA do pooler do Supabase (PEM). Se existir, a conexão confere o certificado (M-2). */
  DATABASE_SSL_CA: z.string().min(1).optional(),
  /** Chave de serviço (Admin API do Auth). Só em src/server/admin/. Sem ela, o convite é criado mas o e-mail não sai. */
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  SUPABASE_JWT_ISSUER: z.string().min(1).optional(),
  SUPABASE_JWKS_URL: z.string().min(1).optional(),
  CPF_CHAVE_CIFRA_V1: z.string().min(1).optional(),
  CPF_CHAVE_CIFRA_ATUAL: z.string().min(1).optional(),
  CPF_CHAVE_HASH: z.string().min(1).optional(),
  PORTAL_CHAVE_HASH: z.string().min(1).optional(),
  IP_CHAVE_HASH: z.string().min(1).optional(),
  PORTAL_URL: z.url().optional(),
  CRON_SECRET: z.string().min(1).optional(),
  /** Dias depois do vencimento em que a conta de um convite NÃO aceito é apagada. Padrão provisório 30; o advogado define o valor final. */
  CONVITE_RETENCAO_DIAS: z.coerce.number().int().min(1).max(3650).optional(),
});

export type Ambiente = z.infer<typeof esquema>;

export class ErroAmbiente extends Error {
  constructor(public readonly variaveis: string[]) {
    // Só os NOMES das variáveis com problema; nunca os valores.
    super(`Variáveis de ambiente ausentes ou inválidas: ${variaveis.join(', ')}`);
    this.name = 'ErroAmbiente';
  }
}

export function lerAmbiente(fonte: Record<string, string | undefined> = process.env): Ambiente {
  const resultado = esquema.safeParse(fonte);
  if (!resultado.success) {
    const nomes = [...new Set(resultado.error.issues.map((problema) => String(problema.path[0])))];
    throw new ErroAmbiente(nomes);
  }
  return resultado.data;
}
