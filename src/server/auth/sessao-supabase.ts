import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { uuid } from '@/lib/validacao/comum';
import { lerAmbiente } from '../env';
import type { FonteSessao, UsuarioVerificado } from './sessao';

export const COOKIE_CONSULTORIO_ATIVO = 'consultorio_ativo';

/**
 * Fonte de sessão real: Supabase Auth via @supabase/ssr (sessão em cookie HttpOnly).
 * `getClaims()` confere a assinatura do token; não basta ler o cookie.
 */
export function criarFonteSessaoSupabase(): FonteSessao {
  return {
    async usuario(): Promise<UsuarioVerificado | null> {
      const env = lerAmbiente();
      const jar = await cookies();
      const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
        cookies: {
          getAll: () => jar.getAll(),
          setAll: (lista) => {
            try {
              for (const { name, value, options } of lista) jar.set(name, value, options);
            } catch {
              // Chamado de um Server Component: a renovação de cookie fica por conta do middleware/ação.
            }
          },
        },
      });
      const { data, error } = await supabase.auth.getClaims();
      if (error || !data) return null;
      const sub = uuid.safeParse(data.claims.sub);
      if (!sub.success) return null;
      const aal = typeof data.claims.aal === 'string' ? data.claims.aal : 'aal1';
      const email = typeof data.claims.email === 'string' ? data.claims.email : undefined;
      return { userId: sub.data, aal, ...(email ? { email } : {}) };
    },

    async consultorioAtivo(): Promise<string | null> {
      const jar = await cookies();
      const valor = uuid.safeParse(jar.get(COOKIE_CONSULTORIO_ATIVO)?.value);
      return valor.success ? valor.data : null;
    },

    async definirConsultorioAtivo(consultorioId: string): Promise<void> {
      const jar = await cookies();
      jar.set(COOKIE_CONSULTORIO_ATIVO, consultorioId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    },
  };
}
