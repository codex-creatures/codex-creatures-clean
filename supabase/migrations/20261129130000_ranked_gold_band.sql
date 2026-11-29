-- The Gold band and the placement (the user, 2026-11-29/30: "make everyone the same rank then have them
-- battle each other 10 times each to decide who falls into what rank"; docs/design/online.md §12).
-- Eight more rivals join the ladder (lib/pvp/rivals-gold.json), and every rival, the first seven too,
-- takes the rating its ten placement matches left it (lib/pvp/rivalSim.ts placeRivals; the files'
-- `rating`). Players' ratings and everyone's games played are left as they are.
-- The daily round grew to four battles a rival (lib/pvp/elo.ts DAILY_GAMES: 30 for fifteen), so
-- rival_round now takes up to 40 a day (lib/pvp/dailyRound.ts ROUND_MAX), not 20.
-- To undo: delete the eight 'rival:<id>' rows below (and their matches), set the seven back, and put
-- rival_round's 40 back to 20.

insert into public.pvp_ratings (id, rival, name, rating) values
  ('rival:ash',     'ash',     'Ash',      917),
  ('rival:bramble', 'bramble', 'Bramble',  870),
  ('rival:crag',    'crag',    'Crag',    1131),
  ('rival:drift',   'drift',   'Drift',   1070),
  ('rival:flint',   'flint',   'Flint',   1025),
  ('rival:grim',    'grim',    'Grim',    1009),
  ('rival:haze',    'haze',    'Haze',    1026),
  ('rival:onyx',    'onyx',    'Onyx',     986)
on conflict (id) do update set rating = excluded.rating, updated_at = now();

update public.pvp_ratings set rating = v.rating, updated_at = now()
from (values ('rival:blaze', 923), ('rival:cinder', 1051), ('rival:dusk', 1086), ('rival:ember', 1027),
             ('rival:frost', 918), ('rival:gale', 967), ('rival:hollow', 994)) as v (id, rating)
where public.pvp_ratings.id = v.id;

-- The rivals' round for a day (as 20261124150000_ranked.sql, the cap raised to 40).
create or replace function public.rival_round(day text, results jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or day > to_char(now() at time zone 'utc', 'YYYY-MM-DD') then raise exception 'No such day'; end if;
  if jsonb_typeof(results) <> 'array' or jsonb_array_length(results) > 40 then raise exception 'Bad round'; end if;
  begin
    insert into public.pvp_rounds (day, played_by) values (day, auth.uid());
  exception when unique_violation then
    return false;
  end;
  for m in select * from jsonb_array_elements(results) loop
    if (m ->> 'winner') not in ('a', 'b', 'draw') then raise exception 'Bad result'; end if;
    perform public.pvp_apply('round', 'rival:' || (m ->> 'a'), 'rival:' || (m ->> 'b'), coalesce(m ->> 'format', '?'), m ->> 'winner', 'battle', m -> 'log', auth.uid());
  end loop;
  return true;
end;
$$;
revoke execute on function public.rival_round(text, jsonb) from public, anon;
grant execute on function public.rival_round(text, jsonb) to authenticated;
