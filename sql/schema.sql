-- «Облако идей»: мультивопросные сессии
-- Выполнить в Supabase SQL Editor. Service role key в браузер не добавлять.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'active' check (status in ('active','stopped')),
  active_question_id uuid,
  admin_token_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  sort_order integer not null default 0,
  status text not null default 'inactive' check (status in ('active','inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.responses (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  word text not null check (char_length(word) between 1 and 40),
  normalized_word text not null check (char_length(normalized_word) between 1 and 40),
  participant_id text not null check (char_length(participant_id) between 16 and 128),
  created_at timestamptz not null default now()
);

alter table public.sessions add constraint sessions_active_question_fk foreign key (active_question_id) references public.questions(id) on delete set null;
create index if not exists questions_session_order_idx on public.questions(session_id, sort_order);
create index if not exists responses_question_idx on public.responses(question_id, created_at desc);
create index if not exists responses_word_idx on public.responses(question_id, normalized_word);

alter table public.sessions enable row level security;
alter table public.questions enable row level security;
alter table public.responses enable row level security;

-- Клиент не получает прямого доступа к таблицам. Всё идёт через ограниченные RPC.
revoke all on public.sessions, public.questions, public.responses from anon, authenticated;

create or replace function public.create_session(p_title text, p_questions jsonb, p_admin_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_session sessions; v_question questions; v_item record; v_hash text; v_index integer := 0;
begin
  if p_admin_token is null or char_length(p_admin_token) < 32 then raise exception 'invalid admin token'; end if;
  v_hash := encode(digest(p_admin_token, 'sha256'), 'hex');
  insert into sessions(title, admin_token_hash) values (trim(p_title), v_hash) returning * into v_session;
  for v_item in select * from jsonb_to_recordset(p_questions) as x(text text) loop
    insert into questions(session_id, text, sort_order, status) values (v_session.id, trim(v_item.text), v_index, case when v_index=0 then 'active' else 'inactive' end) returning * into v_question;
    if v_index=0 then update sessions set active_question_id=v_question.id where id=v_session.id; end if;
    v_index := v_index + 1;
  end loop;
  return jsonb_build_object('session_id',v_session.id,'admin_token',p_admin_token);
end $$;

create or replace function public.get_public_session(p_session_id uuid)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('id',s.id,'title',s.title,'status',s.status,'active_question_id',s.active_question_id,
    'questions',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'text',q.text,'sort_order',q.sort_order) order by q.sort_order) from questions q where q.session_id=s.id), '[]'::jsonb))
  from sessions s where s.id=p_session_id;
$$;

create or replace function public.get_question_cloud(p_question_id uuid)
returns table(normalized_word text, word text, count bigint) language sql stable security definer set search_path = public, extensions as $$
  select r.normalized_word, min(r.word), count(*) from responses r where r.question_id=p_question_id group by r.normalized_word order by count(*) desc;
$$;

create or replace function public.submit_response(p_question_id uuid, p_word text, p_participant_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_question questions; v_session sessions; v_normalized text;
begin
  select * into v_question from questions where id=p_question_id;
  if not found then raise exception 'question not found'; end if;
  select * into v_session from sessions where id=v_question.session_id;
  if v_session.status <> 'active' or v_question.id <> v_session.active_question_id then raise exception 'session is not accepting answers'; end if;
  v_normalized := lower(trim(p_word));
  if v_normalized !~ '^[^[:space:]]+$' or char_length(v_normalized)>40 then raise exception 'one word up to 40 characters required'; end if;
  insert into responses(question_id,word,normalized_word,participant_id) values (p_question_id,trim(p_word),v_normalized,p_participant_id);
  return jsonb_build_object('ok',true);
end $$;

-- Административные операции принимают только исходный токен; сравнение выполняется в БД.
create or replace function public.admin_set_active_question(p_session_id uuid, p_admin_token text, p_question_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists(select 1 from sessions where id=p_session_id and admin_token_hash=encode(digest(p_admin_token,'sha256'),'hex')) then raise exception 'forbidden'; end if;
  update questions set status=case when id=p_question_id then 'active' else 'inactive' end where session_id=p_session_id;
  update sessions set active_question_id=p_question_id where id=p_session_id;
  return true;
end $$;

create or replace function public.admin_set_status(p_session_id uuid, p_admin_token text, p_status text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_status not in ('active','stopped') or not exists(select 1 from sessions where id=p_session_id and admin_token_hash=encode(digest(p_admin_token,'sha256'),'hex')) then raise exception 'forbidden'; end if;
  update sessions set status=p_status where id=p_session_id; return true;
end $$;

grant execute on function public.get_public_session(uuid), public.get_question_cloud(uuid), public.submit_response(uuid,text,text) to anon, authenticated;
grant execute on function public.create_session(text,jsonb,text), public.admin_set_active_question(uuid,text,uuid), public.admin_set_status(uuid,text,text) to anon, authenticated;
