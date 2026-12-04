-- Neue Katalog-Übung: Schrägbankdrücken an der Multipresse
insert into public.exercises (id, name, type, muscle_group, split, free_weight, updated_at) values
  ('smith-incline-press', 'Schrägbankdrücken (Multipresse)', 'weight_reps', 'Brust', 'push', null, 0)
on conflict (id) do update set name = excluded.name, type = excluded.type, muscle_group = excluded.muscle_group, split = excluded.split, free_weight = excluded.free_weight, updated_at = public.exercises.updated_at + 1
  where public.exercises.created_by is null;
