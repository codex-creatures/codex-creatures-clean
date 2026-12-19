-- A new ranked season (the user, 2026-12-19: the New stats, V2, go live for everyone, and the rivals were rebuilt without
-- their boosts; "new season, all to 1000"): every player and rival back to 1000 on both ladders, games, wins, losses and
-- draws back to 0. Past matches (pvp_matches, pvp_rounds) are kept as history.
-- To undo: not undoable from here (the old ratings are in pvp_matches' a_after / b_after, the latest per contender).

update public.pvp_ratings set
  rating = 1000, games = 0, wins = 0, losses = 0, draws = 0,
  rating_3v3 = 1000, games_3v3 = 0, wins_3v3 = 0, losses_3v3 = 0, draws_3v3 = 0,
  updated_at = now();
