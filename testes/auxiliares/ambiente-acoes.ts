import { afterAll, afterEach, beforeAll } from 'vitest';
import { definirFonteSessao } from '@/server/auth/sessao';
import { definirAdminAuth } from '@/server/admin/auth-admin';
import { definirEntregador, type ConviteParaEntregar } from '@/server/convites/entrega';
import { definirBanco } from '@/server/db/conexao';
import { criarCenario, type Cenario } from './cenario';
import { bancoComContagem, bancoDePGlite } from './pglite';
import { SessaoFalsa } from './sessao-falsa';

export interface AmbienteAcoes {
  c: Cenario;
  sessao: SessaoFalsa;
  banco: ReturnType<typeof bancoComContagem>;
  /** Convites "enviados" pelo entregador de teste (guarda o token só aqui, em memória). */
  entregues: ConviteParaEntregar[];
}

/** Prepara um banco PGlite novo, a sessão falsa e o entregador de teste para um arquivo de testes de ações. */
export function prepararAmbienteAcoes(): AmbienteAcoes {
  const ambiente = { sessao: new SessaoFalsa(), entregues: [] as ConviteParaEntregar[] } as AmbienteAcoes;

  beforeAll(async () => {
    ambiente.c = await criarCenario();
    ambiente.banco = bancoComContagem(bancoDePGlite(ambiente.c.pg));
    definirBanco(ambiente.banco);
    definirFonteSessao(ambiente.sessao);
    // Dublê da Admin API: nenhuma chamada de rede e nenhuma chave de serviço nos testes.
    definirAdminAuth({ gerarLinkConvite: async () => ({ tipo: 'novo', tokenHash: 'hash_de_teste_0123456789' }), apagarConta: async () => undefined });
    definirEntregador(async (convite) => {
      ambiente.entregues.push(convite);
      return true;
    });
  });

  afterEach(() => {
    ambiente.sessao.sair();
    ambiente.entregues.length = 0;
    ambiente.banco.aberturas = 0;
  });

  afterAll(async () => {
    definirBanco(null);
    definirFonteSessao(null);
    definirAdminAuth(null);
    definirEntregador(null);
    await ambiente.c.pg.close();
  });

  return ambiente;
}

export async function contar(c: Cenario, sql: string, params: unknown[] = []): Promise<number> {
  const r = await c.pg.query<{ n: number }>(`select count(*)::int as n from (${sql}) t`, params);
  return r.rows[0]!.n;
}
