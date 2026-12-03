-- Einseitige Übungen: eine Übung mit Sätzen je Seite statt zwei Übungen „X (links)“ / „X (rechts)“
alter table public.exercises add column if not exists unilateral boolean;
alter table public.sets add column if not exists side text check (side in ('links', 'rechts'));
