import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { limparContasDeConvites, RETENCAO_PADRAO_DIAS } from '@/server/admin/limpeza-convites';
import { lerAmbiente } from '@/server/env';
import { registrarFalha } from '@/server/log';

/**
 * GET /api/rotinas/limpar-convites (cron da Vercel, com `Authorization: Bearer <CRON_SECRET>`).
 * Apaga contas de convites vencidos e não aceitos há mais de CONVITE_RETENCAO_DIAS (padrão provisório: 30).
 * `?modo=listar` devolve só a contagem de candidatas, sem apagar. Sem CRON_SECRET configurado ou com segredo errado: 401, a mesma resposta, nada é lido do banco.
 */
const SEM_CACHE = { 'Cache-Control': 'private, no-store' };

function segredoConfere(recebido: string | null, esperado: string | undefined): boolean {
  if (!esperado || !recebido?.startsWith('Bearer ')) return false;
  const a = Buffer.from(recebido.slice(7));
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(requisicao: NextRequest): Promise<NextResponse> {
  let ambiente: ReturnType<typeof lerAmbiente>;
  try {
    ambiente = lerAmbiente();
  } catch {
    return NextResponse.json({ erro: 'NAO_AUTORIZADO' }, { status: 401, headers: SEM_CACHE });
  }
  if (!segredoConfere(requisicao.headers.get('authorization'), ambiente.CRON_SECRET)) {
    return NextResponse.json({ erro: 'NAO_AUTORIZADO' }, { status: 401, headers: SEM_CACHE });
  }
  try {
    // ?modo=listar: só conta quem SERIA apagado (primeira execução no dev); não apaga nada.
    const soListar = requisicao.nextUrl.searchParams.get('modo') === 'listar';
    const dias = ambiente.CONVITE_RETENCAO_DIAS ?? RETENCAO_PADRAO_DIAS;
    const r = soListar ? await limparContasDeConvites(dias, undefined, undefined, true) : await limparContasDeConvites(dias);
    return NextResponse.json(r, { headers: SEM_CACHE });
  } catch (erro) {
    registrarFalha('rotinaLimparConvites', typeof erro === 'object' && erro !== null && 'code' in erro ? String((erro as { code: unknown }).code) : 'falhou');
    return NextResponse.json({ erro: 'ERRO_INTERNO' }, { status: 500, headers: SEM_CACHE });
  }
}
