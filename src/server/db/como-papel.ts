import type { Banco, Executor } from './tipos';

/**
 * Papéis do banco para o que o servidor faz SEM usuário logado (R4-1). Cada um só executa as funções que lhe
 * foram liberadas na migration 0006; nenhum lê tabela, nenhum tem bypassrls. Nunca o `service_role` do Supabase.
 * O papel de conexão precisa poder assumi-los (`grant app_publico to <papel da conexão>`).
 */
export type PapelServidor = 'app_publico' | 'app_rotina';

async function comoPapel<T>(banco: Banco, papel: PapelServidor, fn: (tx: Executor) => Promise<T>): Promise<T> {
  return banco.transaction(async (tx) => {
    await tx.query(`set local role ${papel}`); // nome fixo da lista acima, nunca vindo de fora
    return fn(tx);
  });
}

/** Consulta pública do convite: só `convite_publico` e `consumir_limite`. */
export const comoPublico = <T>(banco: Banco, fn: (tx: Executor) => Promise<T>) => comoPapel(banco, 'app_publico', fn);

/** Rotinas agendadas: só listar contas de convites vencidos e registrar auditoria de sistema. */
export const comoRotina = <T>(banco: Banco, fn: (tx: Executor) => Promise<T>) => comoPapel(banco, 'app_rotina', fn);
