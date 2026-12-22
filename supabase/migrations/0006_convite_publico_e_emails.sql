-- 0006: consulta pública do convite (só o servidor, com a chave de serviço), e-mails da equipe (só admin)
-- e limites por tipo fixos dentro do banco (R2-2 do review).
-- Escrita para ser aplicada no Supabase dev pelo Davi, depois de 0001 a 0005. Não é idempotente.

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
grant execute on function app.convite_publico(text) to service_role;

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
     and app.tem_papel(p_consultorio, array['admin']::app.papel_membro[])
$$;
revoke all on function app.emails_da_equipe(uuid) from public;
grant execute on function app.emails_da_equipe(uuid) to authenticated;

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
