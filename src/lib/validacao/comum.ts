import { z } from 'zod';

export const PAPEIS = ['admin', 'medico', 'secretaria', 'financeiro'] as const;
export type Papel = (typeof PAPEIS)[number];

export const uuid = z.uuid();

export const papel = z.enum(PAPEIS);

/** Lista de papéis: 1 a 4, sem repetição. */
export const papeis = z
  .array(papel)
  .min(1)
  .max(PAPEIS.length)
  .refine((lista) => new Set(lista).size === lista.length, { message: 'papéis repetidos' });

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Nome de pessoa (membro ou convidado): 2 a 120 caracteres, sem quebra de linha ou controle. */
export const nomePessoa = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[^\p{Cc}]+$/u, 'nome inválido');

export const nomeConsultorio = z.string().trim().min(2).max(120);

/** Endereço do consultório: minúsculas, números e hífen, de 3 a 40 caracteres. */
export const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, 'endereço inválido');

/** Fuso horário IANA conhecido pelo ambiente (ex.: America/Sao_Paulo). */
export const fusoHorario = z
  .string()
  .trim()
  .max(64)
  .refine((valor) => {
    try {
      new Intl.DateTimeFormat('pt-BR', { timeZone: valor });
      return true;
    } catch {
      return false;
    }
  }, 'fuso inválido');

/** Token de convite: 32 bytes aleatórios em base64url (43 caracteres). */
export const tokenConvite = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'token inválido');

/** Literal de array do Postgres para papéis já validados (ex.: "{admin,medico}"). */
export function literalPapeis(lista: readonly Papel[]): string {
  return `{${lista.join(',')}}`;
}
