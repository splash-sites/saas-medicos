import { NextResponse, type NextRequest } from 'next/server';
import { DESTINO_LINK, DESTINO_LINK_FALHA, linkAuthEntrada } from '@/lib/validacao/link-auth';
import { criarClienteSsr } from '@/server/auth/cliente-ssr';
import { registrarFalha } from '@/server/log';

/**
 * POST /auth/confirmar/verificar  { token_hash, type }
 * A verificação do link do e-mail (`verifyOtp`) só roda aqui, no POST do botão "Continuar" (R4-2): o GET da
 * página não consome o token, então robôs de e-mail que abrem links não queimam o convite. A sessão vai para
 * cookie HttpOnly. Devolve só o destino, que é FIXO por tipo; o navegador soma o `#` do convite (que nunca
 * chega ao servidor) ao navegar.
 */
const SEM_CACHE = { 'Cache-Control': 'private, no-store' };

export async function POST(requisicao: NextRequest): Promise<NextResponse> {
  // Só o próprio site chama esta rota (o navegador sempre manda Origin em POST).
  const origem = requisicao.headers.get('origin');
  if (origem !== null && origem !== requisicao.nextUrl.origin) {
    return NextResponse.json({ erro: 'ORIGEM_INVALIDA' }, { status: 403, headers: SEM_CACHE });
  }
  let corpo: unknown = null;
  try {
    corpo = await requisicao.json();
  } catch {
    return NextResponse.json({ erro: 'ENTRADA_INVALIDA' }, { status: 400, headers: SEM_CACHE });
  }
  const entrada = linkAuthEntrada.safeParse(corpo);
  if (!entrada.success) return NextResponse.json({ erro: 'ENTRADA_INVALIDA' }, { status: 400, headers: SEM_CACHE });
  const { token_hash, type } = entrada.data;

  let confirmou = false;
  try {
    const supabase = await criarClienteSsr();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    confirmou = !error;
  } catch {
    registrarFalha('confirmarLink', 'excecao');
  }
  return NextResponse.json({ destino: confirmou ? DESTINO_LINK[type] : DESTINO_LINK_FALHA[type] }, { headers: SEM_CACHE });
}
