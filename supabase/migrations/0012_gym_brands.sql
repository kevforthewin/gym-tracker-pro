-- Gerätehersteller je Gym (z. B. ["matrix","hoist"]): Geräteauswahl startet mit diesen Herstellern.
alter table public.gyms add column if not exists brands jsonb;
update public.gyms set brands = '["matrix","hoist"]'::jsonb where id = 'usc-koeln-iron-soul-kln' and brands is null;
