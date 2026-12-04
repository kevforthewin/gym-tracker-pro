-- Datenschutz: (1) Wer ein Gym/Gerät angelegt hat, sehen andere Nutzer nicht mehr.
-- Wichtig: Nach jeder Migration, die geteilten Tabellen Spalten hinzufügt, „select public.hoptrack_refresh_views();“ ausführen.
--              (2) Konto samt allen privaten Daten selbst löschen (App Store / DSGVO Art. 17).

-- (1) Geteilte Tabellen werden über Sichten *_pub gelesen. Dort steht in created_by nur noch
--     die eigene ID, null (Katalog) oder 'shared' (von jemand anderem angelegt).
--     Direkt lesen darf man nur noch die eigenen Zeilen (nötig für Upserts).
create or replace function public.hoptrack_refresh_views() returns void
language plpgsql as $$
declare
  t text;
  cols text;
  cond text;
begin
  foreach t in array array['manufacturers', 'exercises', 'equipment_models', 'gyms', 'gym_machines'] loop
    select string_agg(case when column_name = 'created_by'
                        then 'case when x.created_by is null then null when x.created_by = auth.uid()::text then x.created_by else ''shared'' end as created_by'
                        else format('x.%I', column_name) end, ', ' order by ordinal_position)
      into cols from information_schema.columns where table_schema = 'public' and table_name = t;
    cond := case t
      when 'exercises' then 'x.created_by is null or x.created_by = auth.uid()::text'
      when 'gym_machines' then 'exists (select 1 from public.exercises e where e.id = x.exercise_id and (e.created_by is null or e.created_by = auth.uid()::text))'
      else 'true' end;
    execute format('drop view if exists public.%I', t || '_pub');
    execute format('create view public.%I as select %s from public.%I x where auth.uid() is not null and (%s)', t || '_pub', cols, t, cond);
    execute format('revoke all on public.%I from public, anon', t || '_pub');
    execute format('grant select on public.%I to authenticated', t || '_pub');
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select to authenticated using (created_by = auth.uid()::text)', t, t);
  end loop;
end $$;
revoke all on function public.hoptrack_refresh_views() from public, anon, authenticated;
select public.hoptrack_refresh_views();

-- (2) Konto löschen: private Daten und Login weg; geteilte Gyms/Geräte bleiben ohne Bezug zur Person.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text;
  t text;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  foreach t in array array['sets', 'cardio', 'sessions', 'plan_day_exercises', 'plan_days', 'plans',
                           'machine_notes', 'user_gyms', 'bodyweights'] loop
    execute format('delete from public.%I where user_id = $1', t) using uid;
  end loop;
  delete from public.gym_machines where exercise_id in (select id from public.exercises where created_by = uid);
  delete from public.exercises where created_by = uid;
  update public.gym_machines set created_by = null where created_by = uid;
  update public.gyms set created_by = null where created_by = uid;
  update public.equipment_models set created_by = null where created_by = uid;
  update public.manufacturers set created_by = null where created_by = uid;
  update public.feedback set user_id = null, email = null where user_id = uid;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
