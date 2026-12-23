-- Barcode seasons (the user, 2026-12-24; lib/registrySeason.ts): every Friday at
-- 06:00 UTC the global registry is wiped and a new season counted. The game asks
-- registry_season() and, on a newer season, makes every barcode new to the player
-- again ("The Labyrinth has shifted").
--
-- To wipe by hand (say, a second time in a week):  select public.wipe_barcode_registry();
-- To change when it runs (twice a week, Fridays and Tuesdays):
--   select cron.alter_job((select jobid from cron.job where jobname = 'wipe-barcode-registry'), schedule := '0 6 * * 2,5');
-- To stop it:  select cron.unschedule('wipe-barcode-registry');

create table public.registry_season (
  id int primary key default 1 check (id = 1),
  season int not null default 0,
  started_at timestamptz not null default now()
);
insert into public.registry_season (id, season) values (1, 0);
alter table public.registry_season enable row level security;
revoke all on public.registry_season from anon, authenticated;

-- The season now, for the game.
create function public.registry_season() returns int
language sql stable security definer set search_path = '' as $$
  select season from public.registry_season where id = 1;
$$;
revoke execute on function public.registry_season() from public;
grant execute on function public.registry_season() to anon, authenticated;

-- Every barcode forgotten (its finders go with it: on delete cascade), and a new season.
create function public.wipe_barcode_registry() returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  new_season int;
begin
  delete from public.barcode_registry where true;
  update public.registry_season set season = season + 1, started_at = now() where id = 1 returning season into new_season;
  return new_season;
end;
$$;
revoke execute on function public.wipe_barcode_registry() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('wipe-barcode-registry', '0 6 * * 5', 'select public.wipe_barcode_registry()');
