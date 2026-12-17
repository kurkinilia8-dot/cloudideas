-- Исправление ошибки: function digest(text, unknown) does not exist.
-- Выполнить один раз в Supabase SQL Editor.
create extension if not exists pgcrypto with schema extensions;

alter function public.create_session(text, jsonb, text)
  set search_path = public, extensions;
alter function public.submit_response(uuid, text, text)
  set search_path = public, extensions;
alter function public.admin_set_active_question(uuid, text, uuid)
  set search_path = public, extensions;
alter function public.admin_set_status(uuid, text, text)
  set search_path = public, extensions;
alter function public.admin_add_question(uuid, text, text)
  set search_path = public, extensions;
alter function public.admin_edit_question(uuid, text, text)
  set search_path = public, extensions;
alter function public.admin_delete_question(uuid, text)
  set search_path = public, extensions;
