-- Supersätze, Satzarten und 40 neue Katalog-Übungen (u. a. für den Import aus Hevy/Strong)
-- Einmal im Supabase SQL Editor ausführen. Erneutes Ausführen schadet nicht.

-- Satzart neben „Aufwärmen“: Drop-Satz oder bis zum Muskelversagen
alter table public.sets add column if not exists set_type text check (set_type in ('drop', 'failure'));

-- Supersatz: Plan-Übung wird abwechselnd mit der Übung darüber gemacht
alter table public.plan_day_exercises add column if not exists superset_with_prev boolean;

-- Neue Übungen im Katalog (gleiche IDs wie in der App)
insert into public.exercises (id, name, type, muscle_group, split, free_weight, updated_at) values
  ('smith-bench-press', 'Bankdrücken (Multipresse)', 'weight_reps', 'Brust', 'push', null, 0),
  ('close-grip-bench-press', 'Enges Bankdrücken', 'weight_reps', 'Trizeps', 'push', true, 0),
  ('decline-bench-press', 'Negativ-Bankdrücken (Langhantel)', 'weight_reps', 'Brust', 'push', true, 0),
  ('push-up', 'Liegestütze', 'bodyweight', 'Brust', 'push', true, 0),
  ('db-fly', 'Fliegende (Kurzhantel)', 'weight_reps', 'Brust', 'push', true, 0),
  ('overhead-press', 'Schulterdrücken stehend (Langhantel)', 'weight_reps', 'Schultern', 'push', true, 0),
  ('arnold-press', 'Arnold Press', 'weight_reps', 'Schultern', 'push', true, 0),
  ('smith-shoulder-press', 'Schulterdrücken (Multipresse)', 'weight_reps', 'Schultern', 'push', null, 0),
  ('db-front-raise', 'Frontheben (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true, 0),
  ('upright-row', 'Aufrechtes Rudern', 'weight_reps', 'Schultern', 'push', true, 0),
  ('skullcrusher', 'French Press (SZ-Stange)', 'weight_reps', 'Trizeps', 'push', true, 0),
  ('db-overhead-triceps', 'Trizepsdrücken über Kopf (Kurzhantel)', 'weight_reps', 'Trizeps', 'push', true, 0),
  ('triceps-kickback', 'Trizeps-Kickbacks (Kurzhantel)', 'weight_reps', 'Trizeps', 'push', true, 0),
  ('bench-dips', 'Dips an der Bank', 'bodyweight', 'Trizeps', 'push', true, 0),
  ('barbell-row', 'Langhantelrudern', 'weight_reps', 'Rücken', 'pull', true, 0),
  ('chin-up', 'Klimmzüge (Untergriff)', 'bodyweight', 'Rücken', 'pull', true, 0),
  ('straight-arm-pulldown', 'Überzüge am Kabel', 'weight_reps', 'Rücken', 'pull', null, 0),
  ('inverted-row', 'Rudern am Körper (Stange)', 'bodyweight', 'Rücken', 'pull', true, 0),
  ('rear-delt-fly-db', 'Reverse Flys (Kurzhantel)', 'weight_reps', 'Hintere Schulter', 'pull', true, 0),
  ('barbell-curl', 'Bizepscurl (Langhantel)', 'weight_reps', 'Bizeps', 'pull', true, 0),
  ('preacher-curl', 'Scott-Curls (SZ-Stange)', 'weight_reps', 'Bizeps', 'pull', true, 0),
  ('incline-db-curl', 'Schrägbank-Curls (Kurzhantel)', 'weight_reps', 'Bizeps', 'pull', true, 0),
  ('concentration-curl', 'Konzentrationscurls', 'weight_reps', 'Bizeps', 'pull', true, 0),
  ('front-squat', 'Frontkniebeuge', 'weight_reps', 'Beine', 'legs', true, 0),
  ('goblet-squat', 'Goblet Squat', 'weight_reps', 'Beine', 'legs', true, 0),
  ('bulgarian-split-squat', 'Bulgarische Kniebeuge', 'weight_reps', 'Beine', 'legs', true, 0),
  ('step-up', 'Step-ups', 'weight_reps', 'Beine', 'legs', true, 0),
  ('db-rdl', 'Rumänisches Kreuzheben (Kurzhantel)', 'weight_reps', 'Beinbeuger', 'legs', true, 0),
  ('sumo-deadlift', 'Kreuzheben (Sumo)', 'weight_reps', 'Gesäß', 'legs', true, 0),
  ('trap-bar-deadlift', 'Kreuzheben (Trap Bar)', 'weight_reps', 'Beine', 'legs', true, 0),
  ('glute-bridge', 'Glute Bridge', 'bodyweight', 'Gesäß', 'legs', true, 0),
  ('cable-kickback', 'Gesäß-Kickbacks (Kabel)', 'weight_reps', 'Gesäß', 'legs', null, 0),
  ('kettlebell-swing', 'Kettlebell Swings', 'weight_reps', 'Gesäß', 'legs', true, 0),
  ('crunch', 'Crunches', 'bodyweight', 'Bauch', 'other', true, 0),
  ('cable-crunch', 'Crunches (Kabel)', 'weight_reps', 'Bauch', 'other', null, 0),
  ('lying-leg-raise', 'Beinheben liegend', 'bodyweight', 'Bauch', 'other', true, 0),
  ('captains-chair', 'Beinheben (Dip-Station)', 'bodyweight', 'Bauch', 'other', true, 0),
  ('ab-wheel', 'Bauchroller', 'bodyweight', 'Bauch', 'other', true, 0),
  ('russian-twist', 'Russian Twists', 'weight_reps', 'Bauch', 'other', true, 0),
  ('side-plank', 'Seitstütz', 'time_distance', 'Bauch', 'other', true, 0)
on conflict (id) do update set name = excluded.name, type = excluded.type, muscle_group = excluded.muscle_group, split = excluded.split, free_weight = excluded.free_weight, updated_at = public.exercises.updated_at + 1
  where public.exercises.created_by is null;
