-- Выполнить после schema.sql, если schema.sql уже запускался в Supabase.
create or replace function public.submit_response(p_question_id uuid, p_word text, p_participant_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_question questions; v_session sessions; v_normalized text; v_word_count integer;
begin
  select * into v_question from questions where id=p_question_id;
  if not found then raise exception 'question not found'; end if;
  select * into v_session from sessions where id=v_question.session_id;
  if v_session.status <> 'active' or v_question.id <> v_session.active_question_id then raise exception 'session is not accepting answers'; end if;
  v_normalized := lower(regexp_replace(trim(p_word), '\s+', ' ', 'g'));
  v_word_count := array_length(string_to_array(v_normalized, ' '), 1);
  if v_word_count is null or v_word_count < 1 or v_word_count > 4 or char_length(v_normalized)>40 then raise exception 'one to four words, up to 40 characters required'; end if;
  insert into responses(question_id,word,normalized_word,participant_id) values (p_question_id,trim(p_word),v_normalized,p_participant_id);
  return jsonb_build_object('ok',true);
end $$;
