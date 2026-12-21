import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { ContaNaTela, ConsultorioResumo } from '@/lib/tipos-equipe';
import { obterFonteSessao, type UsuarioVerificado } from '../auth/sessao';
import { obterBanco } from '../db/conexao';
import { carregarEquipe, consultoriosDoUsuario } from './equipe';

/**
 * Guardas das páginas. Cada página e cada layout conferem por conta própria (o proxy não autoriza nada).
 * `cache` do React evita repetir a consulta dentro da mesma requisição.
 */

/** Login feito (o código de segurança pode faltar). Sem sessão: vai para a entrada. */
export const exigirLogin = cache(async (): Promise<UsuarioVerificado> => {
  const usuario = await (await obterFonteSessao()).usuario();
  if (!usuario) redirect('/entrar');
  return usuario;
});

/** Login e código de segurança confirmados (aal2). Sem o código: vai para a tela de digitar o código. */
export const exigirEquipe = cache(async (): Promise<UsuarioVerificado> => {
  const usuario = await exigirLogin();
  if (usuario.aal !== 'aal2') redirect('/2fa');
  return usuario;
});

export interface ContextoEquipe {
  usuario: UsuarioVerificado;
  consultorios: (ConsultorioResumo & { nomeMembro: string | null })[];
  /** Consultório ativo do cookie, só se a pessoa for membro ativo dele. */
  ativo: (ConsultorioResumo & { nomeMembro: string | null }) | null;
}

export const carregarContexto = cache(async (): Promise<ContextoEquipe> => {
  const usuario = await exigirEquipe();
  const sessao = await obterFonteSessao();
  const consultorios = await consultoriosDoUsuario(obterBanco(), { sub: usuario.userId, aal: usuario.aal, ...(usuario.email ? { email: usuario.email } : {}) });
  const idAtivo = await sessao.consultorioAtivo();
  const ativo = consultorios.find((c) => c.id === idAtivo) ?? null;
  return { usuario, consultorios, ativo };
});

/** Para as páginas com menu: exige consultório ativo válido; sem ele, vai para a escolha. */
export const carregarConta = cache(async (): Promise<ContaNaTela> => {
  const { usuario, consultorios, ativo } = await carregarContexto();
  if (!ativo) redirect('/escolher-consultorio');
  const email = usuario.email ?? '';
  const nome = ativo.nomeMembro ?? (email ? email.split('@')[0]! : 'Sua conta');
  const resumo = (c: ConsultorioResumo): ConsultorioResumo => ({ id: c.id, nome: c.nome, papeis: c.papeis });
  return { nome, email, papeis: ativo.papeis, consultorio: resumo(ativo), consultorios: consultorios.map(resumo) };
});

export async function carregarEquipeAtiva(conta: ContaNaTela) {
  const usuario = await exigirEquipe();
  return carregarEquipe(obterBanco(), { sub: usuario.userId, aal: usuario.aal, ...(usuario.email ? { email: usuario.email } : {}) }, conta.consultorio.id);
}
