import { criarConsultorio } from './consultorios/criar-consultorio';
import { trocarConsultorioAtivo } from './consultorios/trocar-consultorio-ativo';
import { aceitarConvite } from './equipe/aceitar-convite';
import { convidarMembro } from './equipe/convidar-membro';
import { desativarMembro } from './equipe/desativar-membro';
import { mudarPapel } from './equipe/mudar-papel';
import { refazerDoisFatores } from './equipe/refazer-dois-fatores';
import { revogarConvite } from './equipe/revogar-convite';

/**
 * Catálogo de TODAS as Server Actions (escopo 5.3). Um teste lê esta lista e falha se alguma ação
 * não tiver o arquivo de teste com os cinco casos, ou se existir arquivo de ação fora da lista.
 * Para criar uma ação: escreva o arquivo, registre aqui e escreva testes/acoes/<modulo>/<arquivo>.test.ts.
 */
export const catalogo = [
  { modulo: 'consultorios', arquivo: 'criar-consultorio', acao: criarConsultorio },
  { modulo: 'consultorios', arquivo: 'trocar-consultorio-ativo', acao: trocarConsultorioAtivo },
  { modulo: 'equipe', arquivo: 'convidar-membro', acao: convidarMembro },
  { modulo: 'equipe', arquivo: 'aceitar-convite', acao: aceitarConvite },
  { modulo: 'equipe', arquivo: 'mudar-papel', acao: mudarPapel },
  { modulo: 'equipe', arquivo: 'desativar-membro', acao: desativarMembro },
  { modulo: 'equipe', arquivo: 'refazer-dois-fatores', acao: refazerDoisFatores },
  { modulo: 'equipe', arquivo: 'revogar-convite', acao: revogarConvite },
] as const;

export { aceitarConvite, convidarMembro, criarConsultorio, desativarMembro, mudarPapel, refazerDoisFatores, revogarConvite, trocarConsultorioAtivo };
