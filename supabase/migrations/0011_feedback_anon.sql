-- Feedback auch ohne Konto: anonyme Einträge (user_id leer) dürfen angelegt, aber nicht gelesen werden.
alter table public.feedback alter column user_id drop not null;
drop policy if exists feedback_insert_anon on public.feedback;
create policy feedback_insert_anon on public.feedback for insert to anon with check (user_id is null);
