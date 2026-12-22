-- 0006: papéis mínimos do servidor (app_publico, app_rotina), consulta pública do convite, e-mails da equipe (só admin),
-- limpeza de contas de convites não aceitos e limites por tipo fixos dentro do banco (R2-2 do review).
-- Escrita para ser aplicada no Supabase dev pelo Davi, depois de 0001 a 0005. Não é idempotente.

-- ---------------------------------------------------------------------------
-- R4-1: papéis próprios e MÍNIMOS para o que o servidor faz sem usuário logado. Sem login, sem bypassrls, sem
-- permissão em nenhuma tabela: só executam as funções listadas abaixo (todas security definer).
-- Não usamos o service_role do Supabase: ele tem BYPASSRLS e permissões largas fora do schema app.
-- ---------------------------------------------------------------------------
create role app_publico nologin noinherit;
create role app_rotina nologin noinherit;
grant usage on schema app to app_publico, app_rotina;
-- O papel que CONECTA precisa poder assumi-los (set local role). No Supabase dev é o "postgres" do pooler.
-- Antes da produção a conexão passa a ser um usuário próprio (app_servidor); a associação vai para ele (S3, item 18).
grant app_publico to current_user;
grant app_rotina to current_user;

-- ---------------------------------------------------------------------------
-- Lacuna 1: dados do convite ANTES do login (nome do consultório, papéis, e-mail mascarado).
-- Só o service_role executa; o servidor chama com limite por HMAC(IP). Convite inexistente, usado,
-- revogado ou vencido, e consultório excluído, devolvem as MESMAS zero linhas.
-- ---------------------------------------------------------------------------
create function app.convite_publico(p_token_hash text)
returns table (consultorio_nome text, papeis app.papel_membro[], email_mascarado text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.nome,
         v.papeis,
         -- "ma***@exemplo.com": no máximo 2 letras do começo (1 se o nome antes do @ for curto)
         left(split_part(v.email, '@', 1), case when char_length(split_part(v.email, '@', 1)) > 3 then 2 else 1 end)
           || '***@' || split_part(v.email, '@', 2)
    from app.convites v
    join app.consultorios c on c.id = v.consultorio_id
   where v.token_hash = p_token_hash
     and v.aceito_em is null
     and v.revogado_em is null
     and v.expira_em > now()
     and c.excluido_em is null
$$;
revoke all on function app.convite_publico(text) from public;
grant execute on function app.convite_publico(text) to app_publico;
grant execute on function app.consumir_limite(text, integer, integer) to app_publico;

-- ---------------------------------------------------------------------------
-- Lacuna 2: e-mail dos membros para a lista da equipe. Só admin do consultório; lê auth.users.
-- Função, não coluna: copiar o e-mail para "membros" criaria uma cópia que fica errada quando a
-- pessoa troca o e-mail no Auth.
-- ---------------------------------------------------------------------------
create function app.emails_da_equipe(p_consultorio uuid)
returns table (membro_id uuid, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, u.email::text
    from app.membros m
    join auth.users u on u.id = m.user_id
   where m.consultorio_id = p_consultorio
     and (select app.tem_papel(p_consultorio, array['admin']::app.papel_membro[])) -- avaliado UMA vez (R4-5)
$$;
revoke all on function app.emails_da_equipe(uuid) from public;
grant execute on function app.emails_da_equipe(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- R4-3 (Vera/Rafael): a validade do convite é 24 h em TODO caminho. O default de 48 h da 0004 deixa de valer
-- (a aplicação já grava 24 h explicitamente; isto fecha qualquer insert sem expira_em).
-- R5-2: índice por e-mail para as buscas da rotina de limpeza e do reconvite.
-- ---------------------------------------------------------------------------
alter table app.convites alter column expira_em set default (now() + interval '24 hours');
create index convites_email_idx on app.convites (email);

-- ---------------------------------------------------------------------------
-- Vera (rodada 3, C.1): a Admin API cria a conta ANTES de a pessoa aceitar. Conta de convite nunca aceito não pode
-- ficar para sempre. Esta função só LISTA os candidatos; quem apaga é a rotina do servidor (Admin API), que
-- depois registra a auditoria de sistema. Prazo em dias vem de fora (padrão provisório 30; o advogado define o final).
-- Candidato: conta NASCIDA DE CONVITE (auth.users.invited_at preenchido; R5-1: a exclusão no Auth não tem volta, então
-- conta criada por outro caminho nunca entra), sem nenhum vínculo de membro (ativo ou não), sem convite pendente, com
-- convite(s) vencido(s) e não aceito(s) e o ÚLTIMO vencimento há mais de p_dias dias.
-- ---------------------------------------------------------------------------
create function app.contas_de_convites_vencidos(p_dias integer, p_limite integer default 200)
returns table (user_id uuid, consultorio_id uuid, convite_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_dias is null or p_dias < 1 or p_dias > 3650 or p_limite is null or p_limite < 1 or p_limite > 1000 then
    raise exception 'parâmetro inválido' using errcode = '22023';
  end if;
  return query
    select u.id, ult.consultorio_id, ult.id
      from auth.users u
      join lateral (
        select v.id, v.consultorio_id, v.expira_em
          from app.convites v
         where v.email = lower(u.email)
         order by v.expira_em desc, v.id
         limit 1
      ) ult on true
     where u.invited_at is not null
       and ult.expira_em < now() - make_interval(days => p_dias)
       and not exists (select 1 from app.convites v where v.email = lower(u.email) and v.aceito_em is not null)
       and not exists (select 1 from app.convites v where v.email = lower(u.email) and v.aceito_em is null and v.revogado_em is null and v.expira_em > now())
       and not exists (select 1 from app.membros m where m.user_id = u.id)
     order by ult.expira_em, u.id
     limit p_limite;
end;
$$;
revoke all on function app.contas_de_convites_vencidos(integer, integer) from public;
grant execute on function app.contas_de_convites_vencidos(integer, integer) to app_rotina;
grant execute on function app.registrar_auditoria_sistema(uuid, text, text, text, uuid, jsonb) to app_rotina;

-- ---------------------------------------------------------------------------
-- R2-2: máximo e janela deixam de ser parâmetros de quem chama. Ficam fixos aqui, por tipo.
-- ---------------------------------------------------------------------------
drop function app.consumir_limite_usuario(text, integer, integer);

create function app.consumir_limite_usuario(p_tipo text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_maximo integer;
  v_janela integer;
begin
  if v_uid is null or not app.aal2() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  case p_tipo
    when 'criar_consultorio' then v_maximo := 5;  v_janela := 3600;
    when 'convidar_membro'   then v_maximo := 50; v_janela := 3600;
    when 'aceitar_convite'   then v_maximo := 10; v_janela := 900;
    else raise exception 'tipo de limite desconhecido' using errcode = '22023';
  end case;
  return app.consumir_limite(p_tipo || ':' || v_uid::text, v_maximo, v_janela);
end;
$$;
revoke all on function app.consumir_limite_usuario(text) from public;
grant execute on function app.consumir_limite_usuario(text) to authenticated;

revoke execute on all functions in schema app from public, anon;
