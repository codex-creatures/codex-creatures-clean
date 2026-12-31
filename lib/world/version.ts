// lib/world/version.ts
// The world version a walkable run is saved by (WalkRun.v; docs/world-spec.md
// §7). Bumped only together with a migration to it (lib/world/migrate.ts).
// Kept apart, with no imports, so the save code (lib/dungeon/run.ts) can ask
// "is this run newer than me?" without pulling in the world's modules.
//
// 0 (or missing): placements worked out from the seed each time (before phase 2a).
// 1: what's generated in the run saved in it (`placed`), placed by today's rules.
// 2: …with each fight room's foes' starts too (phase 2a′, the foe fix).
// 3: placed by phase 2b's rules (lib/world/place.ts): new runs only. Nothing
//    migrates to it: runs saved at 1 or 2 keep what the old rules placed.
// 4: placed at things' own sizes, inside their panels (phase 2b-2 stage A): new
//    runs only; a v3 run keeps what it was made with.
// 5: candles by the room's dark (stage B): mounted on walls and pillars, and
//    floor candles as placed objects: new runs only; a v4 run keeps its own.
// 6: floor candles kept out of mounted candles' light and off the panels by
//    walls and pillars (the user's play-test, 2026-11-09): new runs only.
// 7: the candle density retuned for the smaller rooms guided layouts and the
//    Cyclops's 2-tile blocks make (2026-11-09): new runs only.
// 8: no wall candles: the same budget places wall torches on rooms' walls and
//    pillars instead (the user, 2026-11-09): new runs only.
// 9: people who wander (decision 39, the user, 2026-11-10): the Cyclops's
//    witches, merchant and librarian walk about (WalkRun.people), a library's
//    broken bookcases and lectern, a stash by half the campfires: new runs only.
// 10: a library's broken bookcases kept clear of its doorways (the user's
//    play-test, 2026-11-11: one stood in front of a tunnel): new runs only.
// 11: a guarded storehouse's guard keeps the storehouse's own chest, with no second chest in
//    the room's middle that could stand on it (the user, 2026-11-11): new runs only.
// 12: tables now and then, some with a candle on (the user, 2026-11-11): new runs only.
// 13: a deck of cards now and then on a table (TABLE_DECK), instead of a "?" room of its own
//    (the user, 2026-11-13): new runs only.
// 14: bookcases against rooms' top walls now and then, some with a candle beside them and a few
//    with a codex in (`shelf:<room>`); a storehouse's dynamite and rugged backpack lying on its
//    floor to pick up (`dynamite:<room>`, `backpack:<room>`) (the user, 2026-11-14): new runs only.
// 15: some tables turned end-on, running north to south (`rot: 1`; the user, 2026-11-15): new runs only.
// 16: an unguarded storehouse's stores in crates and barrels to search (`crate:<room>:<n>`; Room.crates,
//    Room.searched), groups of decor in rooms' tucked-away corners (`decor:<room>:<g>:<k>`), and pairs of
//    standing torches lining the way to the boss (`brazier:<room>:<pair>:<side>`) (the user, 2026-11-15): new runs only.
// 17: no nests in rooms' corners (the user, 2026-11-17: they don't fit), and the crates in rooms' corners can be
//    searched, sometimes holding one material or consumable (`search: true`; Room.boxesSearched): new runs only.
// 18: stockrooms (the user, 2026-11-20: a room with odds of being a small storehouse): a rickety chest
//    (`crate:<room>:0`, holding its potion and any find) and stacked crates and barrels holding its materials
//    (`stacked-crates`), searched one by one as a storehouse's: new runs only.
// 19: foes given room by their look sizes (lib/creatures/sizes.ts: a size 1 tiny, 2 small, 3 and 4 medium, 5
//    large; bosses still huge) instead of the 2026-11-08 classes (the user, 2026-11-26): new runs only.
// 20: a lever on a wall in one of the first rooms (1–5 in) and the sealed room it opens, 10–14 in on the
//    dungeon's other side, its doorways blocked till the lever's pulled (lib/dungeon/vault.ts; Room.lever,
//    Room.vault; the user, 2026-11-28). The lever is placed (`lever:<room>`, place.ts pass 6g): new runs only.
// 21: 4 card witches wander instead of 2, and the people who wander start as far apart as can be
//    (lib/dungeon/people.ts; the user, 2026-12-02): new runs only (a run's people are saved in it; where they wander to next is worked out as they go, in any run).
// 22: creature packs (lib/dungeon/packs.ts; the user, 2026-11-29 and 2026-12-02): a quarter of the dens and
//    brutes' rooms with 2+ foes hold a pack (Room.pack), its foes placed huddled (within PACK_START of the
//    first; place.ts startsFor) instead of FOE_GAP apart: new runs only (a pack moves as one in any run that has one).
// 23: a fight room too tight for all its foes DOOR_CLEAR tiles from its doors (a "wide" 12×4 room with three and
//    some furniture: the placer's sweep, 2026-12-06, once two more species had moved the dice) lets the rest start
//    nearer its doors (DOOR_CLEAR_NEAR; place.ts startsFor): new runs only.
// 24: vending machines (lib/dungeon/vend.ts; the user, 2026-12-06): VEND_CHANCE of rooms (the entrance VEND_START)
//    hold one (Room.vend), placed against the room's top wall (`vendor:<room>`, place.ts pass 6h): new runs only.
// 25: the barred pocket (lib/dungeon/pocket.ts; the user, 2026-12-06) in place of the far sealed room: a room 10–14 in
//    holds a 4 × 4 pocket against its north wall behind iron bars and a gate the lever opens (Room.pocket; its wall in the
//    layout's inner rock; its floor kept clear by place.ts pass 0): new runs only (older runs keep their sealed room).
// 26: themed spots and open alcoves (the user, 2026-12-08): a room's table comes as a dining spot, a study nook or a
//    guard post, with chairs pulled up (`chair:<room>:<n>`, any quarter turn, some knocked over: place.ts pass
//    6b, THEMES); and ALCOVE_CHANCE of rooms hold an open 4 × 4 alcove (lib/dungeon/alcove.ts; Room.alcove; its wall in
//    the layout's inner rock) with crates, the room's vending machine or a small chest: new runs only.
// 27: dug alcoves (lib/dungeon/alcove.ts addDugAlcoves; the user, 2026-12-25): the alcoves dug back into the rock behind
//    a room's top wall (LayoutRoom.dug, its floor in the layout) instead of taken out of its floor, so small rooms hold one
//    too: about 8 a run (was about 1.4). Placed as 26 (Room.alcove as before): new runs only.
// 28: iron braziers (the user, 2026-12-30): one beside a guard post's table (place.ts pass 6b, `brazier-post:<room>`) and
//    one in each encampment room (pass 6i, `brazier-camp:<room>`), scenery: new runs only.
// 29: weapon racks (the user, 2026-12-31): one beside a guard post's table (pass 6b, `rack-post:<room>`) and one against
//    each encampment room's top wall (pass 6j, `rack-camp:<room>`), scenery: new runs only.
export const WALK_V = 29;
// The world version new runs are made at (≤ WALK_V). Below WALK_V while a version is held back: 26 was, for part of
// 2026-12-08, till the user signed it off ("go with A, release v26"); runs made meanwhile at 25 keep their rules.
export const NEW_RUNS_V = 29;

type Versioned = { walk?: { v?: unknown } } | null | undefined;

// A run this copy of the game can't read safely: a newer world version, or a
// version that isn't one (it's left exactly as it is, never "fixed").
export function unsupportedRun(run: Versioned): boolean {
  const v = run?.walk?.v;
  if (v === undefined) return false;
  return typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > WALK_V;
}
