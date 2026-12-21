import { z } from 'zod';
import { uuid, type Papel } from '@/lib/validacao/comum';
import { obterFonteSessao, type FonteSessao } from '../auth/sessao';
import { comoUsuario } from '../db/como-usuario';
import { obterBanco } from '../db/conexao';
import type { Executor } from '../db/tipos';
import { registrarFalha } from '../log';
import { ErroAcao, falha, type Resultado } from './resultado';

export interface Contexto<E> {
  entrada: E;
  tx: Executor;
  userId: string;
  /** Consultório ativo (só nas ações de escopo "consultorio"). */
  consultorioId: string | null;
  papeis: Papel[];
  sessao: FonteSessao;
}

export interface RegistroAuditoria {
  consultorioId: string | null;
  acao: 'criar' | 'alterar' | 'excluir' | 'ver' | 'baixar' | 'exportar';
  entidade: string;
  entidadeId: string | null;
  /** Só metadados. Nunca nome, CPF, e-mail, telefone, token ou conteúdo. */
  detalhes?: Record<string, unknown>;
}

/** Tipos de limite aceitos pelo banco (app.consumir_limite_usuario). A chave é montada no banco com o id do token. */
export type TipoLimite = 'criar_consultorio' | 'convidar_membro' | 'aceitar_convite';

export interface Limite {
  tipo: TipoLimite;
  maximo: number;
  janelaSegundos: number;
}

export interface Definicao<S extends z.ZodType, R, P = R> {
  nome: string;
  entrada: S;
  /**
   * "consultorio": exige consultório ativo, e o usuário precisa ser membro ativo com um dos `papeis`.
   * "usuario": só exige login e MFA (a própria ação confere o que precisar).
   */
  escopo: 'consultorio' | 'usuario';
  papeis?: Papel[];
  /** Limite de requisições, consumido numa transação própria (vale mesmo se a ação falhar). */
  limite?: (dados: { entrada: z.output<S>; userId: string }) => Limite;
  executar: (ctx: Contexto<z.output<S>>) => Promise<R>;
  /** Registro de auditoria gravado na MESMA transação da ação. */
  auditoria?: (dados: { entrada: z.output<S>; resultado: R; consultorioId: string | null }) => RegistroAuditoria;
  /** Depois do commit: efeitos fora do banco (cookie, e-mail). Transforma o resultado em público. */
  aposCommit?: (
    dados: { entrada: z.output<S>; userId: string; consultorioId: string | null; sessao: FonteSessao },
    resultado: R,
  ) => Promise<P>;
  /** Se o `aposCommit` falhar (a gravação já aconteceu): resposta pública de contingência. Sem ela, vira ERRO_INTERNO. */
  aposCommitFalhou?: (resultado: R) => P;
}

export type AcaoDefinida<S extends z.ZodType, R, P = R> = ((entrada: unknown) => Promise<Resultado<P>>) & {
  definicao: Definicao<S, R, P>;
};

interface ErroDeBanco {
  code?: string;
}

function codigoDeBanco(erro: unknown): string | undefined {
  if (typeof erro === 'object' && erro !== null && 'code' in erro) {
    const { code } = erro as ErroDeBanco;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

/** Converte qualquer erro em resposta segura. Detalhes internos só vão para o log, e sem dado pessoal. */
function traduzir(nome: string, erro: unknown): Resultado<never> {
  if (erro instanceof ErroAcao) return { ok: false, erro: { codigo: erro.codigo, mensagem: erro.message } };
  const codigo = codigoDeBanco(erro);
  switch (codigo) {
    case 'AC404':
      return falha('NAO_ENCONTRADO');
    case 'AD001':
      return { ok: false, erro: { codigo: 'CONFLITO', mensagem: 'O consultório precisa ter pelo menos um administrador ativo.' } };
    case '42501':
      return falha('SEM_PERMISSAO');
    case '23505':
      return falha('CONFLITO');
    case '22023':
    case '22P02':
    case '23514':
    case '23502':
      return falha('ENTRADA_INVALIDA');
    default:
      registrarFalha(nome, codigo ?? 'desconhecido');
      return falha('ERRO_INTERNO');
  }
}

/**
 * Wrapper único das Server Actions (escopo 4.4). Ordem: valida a entrada, carrega e verifica o
 * usuário, exige aal2, confere consultório e papel, executa como o usuário (RLS), grava auditoria,
 * e devolve erro padronizado. A autorização NUNCA depende do middleware.
 */
export function acao<S extends z.ZodType, R, P = R>(definicao: Definicao<S, R, P>): AcaoDefinida<S, R, P> {
  const executarAcao = async (bruto: unknown): Promise<Resultado<P>> => {
    try {
      // 1. Entrada
      const analise = definicao.entrada.safeParse(bruto);
      if (!analise.success) {
        const campos = [...new Set(analise.error.issues.map((p) => p.path.join('.') || '(raiz)'))];
        return falha('ENTRADA_INVALIDA', campos);
      }
      const entrada = analise.data as z.output<S>;

      // 2. Usuário verificado e MFA. Aqui ainda não tocamos no banco.
      const sessao = await obterFonteSessao();
      const usuario = await sessao.usuario();
      if (!usuario) return falha('NAO_AUTENTICADO');
      if (usuario.aal !== 'aal2') return falha('MFA_REQUERIDO');
      const identidade = { sub: usuario.userId, aal: usuario.aal, ...(usuario.email ? { email: usuario.email } : {}) };

      // 3. Consultório ativo (se a ação precisa dele)
      let consultorioId: string | null = null;
      if (definicao.escopo === 'consultorio') {
        const ativo = uuid.safeParse(await sessao.consultorioAtivo());
        if (!ativo.success) return falha('NAO_ENCONTRADO');
        consultorioId = ativo.data;
      }

      const banco = obterBanco();

      // 4. Limite de requisições, em transação própria para o contador sobreviver a uma falha da ação.
      if (definicao.limite) {
        const { tipo, maximo, janelaSegundos } = definicao.limite({ entrada, userId: usuario.userId });
        const dentro = await comoUsuario(banco, identidade, async (tx) => {
          const r = await tx.query<{ ok: boolean }>('select app.consumir_limite_usuario($1, $2, $3) as ok', [tipo, maximo, janelaSegundos]);
          return r.rows[0]?.ok === true;
        });
        if (!dentro) return falha('LIMITE_EXCEDIDO');
      }

      // 5. Papel + execução + auditoria, tudo como o usuário e na mesma transação.
      const resultado = await comoUsuario(banco, identidade, async (tx) => {
        let papeis: Papel[] = [];
        if (definicao.escopo === 'consultorio') {
          const membro = await tx.query<{ papeis: Papel[] }>(
            `select papeis::text[] as papeis from app.membros
              where consultorio_id = $1 and user_id = (select auth.uid()) and ativo`,
            [consultorioId],
          );
          const linha = membro.rows[0];
          // Não é membro (ou o consultório não existe): "não encontrado", sem revelar qual dos dois.
          if (!linha) throw new ErroAcao('NAO_ENCONTRADO');
          papeis = linha.papeis;
          const exigidos = definicao.papeis ?? [];
          if (!papeis.some((p) => exigidos.includes(p))) throw new ErroAcao('SEM_PERMISSAO');
        }

        const dados = await definicao.executar({ entrada, tx, userId: usuario.userId, consultorioId, papeis, sessao });

        if (definicao.auditoria) {
          const reg = definicao.auditoria({ entrada, resultado: dados, consultorioId });
          await tx.query('select app.registrar_auditoria($1, $2, $3, $4, $5::jsonb)', [
            reg.consultorioId,
            reg.acao,
            reg.entidade,
            reg.entidadeId,
            JSON.stringify(reg.detalhes ?? {}),
          ]);
        }
        return dados;
      });

      // 6. Efeitos fora do banco, só depois do commit.
      let publico: P;
      if (!definicao.aposCommit) {
        publico = resultado as unknown as P;
      } else {
        try {
          publico = await definicao.aposCommit({ entrada, userId: usuario.userId, consultorioId, sessao }, resultado);
        } catch {
          // O banco já gravou: não dizer ao cliente que falhou tudo (M-1 do review).
          registrarFalha(definicao.nome, 'apos_commit');
          if (!definicao.aposCommitFalhou) return falha('ERRO_INTERNO');
          publico = definicao.aposCommitFalhou(resultado);
        }
      }
      return { ok: true, dados: publico };
    } catch (erro) {
      return traduzir(definicao.nome, erro);
    }
  };
  return Object.assign(executarAcao, { definicao });
}

