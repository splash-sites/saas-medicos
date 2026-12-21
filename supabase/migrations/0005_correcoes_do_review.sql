-- 0005: correções do code review do Rafael (I-1, I-2, I-3, M-9, item 11) e pontos da Maya
-- (nome do membro, refazer 2FA, reconvite de desativado).

-- Segunda camada do item 11: toda função nova nasce sem EXECUTE para "public".
-- (Sem "in schema" isso funciona; vale para as funções criadas por este papel daqui para frente.)
alter default privileges revoke execute on functions from public;

-- ---------------------------------------------------------------------------
-- I-1: limite de requisições. A função genérica (chave livre) deixa de ser executável pelo usuário.
-- O usuário só consome o PRÓPRIO contador, de tipos fixos, com aal2. Chave montada no banco.
-- ---------------------------------------------------------------------------
revoke execute on function app.consumir_limite(text, integer, integer) from authenticated;
grant execute on function app.consumir_limite(text, integer, integer) to service_role; -- portal/IP, fatia 6

create function app.consumir_limite_usuario(p_tipo text, p_maximo integer, p_janela_segundos integer) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not app.aal2() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_tipo not in ('criar_consultorio', 'convidar_membro', 'aceitar_convite') then
    raise exception 'tipo de limite desconhecido' using errcode = '22023';
  end if;
  return app.consumir_limite(p_tipo || ':' || v_uid::text, p_maximo, p_janela_segundos);
end;
$$;
revoke all on function app.consumir_limite_usuario(text, integer, integer) from public;
grant execute on function app.consumir_limite_usuario(text, integer, integer) to authenticated;

-- Limpeza das janelas vencidas (rotina agendada, fatia futura). Só o serviço executa.
create function app.limpar_limites_requisicao(p_idade_segundos integer default 86400) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apagadas integer;
begin
  if p_idade_segundos < 60 then
    raise exception 'idade mínima de 60 segundos' using errcode = '22023';
  end if;
  delete from app.limites_requisicao where janela_inicio < now() - make_interval(secs => p_idade_segundos);
  get diagnostics v_apagadas = row_count;
  return v_apagadas;
end;
$$;
revoke all on function app.limpar_limites_requisicao(integer) from public;
grant execute on function app.limpar_limites_requisicao(integer) to service_role;

-- ---------------------------------------------------------------------------
-- I-2: auditoria. A função da aplicação exige consultório, membro ativo e só 6 ações.
-- Evento sem consultório (login falho, portal) vai por função separada, só do serviço.
-- ---------------------------------------------------------------------------
create or replace function app.registrar_auditoria(
  p_consultorio uuid,
  p_acao text,
  p_entidade text,
  p_entidade_id uuid,
  p_detalhes jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not app.aal2() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_consultorio is null or not app.eh_membro(p_consultorio) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_acao not in ('ver', 'baixar', 'criar', 'alterar', 'excluir', 'exportar') then
    raise exception 'ação de auditoria não permitida' using errcode = '22023';
  end if;
  perform app.inserir_auditoria(p_consultorio, 'membro', v_uid, p_acao, p_entidade, p_entidade_id, p_detalhes);
end;
$$;

create function app.registrar_auditoria_sistema(
  p_consultorio uuid,
  p_ator_tipo text,
  p_acao text,
  p_entidade text,
  p_entidade_id uuid,
  p_detalhes jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ator_tipo not in ('sistema', 'portal', 'suporte_splash') then
    raise exception 'ator inválido' using errcode = '22023';
  end if;
  perform app.inserir_auditoria(p_consultorio, p_ator_tipo, null, p_acao, p_entidade, p_entidade_id, p_detalhes);
end;
$$;
revoke all on function app.registrar_auditoria_sistema(uuid, text, text, text, uuid, jsonb) from public;
grant execute on function app.registrar_auditoria_sistema(uuid, text, text, text, uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Nome do membro e do convite (coluna própria, não user_metadata) e "refazer 2FA" (só marca).
-- ---------------------------------------------------------------------------
alter table app.membros
  add column nome text check (nome is null or char_length(nome) between 2 and 120),
  add column refazer_2fa_em timestamptz;
alter table app.convites
  add column nome text check (nome is null or char_length(nome) between 2 and 120);

grant update (nome, refazer_2fa_em) on app.membros to authenticated;
grant select (nome) on app.convites to authenticated;
grant insert (nome) on app.convites to authenticated;

-- ---------------------------------------------------------------------------
-- M-9: o admin só consegue REVOGAR convite pendente (não desfaz revogação nem mexe em aceito).
-- ---------------------------------------------------------------------------
drop policy convites_update on app.convites;
create policy convites_update on app.convites for update to authenticated
  using (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]) and aceito_em is null and revogado_em is null)
  with check (app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]) and aceito_em is null and revogado_em is not null);

-- ---------------------------------------------------------------------------
-- I-3 e reconvite: aceitar convite NUNCA muda papéis de membro ativo (mudar papel é com o admin).
-- Membro desativado volta a ser membro com os papéis e o nome do convite.
-- ---------------------------------------------------------------------------
create or replace function app.aceitar_convite(p_token_hash text) returns uuid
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

  if exists (
    select 1 from app.membros
     where consultorio_id = v_convite.consultorio_id and user_id = v_uid and ativo
  ) then
    raise exception 'convite_invalido' using errcode = 'AC404';
  end if;

  insert into app.membros (consultorio_id, user_id, papeis, nome)
  values (v_convite.consultorio_id, v_uid, v_convite.papeis, v_convite.nome)
  on conflict (consultorio_id, user_id)
  do update set papeis = excluded.papeis, ativo = true, nome = coalesce(excluded.nome, app.membros.nome);

  update app.convites set aceito_em = now() where id = v_convite.id;
  return v_convite.consultorio_id;
end;
$$;

-- O admin descobre se o e-mail já é de um membro ATIVO (para avisar antes de convidar).
create function app.email_ja_e_membro(p_consultorio uuid, p_email text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.tem_papel(p_consultorio, array['admin']::app.papel_membro[])
     and exists (
       select 1 from app.membros m join auth.users u on u.id = m.user_id
        where m.consultorio_id = p_consultorio and m.ativo and lower(u.email) = lower(p_email)
     )
$$;
revoke all on function app.email_ja_e_membro(uuid, text) from public;
grant execute on function app.email_ja_e_membro(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- criar_consultorio ganha o nome de quem cria (opcional).
-- ---------------------------------------------------------------------------
drop function app.criar_consultorio(text, text, text);
create function app.criar_consultorio(p_nome text, p_slug text, p_fuso text, p_nome_admin text default null) returns uuid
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
  insert into app.membros (consultorio_id, user_id, papeis, nome)
    values (v_id, v_uid, array['admin']::app.papel_membro[], p_nome_admin);
  return v_id;
end;
$$;
revoke all on function app.criar_consultorio(text, text, text, text) from public;
grant execute on function app.criar_consultorio(text, text, text, text) to authenticated;

-- Gatilho de auditoria de membros: passa a registrar também nome (só o NOME do campo) e refazer_2fa.
create or replace function app.auditar_membros() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_campos text[] := '{}';
  v_detalhes jsonb;
begin
  if tg_op = 'INSERT' then
    perform app.inserir_auditoria(new.consultorio_id, case when v_uid is null then 'sistema' else 'membro' end,
      v_uid, 'criar', 'membros', new.id, jsonb_build_object('papeis', to_jsonb(new.papeis)));
    return new;
  elsif tg_op = 'UPDATE' then
    if new.papeis is distinct from old.papeis then v_campos := array_append(v_campos, 'papeis'::text); end if;
    if new.ativo is distinct from old.ativo then v_campos := array_append(v_campos, 'ativo'::text); end if;
    if new.ve_agenda_de_todos is distinct from old.ve_agenda_de_todos then v_campos := array_append(v_campos, 've_agenda_de_todos'::text); end if;
    if new.nome is distinct from old.nome then v_campos := array_append(v_campos, 'nome'::text); end if;
    if new.refazer_2fa_em is distinct from old.refazer_2fa_em then v_campos := array_append(v_campos, 'refazer_2fa'::text); end if;
    if cardinality(v_campos) = 0 then return new; end if;
    v_detalhes := jsonb_build_object('campos', to_jsonb(v_campos), 'papeis', to_jsonb(new.papeis), 'ativo', new.ativo);
    perform app.inserir_auditoria(new.consultorio_id, case when v_uid is null then 'sistema' else 'membro' end,
      v_uid, 'alterar', 'membros', new.id, v_detalhes);
    return new;
  else
    perform app.inserir_auditoria(old.consultorio_id, case when v_uid is null then 'sistema' else 'membro' end,
      v_uid, 'excluir', 'membros', old.id, '{}'::jsonb);
    return old;
  end if;
end;
$$;

revoke execute on all functions in schema app from public, anon;
