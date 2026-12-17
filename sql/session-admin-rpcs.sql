-- Выполнить после schema.sql для подключения управления вопросами из админ-панели.
create or replace function public.admin_add_question(p_session_id uuid, p_admin_token text, p_text text)
returns public.questions language plpgsql security definer set search_path = public, extensions as $$
declare v_question public.questions;
begin
  if not exists(select 1 from sessions where id=p_session_id and admin_token_hash=encode(digest(p_admin_token,'sha256'),'hex')) then raise exception 'forbidden'; end if;
  insert into questions(session_id,text,sort_order,status)
  values(p_session_id,trim(p_text),coalesce((select max(sort_order)+1 from questions where session_id=p_session_id),0),'inactive')
  returning * into v_question;
  return v_question;
end $$;

create or replace function public.admin_edit_question(p_question_id uuid, p_admin_token text, p_text text)
returns public.questions language plpgsql security definer set search_path = public, extensions as $$
declare v_question public.questions;
begin
  if not exists(select 1 from sessions s join questions q on q.session_id=s.id where q.id=p_question_id and s.admin_token_hash=encode(digest(p_admin_token,'sha256'),'hex')) then raise exception 'forbidden'; end if;
  update questions set text=trim(p_text) where id=p_question_id returning * into v_question;
  return v_question;
end $$;

create or replace function public.admin_delete_question(p_question_id uuid, p_admin_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_session_id uuid; v_was_active boolean;
begin
  select q.session_id, q.status='active' into v_session_id, v_was_active from questions q where q.id=p_question_id;
  if not exists(select 1 from sessions s where s.id=v_session_id and s.admin_token_hash=encode(digest(p_admin_token,'sha256'),'hex')) then raise exception 'forbidden'; end if;
  if (select count(*) from questions where session_id=v_session_id) <= 1 then raise exception 'session must keep one question'; end if;
  delete from questions where id=p_question_id;
  if v_was_active then
    update questions set status='active' where id=(select id from questions where session_id=v_session_id order by sort_order,created_at limit 1);
    update sessions set active_question_id=(select id from questions where session_id=v_session_id and status='active' limit 1) where id=v_session_id;
  end if;
  return true;
end $$;

grant execute on function public.admin_add_question(uuid,text,text), public.admin_edit_question(uuid,text,text), public.admin_delete_question(uuid,text) to anon, authenticated;
