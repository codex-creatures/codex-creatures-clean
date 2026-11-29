-- The Gold band and the placement (the user, 2026-11-29: "make everyone the same rank then have them
-- battle each other 10 times each to decide who falls into what rank"; docs/design/online.md §12).
-- Eight more rivals join the ladder (lib/pvp/rivals-gold.json), and every rival, the first seven too,
-- takes the rating its ten placement matches left it (lib/pvp/rivalSim.ts placeRivals; the files'
-- `rating`). Players' ratings and everyone's games played are left as they are.
-- To undo: delete the eight 'rival:<id>' rows below (and their matches), and set the seven back.

insert into public.pvp_ratings (id, rival, name, rating) values
  ('rival:ash',     'ash',     'Ash',      974),
  ('rival:bramble', 'bramble', 'Bramble', 1028),
  ('rival:crag',    'crag',    'Crag',    1105),
  ('rival:drift',   'drift',   'Drift',   1100),
  ('rival:flint',   'flint',   'Flint',   1051),
  ('rival:grim',    'grim',    'Grim',     926),
  ('rival:haze',    'haze',    'Haze',     895),
  ('rival:onyx',    'onyx',    'Onyx',    1063)
on conflict (id) do update set rating = excluded.rating, updated_at = now();

update public.pvp_ratings set rating = v.rating, updated_at = now()
from (values ('rival:blaze', 1011), ('rival:cinder', 1056), ('rival:dusk', 984), ('rival:ember', 943),
             ('rival:frost', 898), ('rival:gale', 1020), ('rival:hollow', 946)) as v (id, rating)
where public.pvp_ratings.id = v.id;
