-- 0001_base: schema "app" (não exposto na API do Supabase), permissões padrão e tipos comuns.
-- O schema "app" NÃO deve entrar na lista de schemas expostos da API (painel do Supabase):
-- o app fala com o banco só pelo servidor (driver SQL), nunca pela API REST.

create schema if not exists app;

revoke all on schema app from public;
revoke all on schema app from anon;
grant usage on schema app to authenticated, service_role;

-- Nada nasce com permissão aberta: cada tabela e função recebe só o que precisa, de forma explícita.
-- (O PostgreSQL dá EXECUTE a "public" em toda função nova, e "alter default privileges in schema" não
-- consegue tirar isso. Por isso cada migration termina com "revoke ... on all functions" e cada função
-- liberada tem um "grant execute" próprio.)
alter default privileges in schema app revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated, service_role;

create type app.papel_membro as enum ('admin', 'medico', 'secretaria', 'financeiro');

-- Atualiza "atualizado_em" em toda alteração.
create function app.tocar_atualizado_em() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- Papéis sem repetição (usado em checks).
create function app.papeis_sem_repeticao(p app.papel_membro[]) returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p) > 0
     and cardinality(p) = cardinality(array(select distinct x from unnest(p) as x))
$$;

-- Função pura usada em CHECK de tabelas em que o usuário insere (convites): precisa ser executável.
revoke all on function app.papeis_sem_repeticao(app.papel_membro[]) from public;
grant execute on function app.papeis_sem_repeticao(app.papel_membro[]) to authenticated;
