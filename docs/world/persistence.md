# Saves, world versions and migration

Authoritative for how walkable runs are saved, versioned, migrated, checked and mended, and for reviewing goldens. Part of the [world specification](../world-spec.md) (the walkable world's technical rules). Status tags are explained in [docs/README.md](../README.md#status-tags).

Moved here word for word from world-spec.md on 2026-11-09 (the original is in [archive/2026-11-09](../archive/2026-11-09/world-spec.md)); section numbers are kept, so references like "world-spec.md §5.4" still find their place.

## 7. Saves, versions and migration

- **The walkable run gets a version:** `WalkRun.v`. Missing = 0 (every run saved so far).
- **v1 adds** `placed: Instance[]` (everything passes 2–8 placed) and `states` (each instance's
  state: opened, lit, spent). Both optional, so older code still reads a v1 save. (As built,
  `states` was left out: see [World versions](#world-versions).)
  - **v1 is in subcells from the start** (§3's `Instance`), so phase 2b needs no second
    migration. Each thing today's game places is saved with its stable id, its definition, its
    anchor subcell (its panel's centre, `(3x, 3y)`: today everything stands there), its turn
    (0: nothing turns today), its wall for wall things, its starting state where generation
    gives one (a wall torch that starts lit), and `legacy: "panel"`. **No physical size is
    invented for it:** a wall torch takes no floor, a candle stays walk-over, a chest stays solid
    on its panel, exactly as today (§3). Its real footprint comes with the definitions in 2b.
  - **What 2a saves:** wall torches, candles, the things you use (chests, sacks, decks, pools,
    cages, the merchant and the librarian), and the card witch's start. Not the lab's decor
    and banners (✅ the user, 2026-11-07: experimental, shown only in `/lab/newrun` and worked
    out there as now; 2b brings them into placement and saving properly). Already saved today, and left as they are: campfires (`fires`), a beaten room's
    loot spot (`spots`).
  - **Foes' starting spots are saved from v2** (the foe fix, 2a′, §8). Before it they were
    worked out again each time the walk screen opened, from the rooms still to beat, which is
    what moved them when you beat a room.
  - **Run state stays where it is and keeps its meaning:** `lit` (torches and candles you lit),
    the rooms' own state (opened, beaten, looted, the witch's game), `spots`, `fires`, `known`,
    `trail`, `cuts`, `flare`. The room is built from the instances with that state laid over
    them. A torch is lit if it started lit or is in `lit`, as now; a candle near a campfire you
    made is hidden, as now.
- **Migration: save once; old code kept only as a small, isolated converter** (the user,
  2026-11-07: backward compatibility mustn't become long-term upkeep, but an old run must still
  load months later). `migrateWalkRun` runs on load and on import, chained by version, pure and
  tested.
  - **Saving starts in phase 2, before anything else in it changes** (step 2a, §8). The game
    saves what today's placers place (the list is under "v1 adds" above; foes' starts from v2,
    the foe fix) into the run when it starts or loads (v0 → v1 → v2). At that point those placers are
    still the live ones, so no second copy exists yet.
  - **Then phase 2 replaces the placers** (step 2b). From then on the new placers are the only
    generator in normal play. The old ones are deleted from the generation code.
  - **What's kept for old runs: one isolated converter,** `lib/world/compat/v0.ts`. It holds only
    what's needed to turn a v0 run into v1: the placements the live game actually showed (wall
    torches and which were lit, candles, foe starting spots, the witch, cage spots). The lab-only
    decor and banners aren't in it: a converted run gets those from the new placers, as nobody
    ever saw them in a real run.
    - It's a frozen copy, with frozen copies of the few helpers it needs, so later changes to
      floorplans, sight or light can't change what it gives.
    - It's called only by `migrateWalkRun`. Nothing in generation or gameplay imports it, and a
      test checks that.
    - It's pinned for as long as it exists by the phase-0 fixtures and goldens: each v0 fixture
      must convert to exactly what today's game shows.
  - **No time limit.** A run or exported save that's months old converts the same as one from
    yesterday. Exported save files go through the same migration when they're imported.
  - **Removing the converter** needs either:
    - evidence that no supported save still needs it. The cloud saves can be checked (no v0 runs
      left), but saves kept only in a browser or an exported file can't be seen, so in practice
      that means
    - or the user explicitly deciding to end v0 support, recorded in design.md with the date.
    Either way, a test then pins what a v0 run gets: placements from the new placers, from its
    saved layout and rooms. Its rooms, foes, loot and progress are saved data and don't change;
    only where torches, candles and foes stand may move, and lit wall torches may go out. It
    stays playable.
- **Migrations are idempotent** (the user, 2026-11-07). Loading a run any number of times gives the
  same run: a migration only fills in what's missing, never regenerates or duplicates what's
  there, and never touches run state (where you stand, what you've seen, lit, opened, beaten,
  looted, the trail, cut-offs, campfires, flares). Tests load each fixture repeatedly, and
  load → save → load, and require the second pass to change nothing.
- **Which dungeon a run is in is handled explicitly** (the user, 2026-11-07). A missing
  `run.dungeon` means the Labyrinth (the Cyclops's dungeon, 1) as it always has (`dungeonOf`),
  never the Encampment. Migrations read it through `dungeonOf` only, and a test pins a Cyclops
  run with no `dungeon` field through every migration.
- **What today's saves already carry is read as now:** `layout.block` (missing = 3),
  `layout.rooms[].inner` (pillar rock), `known`, `lit`, `spots`, `trail`, `cuts`, `fires`,
  `flare`. `lit` keeps its wall-torch ids.
- **Save file and cloud:** the run is a nested, optional part of the save, so
  `SAVE_FILE_VERSION` doesn't change and cloud saves need nothing. A test exports and re-imports
  a save with a v1 run.
- **Forward compatibility: an older client never overwrites newer world state** (the user,
  2026-11-07). Offline play, exported files, save slots, cloud saves and two computers mean a
  save written by newer code will meet older code. The policy:
  - **The run says its world version** (`walk.v`), and each client knows the newest it
    understands (`WALK_V`, in `lib/world/migrate.ts`). Bumped only with a migration to it.
  - **A client that meets a newer run leaves it alone:** `loadDungeon` hands it back exactly as
    stored, marked unsupported; the game won't play it or start another run over it, and says to
    update the game. Anything else in the save (your chest, the Den, the Labyrinth's meta) still
    loads, plays and saves as normal.
  - **Writing can't overwrite it either:** `saveDungeon` checks what's stored first. If the
    stored run is newer than this client understands, it keeps that run exactly and writes only
    the rest. This guard sits in the one function every save of the Labyrinth goes through, so
    no screen can get round it.
  - **Built in 2a, before it's needed** (the user asked for the policy now, implemented when
    needed): only clients that have the guard can obey it, so it has to be in the game well
    before the first v2 run exists. It does nothing until then.
  - **Clients from before 2a can't obey it.** What softens that: every place today's code
    changes a run copies it whole (`{ ...walk, … }`), so an old client keeps `v` and `placed`
    rather than dropping them; it just shows its own working-out of the placements. In 2a that's
    the same. After 2b it could differ, so before 2b is released both computers are updated
    (`Update.bat`), and 2a will have been live long enough that no other copy is still running it.
  - **Exported files** go through the same `loadDungeon` when imported, so an old client
    importing a newer file gets the same protection. `SAVE_FILE_VERSION` isn't used for this:
    the world version travels inside the run.
- **Two computers:** a v1 run opened on a computer with older code still plays. The older code
  ignores `placed` and works placements out from the seed, as today, so things may sit in
  slightly different spots. Update both computers before playing a run across them.
- **Fixtures:** saved runs captured from today's game before the work starts (phase 0: six made
  by today's code), kept in `tests/fixtures/walk/`; they must load and play in every phase.
  **Plus at least one real exported save** from an actual game (Settings → Export, from the
  user), added when the user supplies one, **cleaned first** (the user, 2026-11-07). Kept:
  only what's needed to test the save's behaviour, which is the file's version, the Labyrinth
  part (its meta and the run in progress), and the party creatures the run refers to. Dropped:
  account and cloud ids, names and emails, the barcode registry and scan history, battle
  history, everything else in the chest, Den and tavern, and any other run. A test checks that
  the fixture holds no such fields.

### Reviewing goldens: intended changes vs regressions

- A golden is only ever re-recorded (`UPDATE_GOLDEN=1`) for a change the user has approved.
  That's in **its own commit**, starting "Intended change:", which names the decision (who
  approved it and when) and lists which goldens changed and why.
- Any other golden difference is a **regression**: the code is fixed, never the golden.
- Behaviour corrections the user has approved so far (each lands as its own intended change):
  - **Foes keep their starting spots** (the user, 2026-11-07; ✅ built as 2a′): once a run is
    made, its contents stay put. Beating one room must not move anything in another. Foes still
    move about while you play. (Before, beating one room moved 25 of 27 other foes' starting
    spots the next time the view opened.)

## World versions

Distilled on 2026-11-09 from world-spec §8 (kept word for word in
[archive/2026-11-09/world-spec.md](../archive/2026-11-09/world-spec.md), §8). A walkable run's
version is `walk.v`; the newest this client understands is `WALK_V` (lib/world/version.ts, now
**23**), and new runs are placed at `PLACED_V` (lib/world/place.ts, 23). **v3 onward, each version
is a new generator for new runs only: nothing migrates to it, so a run's rooms never change.** Only
v0 → v1 → v2 are migrations.

| v | Came with | What it means |
|---|---|---|
| 0 | before saved placements | placements worked out from the seed each time; converted on open by `compat/v0.ts` to exactly what the game showed |
| 1 | phase 2a (2026-11-07) | `placed: Instance[]` saved, from the old placers, every instance `legacy: "panel"` with its anchor `(3x, 3y)`. Ids as the game already used: `<room>:<n>` / `<tunnel>:<n>` torches, `candle:<room>`, `<room>:witch`, `<room>:<def>` features, `<room>:stores`, `<room>#<i>` cages |
| 2 | 2a′, the foe fix (2026-11-07) | foes' generated starts saved (`<room>:foe:<i>`, with `facing` and `foe: { walks?, wait, end? }` or `{ waits: true }`), the unsprung ambush's included. v1 → v2 adds the foes today's game would show (rooms not yet beaten), written back at once |
| 3 | 2b-1, the new placers (2026-11-08) | placed by the passes ([placement.md](placement.md#as-built-placement-by-world-version)); no `legacy` mark; each instance carries `size` (its footprint when placed); `wall: "south"` allowed (refused below v3) |
| 4 | stage A, subcell occupancy (released 009886d, 2026-11-08) | things at their footprints, panels shared |
| 5 | stage B, candles by darkness (2026-11-08) | mounted wall candles and `floor-candle` (refused below v5) |
| 6 | the user's play-test (2026-11-09) | floor candles off stone and out of mounted light |
| 7 | guided layouts, 2-tile Cyclops blocks (2026-11-09) | candle dials retuned |
| 8 | the user (2026-11-09) | no wall candles: the budget places wall torches (a v8 run holding a wall candle is damaged) |
| 9 | decision 39 (the user, 2026-11-10) | people who wander (`walk.people`, `walk.tracking`; the Cyclops's witches, merchant and librarian are rooms `person~…` with no place in the layout); a library's broken bookcases (`<library>~b<i>`: `bookcase`) and its `lectern`; a `sack` beside half the campfires. The Encampment's runs are placed as at v8 |
| 10 | the user's play-test (2026-11-11) | a library's broken bookcases kept clear of its doorways (`BOOKCASE_DOOR_GAP`); nothing else differs |
| 11 | the user (2026-11-11) | a guarded storehouse's guard keeps the storehouse's own chest (`guardedSpot`): no second chest spot in the room's middle, which could stand on the first with no way kept to it. Made with the Cyclops's 60-room, 15-to-the-lair layouts (`WALK_LABYRINTH`; versions up to 10 were made at 30 rooms, `WALK_LABYRINTH_30`, which their tests roll) |
| 12 | the user (2026-11-11) | tables (`table:<room>`, refused below v12), now and then, most with a candle on (`holds: "candle"`; its candle `table:<room>:candle`) |
| 13 | the user (2026-11-13) | a deck of cards on a table now and then (`deck: true`, refused below v13; its cards on the room, `Room.deck`, rolled as the run's made; `Room.deckTaken` once turned over); no cards rooms in new walkable runs |
| 14 | the user (2026-11-14) | bookcases against a wall (`shelf:<room>`, some `codex: true`, refused below v14; `Room.shelfSearched` once searched), a floor candle beside some; a storehouse's dynamite and rugged backpack on its floor (`dynamite:<room>`, `backpack:<room>`, refused below v14; `Room.packOnFloor`) |
| 15 | the user (2026-11-15) | some tables turned end-on (`rot: 1`, refused below v15 and on anything but a table) |
| 16 | the user (2026-11-15) | an unguarded storehouse's crates and barrels (`crate:<room>:<n>`; `Room.crates`, `Room.searched`), groups of decor in tucked-away corners (`decor:<room>:<g>:<k>`), the boss's standing torches (`brazier:<room>:<pair>:<side>`, lit in turn; saved lit in `walk.lit`); all refused below v16 |
| 17 | the user (2026-11-17) | no nests in rooms' corners (`CORNER_THEMES_V17`: crates and pots in their place); a corner crate carries `search: true` (refused below v17 and on anything but `crates`), searched once (`Room.boxesSearched`), now and then holding one material bundle or consumable (`cornerCrateFind`) |
| 18 | the user (2026-11-20) | stockrooms: an ordinary room ("stockroom", `WALK_ROOM_MIX`) with a rickety chest (`crate:<room>:0`, all its stores but the materials) and 2–3 stacked crates (`stacked-crates`, refused below v18) and barrels sharing its materials (`withCrates`) |
| 19 | the user (2026-11-26) | foes given room by their look sizes (lib/creatures/sizes.ts; `LOOK_SIZES_V`, `LOOK_CLASS` in lib/world/creatures.ts): a size 1 tiny, 2 small, 3 and 4 medium, 5 large, the bosses still huge; up to v18 the 2026-11-08 classes (`SPECIES_SIZE`) |
| 20 | the user (2026-11-28) | a lever (`lever:<room>`, refused below v20; place.ts pass 6g, against its room's top wall) in a room 1–5 in, and the sealed room it opens 10–14 in on the dungeon's other side (`Room.lever`, `Room.pulled`, `Room.vault`, `Room.unsealed`; lib/dungeon/vault.ts): its doorways rock with rubble till the lever's pulled |
| 21 | the user (2026-12-02) | 4 witches wander (was 2), and the people who wander start as far apart as can be. Placed as 20 (people aren't placed things); a run's people are saved in it, so older runs keep theirs |
| 22 | the user (2026-11-29, 2026-12-02) | creature packs (lib/dungeon/packs.ts): a share of the dens (25% everywhere at first; by dungeon, 15% to 45%, from later the same day: not a placement rule, so no new version) and brutes' rooms with 2+ foes hold a pack (`Room.pack`, decided once the run is rolled, from its seed and the room's id like the golden chest rooms, and saved in the run); its foes start huddled, the rest within `PACK_START` of the first (place.ts `startsFor`), instead of `FOE_GAP` apart. A pack moves as one in any run that has one (not a placement rule) |
| 23 | Claude (2026-12-06; the user to confirm) | a fight room with no room for all its foes `DOOR_CLEAR` (4) tiles from its doors lets the rest start `DOOR_CLEAR_NEAR` (2) tiles from one instead (place.ts `startsFor`, after the usual fill; a "wide" 12×4 room with three foes and furniture in, found by the placer's sweep once the Mazziki and Tribal Marksman had moved the dice): new runs only. |
| 24 | the user (2026-12-06) | vending machines (lib/dungeon/vend.ts): `VEND_CHANCE` 10% of rooms and the entrance 30% hold one (`Room.vend`: its prices, potion and prize, rolled from `vend:<seed>:<room>`; an entrance with one gets a room record, `kind: "entrance"`), placed against the room's top wall as the lever is (`vendor:<room>`, refused below v24; place.ts pass 6h), left out where it can't fit; what its buys did is on the run (`DungeonRun.vend`) |
| 25 | the user (2026-12-06) | the barred pocket in place of the sealed room (lib/dungeon/pocket.ts): `Room.pocket` (its floor, wall, bars, gate and chest, in tiles) and `Room.pocketOpen`; its wall added to the layout's inner rock (`LayoutRoom.inner`); its floor and bars marked taken in place.ts pass 0 (`bars`, `gate`, `gate-open` aren't placed: walkWorld.ts thingsOf stands them from `Room.pocket`). Older runs keep their sealed room |
| 26 | the user (2026-12-08; held back from new runs for part of the day, `NEW_RUNS_V` 25, then released) | themed spots and open alcoves: a room's table (`TABLE_CHANCE` as before) comes as a dining spot, a guard post or a study nook (place.ts `THEMES`, pass 6b), with chairs (`chair:<room>:<n>`, any `rot`, some `tipped`; refused below v26), a study's bookcase as `shelf:<room>` (6c skips the room), a guard post's crate or barrel `decor:<room>:post:0`, and the deck at the old odds, one a room; and open alcoves (lib/dungeon/alcove.ts): `Room.alcove` (its floor, wall, side, fill and chest, in tiles) and `Room.alcoveOpened`, its wall added to the layout's inner rock, its crates (`decor:<room>:alcove:<k>`) or the room's vending machine placed in pass 0, then its floor marked taken; its chest stood from `Room.alcove`, its finds in the room's sack as `SackItem.find: "alcove"` |
| 27 | the user (2026-12-25) | dug alcoves (lib/dungeon/alcove.ts `addDugAlcoves`) in place of the open ones: the nook dug back into the rock behind a room's top wall, its floor in the layout (`LayoutRoom.dug`, added to the room's floors by `layoutFloorplan`), `DUG_W` × `DUG_D` (4 × 3), `DUG_ROCK` (3 behind, 2 beside) of solid rock kept off any other floor, tunnel or nook, off the doors, in `DUG_CHANCE` (30%) of the rooms one fits behind: about 8 a run (was about 1.4). `Room.alcove` as before (its `wall` empty), placed as 26 |
| 28 | the user (2026-12-30) | iron braziers (`iron-brazier`, scenery: solid, lights nothing, drawn from its recipe `dungeon-brazier`; refused below v28): one on a panel beside a guard post's table (`brazier-post:<room>`, place.ts pass 6b) and one in each encampment room, off its doorways, near its middle (`brazier-camp:<room>`, pass 6i); their own random numbers (`BRAZIER_PASS`), so the rest of a room is placed as 27's but for the room they take |
| 29 | the user (2026-12-31) | weapon racks (`weapon-rack`, scenery: solid, 3 × 1, drawn from its recipe `dungeon-weapon-rack`; refused below v29 except in a Trials stage's hand-made placements, `placedProblem`'s `byHand`): one on a panel beside a guard post's table after its brazier (`rack-post:<room>`, pass 6b) and one against each encampment room's top wall, off its doorways and wall torches (`rack-camp:<room>`, pass 6j, the room's last thing); their own random numbers (`RACK_PASS`), so nothing placed before them moves |

**Pinned, so old versions can't drift:** v3 (tests/placeV3.test.ts), v4–v28 (tests/placeV4Pinned.test.ts,
saved runs in tests/fixtures/pins/), each fixture's `tests/golden/walk/<fixture>.placed.json`, and the
phase-0/1 goldens. **Before changing placement rules, pin the current version; new rules mean a new
world version.**

**The Trials' stages** (2026-12-27, lib/trials/; [design/trials.md](../design/trials.md)) are made the same way as the
first quest's run below: every layout and placement written by hand, saved at world version 27 (`TRIALS_WORLD_V`) as
made, with `WalkRun.trial` (its ids and its own cobwebs, puddles and rats); tests/trials.test.ts loads each through the
same checks. A Trials run is kept in its own save field (`trialRun`), never the Labyrinth's.

**The first quest's run** (2026-11-20, lib/dungeon/tutorialRun.ts) isn't placed by these rules: its layout and
its placements (`TUTORIAL_PLACED`) are written by hand and saved at `PLACED_V` as made, with `WalkRun.tutorial`
so its cobwebs, puddle and rat are its own (`TUTORIAL_LIFE`) rather than rolled from the seed. It passes the
same load checks (tests/tutorialRun.test.ts). Klutz's Club on its floor is a find like the dynamite
(`club:start`, def `club`).

As built there is no `states` field (§7's "v1 adds … `states`" was dropped in 2a's design:
everything the player changes already has a home in the run; a `states` map comes with the first
thing that needs one, such as levers or traps).

### One way in

- The game reaches `migrateWalkRun` only through `openWalkSave(save, write)` (a saved run opened to
  be played: your save, a slot, a cloud save and an imported file all land in the same save first;
  a migrated run is written back straight away) and `placedRun` (a new run as it's made, and the
  lab pages' made-up runs). Placements are read only through `placementsOfWalk`.
- tests/migrate.test.ts fails if anything else imports `migrateWalkRun` or reads a run's `placed`
  outside `lib/world/`. A new feature calls `openWalkSave`.
- The forward-compatibility guard needs no world modules, so it sits in `loadDungeon` and
  `saveDungeon` (lib/dungeon), which the world modules import.

### What a load says (never "no placements")

- **migrated:** a v0 run (or v1), given its placements;
- **unchanged:** a run whose `placed` is sound (a non-empty list; unique string ids; known
  definitions for its version; a room; whole-number subcells; known wall, turn and legacy values;
  for v2+, every room still to beat has exactly its foes saved);
- **damaged:** `placed` missing or unsound, a v0 run carrying a `placed`, a definition too new for
  its version, or placements that can't be made. Kept exactly as stored, never played or written
  over, said in the console; the Labyrinth says the run can't be opened;
- **repaired:** only when the player taps **"Mend its rooms"** (`recoverWalkRun`,
  `recoverWalkSave`): made again by that run's own version's rules, so the same ids and spots
  (for a v1 or v2 run, its foes come out as first made if no room's been beaten since, otherwise as
  the game would show them now); what you've done in it is kept;
- **given up:** a damaged run can also be ended by the player (**"Give up this run"**, tapped
  twice; the user, 2026-11-12), as the crash screen's does: the party comes home as if it had
  retreated, so the dungeons can be played again. Never on its own;
- **unsupported:** a run from a newer world version: left exactly as stored (§7, forward
  compatibility). The Labyrinth offers **Reload** (the update that plays it), not giving it up.

## The test safety net

From phase 0 and later phases (archive §8), still how the walkable world is protected:

- **Saved-run fixtures** (`tests/fixtures/walk/`): six runs made once by the old code and kept as
  saved, never remade by the tests (Encampment: fresh, part-way, at the chief's camp, from before
  pillars; Cyclops: fresh, part-way). `MAKE_WALK_FIXTURES=1` writes only missing ones. Pins of
  later versions' runs are in `tests/fixtures/pins/`.
- **Goldens** (`tests/golden/walk/`, by tests/walkBaseline.test.ts): for each fixture, everything
  the walk works out from it (floorplan, forward rule, closed plan, rubble, what you've seen, light,
  torches, candles, campfires, foe starts, the witch, every thing to tap and its path, being
  spotted), ten seconds of foes moving, walking up to each thing, paths to every room; and each
  fixture's `*.placed.json`. (The 2D view's draw lists, `*.draw.json`, its depth edges, worn tiles
  and the lab's decor left them with it on 2026-11-24.)
  `UPDATE_GOLDEN=1` rewrites them, only for a change the user approved (see "Reviewing goldens").
- **Side-by-side checks**: the walk sim and the scene builder are each run beside the code they
  replaced, frame for frame, on every fixture.
- **Visual references** (`tests/visual-baseline/phase0/`, `phase1/`): screenshots to compare by eye
  (average difference per colour channel 0.0–0.2 is torch flicker), not pixel tests.
- **Invariants** over rolled runs (`slowIt`): reservations intact, required paths walkable, no two
  blocking things on a subcell, one thing per wall slot, every foe, NPC and loot spot reachable,
  pockets over 6 panels flagged.
