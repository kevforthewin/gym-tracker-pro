-- Selbst angelegte Übungen sind privat: Katalog-Übungen (created_by is null) sehen alle,
-- eigene Übungen nur der Ersteller. Gyms und Geräte bleiben geteilt – außer Geräte, deren
-- Übung man nicht sehen darf (die Unterabfrage unterliegt selbst der Regel für exercises).
drop policy if exists exercises_read on public.exercises;
create policy exercises_read on public.exercises for select to authenticated
  using (created_by is null or created_by = auth.uid()::text);

drop policy if exists gym_machines_read on public.gym_machines;
create policy gym_machines_read on public.gym_machines for select to authenticated
  using (exists (select 1 from public.exercises e where e.id = gym_machines.exercise_id));
