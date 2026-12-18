-- Финальная миграция для текущего проекта.
-- Выполнить один раз в Supabase SQL Editor.
-- Исправляет: ответы до 4 слов и удаление последнего вопроса.

create extension if not exists pgcrypto with schema extensions;

alter function public.submit_response(uuid, text, text)
  set search_path = public, extensions;

create or replace function public.submit_response(p_question_id uuid, p_word text, p_participant_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_question questions; v_session sessions; v_normalized text; v_word_count integer;
begin
  select * into v_question from questions where id=p_question_id;
  if not found then raise exception 'question not found'; end if;
  select * into v_session from sessions where id=v_question.session_id;
  if v_session.status <> 'active' or v_question.id <> v_session.active_question_id then
    raise exception 'session is not accepting answers';
  end if;
  v_normalized := lower(regexp_replace(trim(p_word), '\s+', ' ', 'g'));
  v_word_count := array_length(string_to_array(v_normalized, ' '), 1);
  if v_word_count is null or v_word_count < 1 or v_word_count > 4 or char_length(v_normalized) > 40 then
    raise exception 'one to four words, up to 40 characters required';
  end if;
  insert into responses(question_id, word, normalized_word, participant_id)
  values (p_question_id, trim(p_word), v_normalized, p_participant_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_delete_question(p_question_id uuid, p_admin_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_session_id uuid; v_was_active boolean; v_next_question uuid;
begin
  select q.session_id, q.status='active'
    into v_session_id, v_was_active
    from questions q where q.id=p_question_id;
  if not exists (
    select 1 from sessions s
    where s.id=v_session_id
      and s.admin_token_hash=encode(digest(p_admin_token, 'sha256'), 'hex')
  ) then raise exception 'forbidden'; end if;

  delete from questions where id=p_question_id;

  if v_was_active then
    select id into v_next_question
      from questions where session_id=v_session_id
      order by sort_order, created_at limit 1;
    if v_next_question is null then
      update sessions set active_question_id=null where id=v_session_id;
    else
      update questions set status='active' where id=v_next_question;
      update sessions set active_question_id=v_next_question where id=v_session_id;
    end if;
  end if;
  return true;
end $$;

grant execute on function public.submit_response(uuid,text,text) to anon, authenticated;
grant execute on function public.admin_delete_question(uuid,text) to anon, authenticated;
