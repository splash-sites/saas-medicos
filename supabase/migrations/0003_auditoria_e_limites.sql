-- 0003: auditoria append-only, limite de requisições e gatilhos de auditoria dos membros.

-- ---------------------------------------------------------------------------
-- auditoria: só insert. Nenhum papel tem update, delete ou truncate, e gatilhos recusam
-- essas operações até para o dono da tabela (só um superusuário que desligue os gatilhos
-- conseguiria, e isso aparece nos logs do provedor).
-- ---------------------------------------------------------------------------
create table app.auditoria (
  id bigint generated always as identity primary key,
  consultorio_id uuid references app.consultorios (id), -- nulo só para eventos sem consultório (ex.: login falho)
  ocorrido_em timestamptz not null default now(),
  ator_tipo text not null check (ator_tipo in ('membro', 'portal', 'sistema', 'suporte_splash')),
  ator_user_id uuid,
  ator_link_id uuid,
  acao text not null check (acao in (
    'ver', 'baixar', 'criar', 'alterar', 'excluir', 'exportar',
    'login', 'login_falhou', 'mfa_falhou',
    'portal_acesso', 'portal_falhou', 'portal_bloqueado'
  )),
  entidade text not null check (char_length(entidade) between 1 and 60),
  entidade_id uuid,
  ip_hash bytea,
  -- Sem nome, CPF ou conteúdo: só metadados. O tamanho é limitado.
  detalhes jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detalhes) = 'object' and pg_column_size(detalhes) < 4096)
);
create index auditoria_consultorio_data_idx on app.auditoria (consultorio_id, ocorrido_em desc);
create index auditoria_entidade_idx on app.auditoria (consultorio_id, entidade, entidade_id);

create function app.auditoria_recusa_alteracao() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'auditoria é append-only' using errcode = 'AU001';
end;
$$;

create trigger auditoria_sem_update_delete before update or delete on app.auditoria
  for each row execute function app.auditoria_recusa_alteracao();
create trigger auditoria_sem_truncate before truncate on app.auditoria
  for each statement execute function app.auditoria_recusa_alteracao();

alter table app.auditoria enable row level security;
alter table app.auditoria force row level security;

revoke all on app.auditoria from public, anon, authenticated, service_role;
revoke all on sequence app.auditoria_id_seq from public, anon, authenticated, service_role;
grant select on app.auditoria to authenticated;

-- Só o admin lê, e só do próprio consultório.
create policy auditoria_select on app.auditoria for select to authenticated
  using (consultorio_id is not null and app.tem_papel(consultorio_id, array['admin']::app.papel_membro[]));

-- Inserção interna: sem permissão para ninguém. Só funções "security definer" chegam aqui.
create function app.inserir_auditoria(
  p_consultorio uuid,
  p_ator_tipo text,
  p_user uuid,
  p_acao text,
  p_entidade text,
  p_entidade_id uuid,
  p_detalhes jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Barreira contra dado pessoal em "detalhes" (a aplicação também não envia).
  if p_detalhes ?| array['nome', 'cpf', 'email', 'telefone', 'token', 'senha', 'conteudo'] then
    raise exception 'detalhes com chave proibida' using errcode = '22023';
  end if;
  insert into app.auditoria (consultorio_id, ator_tipo, ator_user_id, acao, entidade, entidade_id, detalhes)
  values (p_consultorio, p_ator_tipo, p_user, p_acao, p_entidade, p_entidade_id, coalesce(p_detalhes, '{}'::jsonb));
end;
$$;
revoke all on function app.inserir_auditoria(uuid, text, uuid, text, text, uuid, jsonb) from public;

-- Registro feito pela aplicação, como o usuário logado. O ator vem do token, nunca do chamador.
create function app.registrar_auditoria(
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
  if p_consultorio is not null and not app.eh_membro(p_consultorio) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform app.inserir_auditoria(p_consultorio, 'membro', v_uid, p_acao, p_entidade, p_entidade_id, p_detalhes);
end;
$$;
revoke all on function app.registrar_auditoria(uuid, text, text, uuid, jsonb) from public;
grant execute on function app.registrar_auditoria(uuid, text, text, uuid, jsonb) to authenticated;

-- Gatilho: toda criação, alteração e exclusão em "membros" vai para a auditoria (só nomes de campos).
create function app.auditar_membros() returns trigger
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

create trigger membros_auditoria after insert or update or delete on app.membros
  for each row execute function app.auditar_membros();

-- ---------------------------------------------------------------------------
-- limites_requisicao: contador por chave e janela, atômico. Ninguém lê nem grava direto.
-- ---------------------------------------------------------------------------
create table app.limites_requisicao (
  chave text primary key check (char_length(chave) between 1 and 200),
  janela_inicio timestamptz not null default now(),
  contagem integer not null check (contagem > 0)
);
create index limites_requisicao_janela_idx on app.limites_requisicao (janela_inicio);

alter table app.limites_requisicao enable row level security;
alter table app.limites_requisicao force row level security;
revoke all on app.limites_requisicao from public, anon, authenticated, service_role;

-- Devolve true se a chamada ainda cabe no limite da janela; false se estourou.
create function app.consumir_limite(p_chave text, p_maximo integer, p_janela_segundos integer) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contagem integer;
begin
  if p_maximo < 1 or p_janela_segundos < 1 then
    raise exception 'parâmetros inválidos' using errcode = '22023';
  end if;

  insert into app.limites_requisicao as l (chave, janela_inicio, contagem)
  values (p_chave, clock_timestamp(), 1)
  on conflict (chave) do update set
    contagem = case
      when l.janela_inicio <= clock_timestamp() - make_interval(secs => p_janela_segundos) then 1
      else l.contagem + 1
    end,
    janela_inicio = case
      when l.janela_inicio <= clock_timestamp() - make_interval(secs => p_janela_segundos) then clock_timestamp()
      else l.janela_inicio
    end
  returning l.contagem into v_contagem;

  return v_contagem <= p_maximo;
end;
$$;
revoke all on function app.consumir_limite(text, integer, integer) from public;
grant execute on function app.consumir_limite(text, integer, integer) to authenticated;

-- Fecha qualquer função deste schema que tenha ficado executável por "public" ou "anon".
revoke execute on all functions in schema app from public, anon;
