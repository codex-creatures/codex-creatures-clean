-- The 3v3 Legendary ladder (the user, 2026-12-11: "make it so that you can do 3vs3 legendary and make that a
-- ranked ladder also", a separate rating): 3v3 up to Legendary at Lv 30 has a ladder of its own beside 5v5,
-- which moves up to Lv 50 ("the 5vs5 can be level 50's") and keeps its ratings. 3v3 Rare stays practice.
-- Each player and rival has a second rating (rating_3v3 and its games, wins, losses and draws), everyone at
-- 1000 there; the rivals start where their placement left them (lib/pvp/rivalSim.ts placeRivals on that
-- format alone, the numbers below). pvp_ladder says which ladder a format id is on (lib/pvp/ranked.ts
-- RANKED_FORMATS); the old 5v5 id (Lv 25) still counts for 5v5, for a copy of the game not yet updated.
-- To undo: drop function public.pvp_leaderboard(text), public.pvp_ladder(text); alter table public.pvp_ratings
--   drop column rating_3v3, drop column games_3v3, drop column wins_3v3, drop column losses_3v3, drop column
--   draws_3v3; run pvp_apply from 20261205120000_ranked_log_size.sql, pvp_leaderboard() from
--   20261202180000_fair_play.sql, and ranked_start, ranked_result, rival_match, queue_join from
--   20261202200000_rated_5v5_only.sql again.

alter table public.pvp_ratings
  add column rating_3v3 integer not null default 1000,
  add column games_3v3 integer not null default 0,
  add column wins_3v3 integer not null default 0,
  add column losses_3v3 integer not null default 0,
  add column draws_3v3 integer not null default 0;

create or replace function public.pvp_ladder(fmt text) returns text
language sql immutable set search_path = '' as $$
  select case fmt
    when '5v5-legendary-50-scaled' then '5v5'
    when '5v5-legendary-25-scaled' then '5v5'
    when '3v3-legendary-30-scaled' then '3v3'
  end
$$;

create or replace function public.pvp_apply(kind text, a_id text, b_id text, fmt text, winner text, reason text, log jsonb, reporter uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ra integer; rb integer; da integer; s numeric;
  three boolean := public.pvp_ladder(fmt) = '3v3';
begin
  if three then
    select rating_3v3 into ra from public.pvp_ratings where id = a_id for update;
    select rating_3v3 into rb from public.pvp_ratings where id = b_id for update;
  else
    select rating into ra from public.pvp_ratings where id = a_id for update;
    select rating into rb from public.pvp_ratings where id = b_id for update;
  end if;
  if ra is null or rb is null then raise exception 'Unknown contender'; end if;
  if log is not null and pg_column_size(log) > 200000 then log := null; end if;  -- the result counts; a log that big is lost
  s := case winner when 'a' then 1 when 'b' then 0 else 0.5 end;
  da := public.pvp_elo(ra, rb, s);
  if three then
    update public.pvp_ratings set rating_3v3 = ra + da, games_3v3 = games_3v3 + 1, updated_at = now(),
      wins_3v3 = wins_3v3 + (winner = 'a')::integer, losses_3v3 = losses_3v3 + (winner = 'b')::integer, draws_3v3 = draws_3v3 + (winner = 'draw')::integer where id = a_id;
    update public.pvp_ratings set rating_3v3 = rb - da, games_3v3 = games_3v3 + 1, updated_at = now(),
      wins_3v3 = wins_3v3 + (winner = 'b')::integer, losses_3v3 = losses_3v3 + (winner = 'a')::integer, draws_3v3 = draws_3v3 + (winner = 'draw')::integer where id = b_id;
  else
    update public.pvp_ratings set rating = ra + da, games = games + 1, updated_at = now(),
      wins = wins + (winner = 'a')::integer, losses = losses + (winner = 'b')::integer, draws = draws + (winner = 'draw')::integer where id = a_id;
    update public.pvp_ratings set rating = rb - da, games = games + 1, updated_at = now(),
      wins = wins + (winner = 'b')::integer, losses = losses + (winner = 'a')::integer, draws = draws + (winner = 'draw')::integer where id = b_id;
  end if;
  insert into public.pvp_matches (kind, a, b, format, winner, reason, a_before, a_after, b_before, b_after, reported_by, log)
    values (kind, a_id, b_id, fmt, winner, reason, ra, ra + da, rb, rb - da, reporter, log);
  delete from public.pvp_matches where id in (select id from public.pvp_matches order by played_at desc offset 2000);
  return jsonb_build_object('aBefore', ra, 'aAfter', ra + da, 'bBefore', rb, 'bAfter', rb - da);
end;
$$;
revoke execute on function public.pvp_apply(text, text, text, text, text, text, jsonb, uuid) from public, anon, authenticated;

-- A ladder: '5v5' or '3v3' (pvp_leaderboard() is the 5v5 one, as before).
create or replace function public.pvp_leaderboard(ladder text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  result jsonb;
  three boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to see the ladder'; end if;
  if ladder not in ('5v5', '3v3') then raise exception 'No such ladder'; end if;
  three := ladder = '3v3';
  perform public.pvp_settle_tickets('');
  with contenders as (
    select r.id, coalesce(r.name, p.name, '?') as name,
      case when three then r.rating_3v3 else r.rating end as rating,
      case when three then r.games_3v3 else r.games end as games,
      r.rival is not null as ai, r.user_id = auth.uid() as me
    from public.pvp_ratings r
    left join public.profiles p on p.id = r.user_id
    where (case when three then r.games_3v3 else r.games end) > 0 or r.rival is not null
  ), ranked as (
    select *, rank() over (order by rating desc) as place from contenders
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', place, 'id', id, 'name', name, 'rating', rating, 'games', games, 'ai', ai, 'me', me) order by place, name)
                     from (select * from ranked order by place, name limit 50) t), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', place, 'rating', rating, 'games', games) from ranked where me),
    'rivals', coalesce((select jsonb_agg(jsonb_build_object('id', rival, 'rating', case when three then rating_3v3 else rating end) order by rival) from public.pvp_ratings where rival is not null), '[]'::jsonb),
    'lastRound', (select max(day) from public.pvp_rounds)
  ) into result;
  return result;
end;
$$;
revoke execute on function public.pvp_leaderboard(text) from public, anon;
grant execute on function public.pvp_leaderboard(text) to authenticated;

create or replace function public.pvp_leaderboard() returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.pvp_leaderboard('5v5')
$$;

-- Rated: either ladder's format.
create or replace function public.ranked_start(rival text, format text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if public.pvp_ladder(format) is null then raise exception 'Not a rated queue'; end if;
  if not exists (select 1 from public.pvp_ratings p where p.id = 'rival:' || ranked_start.rival) then raise exception 'No such rival'; end if;
  delete from public.pvp_tickets k where k.user_id = auth.uid() and k.rival = ranked_start.rival
    and k.format = ranked_start.format and k.opened_at > now() - interval '10 seconds';
  perform public.pvp_settle_tickets(auth.uid()::text);
  insert into public.pvp_tickets (user_id, rival, format) values (auth.uid(), ranked_start.rival, ranked_start.format);
  return true;
end;
$$;

create or replace function public.ranked_result(rival text, format text, result text, reason text, log jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := auth.uid()::text;
  opened timestamptz;
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if public.pvp_ladder(format) is null then raise exception 'Not a rated queue'; end if;
  if result not in ('win', 'loss', 'draw') then raise exception 'No such result'; end if;
  delete from public.pvp_tickets k
    where k.user_id = auth.uid() and k.rival = ranked_result.rival and k.format = ranked_result.format
      and k.opened_at >= now() - interval '60 minutes'
    returning k.opened_at into opened;
  if opened is null then raise exception 'No ranked match under way'; end if;
  if result = 'win' and now() - opened < interval '30 seconds' then
    result := 'loss';  -- too quick to be real
  end if;
  insert into public.pvp_ratings (id, user_id) values (me, auth.uid()) on conflict (id) do nothing;
  r := public.pvp_apply('ranked', me, 'rival:' || ranked_result.rival, format, case result when 'win' then 'a' when 'loss' then 'b' else 'draw' end,
    coalesce(reason, 'battle'), log, auth.uid());
  return jsonb_build_object('before', r -> 'aBefore', 'after', r -> 'aAfter', 'rival', jsonb_build_object('before', r -> 'bBefore', 'after', r -> 'bAfter'));
end;
$$;

create or replace function public.rival_match(a text, b text, format text, winner text, log jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if rival_match.a = rival_match.b then raise exception 'A rival can''t fight itself'; end if;
  if rival_match.winner not in ('a', 'b', 'draw') then raise exception 'No such result'; end if;
  if public.pvp_ladder(rival_match.format) is null then raise exception 'Not a rated queue'; end if;
  if (select count(*) from public.pvp_ratings p where p.rival in (rival_match.a, rival_match.b)) <> 2 then raise exception 'No such rival'; end if;
  if not exists (select 1 from public.pvp_matches m where m.kind = 'ranked' and m.reported_by = auth.uid() and m.played_at > now() - interval '10 minutes') then
    raise exception 'Play a ranked match first';
  end if;
  return public.pvp_apply('side', 'rival:' || rival_match.a, 'rival:' || rival_match.b, rival_match.format, rival_match.winner, 'battle', rival_match.log, auth.uid());
end;
$$;

create or replace function public.queue_join(format text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  other public.pvp_queue;
  m uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if public.pvp_ladder(format) is null then raise exception 'Not a rated queue'; end if;
  delete from public.pvp_queue q where q.user_id = auth.uid() or q.joined_at < now() - interval '1 minute';
  select * into other from public.pvp_queue q
    where q.format = queue_join.format and q.match_id is null and q.joined_at > now() - interval '15 seconds'
    order by q.joined_at limit 1 for update skip locked;
  if other.user_id is null then
    insert into public.pvp_queue (user_id, format) values (auth.uid(), queue_join.format);
    return jsonb_build_object('waiting', true);
  end if;
  insert into public.pvp_pairs (host, guest, format) values (other.user_id, auth.uid(), queue_join.format) returning match_id into m;
  update public.pvp_queue q set match_id = m, vs = auth.uid() where q.user_id = other.user_id;
  return jsonb_build_object('match', m, 'host', false, 'vs', (select p.name from public.profiles p where p.id = other.user_id));
end;
$$;

-- The rivals' places on the 3v3 Legendary ladder.
update public.pvp_ratings set rating_3v3 = 995 where id = 'rival:blaze';
update public.pvp_ratings set rating_3v3 = 1005 where id = 'rival:cinder';
update public.pvp_ratings set rating_3v3 = 994 where id = 'rival:dusk';
update public.pvp_ratings set rating_3v3 = 940 where id = 'rival:ember';
update public.pvp_ratings set rating_3v3 = 865 where id = 'rival:frost';
update public.pvp_ratings set rating_3v3 = 1132 where id = 'rival:gale';
update public.pvp_ratings set rating_3v3 = 1032 where id = 'rival:hollow';
update public.pvp_ratings set rating_3v3 = 893 where id = 'rival:ash';
update public.pvp_ratings set rating_3v3 = 903 where id = 'rival:bramble';
update public.pvp_ratings set rating_3v3 = 1034 where id = 'rival:crag';
update public.pvp_ratings set rating_3v3 = 998 where id = 'rival:drift';
update public.pvp_ratings set rating_3v3 = 1084 where id = 'rival:flint';
update public.pvp_ratings set rating_3v3 = 1102 where id = 'rival:grim';
update public.pvp_ratings set rating_3v3 = 1101 where id = 'rival:haze';
update public.pvp_ratings set rating_3v3 = 922 where id = 'rival:onyx';
