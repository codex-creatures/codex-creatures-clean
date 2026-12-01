-- The tournament's ladder (the user, 2026-12-02): only the 5v5 queue is rated, the 3v3 queue is practice
-- (it never reaches the server), and the rivals' daily round is off: the three side matches after each
-- rated match are all that moves the rivals. So ranked_start, ranked_result and rival_match take only
-- the 5v5 queue's format (RANKED_FORMATS["5v5"].id in lib/pvp/ranked.ts), and rival_round takes nothing.
-- To undo: drop function public.queue_join(text), public.queue_poll(boolean), public.pair_result(uuid, text, text, jsonb);
--   drop table public.pvp_pairs, public.pvp_queue; run ranked_start and ranked_result from 20261202180000_fair_play.sql, rival_match from
--   20261125100000_rival_match.sql and rival_round from 20261129130000_ranked_gold_band.sql again.

create or replace function public.ranked_start(rival text, format text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if format <> '5v5-legendary-25-scaled' then raise exception 'Only 5v5 is rated'; end if;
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
  if format <> '5v5-legendary-25-scaled' then raise exception 'Only 5v5 is rated'; end if;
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
  if rival_match.format <> '5v5-legendary-25-scaled' then raise exception 'Only 5v5 is rated'; end if;
  if (select count(*) from public.pvp_ratings p where p.rival in (rival_match.a, rival_match.b)) <> 2 then raise exception 'No such rival'; end if;
  if not exists (select 1 from public.pvp_matches m where m.kind = 'ranked' and m.reported_by = auth.uid() and m.played_at > now() - interval '10 minutes') then
    raise exception 'Play a ranked match first';
  end if;
  return public.pvp_apply('side', 'rival:' || rival_match.a, 'rival:' || rival_match.b, rival_match.format, rival_match.winner, 'battle', rival_match.log, auth.uid());
end;
$$;

-- The daily round, off: any copy still posting one is told the day's already been played.
create or replace function public.rival_round(day text, results jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  return false;
end;
$$;

-- ── Players meet in the 5v5 queue (the user, 2026-12-02: "if two players are queueing at the same
-- time, they can be matched"; a friend's duel still counts for nothing) ──
-- Queueing puts you in pvp_queue for a few seconds (QUEUE_WAIT_SECONDS in lib/pvp/ranked.ts); a second
-- player queueing then is paired with you (pvp_pairs): you host (your phone runs the fight, as in a
-- friend's duel), they join. Nobody else turns up: you leave the queue and meet a rival as before.
-- Either player's result settles the match on the ladder, once; a different word from the other is
-- kept as `disputed` for the audit. A pair whose result never comes changes nothing.
create table public.pvp_queue (
  user_id uuid primary key references auth.users (id) on delete cascade,
  format text not null,
  joined_at timestamptz not null default now(),
  match_id uuid,
  vs uuid references auth.users (id) on delete cascade
);
create table public.pvp_pairs (
  match_id uuid primary key default gen_random_uuid(),
  host uuid not null references auth.users (id) on delete cascade,
  guest uuid not null references auth.users (id) on delete cascade,
  format text not null,
  made_at timestamptz not null default now(),
  winner text check (winner in ('host', 'guest', 'draw')),
  reported_by uuid references auth.users (id) on delete set null,
  disputed boolean not null default false
);
alter table public.pvp_queue enable row level security;
alter table public.pvp_pairs enable row level security;
revoke all on public.pvp_queue from anon, authenticated;
revoke all on public.pvp_pairs from anon, authenticated;

-- Queue for 5v5: paired at once with a player already waiting (the longest waiting, within 15 s), else
-- waiting. {match, host, vs} or {waiting: true}.
create function public.queue_join(format text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  other public.pvp_queue;
  m uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if format <> '5v5-legendary-25-scaled' then raise exception 'Only 5v5 is rated'; end if;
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

-- Still waiting? {match, host: true, vs} once someone's joined you, else {waiting: true}. leave: true
-- takes you out of the queue (unless you've just been paired: then the pair is answered).
create function public.queue_poll(leave boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine public.pvp_queue;
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  select * into mine from public.pvp_queue q where q.user_id = auth.uid() for update;
  if mine.match_id is not null then
    delete from public.pvp_queue q where q.user_id = auth.uid();
    return jsonb_build_object('match', mine.match_id, 'host', true, 'vs', (select p.name from public.profiles p where p.id = mine.vs));
  end if;
  if leave then delete from public.pvp_queue q where q.user_id = auth.uid(); end if;
  return jsonb_build_object('waiting', not leave and mine.user_id is not null);
end;
$$;

-- A paired match's result from your side ('win', 'loss', 'draw'). The first word settles it (a win
-- sooner than 30 s after the pairing counts as a draw); a later word that disagrees marks it disputed.
-- Returns {before, after, rival: {before, after}} for you, as ranked_result does, or null once settled.
create function public.pair_result(pair uuid, result text, reason text, log jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pr public.pvp_pairs;
  side text;
  w text;
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if result not in ('win', 'loss', 'draw') then raise exception 'No such result'; end if;
  select * into pr from public.pvp_pairs p where p.match_id = pair_result.pair for update;
  if pr.match_id is null then raise exception 'No such match'; end if;
  side := case auth.uid() when pr.host then 'host' when pr.guest then 'guest' end;
  if side is null then raise exception 'Not your match'; end if;
  if result = 'win' and now() - pr.made_at < interval '30 seconds' then result := 'draw'; end if;
  w := case result when 'draw' then 'draw' when 'win' then side else (case side when 'host' then 'guest' else 'host' end) end;
  if pr.winner is not null then
    if pr.winner <> w then update public.pvp_pairs p set disputed = true where p.match_id = pr.match_id; end if;
    return null;
  end if;
  insert into public.pvp_ratings (id, user_id) values (pr.host::text, pr.host) on conflict (id) do nothing;
  insert into public.pvp_ratings (id, user_id) values (pr.guest::text, pr.guest) on conflict (id) do nothing;
  r := public.pvp_apply('ranked', pr.host::text, pr.guest::text, pr.format, case w when 'host' then 'a' when 'guest' then 'b' else 'draw' end,
    coalesce(reason, 'battle'), log, auth.uid());
  update public.pvp_pairs p set winner = w, reported_by = auth.uid() where p.match_id = pr.match_id;
  return case side
    when 'host' then jsonb_build_object('before', r -> 'aBefore', 'after', r -> 'aAfter', 'rival', jsonb_build_object('before', r -> 'bBefore', 'after', r -> 'bAfter'))
    else jsonb_build_object('before', r -> 'bBefore', 'after', r -> 'bAfter', 'rival', jsonb_build_object('before', r -> 'aBefore', 'after', r -> 'aAfter')) end;
end;
$$;

revoke execute on function public.queue_join(text) from public, anon;
grant execute on function public.queue_join(text) to authenticated;
revoke execute on function public.queue_poll(boolean) from public, anon;
grant execute on function public.queue_poll(boolean) to authenticated;
revoke execute on function public.pair_result(uuid, text, text, jsonb) from public, anon;
grant execute on function public.pair_result(uuid, text, text, jsonb) to authenticated;
