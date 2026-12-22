import 'server-only';
import { lerAmbiente } from '../env';
import { obterAdminAuth } from './auth-admin';

/**
 * Monta o ÚNICO link do e-mail de convite.
 * - Conta nova: `/auth/confirmar?token_hash=...&type=invite#<token do convite>`. A rota confirma o e-mail
 *   no servidor, cria a sessão e leva para `/convite`; o token do convite fica depois do `#` e nunca chega
 *   ao servidor nem aos logs.
 * - Conta que já existe: `/convite?existente=1#<token>`: nada de senha nova, a pessoa entra e aceita.
 */
export async function prepararLinkConvite(dados: { token: string; email: string }): Promise<{ link: string; contaNova: boolean }> {
  const base = lerAmbiente().APP_URL.replace(/\/+$/, '');
  const gerado = await obterAdminAuth().gerarLinkConvite(dados.email);
  if (gerado.tipo === 'existente') return { link: `${base}/convite?existente=1#${dados.token}`, contaNova: false };
  return { link: `${base}/auth/confirmar?token_hash=${encodeURIComponent(gerado.tokenHash)}&type=invite#${dados.token}`, contaNova: true };
}
