-- SÓ PARA TESTES LOCAIS (PGlite). Nunca aplicar no Supabase: lá estes objetos já existem.
-- Reproduz o mínimo do que o Supabase traz pronto: papéis, schema auth, auth.users, auth.uid() e auth.jwt()
-- lendo "request.jwt.claims", exatamente como o Supabase faz.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;

-- Versão mínima da tabela de usuários. Dados sempre fictícios.
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  email_confirmed_at timestamptz,
  invited_at timestamptz -- no Supabase: preenchido quando a conta nasce de convite
);

create function auth.uid() returns uuid
language sql stable as
$$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;

create function auth.jwt() returns jsonb
language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;

create function auth.role() returns text
language sql stable as
$$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') $$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.jwt(), auth.role() to anon, authenticated, service_role;
-- Como no Supabase, ninguém além do dono lê auth.users diretamente.
revoke all on auth.users from anon, authenticated;
