import 'server-only';
import { comoRotina } from '../db/como-papel';
import { obterBanco } from '../db/conexao';
import type { Banco } from '../db/tipos';
import { registrarFalha } from '../log';
import { obterAdminAuth, type AdminAuth } from './auth-admin';

/** Padrão PROVISÓRIO: o advogado define o prazo final de guarda (Vera, rodada 3, C.1). */
export const RETENCAO_PADRAO_DIAS = 30;

export interface ResultadoLimpeza {
  candidatas: number;
  apagadas: number;
  falhas: number;
}

export type ResultadoListagem = { modo: 'listar'; candidatas: number };

/**
 * Apaga as contas do Auth criadas por convite que nunca foi aceito (minimização, LGPD). A conta só entra se não
 * tiver nenhum vínculo de membro e nenhum convite pendente ou aceito, e se o último convite venceu há mais de `dias`.
 * Cada exclusão vira um registro de auditoria de sistema, SEM e-mail. Roda como `app_rotina`.
 */
export async function limparContasDeConvites(
  dias: number = RETENCAO_PADRAO_DIAS,
  banco: Banco = obterBanco(),
  admin: AdminAuth = obterAdminAuth(),
  soListar = false,
): Promise<ResultadoLimpeza | ResultadoListagem> {
  const lista = await comoRotina(banco, (tx) =>
    tx.query<{ user_id: string; consultorio_id: string; convite_id: string }>('select user_id, consultorio_id, convite_id from app.contas_de_convites_vencidos($1)', [dias]),
  );
  // Modo "só listar" (R5-1): primeira execução no dev. Devolve só a contagem; não apaga, não audita, nem toca na Admin API.
  if (soListar) return { modo: 'listar', candidatas: lista.rows.length };
  let apagadas = 0;
  let falhas = 0;
  for (const conta of lista.rows) {
    try {
      await admin.apagarConta(conta.user_id);
      await comoRotina(banco, (tx) =>
        tx.query(`select app.registrar_auditoria_sistema($1, 'sistema', 'excluir', 'contas_de_convite', $2, $3::jsonb)`, [
          conta.consultorio_id,
          conta.convite_id,
          JSON.stringify({ motivo: 'convite_nao_aceito', dias }),
        ]),
      );
      apagadas += 1;
    } catch (erro) {
      falhas += 1;
      registrarFalha('limparContasDeConvites', typeof erro === 'object' && erro !== null && 'code' in erro ? String((erro as { code: unknown }).code) : 'falhou');
    }
  }
  return { candidatas: lista.rows.length, apagadas, falhas };
}
