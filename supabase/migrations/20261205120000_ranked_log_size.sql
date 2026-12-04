-- A ranked result is never refused for its log's size (2026-12-05). The user's 5v5 fight of
-- 2026-12-04 was refused: pvp_matches.log allowed 80 KB "as stored", but a check constraint sees
-- the value before Postgres compresses it (about 1.2× the JSON; a long 5v5 fight of some 240
-- events is 80 KB that way, 14 KB once stored), so "Your rating couldn't be saved" and the open
-- ticket counted as a loss for leaving an hour later. Two changes:
--   1) the limit is 200 KB as the constraint measures it (the game sends at most 60 KB of JSON,
--      LOG_BYTES_KEPT in lib/online/ranked.ts; the limit only guards against abuse);
--   2) pvp_apply keeps the result and drops the log when a log is over it anyway.
-- To undo: alter table public.pvp_matches drop constraint pvp_matches_log_check, add check (log is null or
--   pg_column_size(log) <= 80000); run pvp_apply from 20261124150000_ranked.sql again.

alter table public.pvp_matches drop constraint pvp_matches_log_check;
alter table public.pvp_matches add constraint pvp_matches_log_check check (log is null or pg_column_size(log) <= 200000);

create or replace function public.pvp_apply(kind text, a_id text, b_id text, fmt text, winner text, reason text, log jsonb, reporter uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ra integer; rb integer; da integer; s numeric;
begin
  select rating into ra from public.pvp_ratings where id = a_id for update;
  select rating into rb from public.pvp_ratings where id = b_id for update;
  if ra is null or rb is null then raise exception 'Unknown contender'; end if;
  if log is not null and pg_column_size(log) > 200000 then log := null; end if;  -- the result counts; a log that big is lost
  s := case winner when 'a' then 1 when 'b' then 0 else 0.5 end;
  da := public.pvp_elo(ra, rb, s);
  update public.pvp_ratings set rating = ra + da, games = games + 1, updated_at = now(),
    wins = wins + (winner = 'a')::integer, losses = losses + (winner = 'b')::integer, draws = draws + (winner = 'draw')::integer where id = a_id;
  update public.pvp_ratings set rating = rb - da, games = games + 1, updated_at = now(),
    wins = wins + (winner = 'b')::integer, losses = losses + (winner = 'a')::integer, draws = draws + (winner = 'draw')::integer where id = b_id;
  insert into public.pvp_matches (kind, a, b, format, winner, reason, a_before, a_after, b_before, b_after, reported_by, log)
    values (kind, a_id, b_id, fmt, winner, reason, ra, ra + da, rb, rb - da, reporter, log);
  delete from public.pvp_matches where id in (select id from public.pvp_matches order by played_at desc offset 2000);
  return jsonb_build_object('aBefore', ra, 'aAfter', ra + da, 'bBefore', rb, 'bAfter', rb - da);
end;
$$;
