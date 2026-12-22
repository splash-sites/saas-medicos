import { NextResponse, type NextRequest } from 'next/server';
import { consultarConvitePublico } from '@/server/admin/convite-publico';
import { ipDaRequisicao } from '@/server/cripto/ip';
import { registrarFalha } from '@/server/log';

/**
 * POST /api/convite/consultar  { token }
 * Dados do convite antes do login. O token vem no CORPO (a página o lê do `#`, que o navegador não envia).
 * Sempre sem cache. Convite que não vale: `{ convite: null }`, igual para qualquer motivo.
 */
const SEM_CACHE = { 'Cache-Control': 'private, no-store' };

export async function POST(requisicao: NextRequest): Promise<NextResponse> {
  let corpo: unknown = null;
  try {
    corpo = await requisicao.json();
  } catch {
    return NextResponse.json({ erro: 'ENTRADA_INVALIDA' }, { status: 400, headers: SEM_CACHE });
  }
  const token = typeof corpo === 'object' && corpo !== null && 'token' in corpo ? (corpo as { token: unknown }).token : undefined;
  try {
    const r = await consultarConvitePublico({ token, ip: ipDaRequisicao(requisicao.headers) });
    switch (r.tipo) {
      case 'entrada-invalida':
        return NextResponse.json({ erro: 'ENTRADA_INVALIDA' }, { status: 400, headers: SEM_CACHE });
      case 'limite':
        return NextResponse.json({ erro: 'LIMITE_EXCEDIDO' }, { status: 429, headers: SEM_CACHE });
      case 'nao-encontrado':
        return NextResponse.json({ convite: null }, { headers: SEM_CACHE });
      case 'ok':
        return NextResponse.json({ convite: { consultorio: r.consultorio, papeis: r.papeis, email: r.email } }, { headers: SEM_CACHE });
    }
  } catch (erro) {
    const code = typeof erro === 'object' && erro !== null && 'code' in erro ? String((erro as { code: unknown }).code) : 'desconhecido';
    registrarFalha('consultarConvite', code);
    return NextResponse.json({ erro: 'ERRO_INTERNO' }, { status: 500, headers: SEM_CACHE });
  }
}
