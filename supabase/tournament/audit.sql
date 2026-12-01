-- Looking for anything odd during the tournament (the user, 2026-12-02). Read-only: run any part
-- of it in the Supabase SQL editor whenever you like.

-- 1. The ladder: each player's record, and how many of their losses came from leaving a match
--    (forfeit: left in the game; gone: closed the app, settled by the server).
select coalesce(p.name, r.name) as player, r.rating, r.games, r.wins, r.losses,
  (select count(*) from public.pvp_matches m where m.a = r.id and m.reason in ('forfeit', 'gone')
     and m.played_at > (select max(started_at) from public.leaderboard_seasons)) as walked_out
from public.pvp_ratings r left join public.profiles p on p.id = r.user_id
order by r.rating desc;

-- 2. Every ranked match a player has played, newest first (a run of quick wins is worth a look).
select p.name as player, m.played_at, replace(m.b, 'rival:', '') as rival, m.format, m.winner, m.reason, m.a_before, m.a_after,
  m.played_at - lag(m.played_at) over (partition by m.a order by m.played_at) as since_last
from public.pvp_matches m join public.profiles p on p.id::text = m.a
where m.kind = 'ranked' and m.played_at > (select max(started_at) from public.leaderboard_seasons)  -- since the reset
order by m.played_at desc;

-- 3. New barcodes found, per player per hour. The rules allow 25 free, then about 3 an hour
--    (9 stored, one back every 20 minutes); the server refuses more.
select p.name as player, date_trunc('hour', f.found_at) as hour, count(*) as new_barcodes
from public.barcode_finders f join public.profiles p on p.id = f.user_id
group by 1, 2 order by 2 desc, 1;

-- 4. What each player's game says about itself against what the server saw. Scans on the phone
--    count rescans too, so they can be higher; far fewer finds than scans, or a phone that
--    says it has scanned a lot with nothing found here, is worth asking about.
select p.name as player, c.updated_at as saved_at,
  (c.stats ->> 'scans')::int as scans_on_phone,
  (select count(*) from public.barcode_finders f where f.user_id = p.id) as new_barcodes_on_server,
  (c.stats ->> 'species')::int as species,
  c.stats -> 'wins' as dungeon_wins
from public.cloud_saves c join public.profiles p on p.id = c.user_id
order by c.updated_at desc;
