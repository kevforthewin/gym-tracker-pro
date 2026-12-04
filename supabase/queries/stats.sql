-- HopTrack-Kennzahlen (nur Summen, keine einzelnen Personen).
-- Im Supabase SQL Editor einfügen → Run. Liest nur, ändert nichts.
with s as (
  select user_id, gym_id, to_timestamp(started_at / 1000.0) as t
  from public.sessions
  where deleted_at is null and finished_at is not null
),
first_s as (select user_id, min(t) as first_t from s group by user_id),
active7 as (select distinct user_id from s where t >= now() - interval '7 days'),
active30 as (select distinct user_id from s where t >= now() - interval '30 days'),
cohort as (select user_id from first_s where first_t <= now() - interval '28 days')
select 'Konten gesamt' as kennzahl, (select count(*) from auth.users)::text as wert
union all select 'davon E-Mail bestätigt', (select count(*) from auth.users where email_confirmed_at is not null)::text
union all select 'mit mind. 1 Training', (select count(*) from first_s)::text
union all select 'aktiv letzte 7 Tage', (select count(*) from active7)::text
union all select 'aktiv letzte 30 Tage', (select count(*) from active30)::text
union all select 'Trainings letzte 7 Tage', (select count(*) from s where t >= now() - interval '7 days')::text
union all select 'Ø Trainings/Woche je Aktivem (30 Tage)',
  coalesce(round((select count(*) from s where t >= now() - interval '30 days')::numeric / nullif((select count(*) from active30), 0) / (30 / 7.0), 1)::text, '–')
union all select 'Ø Gyms je Aktivem (30 Tage)',
  coalesce((select round(avg(n), 1) from (select count(distinct gym_id) n from s where t >= now() - interval '30 days' group by user_id) x)::text, '–')
union all select 'Anteil Aktive mit 2+ Gyms (30 Tage)',
  coalesce((select round(100.0 * count(*) filter (where n >= 2) / nullif(count(*), 0)) || ' %' from (select count(distinct gym_id) n from s where t >= now() - interval '30 days' group by user_id) x), '–')
union all select 'Bleiben dabei: Start vor 4+ Wochen, letzte 7 Tage aktiv',
  coalesce((select round(100.0 * count(*) filter (where user_id in (select user_id from active7)) / nullif(count(*), 0)) || ' % von ' || count(*) from cohort), '–')
union all select 'Feedback/Meldungen letzte 30 Tage', (select count(*) from public.feedback where created_at >= now() - interval '30 days')::text;

-- Aktive Nutzer je Woche (letzte 8 Wochen) – separat ausführen, falls gewünscht:
-- select date_trunc('week', to_timestamp(started_at / 1000.0))::date as woche, count(distinct user_id) as aktive, count(*) as trainings
-- from public.sessions where deleted_at is null and finished_at is not null and started_at >= extract(epoch from now() - interval '8 weeks') * 1000
-- group by 1 order by 1;
