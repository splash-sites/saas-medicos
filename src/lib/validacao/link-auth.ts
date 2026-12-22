import { z } from 'zod';

/** Parâmetros do link de e-mail do Auth (convite e recuperação). Formato fixo: nada de texto livre. */
export const linkAuthEntrada = z
  .object({
    token_hash: z.string().min(8).max(512).regex(/^[A-Za-z0-9_-]+$/),
    type: z.enum(['invite', 'recovery']),
  })
  .strict();

export type LinkAuth = z.infer<typeof linkAuthEntrada>;

/** Destino FIXO por tipo (sem redirecionamento aberto): nenhum parâmetro decide para onde a pessoa vai. */
export const DESTINO_LINK = { invite: '/convite', recovery: '/nova-senha' } as const;
/** Link vencido ou usado: convite vai para a página própria; recuperação já mostra "link inválido" em /nova-senha. */
export const DESTINO_LINK_FALHA = { invite: '/link-vencido', recovery: '/nova-senha' } as const;
