-- The first tournament's fresh start (the user, 2026-12-02). Not a migration: the user runs it once,
-- by hand, in the Supabase SQL editor (https://supabase.com/dashboard/project/wcrgriijyyvqrijbaowq/sql/new),
-- just before the start. It can't be undone.
--
-- What it does:
--   1. Empties the global barcode registry, for everyone: every barcode is unscanned again
--      (who found what goes with it).
--   2. Gives everyone their free first scans again on the server (scan_allowance).
--   3. Puts everyone on the ranked ladder, players and rivals, back to 1000 with a clean record
--      ("when we start everyone is on the same rank"), and drops any ranked match still open. The old
--      matches' logs are kept (for teaching the AI); the ladder only lists those who've played since.
--   4. Deletes the cloud saves of the players named below, so no old game can come back down.
--   5. Starts a new leaderboard season.
--
-- Then each player, on the one phone they'll play on, signs in and taps Settings → Start new game.

begin;

delete from public.barcode_registry;          -- barcode_finders empties with it (on delete cascade)
delete from public.scan_allowance;
delete from public.pvp_tickets;
update public.pvp_ratings set rating = 1000, games = 0, wins = 0, losses = 0, draws = 0, updated_at = now();

-- The players starting again, by the name shown in the game. Add the fourth player here if they
-- already have an account.
delete from public.cloud_saves where user_id in (
  select id from public.profiles where name in ('Testing', 'Clarkey', 'Craig')
);

select public.start_season();

commit;
