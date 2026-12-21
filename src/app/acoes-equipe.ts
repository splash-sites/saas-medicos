'use server';

// Fachada das Server Actions da fatia 1. Um arquivo "use server" só pode exportar funções assíncronas,
// por isso o catálogo e as definições ficam em src/server/acoes. Cada função aqui só repassa a entrada
// (tipo `unknown`: quem valida é o wrapper `acao`, com zod).
import {
  aceitarConvite as aceitarConviteImpl,
  convidarMembro as convidarMembroImpl,
  criarConsultorio as criarConsultorioImpl,
  desativarMembro as desativarMembroImpl,
  mudarPapel as mudarPapelImpl,
  refazerDoisFatores as refazerDoisFatoresImpl,
  revogarConvite as revogarConviteImpl,
  trocarConsultorioAtivo as trocarConsultorioAtivoImpl,
} from '@/server/acoes';

export async function criarConsultorio(entrada: unknown) {
  return criarConsultorioImpl(entrada);
}
export async function convidarMembro(entrada: unknown) {
  return convidarMembroImpl(entrada);
}
export async function aceitarConvite(entrada: unknown) {
  return aceitarConviteImpl(entrada);
}
export async function mudarPapel(entrada: unknown) {
  return mudarPapelImpl(entrada);
}
export async function desativarMembro(entrada: unknown) {
  return desativarMembroImpl(entrada);
}
export async function trocarConsultorioAtivo(entrada: unknown) {
  return trocarConsultorioAtivoImpl(entrada);
}
export async function refazerDoisFatores(entrada: unknown) {
  return refazerDoisFatoresImpl(entrada);
}
export async function revogarConvite(entrada: unknown) {
  return revogarConviteImpl(entrada);
}
