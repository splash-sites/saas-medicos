import type { ConsultorioResumo, ContaNaTela, DadosEquipe } from '@/lib/tipos-equipe';
import type { Resultado } from '@/server/acoes/resultado';
import type { AcoesEquipe, ServicoAuth, Servicos } from '@/lib/servicos/tipos';

/**
 * Dublês e dados FICTÍCIOS (e-mails exemplo.test) para a página de demonstração e para os testes de tela.
 * Nada aqui fala com Supabase, banco ou rede. Só entra no pacote se alguma página de desenvolvimento ou teste importar.
 */
export const CONSULTORIO_EXEMPLO: ConsultorioResumo = { id: '11111111-1111-4111-8111-111111111111', nome: 'Consultório Exemplo Saúde', papeis: ['admin', 'medico'] };
export const CONSULTORIO_OUTRO: ConsultorioResumo = { id: '22222222-2222-4222-8222-222222222222', nome: 'Clínica Modelo Centro', papeis: ['medico'] };

export function contaExemplo(papeis: ConsultorioResumo['papeis'] = ['admin', 'medico']): ContaNaTela {
  const consultorio = { ...CONSULTORIO_EXEMPLO, papeis };
  return { nome: 'Dra. Helena Prado', email: 'helena.prado@exemplo.test', papeis, consultorio, consultorios: [consultorio, CONSULTORIO_OUTRO] };
}

const AGORA = '2026-12-21T12:00:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function equipeExemplo(): DadosEquipe {
  return {
    agora: AGORA,
    membros: [
      { id: id(1), nome: 'Helena Prado', email: 'helena.prado@exemplo.test', papeis: ['admin', 'medico'], ativo: true, euMesmo: true, refazer2faEm: null },
      { id: id(2), nome: 'André Nunes', email: 'andre.nunes@exemplo.test', papeis: ['medico'], ativo: true, euMesmo: false, refazer2faEm: null },
      { id: id(3), nome: 'Marina Oliveira', email: 'marina.oliveira@exemplo.test', papeis: ['secretaria'], ativo: true, euMesmo: false, refazer2faEm: null },
      { id: id(4), nome: 'Paulo Teixeira', email: 'paulo.teixeira@exemplo.test', papeis: ['financeiro'], ativo: true, euMesmo: false, refazer2faEm: null },
      { id: id(6), nome: 'Sérgio Lima', email: 'sergio.lima@exemplo.test', papeis: ['medico'], ativo: false, euMesmo: false, refazer2faEm: null },
    ],
    convites: [{ id: id(5), email: 'camila.duarte@exemplo.test', nome: 'Camila Duarte', papeis: ['secretaria'], expiraEm: '2026-12-23T12:00:00.000Z' }],
  };
}

export function equipeSoVoce(): DadosEquipe {
  return { agora: AGORA, membros: [equipeExemplo().membros[0]!], convites: [] };
}

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ok = <T,>(dados: T): Resultado<T> => ({ ok: true, dados });

/** Auth de mentira: `erro@exemplo.test` falha, `limite@exemplo.test` bloqueia; código 000000 erra e 111111 bloqueia. */
export function criarAuthDemo(atraso = 500, situacao: 'configurar' | 'codigo' = 'configurar', linkVencido = false): ServicoAuth {
  return {
    async entrar(email) {
      await esperar(atraso);
      if (email === 'erro@exemplo.test') return { tipo: 'credenciais' };
      if (email === 'limite@exemplo.test') return { tipo: 'limite' };
      return { tipo: 'ok', proximo: 'codigo' };
    },
    async situacaoMfa() {
      return situacao;
    },
    async prepararMfa() {
      await esperar(atraso);
      const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 29 29'><rect width='29' height='29' fill='white'/><rect x='2' y='2' width='7' height='7' fill='black'/><rect x='20' y='2' width='7' height='7' fill='black'/><rect x='2' y='20' width='7' height='7' fill='black'/><rect x='12' y='12' width='5' height='5' fill='black'/></svg>";
      return { tipo: 'ok', fatorId: 'fator-demo', qrCode: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, chave: 'JBSWY3DPEHPK3PXP' };
    },
    async confirmarMfa(_f, codigo) {
      await esperar(atraso);
      return codigo === '000000' ? { tipo: 'codigo' } : codigo === '111111' ? { tipo: 'limite' } : { tipo: 'ok' };
    },
    async verificarCodigo(codigo) {
      await esperar(atraso);
      return codigo === '000000' ? { tipo: 'codigo' } : codigo === '111111' ? { tipo: 'limite' } : { tipo: 'ok' };
    },
    async emailDaSessao() {
      return 'marina.oliveira@exemplo.test';
    },
    async sair() {},
    async pedirNovaSenha() {
      await esperar(atraso);
      return { tipo: 'ok' };
    },
    async validarLinkRecuperacao() {
      await esperar(atraso);
      return linkVencido ? 'invalido' : 'valido';
    },
    async definirNovaSenha() {
      await esperar(atraso);
      return { tipo: 'ok' };
    },
    async definirSenhaConvite() {
      await esperar(atraso);
      return { tipo: 'ok' };
    },
  };
}

/** Ações de mentira: sempre dão certo, devolvendo o mesmo formato da fachada real. */
export function criarAcoesDemo(atraso = 400): AcoesEquipe {
  const com = async <T,>(dados: T) => {
    await esperar(atraso);
    return ok(dados);
  };
  return {
    criarConsultorio: async () => com({ consultorioId: CONSULTORIO_EXEMPLO.id }),
    convidarMembro: async () => com({ conviteId: id(9), expiraEm: '2026-12-23T12:00:00.000Z', entregue: true }),
    aceitarConvite: async () => com({ consultorioId: CONSULTORIO_EXEMPLO.id }),
    mudarPapel: async () => com({ membroId: id(2) }),
    desativarMembro: async () => com({ membroId: id(2) }),
    trocarConsultorioAtivo: async () => com({ consultorioId: CONSULTORIO_OUTRO.id }),
    refazerDoisFatores: async () => com({ membroId: id(2) }),
    revogarConvite: async () => com({ conviteId: id(5) }),
  } as AcoesEquipe;
}

export function criarServicosDemo(atraso?: number, situacao?: 'configurar' | 'codigo', linkVencido?: boolean): Servicos {
  return { auth: criarAuthDemo(atraso, situacao, linkVencido), acoes: criarAcoesDemo(atraso) };
}
