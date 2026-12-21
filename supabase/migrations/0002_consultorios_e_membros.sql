-- 0002: consultorios, membros (papéis fixos), funções de RLS e criação de consultório.

create table app.consultorios (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  fuso text not null default 'America/Sao_Paulo',
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{10,13}$'),
  agendamento_online_ativo boolean not null default false, -- reservado para a v2
  excluido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table app.membros (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorios (id),
  -- restrict: apagar um usuário do Auth com vínculo ativo é bloqueado de propósito (fluxo de remoção vem depois).
  user_id uuid not null references auth.users (id) on delete restrict,
  papeis app.papel_membro[] not null check (app.papeis_sem_repeticao(papeis)),
  ve_agenda_de_todos boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, user_id),
  unique (consultorio_id, id) -- alvo de chaves estrangeiras compostas (seção 2.1, princípio 2)
);
create index membros_user_id_idx on app.membros (user_id);

create trigger consultorios_atualizado_em before update on app.consultorios
  for each row execute function app.tocar_atualizado_em();
create trigger membros_atualizado_em before update on app.membros
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Funções de RLS: security definer, search_path vazio, tudo qualificado.
-- ---------------------------------------------------------------------------

-- O token do usuário passou pelo código TOTP? (Supabase grava "aal" no JWT.)
create function app.aal2() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
$$;

-- Usuário atual é membro ATIVO de um consultório não excluído, com MFA (aal2).
create function app.eh_membro(cid uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.aal2()
     and exists (
       select 1
         from app.membros m
         join app.consultorios c on c.id = m.consultorio_id
        where m.consultorio_id = cid
          and m.user_id = (select auth.uid())
          and m.ativo
          and c.excluido_em is null
     )
$$;

-- Idem, com pelo menos um dos papéis informados.
create function app.tem_papel(cid uuid, p_papeis app.papel_membro[]) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.aal2()
     and exists (
       select 1
         from app.membros m
         join app.consultorios c on c.id = m.consultorio_id
        where m.consultorio_id = cid
          and m.user_id = (select auth.uid())
          and m.ativo
          and c.excluido_em is null
          and m.papeis && p_papeis
     )
$$;

revoke all on function app.aal2() from public;
revoke all on function app.eh_membro(uuid) from public;
revoke all on function app.tem_papel(uuid, app.papel_membro[]) from public;
grant execute on function app.aal2() to authenticated;
grant execute on function app.eh_membro(uuid) to authenticated;
grant execute on function app.tem_papel(uuid, app.papel_membro[]) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS ligado e forçado
-- ---------------------------------------------------------------------------
alter table app.consultorios enable row level security;
alter table app.consultorios force row level security;
alter table app.membros enable row level security;
alter table app.membros force row level security;

-- consultorios: todo membro lê; admin altera. Criar só pela função app.criar_consultorio.
grant select on app.consultorios to authenticated;
grant update (nome, whatsapp, fuso, agendamento_online_ativo) on app.consultorios to authenticated;

create policy consultorios_select on app.consultorios for select to authenticated
  using (app.eh_membro(id));
create policy consultorios_update on app.consultorios for update to authenticated
  using (app.tem_papel(id, array['admin']::app.papel_membro[]))
  with check (app.tem_papel(id, array['admin']::app.papel_membro[]));

-- membros: todo membro vê a equipe; só admin altera papéis e situação.
-- Entrada de membro nova só por convite (app.aceitar_convite) ou criação do consultório.
grant select on app.membros to authenticated;
grant update (papeis, ve_agenda_de_todos, ativo) on app.membros to authenticated;

create policy membros_select on app.membros for select to authenticated
  using (app.eh_membro(consultorio_id));
create policy membros_update on app.membros for update to authenticated
  using (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]))
  with check (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]));

-- ---------------------------------------------------------------------------
-- Regra: o último admin ativo não pode ser removido, rebaixado nem desativado.
-- ---------------------------------------------------------------------------
create function app.proteger_ultimo_admin() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_era_admin boolean;
  v_continua_admin boolean;
begin
  v_era_admin := old.ativo and 'admin'::app.papel_membro = any (old.papeis);
  if tg_op = 'UPDATE' then
    v_continua_admin := new.ativo and 'admin'::app.papel_membro = any (new.papeis);
  else
    v_continua_admin := false;
  end if;

  if v_era_admin and not v_continua_admin then
    -- Trava o consultório: duas trocas simultâneas não deixam o consultório sem admin.
    perform 1 from app.consultorios where id = old.consultorio_id for update;
    if not exists (
      select 1 from app.membros
       where consultorio_id = old.consultorio_id
         and id <> old.id
         and ativo
         and 'admin'::app.papel_membro = any (papeis)
    ) then
      raise exception 'ultimo_admin' using errcode = 'AD001';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger membros_proteger_ultimo_admin before update or delete on app.membros
  for each row execute function app.proteger_ultimo_admin();

-- ---------------------------------------------------------------------------
-- Criar consultório: quem cria vira admin. Roda como dono (o usuário ainda não é membro).
-- ---------------------------------------------------------------------------
create function app.criar_consultorio(p_nome text, p_slug text, p_fuso text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or not app.aal2() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_fuso) then
    raise exception 'fuso inválido' using errcode = '22023';
  end if;

  insert into app.consultorios (nome, slug, fuso) values (p_nome, p_slug, p_fuso)
    returning id into v_id;
  insert into app.membros (consultorio_id, user_id, papeis)
    values (v_id, v_uid, array['admin']::app.papel_membro[]);
  return v_id;
end;
$$;

revoke all on function app.criar_consultorio(text, text, text) from public;
grant execute on function app.criar_consultorio(text, text, text) to authenticated;

-- Fecha qualquer função deste schema que tenha ficado executável por "public" ou "anon".
revoke execute on all functions in schema app from public, anon;
