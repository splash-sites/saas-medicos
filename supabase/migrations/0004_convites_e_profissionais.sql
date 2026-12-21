-- 0004: convites (token só como hash, expiração), profissionais e aceite de convite.

create table app.convites (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorios (id),
  email text not null check (email = lower(email) and char_length(email) between 3 and 254),
  papeis app.papel_membro[] not null check (app.papeis_sem_repeticao(papeis)),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'), -- SHA-256 em hexadecimal; o token nunca é gravado
  criado_por uuid not null default auth.uid(),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default (now() + interval '48 hours'),
  aceito_em timestamptz,
  revogado_em timestamptz,
  check (expira_em > criado_em)
);
-- Um convite pendente por e-mail em cada consultório.
create unique index convites_pendente_unico on app.convites (consultorio_id, email)
  where aceito_em is null and revogado_em is null;
create index convites_consultorio_email_idx on app.convites (consultorio_id, email);

alter table app.convites enable row level security;
alter table app.convites force row level security;

-- Só admin. O hash do token não sai do banco (permissão por coluna).
grant select (id, consultorio_id, email, papeis, criado_por, criado_em, expira_em, aceito_em, revogado_em)
  on app.convites to authenticated;
grant insert (consultorio_id, email, papeis, token_hash, criado_por, expira_em) on app.convites to authenticated;
grant update (revogado_em) on app.convites to authenticated;

create policy convites_select on app.convites for select to authenticated
  using (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]));
create policy convites_insert on app.convites for insert to authenticated
  with check (
    app.tem_papel(consultorio_id, array['admin']::app.papel_membro[])
    and criado_por = (select auth.uid())
    and aceito_em is null
    and revogado_em is null
    and expira_em <= now() + interval '7 days'
  );
create policy convites_update on app.convites for update to authenticated
  using (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]))
  with check (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]));

-- ---------------------------------------------------------------------------
-- profissionais
-- ---------------------------------------------------------------------------
create table app.profissionais (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorios (id),
  membro_id uuid,
  nome_exibicao text not null check (char_length(nome_exibicao) between 2 and 120),
  crm text check (crm is null or crm ~ '^[0-9]{1,10}$'),
  uf_crm text check (uf_crm is null or uf_crm ~ '^[A-Z]{2}$'),
  rqe text check (rqe is null or rqe ~ '^[0-9]{1,10}$'),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, id),
  -- chave composta: o membro precisa ser do mesmo consultório
  foreign key (consultorio_id, membro_id) references app.membros (consultorio_id, id)
);
create index profissionais_membro_idx on app.profissionais (consultorio_id, membro_id);

create trigger profissionais_atualizado_em before update on app.profissionais
  for each row execute function app.tocar_atualizado_em();

alter table app.profissionais enable row level security;
alter table app.profissionais force row level security;

grant select on app.profissionais to authenticated;
grant insert (consultorio_id, membro_id, nome_exibicao, crm, uf_crm, rqe, ativo) on app.profissionais to authenticated;
grant update (membro_id, nome_exibicao, crm, uf_crm, rqe, ativo) on app.profissionais to authenticated;

create policy profissionais_select on app.profissionais for select to authenticated
  using (app.eh_membro(consultorio_id));
create policy profissionais_insert on app.profissionais for insert to authenticated
  with check (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]));
create policy profissionais_update on app.profissionais for update to authenticated
  using (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]))
  with check (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]));

-- IDs dos profissionais ligados ao usuário (base das políticas da agenda, fatia 3).
create function app.meus_profissionais(cid uuid) returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
    from app.profissionais p
    join app.membros m on m.consultorio_id = p.consultorio_id and m.id = p.membro_id
   where p.consultorio_id = cid
     and m.user_id = (select auth.uid())
     and m.ativo
     and p.ativo
     and app.eh_membro(cid)
$$;
revoke all on function app.meus_profissionais(uuid) from public;
grant execute on function app.meus_profissionais(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Aceitar convite. Quem aceita ainda não é membro, então roda como dono.
-- Recusa tudo com o MESMO erro (AC404): token inexistente, usado, revogado, expirado,
-- e-mail diferente, consultório excluído. Assim ninguém descobre qual foi o motivo.
-- ---------------------------------------------------------------------------
create function app.aceitar_convite(p_token_hash text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_convite app.convites%rowtype;
  v_email text;
begin
  if v_uid is null or not app.aal2() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  select * into v_convite
    from app.convites
   where token_hash = p_token_hash
     and aceito_em is null
     and revogado_em is null
     and expira_em > now()
   for update;
  if not found then
    raise exception 'convite_invalido' using errcode = 'AC404';
  end if;

  select u.email into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null or lower(v_email) <> v_convite.email then
    raise exception 'convite_invalido' using errcode = 'AC404';
  end if;

  if not exists (select 1 from app.consultorios where id = v_convite.consultorio_id and excluido_em is null) then
    raise exception 'convite_invalido' using errcode = 'AC404';
  end if;

  insert into app.membros (consultorio_id, user_id, papeis)
  values (v_convite.consultorio_id, v_uid, v_convite.papeis)
  on conflict (consultorio_id, user_id)
  do update set papeis = excluded.papeis, ativo = true;

  update app.convites set aceito_em = now() where id = v_convite.id;
  return v_convite.consultorio_id;
end;
$$;
revoke all on function app.aceitar_convite(text) from public;
grant execute on function app.aceitar_convite(text) to authenticated;

-- Fecha qualquer função deste schema que tenha ficado executável por "public" ou "anon".
revoke execute on all functions in schema app from public, anon;
