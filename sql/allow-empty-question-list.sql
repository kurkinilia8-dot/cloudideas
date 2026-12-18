-- Разрешает удалить все вопросы из сессии.
-- После этого организатор может добавить новый вопрос, а участник видит экран ожидания.
create or replace function public.admin_delete_question(p_question_id uuid, p_admin_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_session_id uuid; v_was_active boolean; v_next_question uuid;
begin
  select q.session_id, q.status='active' into v_session_id, v_was_active from questions q where q.id=p_question_id;
  if not exists(select 1 from sessions s where s.id=v_session_id and s.admin_token_hash=encode(digest(p_admin_token,'sha256'),'hex')) then raise exception 'forbidden'; end if;
  delete from questions where id=p_question_id;
  if v_was_active then
    select id into v_next_question from questions where session_id=v_session_id order by sort_order,created_at limit 1;
    if v_next_question is null then
      update sessions set active_question_id=null where id=v_session_id;
    else
      update questions set status='active' where id=v_next_question;
      update sessions set active_question_id=v_next_question where id=v_session_id;
    end if;
  end if;
  return true;
end $$;

grant execute on function public.admin_delete_question(uuid,text) to anon, authenticated;
