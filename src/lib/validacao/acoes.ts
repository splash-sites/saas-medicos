import { z } from 'zod';
import { email, fusoHorario, nomeConsultorio, papeis, slug, tokenConvite, uuid } from './comum';

export const criarConsultorioEntrada = z
  .object({
    nome: nomeConsultorio,
    slug,
    fuso: fusoHorario.default('America/Sao_Paulo'),
  })
  .strict();

export const convidarMembroEntrada = z.object({ email, papeis }).strict();

export const aceitarConviteEntrada = z.object({ token: tokenConvite }).strict();

export const mudarPapelEntrada = z.object({ membroId: uuid, papeis }).strict();

export const desativarMembroEntrada = z.object({ membroId: uuid }).strict();

export const trocarConsultorioEntrada = z.object({ consultorioId: uuid }).strict();
