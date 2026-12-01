-- Fair play for the first tournament (the user, 2026-12-02: "put some basic protection against
-- cheating"; the winner is the top player on the 5v5 ladder). Two holes closed on the server:
--
-- 1) Ranked matches open a ticket first (ranked_start). The result closes it (ranked_result), so a
--    match that's never reported (the app closed, the phone gone offline while losing) still counts:
--    an open ticket is settled as a loss when the player starts the next match, or once it's
--    RANKED_TICKET_MINUTES old. A result with no ticket is refused, and so is a win reported
--    sooner than RANKED_MIN_WIN_SECONDS after the start (no real match is that quick).
-- 2) New barcodes are counted here as well as on the phone (scan_allowance): the free first scans
--    (lib/firstScans.ts: FIRST_SCANS less the calibration ones, which never reach the server, plus
--    a little slack), then SCAN_MAX stored and one back every SCAN_REGEN_MS (lib/scanCharges.ts),
--    with one scan of headroom for a barcode too rare for you yet (free on the phone, a finder here).
--    The server's clock can't be wound forward. A refused scan answers with an error, which the game
--    takes as no answer: the scan waits as a sealed Code Cache and opens once a scan is back.
--
-- To undo: run ranked_result from 20261125090000_ranked_result_fix.sql, pvp_leaderboard from
--   20261124150000_ranked.sql and scan_barcode from 20261101072719_barcode_finders.sql again, then
--   drop function public.ranked_start(text, text), public.pvp_settle_tickets(text);
--   drop table public.pvp_tickets, public.scan_allowance.

create table public.pvp_tickets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rival text not null,
  format text not null,
  opened_at timestamptz not null default now()
);
alter table public.pvp_tickets enable row level security;
revoke all on public.pvp_tickets from anon, authenticated;

-- Open tickets that count as losses: the player's own (me, any age: they've started another
-- match), and everyone's older than 60 minutes (RANKED_TICKET_MINUTES).
create function public.pvp_settle_tickets(me text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t record;
begin
  for t in delete from public.pvp_tickets k
      where k.user_id::text = me or k.opened_at < now() - interval '60 minutes'
      returning k.user_id, k.rival, k.format loop
    insert into public.pvp_ratings (id, user_id) values (t.user_id::text, t.user_id) on conflict (id) do nothing;
    if exists (select 1 from public.pvp_ratings p where p.id = 'rival:' || t.rival) then
      perform public.pvp_apply('ranked', t.user_id::text, 'rival:' || t.rival, t.format, 'b', 'gone', null, t.user_id);
    end if;
  end loop;
end;
$$;
revoke execute on function public.pvp_settle_tickets(text) from public, anon, authenticated;

-- A ranked match starting: any match of yours still open is settled as a loss, then this one's ticket.
create function public.ranked_start(rival text, format text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if format !~ '^[0-9]v[0-9]-[a-z]+-[0-9]+(-scaled)?$' then raise exception 'No such format'; end if;
  if not exists (select 1 from public.pvp_ratings p where p.id = 'rival:' || ranked_start.rival) then raise exception 'No such rival'; end if;
  -- The same match asked for twice within seconds (a double start, React's dev double run) is one match.
  delete from public.pvp_tickets k where k.user_id = auth.uid() and k.rival = ranked_start.rival
    and k.format = ranked_start.format and k.opened_at > now() - interval '10 seconds';
  perform public.pvp_settle_tickets(auth.uid()::text);
  insert into public.pvp_tickets (user_id, rival, format) values (auth.uid(), ranked_start.rival, ranked_start.format);
  return true;
end;
$$;
revoke execute on function public.ranked_start(text, text) from public, anon;
grant execute on function public.ranked_start(text, text) to authenticated;

-- A ranked match you played, as before, but only the one your ticket says, and only once.
create or replace function public.ranked_result(rival text, format text, result text, reason text, log jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := auth.uid()::text;
  opened timestamptz;
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to play ranked'; end if;
  if result not in ('win', 'loss', 'draw') then raise exception 'No such result'; end if;
  delete from public.pvp_tickets k
    where k.user_id = auth.uid() and k.rival = ranked_result.rival and k.format = ranked_result.format
      and k.opened_at >= now() - interval '60 minutes'
    returning k.opened_at into opened;
  if opened is null then raise exception 'No ranked match under way'; end if;
  if result = 'win' and now() - opened < interval '30 seconds' then
    result := 'loss';  -- RANKED_MIN_WIN_SECONDS: too quick to be real
  end if;
  insert into public.pvp_ratings (id, user_id) values (me, auth.uid()) on conflict (id) do nothing;
  r := public.pvp_apply('ranked', me, 'rival:' || ranked_result.rival, format, case result when 'win' then 'a' when 'loss' then 'b' else 'draw' end,
    coalesce(reason, 'battle'), log, auth.uid());
  return jsonb_build_object('before', r -> 'aBefore', 'after', r -> 'aAfter', 'rival', jsonb_build_object('before', r -> 'bBefore', 'after', r -> 'bAfter'));
end;
$$;

-- The ladder, as before, but it settles everyone's stale tickets first, so walked-out matches show
-- (no longer `stable`: it can write).
create or replace function public.pvp_leaderboard() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to see the ladder'; end if;
  perform public.pvp_settle_tickets('');
  with contenders as (
    select r.id, coalesce(r.name, p.name, '?') as name, r.rating, r.games, r.rival is not null as ai, r.user_id = auth.uid() as me
    from public.pvp_ratings r
    left join public.profiles p on p.id = r.user_id
    where r.games > 0 or r.rival is not null
  ), ranked as (
    select *, rank() over (order by rating desc) as place from contenders
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', place, 'id', id, 'name', name, 'rating', rating, 'games', games, 'ai', ai, 'me', me) order by place, name)
                     from (select * from ranked order by place, name limit 50) t), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', place, 'rating', rating, 'games', games) from ranked where me),
    'rivals', coalesce((select jsonb_agg(jsonb_build_object('id', rival, 'rating', rating) order by rival) from public.pvp_ratings where rival is not null), '[]'::jsonb),
    'lastRound', (select max(day) from public.pvp_rounds)
  ) into result;
  return result;
end;
$$;

-- ── New barcodes, counted on the server ──
create table public.scan_allowance (
  user_id uuid primary key references auth.users (id) on delete cascade,
  free_left integer not null default 28,  -- FIRST_SCANS - CALIBRATION_SCANS (25), plus 3 to spare
  stored numeric not null default 0,      -- like the phone's: scans stored as of `at`
  at timestamptz not null default now()
);
alter table public.scan_allowance enable row level security;
revoke all on public.scan_allowance from anon, authenticated;

-- scan_barcode as before (20261101072719_barcode_finders.sql), with the allowance checked first
-- when the barcode is new to you. Rescans stay free.
create or replace function public.scan_barcode(barcode text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  held jsonb;
  found_at timestamptz;
  rolled jsonb;
  is_first boolean := false;
  mine timestamptz;
  place int;
  a public.scan_allowance;
  have numeric;
begin
  if auth.uid() is null then raise exception 'Sign in to scan'; end if;
  if barcode is null or barcode !~ '^[0-9]{6,20}(:[0-9]{1,2})?$' then raise exception 'Not a barcode'; end if;

  if not exists (select 1 from public.barcode_finders f where f.code = barcode and f.user_id = auth.uid()) then
    insert into public.scan_allowance (user_id) values (auth.uid()) on conflict (user_id) do nothing;
    select * into a from public.scan_allowance s where s.user_id = auth.uid() for update;
    if a.free_left > 0 then
      update public.scan_allowance set free_left = free_left - 1, at = now() where user_id = auth.uid();
    else
      -- SCAN_MAX (9) + 1 headroom, one back every 20 minutes (SCAN_REGEN_MS) while below it.
      have := least(10, a.stored + extract(epoch from (now() - a.at)) / 1200.0);
      if have < 1 then raise exception 'Out of scans'; end if;
      update public.scan_allowance set stored = have - 1, at = now() where user_id = auth.uid();
    end if;
  end if;

  select r.outcome, r.registered_at into held, found_at from public.barcode_registry r where r.code = barcode;
  if held is null then
    select public.registry_roll(x.rules) into rolled from public.registry_rules x where x.id = 1;
    if rolled is null then raise exception 'The registry has no rules yet'; end if;

    insert into public.barcode_registry (code, outcome) values (barcode, rolled)
      on conflict (code) do nothing
      returning registered_at into found_at;
    if found_at is not null then
      held := rolled;
      is_first := true;
    else
      select r.outcome, r.registered_at into held, found_at from public.barcode_registry r where r.code = barcode;
    end if;
  end if;

  insert into public.barcode_finders (code, user_id) values (barcode, auth.uid())
    on conflict (code, user_id) do nothing;
  select f.found_at into mine from public.barcode_finders f where f.code = barcode and f.user_id = auth.uid();
  select r.untracked + count(*)::int into place
    from public.barcode_registry r join public.barcode_finders f on f.code = r.code
    where r.code = barcode and f.found_at <= mine
    group by r.untracked;

  return jsonb_build_object('entry', held, 'registeredAt', found_at, 'first', is_first, 'place', place);
end;
$$;
