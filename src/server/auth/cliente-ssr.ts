import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { lerAmbiente } from '../env';

/** Cliente do Supabase no servidor, com a sessão nos cookies HttpOnly (@supabase/ssr). */
export async function criarClienteSsr() {
  const env = lerAmbiente();
  const jar = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) jar.set(name, value, options);
        } catch {
          // Chamado de um Server Component: a renovação de cookie fica por conta do proxy/ação.
        }
      },
    },
  });
}
