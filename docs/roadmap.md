# Roadmap: not built yet

Everything decided but not built, still open, shelved or dropped, in one place, so it's never
mistaken for what's in the game. **Nothing here is built** unless marked. Each line links to the
file that holds the detail; that file is authoritative. When something here gets built, take it
out and update its file. (Gathered on 2026-11-09 from design.md and world-spec.md.)

📌 decided, not built · ❓ open: the user hasn't decided (ask, don't pick) · ⏸ shelved: don't build
unasked · ✗ dropped: don't propose again unless the user brings it back.

## Current focus: gameplay (the user, 2026-11-10)

**First, before the gameplay work: the 3D migration of the walkable dungeons** (the user,
2026-11-10, decision 38; ✅ built 2026-11-10, waiting for the user's play-test: world/rendering.md §4.8 "In the game"). Both walkable dungeons in the game, "🔥 New: the Encampment" and
"🔥 New: the Cyclops", are drawn by the 3D view instead of the 2D one: a full migration, no switch.
The 3D view (components/WalkView3D.tsx, Stone mode with decision 37's picks: 48 a unit, square on
screen, kit F stand-in textures, art pixels at 15 across, smooth light, the fade; today's flat
sprites) is wired to the real run as WalkView is: fights and the boss, loot sacks, cages, pools,
campfires, the scroll and torch, rubble, alarms, saving mid-run. The game rules and saves are
unchanged (the sim, layouts, placements and world versions are shared). The classic scroll-map
dungeons are untouched. Then the user play-tests on their phone (Vercel), and the gameplay work
starts. ✅ Played: the 2D view (components/WalkView.tsx), its scene builder and painter, its labs and screenshot baselines were removed on 2026-11-24 (the user: "3D is in, it's now the actual game").
Since 2026-11-11 the treasure chest, stashes, loot sacks and bookcases are drawn in 3D (the lab's
drafts; world/rendering.md §4.8 "In the game"), the first things in the dungeon that aren't flat.

**Built: people who wander, and the locators** (✅ the user, 2026-11-10, decision 39; built
2026-11-10, world version 9, the Cyclops first): 2 witches, a merchant and a librarian walking the
dungeon instead of having rooms, more dens and campfires in their place (half with a stash), empty
small rooms, the library's broken bookcases and lectern, stacking illnesses, and three rare
locators (merchant map, crystal ball, librarian locator). [design/walkable-play.md](design/walkable-play.md) §8.
Then the user play-tests it on Vercel.

Then the work is **the gameplay loop and player engagement**: playtesters should meet more
interesting situations, real decisions, progression and surprises, not feel they've seen it all.
- **Areas:** combat variety, creature progression, dungeon encounters, rewards, quests, Den
  progression.
- **How:** improve the loop, not features for their own sake. Reuse existing systems; little or no
  new art; no architectural refactoring unless an agreed gameplay feature needs it. Keep the live
  game stable and playable.
- **Paused, not abandoned:** further 3D look and art-style work (below, "The walkable world"):
  no PixelLab material samples or art standard until the user says (their credits reset about
  2026-11-16). Decisions 35–37 stay; the migration above uses them as they are.
- **Candidates from the 2026-11-10 review** (none approved yet; the user picks, one at a time):
  1. Encounter variety inside runs: rooms holding more than one thing (📌 below) and small room
     twists, from the existing rooms, foes and loot.
  2. ❓ Elite foes: a den or brute foe now and then with one modifier (e.g. venomous, armoured,
     swift, vampiric) built from existing effects, shown as a word or badge, with better loot.
     New proposal.
  3. ✅ Built 2026-11-13: the planned combat effects came with the 29 codex moves (decision 41:
     life-steal, weakens, forced swaps, cripple, bleed, clouds), and foes carry codexes (decision 43).
  4. Goals after the tavern questline: bounties for the Hydra and the Abyss on the quest board
     (the Cyclops bounty's machinery), and Den upgrades as material and gold sinks (the fireplace,
     📌 below; its art waits for PixelLab).
  5. ✅ **The Brood Mother** (built 2026-12-09: [labyrinth.md](design/labyrinth.md), Bosses): the Abyss's new boss, a
     spider that hatches her brood, poisons and heals from her babies' bites; the Abyss walkable, patrols only, dearer to
     enter, more golden chests. 📌 Next, the user's: race effectiveness by a move's energy (power moves swing harder).
  6. ✅ (built 2026-12-09) Wounds that come home from the Abyss (the user, 2026-11-24): its team heals in the pool,
     so potions and rotating creatures matter between runs; every other dungeon keeps coming home
     at full health (decision 15).

## The game

### 📌 Decided, not built

- 🚧 **The Trials** (the user, 2026-12-26, decision 92): fixed dungeons beside the Labyrinth, chapter by chapter.
  Chapter I (three dungeons, five stages) is built for the Testing account only (2026-12-27). Still to come: the
  user's play-test and tuning, opening it to everyone, later chapters (dungeons 4 and 5 single, 6 a three-stage Toxic
  expedition), and any art it wants (the wanted-art list in the commit). [design/trials.md](design/trials.md)
- ✅ **PvP against simulated rivals, with a rating** (the user, 2026-11-24, decision 58; built 2026-11-24: seven
  rivals played through the game by the AI, two ranked queues at the portal, one Elo ladder of players and rivals
  on Supabase, the rivals' daily round and a rival-against-rival side match after every ranked match; it took "VS AI" out of the Pit). Still to come: rewards (the user: skip for
  now), seasons, rivals scaled up for the Legendary queue, real players in the queue.
  [design/online.md](design/online.md) §12
- 🚧 **Den progression: things in the Den grow in stages, each its own 3D look** (the user, 2026-11-20; a sim
  of the costs, scans, runs and Klutz's trips, in the commit that added this). Mostly built (below). Dungeon gates are
  "that dungeon or harder". (Players reach the Hydra in about 4–5 hours; the Minotaur, between it and the Abyss, is built: 2026-11-21.)
  - **Bookcase** (codexes it holds; cost to reach the stage; its schematic):

    | Stage | Holds | Cost | Schematic (where from; a trader's price) |
    |---|---|---|---|
    | 1 Shelf | 5 | start | — |
    | 2 Crooked | 15 | 7 planks, 4 nails | none |
    | 3 Sturdy | 30 | 25 planks, 15 nails, 5 metal bars | Epic: Encampment+ chests, scans; 2,000g. The old-wall campaign reward (the Crooked Bookcase Schematic) becomes this one |
    | 4 Carved | 50 | 25 planks, 15 nails, 10 bars, 2 Stone, 1 Essence crystal, 1,000g | Legendary: Cyclops+ chests (mini boss, boss), scans; 5,000g |

    **The bookcase stops at 50** (the user, 2026-11-20: there aren't that many codexes yet): the Gilded (75) and
    Enchanted (100) stages are cut. Wandering traders sell the next schematic after the first upgrade. Old saves land on the stage at or above
    their size (10 → Crooked; 20, 25, 30 → Sturdy): nobody loses space.
  - ⏸ **Divinity Crystal** (a Legendary material, every Legendary material drop): only the cut bookcase stages used
    it, so it waits till something needs it.
  - ✅ **Built 2026-11-20** (the user: "build all"; the numbers Claude's but the cage's, 🧪): the bookcase in stages to
    50 (the table above, stages 1–4: the scans' share of its schematics left out, below); the cage to 5 (the
    Reinforced Cage, 25 metal bars and 2 essence crystals: the Epic ones, the user confirmed; Hydra+
    chests or 3,000 gold); the Training Pit to 3 slots; the Inventory's weapon and armour boxes in four schematic
    stages to 100 (60, 75, 85, 100, dearer each time, the last with essence crystals; past 100 to be bought, not
    built); every schematic only the next one you need, from chests and merchants (lib/items/plans.ts); essence
    crystals in the campaign's rewards from the Hydra's chapter on; stockrooms in the walkable Labyrinth (world
    version 18). [design/items.md](design/items.md) (the Den's ladders), [design/den.md](design/den.md) §9,
    [design/walkable-play.md](design/walkable-play.md). The 3D models of each stage are samples in the prop lab, for
    approval before the Den uses them.
  - ⚠️ **Not built:** the bookcase's schematics from scans (it changes the global registry's rules: ask first).
  - ✗ **The Soul Altar's upgrade** (the user, 2026-11-20: not for now). More Code Cache room is to be bought for real
    money (not designed).
  - ⏸ **Klutz's Cabin:** more crate room past the gold upgrades (80): skipped for now (the user, 2026-11-20). Claude's proposal was Lodge 100 (30
    planks, 20 nails, 10 bars) → Hall 120 (20 bars, 8 stone, 2 essence crystals). His crate holds what he brings home
    till you keep or sell it; full, he won't set off.
  - **More materials** (the user, 2026-11-20): more loot containers (built: stockrooms) and materials in the campaign
    (built: essence crystals). Not salvage, and Klutz's finds stay as they are. ❓ Tools taken into the Labyrinth that
    open more finds (a crowbar for nailed-shut crates, a hammer to break tables and bookcases for materials): the
    user's idea, not decided.

    The sim (2026-11-20, before stockrooms and the campaign's essence; the game's own code; 150 walked runs a dungeon,
    every crate and chest opened; 50,000 scans):

    | Per run, full clear | Planks | Nails | Metal bars | Stone | Essence |
    |---|---|---|---|---|---|
    | Encampment | 1.7 | 1.9 | 0.2 | 0.05 | 0.01 |
    | Cyclops (0.35 storehouses, 5.8 chests, 6.3 corner crates) | 8.6 | 7.3 | 1.7 | 0.36 | 0.08 |
    | Hydra (0.69 storehouses, 5.6 chests, 5.8 corner crates) | 10.5 | 9.2 | 2.0 | 0.39 | 0.12 |
    | 100 scans | 10 | 8.3 | 2.9 | 0.8 | 0.24 |

    Chests give about half of it, storehouses a quarter (they're rare: a third of large rooms), corner crates
    planks and nails only. Everything above plus the bookcase to 50 and the cage needs about 190 planks, 135
    nails, 195 bars, 68 Stone and 22 essence (with the Soul Altar's upgrade, since dropped; the tavern's upgrades about 360 / 135 / 255 / 78 / 6 more). An active
    player (4 Hydra runs, Klutz 3 times and 10 scans a day) gets about 10 bars, 2 Stone and 0.5 essence a day:
    Stone and essence set the pace (about 35 and 45 days for these, without the tavern).
  - ✅ **The Soul Altar** (built 2026-11-20; its broken look a sample to approve) starts broken: no summoning from cards and no ascension (Code Caches open at the scanner)
    until the gem the Encampment's chief (the Baby Cyclops) drops the first time he's beaten. Saves that have
    beaten him have a working altar.
  - ✅ **Klutz's Den** (built 2026-11-20; its broken look a sample to approve) starts as a broken-down shack, his crate 10; repaired for 20 planks and 10 nails, it's
    today's cabin with a crate of 30, then the gold upgrades (+10 each, to 80) as now. Saves with the cabin keep it.

- 🧪 **The new Den** (decision 50, the user, 2026-11-18): the only Den since 2026-11-24 (the old one
  removed); its art (Den walls, the shack, the storehouse, the tavern, the altar, the pits, the board,
  the portal) is stand-ins or samples till approved, and the Cyclops Head isn't drawn in it yet.
  [design/den.md](design/den.md#the-den-the-new-den-the-only-one-since-2026-11-24)
- 🧪 **Props from recipes** (the user, 2026-11-19): `/lab/propbuilder` is built, to build the Den's and the
  dungeon's 3D props from PixelLab drawings as small JSON recipes; the altar's is the first. Next: the user builds
  and approves props in it; then each goes into the game in place of its hand-coded drawing, one at a time.
  [world/art-pipeline.md](world/art-pipeline.md) §6.6
- ✅ **The Soul Altar: summoning and ascension; scanning on its own screen** (decision 49, built
  2026-11-18). [design/creatures.md](design/creatures.md) §4
- ✅ **The Bestiary as a proper page** (the user, 2026-11-18; built 2026-12-25, app/guide/page.tsx `Creatures`,
  `BestiaryEntry`): a grid of every creature (the unseen ones shadows), each seen one opening its page in a window (‹ › to
  the next): art, races, style, and sliders for rarity (its own up to Legendary, as ascension would make it) and level
  (any, 1 to 50: the spec's 10, 20, 30 was written when 30 was the top) moving its HP and %s (the species' figures, no
  roll: `hpAt` / `proficiencyAt` with steps), its moves, codex moves and soul stones.
- ✅ **Enchantments** (decision 46, built 2026-11-16). [design/items.md](design/items.md) §3
- ✅ **The Enchantress, visitors on the clock and tavern upgrades** (decision 47, built
  2026-11-16). [design/den.md](design/den.md) §9
- ✅ **The campaign** (the user, 2026-11-16; built 2026-11-16, lib/campaign.ts): five chapters of
  quests on the quest board's Campaign tab, leading to each boss; progress counts all along, rewards
  are claimed in order. The Crooked Bookcase Schematic is its reward for the rubble; the Cyclops
  bounty is gone (its "Beat the Cyclops" step replaces it). [design/den.md](design/den.md) §9
- **Onboarding scan gate** (later): the game stays locked until you scan a real barcode, then
  Klutz drags you out of the labyrinth. Deliberately unconventional: don't "fix" it. Edge cases
  unsolved (manual entry, no camera, app-store review). [design/scanning.md](design/scanning.md) §2
- **More soul stones** (the second five built 2026-12-01: creatures.md), and **cosmetic variants** (1 in 500 real-creature drops, first scanner
  only, for trading). [design/creatures.md](design/creatures.md) §4
- ✅ **More combat effects** (built 2026-11-13, decisions 41 and 43; the user adds three more Uncommon codexes, Beast, Divine and Geo): vampirism, curse/blind, fear (blocks swapping); more moves from
  encounters, drops or daily quests. More **ground effects** that interact (the user's direction,
  theorycraft only). [design/combat.md](design/combat.md) §6
- **More schematics and furniture**, e.g. a Den fireplace for faster healing.
  [design/items.md](design/items.md) §3
- **The tavern's interior** (needs design), the mounted head's art; wandering merchants and weapon
  dealers as gold sinks (the user will design gold sinks). [design/den.md](design/den.md) §9
- **Sign in with Apple** alongside Google, for the iPhone App Store. **Email-link sign-in** is built
  but hidden until the game has a domain and Resend. Challenging players who aren't friends.
  Server-side checks against cheating, later. [design/online.md](design/online.md) §12
- **Rooms holding more than one thing** (a mini boss and a pool, or nothing; kinds of room in 1–3
  styles). Touches the room mix, a decided balance: present as options.
  [design/walkable-play.md](design/walkable-play.md) "Later"
- **The first PvP playtest** (goal: about 2026-11-21, the user and a friend).

### ❓ Open

- What Klutz gets in place of his old counter bonus; longer Klutz walks (overnight trips).
  [design/klutz.md](design/klutz.md)
- Agility doing more (e.g. a dodge chance); race-move rules beyond the kits (`MOVE_RACES` drafts).
  [design/combat.md](design/combat.md)
- Shared barcode lists once the registry is global (seasons, limited stock, legendary species per
  player). [design/scanning.md](design/scanning.md) §2
- Secondary classes (largely answered by archetypes); a Celestial race; a creature trader / slave
  trader. [design/creatures.md](design/creatures.md)
- A 10-item battle bag; bags for Klutz. [design/items.md](design/items.md)
- Cards showing level-15 %s; Pit fights giving no XP. [design/creatures.md](design/creatures.md) §5
- What the healing pool becomes once the Abyss's wounds come home (the user's planned upgrades
  and elixirs).
  [design/labyrinth.md](design/labyrinth.md) §7

### ⏸ Shelved

- Fights staged in their own room (the user, 2026-12-02; a long-term idea): the battle played on a picture of the
  walked room it's in, from a low camera near the fight, instead of the one drawn chamber. A lab (/lab/battleroom,
  commits 95cfefb and e13c954, then taken out) showed the dungeon's things are flat pictures stood up for the
  overhead camera, so from low down their sizes and the floor's texture come out wrong; it would need real 3D
  assets with real heights, as the furniture has. Its pixel dissolve into the fight was kept (walkable-play.md §7).
  PvP would get an arena look of its own.
- **Two new races, Saurian and Elemental** (the user, 2026-12-26; shelved the same day to think of more creatures):
  future intent, nothing built. **Saurian** is lizards, serpents, wyrms, kobolds and a dragon or two (Draconic was
  tried first and dropped: "everything is just a version of a dragon"). **Elemental** is creatures whose body *is* the
  element (fire, smoke, ash, wind, water, lightning, frost), with no flesh underneath; **Geo** narrows to solid matter
  (stone, crystal, metal, sand, clay, mud). Moves decided: Cinder Husk to Elemental, Void Serpent to Divine / Saurian,
  Tunnel Wyrm to Geo / Saurian; Crystalback stays Geo / Beast; Flame Imp fails the Elemental test. Assumed but
  unconfirmed: Dust Sprite, Flicker Wisp and Thunderhead to Elemental. The user wants at least one of every rarity
  (Common to Legendary) in each new race. Picked so far: Wyrmgrub, Carrion Wyvern, Skullcrown Drake (Saurian), Sootling,
  Spark Eel (Elemental), Obsidian Stalker (Geo), Thunderwretch (Undead / Humanoid). Open: the empty rarity slots, the
  race chart for 9 races, Underkin left with no Epic if Tunnel Wyrm moves, Flame Imp's race. Drafts, art, specs and
  the picker page: art/new-races-2026-12/ (README.md, specs.md).
- The re-entry cooldown (the gold fee is the bar). [design/labyrinth.md](design/labyrinth.md)
- The intro (Klutz drags you in, you tip him gold), until the art direction settles.
  [design/klutz.md](design/klutz.md)

### ✗ Dropped

The barcode merchant; the merchant's gear wares and armour priced like weapons; the Cyclops's
Meditate heal; the Klutz kidnap plan (replaced by the Encampment); the Codex of Stances; the drunk
encampment; lighting floor candles by tapping ("B6"); wall candles in new runs (replaced by wall
torches in v8, with their sprites and south-face fade); voxel-style rendering for the Labyrinth;
the rejected art (the mushroom/ruin room
theme, Mr. Shadows redraws, parchment / MTG / wood-and-brass cards); hand-drawn sprites in code.

## The walkable world

### ⏸ Paused, not abandoned: the 3D prototype (the user, 2026-11-10)

**Paused on 2026-11-10 while gameplay comes first** (the current focus, above). Everything below
stays as it is, to pick up again when the user says: the prototype, its geometry, materials and
lighting decisions (35–37), and the next step. Lab only throughout; the game draws with the 2D view.


`/lab/three` (components/WalkView3D.tsx, lib/render3d/dungeon3d.ts): the walkable run drawn with
Three.js and React Three Fiber from the same layout, placements and sim as the 2D walk view, beside
it for comparison. Lab only: the game still draws with the 2D view, and no move to 3D is approved.
The user's visual direction (camera about 60° down facing north, north faces only, thin-to-wider
side walls, solid rock, light that never passes through rock), what's still to validate, the
prototype's limits and **the next experiment** (camera and geometry only, in grey) are in
[world/rendering.md](world/rendering.md#48-the-3d-direction-the-user-2026-11-10). Not decided: the
side- and south-wall techniques, lighting's technique, sprite sizes or a 3D art standard. The grey
geometry experiment is done (`/lab/three?view=3d&geo=grey`): the geometry and camera rules are
settled (decision 36: orthographic at 60°, lean 0.03, 2.25 u walls, a low south rim, unfound places
black). The materials-and-lighting experiment is built (`/lab/three?view=3d&geo=stone`): stand-in
textures laid flat, light from the game's own light reach, and switches comparing 32 and 48 art
pixels a unit, texels square on screen or on the surface, art or whole-number pixel scaling,
smooth, stepped or dithered light, and a fade or a hard edge into the unexplored. The user picked
48 a unit, square on screen, kit F's style, art pixels at 15 across, smooth light and the fade
(decision 37), and Stone starts on them. **On resuming:** PixelLab sample textures drawn to those
picks, then a short art standard (world/rendering.md §4.8, "Built: the Stone experiment").

### Paused (the user, 2026-11-10)

Paused earlier the same day, and still paused with the 3D work. While a 3D renderer (Three.js with React Three Fiber) is assessed for the walkable dungeons:
Stage 3 of splitting app/dungeon/page.tsx (one step done: hooks/useDungeonSave.ts; next the sack
and loot handlers, each with a played-through scenario first), the four-way 2D lighting and
pixel-scaling experiment, and settling D, sprite sizes and the art pipeline. The 2D findings are
kept in [world/rendering.md](world/rendering.md#47-what-todays-drawing-gets-wrong-found-2026-11-10-true-whichever-renderer-comes-next).

### Still to do

⏸ The art items here (phases 3 and 4, the art standards, art in the walkable rooms) wait with the
3D work while gameplay comes first (the user, 2026-11-10).

- **Phase 3, the art standard and its tools:** the dungeon art spec, palette, template generator,
  checks and test-room render; D for new art decided from two in-game comparisons
  ([world/rendering.md](world/rendering.md) §4.6). Built so far: the palette
  (`art/palettes/dungeon.json`) and `scripts/art-check.mjs`. *Done when:* a test pins template
  sizes to the projection; the checks run over today's assets and give a report (the old kit is
  expected to be flagged); the user approves the spec and a test-room render made with grey
  templates. [world/art-pipeline.md](world/art-pipeline.md)
- **Phase 4, the first assets to the standard:** one kit and the pillar, then the props, each
  through templates, checks, the test room, the game and the user's approval. *Done when:* the
  user approves each in the game; only then into the active registry.
- **Stage C, decor and banners in real runs** (a new world version): placed by passes 8 and 5 and
  saved as instances; solid decor against walls, never across a required path or a clearance;
  walk-over decor anywhere free; banners take a wall panel's three slots, after torches and
  candles; the lab's numbers to start (`DECOR_PER`, `DECOR_MOST`, `BANNER_CHANCE`). *Done when:*
  the invariants hold with decor in, pockets flagged, required paths kept, blocked panels per room
  within agreed ranges, and the lab and the game show the same thing for a seed.
- **Stage B's leftovers, now for the extra wall torches** (v8): drawing each from its mount point,
  sorted with its face, pinned in draw-list tests; and the density comparison (sparse, ambient,
  rich) for the user to set `DARK_PER_V7`. The wall-candle sprites and south fade are superseded.
  [world/placement.md](world/placement.md#candles-and-extra-torches-world-versions-58)
- **Undefined art standards** to settle as they come up (square wall pixels, D, when older assets
  move to 48, outline and detail, PixelLab settings per kind):
  [world/art-pipeline.md](world/art-pipeline.md#still-undefined)
- **Candles placed by where a room is darkest** was proposed as its own approved change (stage A
  notes); the v5 budget does this for mounted lights. Floor candles are decorative.
- ✅ **Wandering NPCs and the lights they carry**: built as decision 39 (2026-11-10, world version 9;
  [design/walkable-play.md](design/walkable-play.md) §8, which wins over §5.7 where they differ).
- **Art in the walkable rooms** (the user's list, [design/walkable-play.md](design/walkable-play.md)):
  small floor decorations to break up the repeat (decorations, not scattered tile variants); 5–6
  variants of the wall panel (moss, vines, cracks); pillar art that reads as a pillar; rubble art;
  the animated flame sprite; scenery; creatures and items at the user's quality target (detailed
  pixel art about 128–200 px a portrait) when PixelLab spend allows. The checker's contrast limit
  needs an allowance for light materials (wax).
- **The old Encampment's retirement** once New has been played (the user's call); porting
  `/lab/walk` onto WalkView.
- **Gen 4: extras inside other rooms** (witches and pools within rooms): later, after the walkable
  run matches the live balance. [design/walkable-play.md](design/walkable-play.md) §4

### §9 Now, later, never (world-spec §9, word for word)

> Notes added 2026-11-09: "Candles by any wall" was built in v5 and replaced in v8 (wall torches);
> "A placement debugging view" is built (`/lab/placement`).

**Now (phases 0–4):** everything above.

**Designed for, built later:**
- **Height levels:** z is in the data and the projection. Steps, ledges and raised floors come
  later.
- **Stamps:** the format is in §5.5; the first is built when a room needs one. (A stamp's grid is
  in panels; a stamp may give a thing an exact subcell spot.)
- **Walking on subcells:** designed for in §5.4, changed only when the user decides.
- ✅ **Wandering NPCs with their own lights** (§5.7): built as decision 39 (world version 9).
- **Candles by any wall** (§5.6): on 2b's placement.
- **A placement debugging view** (the user, 2026-11-08): a lab page drawing a room's subcells,
  each thing's footprint, the blocked and reserved panels, the paths kept, and the interaction
  points, from `placeWalk`'s occupancy map, to inspect placement by eye.
- **Levers, traps, breakable walls:** a definition slot and instance state only.
- **A second setting:** packs are laid out for it; built once the dungeon pack is right.
- **4-way walking art for creatures:** size classes now, art later.
- **8 facings.**
- **A different renderer:** the world/scene split allows it; nothing is built for it.

**Not worth it for this game:**
- real 3D, or a rotating camera; ⚠️ (2026-11-10) real 3D is now being assessed
  ([world/rendering.md](world/rendering.md) §4.8); a rotating camera is still out;
- a general game-engine object framework, or a physics engine;
- lighting tricks that give flat sprites depth (normal maps, dynamic shadows from sprites);
- smart pattern-matching or constraint-solving generators: passes plus stamps are enough;
- a level editor: stamps are text;
- re-drawing all 40+ creatures at once;
- more than one setting before the first is approved.
