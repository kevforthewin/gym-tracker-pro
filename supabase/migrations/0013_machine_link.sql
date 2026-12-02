-- „Gleiches Gerät wie …“ (nur für dich): Geräte verschiedener Gyms mit gleichem link_key gelten als dasselbe Gerät.
alter table public.machine_notes add column if not exists link_key text;
