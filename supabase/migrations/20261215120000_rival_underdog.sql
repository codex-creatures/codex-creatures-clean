-- Underdog joins the ladder (the user, 2026-12-15; lib/pvp/rivals-underdog.json): a sixteenth rival with
-- Rare-and-below creatures in Legendary gear, played by the Master AI. It starts at 1000 on both ladders.
-- To undo: delete the 'rival:underdog' row (and its matches).

insert into public.pvp_ratings (id, rival, name, rating) values ('rival:underdog', 'underdog', 'Underdog', 1000)
on conflict (id) do nothing;
