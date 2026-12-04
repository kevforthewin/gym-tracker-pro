-- Halbe Wiederholungen (z. B. 8,5) erlauben und Erstellzeitpunkt bei Plänen (aus Importen) speichern
alter table public.sets alter column reps type real;
alter table public.plans add column if not exists created_at bigint;
