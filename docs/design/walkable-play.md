# The walkable Labyrinth: playing a run

Authoritative for walking, the scroll, foes and fights, loot, cages, campfires, light, decor and the walkable art. Layout generation is in [walkable-layout.md](walkable-layout.md); runs as a whole (fees, mixes, bosses) in [labyrinth.md](labyrinth.md); the technical rules (placement, saves, versions, drawing) in the [world specification](../world-spec.md). Part of the [game design index](../design.md); status tags (✅ 📌 🧪 ❓ ⏸ ✗) are explained in [docs/README.md](../README.md#status-tags). **The code is the truth for numbers:** if this file and a constant disagree, trust the code and fix this file.

Moved here word for word from design.md on 2026-11-09 (the original is in [archive/2026-11-09](../archive/2026-11-09/design.md)); section numbers are kept, so references like "design.md §N" still find their place.

> **Drawn in 3D only since 2026-11-24** (components/WalkView3D.tsx; the 2D view, components/WalkView.tsx,
> was removed: [world/rendering.md](../world/rendering.md)). Where this file names WalkView or /lab/walk,
> it's where a rule was first built; the rules themselves are unchanged.

## Overview

- ✅ **An explorable Labyrinth** (picked up 2026-11-05; live, still growing), walked round in 2D top-down
pixel art like [ideas/future-dungeon-direction.png](../ideas/future-dungeon-direction.png), laid out
like the user's sketch [ideas/labyrinth-v2.png](../ideas/labyrinth-v2.png) (older notes in
history.md). Decided: 2D (not 3D), in the current web game (no engine switch); the procedural
randomness stays. ⚠️ Since 2026-11-10 a 3D renderer (Three.js, same web game) is being assessed;
the 2D view stays what the game draws until the user approves a move ([world/rendering.md](../world/rendering.md#48-the-3d-direction-the-user-2026-11-10)). **The Encampment first** (the user, 2026-11-05): 15 rooms (19 in the walkable one, `WALK_SPEC`: see Sound below), at least 7 to the
camp, made walkable end to end before the deeper dungeons. It was kept behind `/lab` until the
user switched it on: since 2026-11-06 it's live as "🔥 New" runs (step 7). Plan, one step at a time:

## 1. Layout

See [walkable-layout.md](walkable-layout.md).

## 2. Walking

2. ✅ **Walking** (`lib/dungeon/walk.ts`, in `/lab/walk`): tap a spot and you walk there by
the shortest way (`findPath`, diagonals allowed but never cutting a rock corner), through
floors, doors and tunnels only, and only where the forward rule lets you (`stepRule`:
closed rooms are dimmed, and an up tunnel can't be entered from the top). A tap anywhere you
can't walk (rock, the dark, somewhere cut off) walks you as close to it as you can get
(`walkToward`, the user 2026-11-06); a new tap mid-walk
finishes the step first. `WALK_SPEED` 6 tiles a second; the camera keeps you in the middle
but never shows past the edge (`cameraAt`). Zoomed in close so you explore rather than
oversee (the user, 2026-11-06): 15 tiles across the screen (the user's pick), whatever its
size, so a laptop shows what a phone does (the lab's Zoom tries 22, 15, 11, 9). The lab plays inside the
game's own phone screen (header, and the live Labyrinth's dock: Party, Bag, Scroll, Retreat;
Retreat, tapped twice, starts afresh), so its windows are sized as in the game. Speed, zoom and tap reach are provisional: the user judges them in the lab. No line or
square shows where you're walking: you just walk (the user, 2026-11-09).
**Press and hold, then drag** (the user, 2026-11-11; WalkView3D `HOLD_DRAG` 10 px 🧪, `useWalkPlay`
`holdAt`): once a held finger moves, you walk toward the floor under it, again as it moves (and as
the camera follows you, so a finger held near an edge keeps you walking that way); a drag never
opens things on the way. A plain tap is as before.
A **joystick** bottom right, above the dock (the user, 2026-11-09; `walkStick`, WalkView `Stick`; bottom left in
Settings' **left-handed mode**, the dock mirrored with it so Bag and Retreat sit on the left: lib/handedness.ts, 2026-11-20):
held, you walk the way it points, a tile at a time snapped to the eight ways, sliding along
a wall you push into diagonally. Things are used by tapping them (the ✋ button was taken
out, the user, 2026-11-09). On a keyboard, WASD or the arrows walk (`keysPush`, two at once
a diagonal) and E uses what you're beside (`usableNear`: unopened things first). On a computer (a mouse or trackpad the main pointer) there's no joystick: clicking walks, and the keys (the user, 2026-11-27; `.walk-stick`, a CSS media query, so a touch screen keeps it). Tapping to
walk still works. 🧪
**Drawing order** (the user, 2026-11-09): things you walk over (a fight's sack, floor
candles) lie under everything standing, so you're always drawn over them; a mini boss's or
boss's chest is solid (you walk round it), as chests, cages and pools are.

## 3. What's in each room, and the scroll

3. ✅ **Gen 3, what's in each room** (`campMap` in layout.ts, labelled in `/lab/walk`): the
Encampment's mix exactly as in the live game, by the same code (`fillCamp`, map.ts, which the
scroll map uses too): the entrance (treasure on your first run), dens or a stash 30% of the
time, never two stashes joined by a tunnel, one hidden chest, at least one stash (up to 2
marked), the chief's camp in the boss's room. Filled from the bottom up. No mini bosses: the
live Encampment has none. Fights and pickups come with step 6.
- **The scroll** (the user, 2026-11-05; `scrollMarks`, the Scroll button in `/lab/walk`):
  looked at **twice a run** (`SCROLL_LOOKS`), it shows a mark where each room's middle
  is: its icon if you know what's there, else "?"; the boss's lair shows its boss's head on a bigger mark (the user, 2026-12-09: every boss). Of the rooms and tunnels themselves it
  shows only what your torch has lit, drawn like a treasure map: lit floors and walls, your
  trail dotted, and a **red line across each tunnel up that fell in behind you this run** (not
  the tunnels across: the user, 2026-11-09)
  (`fallenSoFar`: closed with its mouth in a room still open, and you'd seen it, at any
  cut-off you've crossed; kept once you're further up. The user, 2026-11-07: not every closed
  tunnel behind you, which got spammy) (the cut-offs
  themselves, `cutOffY`, are kept by the game but not drawn: the user, 2026-11-06). It's as wide
  as the furthest walls, on a classic tea-stained scroll rolled at the top and bottom (PixelLab,
  cut nine ways round it, the map scrolling between the rolls: the user, 2026-11-09), zoomed out 10% for paper either side (`SCROLL_ROOM`, the user,
  2026-11-09), and scrolls up and down, opened at you. A **clairvoyance scroll** picks a
  room on it: that room's drawn in and marked, with the rooms joined to it (`foreseen`); a flare
  marks the rooms joined to yours. Never the unlit tunnels or room sizes, so you work the way up
  out yourself. You know the entrance, the camp, the rooms marked from the start (**3–4 in
  all**, the user 2026-11-05, `SCROLL_MARKS`: the 1–2 marked stashes, then dens; the live
  scroll marks 8 plus stashes) and rooms you've been in; the chest and unmarked stashes stay
  "?" till you've been in. Tap it to put it away.

## 4. Extras inside rooms (later)

4. **Gen 4, extras** like witches and healing pools sitting inside other rooms: later (the
user picked this, 2026-11-05: witches and pools stay rooms of their own for now, so the
walkable run matches the live balance first). Then scenery.

## 5. Art

5. Art (PixelLab): a dungeon tileset in the tavern image's style and a walking character.
That style is three-quarter top-down (floors from above, walls and furniture showing their
fronts), not isometric: the square grid, collision, paths and camera stay as they are; only
the drawing changes (wall fronts, and things lower on screen drawn over things above).
No engine switch for it (the user, 2026-11-05: keep building as we are; if an engine is
ever needed, Phaser could run in this web game for the dungeon alone, a new dependency to
ask about).
**Who walks** (the user, 2026-11-05): a hero character (the player, a human adventurer);
creatures appear only in fights. Samples first, the user picks.
- ✅ **Samples made (2026-11-06); the user picked the cloaked torchbearer (step 7)** (`/lab/walk` → Art, then Tiles and
  Hero to flick between them; ids in public/sprites/PIXELLAB.md, `lib/sprites/walk.ts`):
  two tilesets, "Mossy brick" (cobbles, grey brick wall faces, an earth tunnel floor) and
  "Ivy blocks" (dark flagstones, ivy-covered old blocks; its floor in the tunnels too), and
  two heroes, a hooded ranger and a torchbearer, each walking in 4 directions (6 frames;
  west is east mirrored). PixelLab's wall tilesets (16px, 25 tiles each). The heroes were
  too lanky to feel for (the user, 2026-11-06): the hero carries a torch, and three chunkier
  samples (standing only, no walk yet) are up for picking: a sturdy adventurer, a stout
  bearded delver, a small cloaked torchbearer, drawn at 3/4 size 🧪. The chosen one gets a
  walk; then darker, more dungeon-like tile samples.
- ✅ **Drawing** (`lib/dungeon/tileArt.ts`): the sheets are drawn on a grid half a tile off
  the floorplan's, each cell taking its tile from the four tiles round it (rock the upper
  terrain, walkable the lower; a walkable tile with rock right above is a wall's foot), so
  a wall shows its front face wherever it has floor below, coming down over half the floor's
  top row (you walk there, in front of it). Rock away from any floor stays black. Tunnel
  floor where a cell is all tunnel (doors count as the room). Things standing up (chests,
  rubble, foes, you) are drawn lowest on screen last (`drawOrder`). The hero faces the way
  they're mostly going and steps a walk cycle every 1.5 tiles (`STRIDE`, 🧪). The way is their
  heading smoothed over about 0.4 tiles of walking (`smoothHeading`), and they turn from an
  up/down view to a side one (or back) only once it's clearly past the diagonal (`turnTo`,
  `FACING_LEAN` 1.35, about 36°; turning right round is at once), so a diagonal walk no longer
  flickers between two views (the user, 2026-11-14).
  The 3D view (the game) draws the 8-direction hero since 2026-11-14 (`WALK_HERO8`, the same
  cloaked torchbearer with the torch held out ahead): the nearest of its eight views to your
  smoothed heading (`facing8`, held a little past each halfway). Its pictures are stills for now,
  so it bobs a little with each step (`WALK_BOB`) until its 8-direction walk is made (planned once
  PixelLab generations refill). The 2D view keeps the 4-way hero.
  3 cells in a whole map have no exact tile (inner corners where a wall steps down by a
  tunnel): the closest is drawn.
- 🚧 **One angle for everything** (the user, 2026-11-06: the flat tiles didn't match the
  hero's three-quarter angle, and it wasn't immersive). A PixelLab building kit (walls 2
  tiles tall, the same low top-down angle as the heroes; id in PIXELLAB.md), cut into its
  materials (`KitArt` in lib/sprites/walk.ts) and drawn in the reference picture's look:
  dark mossy flagstones, every north wall a tall brick face under a pale mossy cap standing
  in the rock above the floor (lit to its top: `FACE_ROWS`), side walls only their narrow
  tops, south walls a cap band over the floor's bottom row, the rest of the rock dark. Hero
  pixels the kit's size. "Kit: mossy dungeon", the lab's first Tiles choice; no side-face
  wobble in it (one fixed angle).
  ✅ **The walls since 2026-11-09: kit E, "dark fieldstone"** (the user's pick: the first kits
  were "far too orange", "too clean and too brick like… a factory wall"; wanted dark, dingy,
  random stone). 48 art pixels a tile (the walls' own size, `KitArt.size`; you and things stay
  at 32 a unit), crumbling grey-brown fieldstone under worn capstones, a mossy cobbled floor
  (one tile, its seams repaired), and corner pieces so a side wall's top turns into the back
  wall's cap and the south band as one L. Old kits still draw (butted corners).
  🧪 **Kit F, to try (2026-11-09):** kit E softened at the user's ask (the wall tops' trim stood
  out, and the floor met the walls in a hard line): the wall tops' stone toned to 75%
  (`CAP_TONE`), fading into the dark away from the floor (to 12% at the far edge: the user,
  "more natural"), and the floor shading into the walls at its edges, from two PixelLab inpaints
  of the floor (a wall above, a wall to the left) used as overlays (`KitArt.edges`), flipped
  for a wall below or to the right and drawn together, darkest winning, where two meet.
  Kit E is `WALK_TILES[1]`, to go back to. Next: small floor
  decorations to break up the repeat (the user: decorations, not scattered tile variants),
  then 5–6 variants of the wall panel (moss, vines, cracks). Creatures and items: the user's
  quality target is detailed pixel art about 128–200 px a portrait ("Creature or item pix
  quality" in their Downloads), when PixelLab spend allows; nothing redone till then.
- ✅ **Depth, 2.5D** (the user, 2026-11-06: not real 3D, which would need three.js and 3D
  models; ⚠️ 3D now being assessed, [world/rendering.md](../world/rendering.md#48-the-3d-direction-the-user-2026-11-10); `tileArt.ts`, numbers 🧪): side walls show their inner face, wider the further
  across the room you are (`sideFace`: from a room's right you see its left wall's face),
  and south walls stand up `WALL_LIFT` (half a tile) over the floor's bottom row, so you
  and foes can be hidden behind them; close behind one, it goes see-through (`capFade`).

## 6. Into the run (the lab)

6. Into the run: fights, chests, saving your spot, the scroll as minimap. (All in `/lab/walk`
so far, with an in-memory test team; nothing touches a save.)
- **Fights start by being seen** (the user, 2026-11-05): a room's foes stand in it, some
  still and some moving about. Each sees along a line of sight (walls block it); if any of
  them sees you, all of that room's foes fight you together. So a dog-leg can hide foes
  round its corner for a surprise. Built (2026-11-06; `lib/dungeon/foes.ts`; the lab's Cones
  button shows what each sees), the numbers all 🧪 (Claude's, for the user to judge):
  - **The foes** are the live room roll's (`lib/dungeon/walkRooms.ts`: `makeRoom` for the
    Encampment, so the same rarities, levels and gold), one marker each. Every room is rolled
    as the run starts, not as you walk in (you can see foes before you're through the door);
    a room's depth is counted forward as the live game does (`routeLength`), or by any
    route for a room only reached sideways (`roomDepth`).
  - **Where they stand** 🧪: on the room's floor (not its top row), 4+ tiles from its doors
    (`DOOR_CLEAR`), 3+ apart (`FOE_GAP`).
  - **How they move** 🧪: half of them walk about their room (`WANDER_SHARE`; the first
    always stands still), 1.5 tiles a second, pausing 1–3 s at each spot. The rest face one
    of 4 ways and turn every 2–5 s.
  - **Room to move** 🧪 (the user, 2026-12-20: "they all stack and just keep on walking when near you"):
    a walking foe never steps closer than 1 tile to another (`FOE_ROOM`, middle to middle) or to you
    (`YOU_ROOM`); it waits for its way to clear, and after 1.5 s (`BLOCKED_GIVE_UP`) stays where it is
    and picks somewhere else after its pause (foes.ts `keepRoom`; a step that takes it further off is
    never stopped). Coming at you, each makes for a tile of its own round you, the ring next to you
    first, then the next (`CHARGE_RINGS` 2), the nearest it can get to, in sight of you (`chargePath`'s
    `taken`, kept on the alarm); with none free, the old way (a tile short of you). Foes' places are
    never saved, so it changes no run or world version.
  - **Creature packs** 🧪 (the user, 2026-11-29; the groups the user's own, 2026-12-02;
    `lib/dungeon/packs.ts`; world version 22): a share by dungeon (`PACK_SHARE`: the Encampment 15%, the Cyclops 25%, the Hydra 35%, the Minotaur 45%; the user, 2026-12-02: more the harder the dungeon) of the creature dens and
    lurking brutes' rooms with two or more foes hold creatures that belong together (`PACKS`:
    Forest Watch, Restless Dead, Plague Brood, Deep Diggers, Living Stone, Bright Spirits, Dust
    Haunt, Deep Embers, Wild Herd, Night Hunters, Swamp Coven; the room's `Room.pack`, decided
    once the run is rolled, from its seed and the room's id like the golden chest rooms, so
    nothing else the run rolls moves: run.ts `withPack`). Each foe keeps the rarity, gear rarity
    and level the room rolled (`foeAt`); its species is one of the pack's members at
    that rarity, the same species twice allowed (three Shamblers), or anyone of that rarity if the
    pack has nobody at it. The pack is one with a member at the first foe's rarity, so a
    Labyrinth den meets packs with a Common in them. They start huddled (the rest within 2 tiles
    of the first, `PACK_START`, a tile apart at least; place.ts `startsFor`) and move as one
    (foes.ts `stepPack`, walkWorld.ts `packed`): they stand looking about, and every 4–10 s
    (`PACK_PAUSE`) the whole group walks to a new spot together, each within 1.5 tiles of the
    leader (`PACK_HUDDLE`). Never busy (they count as walkers); a pack keeping a chest guards it
    as any other room's foes do.
  - **What they see** 🧪: 7 tiles (`SIGHT_RANGE`) in a 90° cone (`SIGHT_CONE`) the way they
    face, or 1.5 tiles (`SIGHT_NEAR`) any way. Rock blocks it; floors, doors and tunnels
    don't, so a foe can see you coming down a tunnel. A chest's guards (a mini boss's, a
    guarded storehouse's) see the 7 tiles all round, not in a cone (`allRound`, walkWorld.ts
    `guarding`; the user, 2026-11-21), so a guarded chest can't be crept up on.
  - **Busy foes** 🧪 (the user, 2026-11-28, to make the dungeon feel alive; foes.ts `foeMoods`):
    of the foes that stand still, about 30% are asleep (`SLEEP_SHARE`) and 30% rummaging
    (`RUMMAGE_SHARE`), picked each visit from the run's seed and each foe's room and place (not
    saved; never a boss, a chest's guard or a walker). A sleeper is drawn slumped, breathing, its
    "z"s rising, never turns, and notices you only within 1.5 tiles (`SLEEP_HEAR`, in sight), so
    you can creep past; seen, it wakes with the rest of its room. Rummaging is only a look: it
    stoops to the floor now and then and sees as a lookout does. (A sleeper still rolls its turn,
    so no other foe's wandering shifts.)
  - **The chief** 🧪 is waiting (the lab: his fight starts as you step into the camp,
    `ALERT_KINDS`; in the game, see "Bosses wait" under step 7). Won, his cages are listed
    (the live chief's cages, `campCages`).
  - **Slipping past unseen** 🧪: nothing happens. The foes stay where they are with their
    loot, and the room isn't cleared (no cross on the scroll). It's mostly behind you then
    (up tunnels are one way); a room still reachable sideways can still see you if you go back.
- **A room plays out** (the lab, 2026-11-06): seen, you fight that room's foes in the real
  battle screen. Win: they're gone, and what the live game's win leaves (gold, dropped gear,
  the chief's mini boss extras: the Labyrinth screen's `finishFight`) is left in a sack where you stand; your team
  keeps its HP to the next fight. Lose: the run's over, back to the entrance on a fresh roll.
  **Anything you can loot opens when you tap it** (the user, 2026-11-06): chests, stashes
  and fight spoils. Tap one and you walk up beside it (chests are solid), then the game's
  loot window opens (`LootWindow`, with a 6-slot test bag; gold and cards take no room). The window opens centred
  and the chest then stays put: a closer look grows it downwards, moving it up only as far as the screen needs (the
  user, 2026-11-24: a double-tap's second tap missed when it slid; 2026-11-26: no empty space kept for the closer look). The chest shows icons only, each on its rarity's glow in a plain slot (no coloured trim), with the count on gold and material stacks; a tap
  opens the closer look with its name and stats (the user, 2026-12-20). Taking and leaving is by hand: double-tap a thing
  to take it (double-tap a bag slot to leave it), drag it onto a full bag slot to swap, and drag one bag slot onto
  another to swap their places (`onMove`). The closer look has no Take, Put back or Equip on buttons: gear, potions,
  XP scrolls and Revival Elixirs are dragged onto a creature; only a flare, a clairvoyance scroll or a locator keeps its
  one button (Light it, Read it, Use it), used where it is. Take all stays under the chest.
  A chest rolls the live chest roll (the Labyrinth screen's `openChest`), a stash its sack; what you leave stays
  in it. Later, with the art, the chest should fit the room.
  **The test team** 🧪: three Uncommons in Uncommon gear at level 5, rolled with the layout.
- **Your spot** is kept for the browser tab (the lab's own sessionStorage key, never a
  save): where you are, what you've seen, cleared, looted and in the bag, the scroll's looks, your trail.
  A reload carries on; Reroll or losing starts afresh. The scroll crosses out cleared rooms.

## 7. In the game: the Labyrinth's "New"

7. ✅ **In the game: the Labyrinth's "New"** (the user, 2026-11-06: a new choice at the
Labyrinth's entrance, "🔥 New", the Encampment in the new style, live for playtesting and
others' opinions; the old Encampment stays as it is). A New run **is an Encampment run**
(dungeon 0: its fee and free runs, its run and clear counts, its chief and cages, its room
mix and balance), with an optional `walk` record in the run (`lib/dungeon/walkRun.ts`, so
old saves load): the layout and its scroll map, every room rolled at the start (its foes
stand in it), where you stand, what you've seen, the torches you've lit, where each beaten
room's loot lies, your trail and cut-offs. The room you're in is the run's current room, so
the Labyrinth screen plays it out as ever: fights (XP, level-ups, knock-outs, the battle
history), loot into your bag, the chief's cages, the haul, retreat, losing.
- **The screen** (`components/WalkView3D.tsx` since 2026-11-10, decision 38: drawn in 3D, Stone with decision 37's picks,
  [world/rendering.md](../world/rendering.md#48-the-3d-direction-the-user-2026-11-10); its play logic, events and taps in
  `hooks/useWalkPlay.ts`; in place of the room view. Before, `components/WalkView.tsx`, the 2D view, kept until the 3D one
  has been played; `/lab/newrun` still shows that one without a save): the mossy kit, the cloaked torchbearer (the user's pick, walking with
  the torch held up), 15 tiles across, torchlight, wall torches, rubble. Walking into a room
  makes it the current one; walking out leaves it as it is (`walkInto`: foes you slipped past
  stay; an opened sack's leftovers go to the floor, as down a tunnel). Seen by a room's foes,
  or into the chief's camp, that room's fight starts, but not at once (the user, 2026-11-06;
  `fightReady` and the numbers in foes.ts, 🧪): every foe of the room lights up like your torch
  (`ALARM_LIGHT` 2.5 tiles) with a "!" over it, half a second later they all come at you
  (`CHARGE_SPEED` 4 tiles a second; round tables, chests and anything else solid, as you walk, or
  over it only if there's no other way: walkSim `foeClear`, the user, 2026-11-12; wandering foes and
  the witch keep round them too), and the screen breaks into black squares into the fight, a pixel
  dissolve (`FADE_TIME` 0.9 s; components/pixelDissolve.ts, 14 squares across; the user, 2026-12-02: a plain
  0.6 s fade to black till then), the battle coming up out of the squares as it opens (`DISSOLVE_IN` 0.4 s),
  once they've all reached you, or a second after the first has (`LATE_GRACE`), or 4 s after
  they saw you whatever happens (`ALARM_MAX`). You can't walk meanwhile, nor open your bag or the scroll: whichever
  was open shuts, and both buttons stay off till the fight (the user, 2026-11-24; `walkAlarm`, app/dungeon). They line up for the
  fight in the order they reached you, the first there coming out first (foes.ts `arrivalOrder`,
  kept as the room's `foeOrder`, read by run.ts `fightEnemies`; the user, 2026-11-20): together,
  the nearer first; still on their way, after, nearest first. (`/lab/walk` still
  starts its fights at once.) Tap a chest, stash or a fight's sack
  to walk up and open it in the loot window. A camp's cages are guarded like a mini boss's
  chest (the user, 2026-11-09): its foes patrol in front of them (`cageGuardSpot`), and
  trying one before they're beaten sets them on you; then each opens as you walk up. Walking
  in never opens the room's window now (nor a storehouse with Klutz's dynamite: you find it, the user,
  2026-11-14); walking up to what you use in a room opens it (there's no room button top left any more:
  taken out, the user, 2026-11-14). It sits at the
  bottom, at most 55% of the view; a shop's (the merchant's cart, the librarian's shelf) takes the
  whole view, anchored to the top, as it was cut off at the bottom (the user, 2026-11-11). Nobody
  walks while it's up, but a tap (or drag) on the map shuts it and carries on: walks there, or
  opens what you tapped (`onTapClose`, the user, 2026-11-11).
  **Bosses wait** (the user, 2026-11-06; `placeWaiter`, `waitsHere`): the Encampment's
  chief (and the Labyrinth's boss) stands at the top of his room (`WAIT_FROM_TOP` 4 tiles
  down, facing the way in), never wandering, and his fight starts only once you've walked up
  to him (`WAIT_REACH` 3.5 tiles, in sight 🧪), not as you step in. The Labyrinth's large
  encampments aren't bosses: their foes look about like any room's.
  **Cages** (the user, 2026-11-06; `cageSpots`): a camp's cages stand in a row along the top
  of its room, behind the chief (`CAGE_GAP` 4 tiles apart; PixelLab art, shut and opened, in 2D; in 3D the Den's cage, from its
  recipe, a little bigger, its front off once opened: components/Decor3D.tsx `CampCage`, the user, 2026-11-20).
  Once he's beaten (or with no guards to see) each one still shut has a "!" over it: tap it,
  walk up, and it opens like a chest (the creature inside is yours, as ever). **Winning at
  the top no longer ends a walk at once**: the chest he guarded is there to open, and a "🏠 Head
  home" button ends the run on to the cheer and the haul (`headHome`). The clear counts
  however you leave once he's beaten, by the Den or Retreat too (`wonAtTop`, run.ts
  `endRun`).
  **Guarded chests** (the user, 2026-11-07): a mini boss's or boss's chest (`fightContainer`
  not a sack) is on the ground from the start, shut: behind a boss waiting at the top (beside
  him, a little behind, where cages stand), a guarded storehouse's own chest where it was placed
  (world version 11, the user, 2026-11-11), else the room's middle (walkWorld.ts `guardedSpot`,
  `guardedChestSpot`, from the layout). Its guards patrol close round it (`guarding`, foes.ts
  `GUARD_REACH` 2 tiles 🧪; a waiting boss still stands). You can tap it before they're beaten,
  but trying to open it sets them on you (`soundAlarm`: as if seen); win, and it stays shut:
  walk up and open it (the user, 2026-11-11; the Victory window has no Loot for a chest while
  walking, only for a sack). An ordinary fight's sack still lies where you stood.
  **Looted** (the user, 2026-11-14): a chest you've emptied stays where it is, open, its inside bare
  wood (no gold); a sack you've emptied (a stash's, a fight's, a library's codexes) is gone.
  **The campfire window** (the user, 2026-11-06: the long bars were too big; 2026-11-09: out
  of the way): a thin bar of what the fire has left, then your team in a column down from the
  top left, small (56 px), a health bar under each. It goes as you step away (and whenever the walk's
  loop starts afresh, as when a tunnel falls in: it used to stay up for good then).
- **Two dens in a big room** (the user, 2026-11-06: big and long rooms can hold two spawns,
  one down each end; `SECOND_DEN` 35% 🧪 of creature dens in a wide, tall, big, dog-leg or
  large room): the second den is a room of its own in the run (`<room>~2`, foes.ts
  `spawnOf`), with no tunnels or mark on the scroll, its foes keeping to the far end of
  the room (`endOf`: split across the middle of its longer side) and the first den's to the
  near end. Each is its own fight, with its own loot. A balance change (more fights, more
  XP and gold): 🧪 for the user to judge. The dock's
  Scroll is the treasure map, and the entrance's look at the map is that scroll with only its marks (`WalkFirstMap`); the Den button is locked only mid-fight. A stash's or a fight's sack is drawn smaller than a chest (the user, 2026-11-06).
- **Torches in tunnels** (the user, 2026-11-06; `placeSconces(…, tunnels)` in torch.ts): some
  tunnels (`TUNNEL_SCONCE_CHANCE` 40% 🧪) have unlit torches along their walls, one every
  `SCONCE_EVERY` tiles (taking turns side to side up an up tunnel), lit by walking past like
  the rooms' ones. A tunnel that falls in takes its torches with it.
- **Campfires** (the user, 2026-11-06; `lib/dungeon/campfire.ts`): some rooms have one
  burning (`CAMPFIRE_CHANCE` 15% of rooms, never the entrance or the camp, one a room at
  most 🧪), rolled with the run (`walk.fires`, optional: older runs have none). Stand by one
  (`CAMPFIRE_REACH` 2.5 tiles, in sight 🧪) and the team heals: it holds half a creature's
  health in all (`CAMPFIRE_HEAL`), given out at 5% of max HP a second (`CAMPFIRE_RATE`),
  shared evenly between those standing and not full (three hurt: a third each; one: all of
  it; what a nearly full one can't take goes to the rest; knocked-out ones get nothing).
  A window over the walk shows the team's health bars rising, a "+" by each one healing,
  and what the fire has left; green crosses rise round you. Given out, it burns down to
  embers with half its light (`EMBER_LIGHT`). It's solid, and lights its part of the room
  (`CAMPFIRE_LIGHT` 5 tiles 🧪). PixelLab art (see "Campfire art" below).
  **Pools** (the user's call): a campfire and a healing pool never share a room, and
  campfires take some of the pools' share of rooms. The Encampment has no pools, so this
  applies once the walkable run reaches the Labyrinth: half each (pools 10, campfires 10 of
  `ROOM_MIX`'s 20; the user, 2026-11-06), 🧪 to adjust, as walking sideways likely finds
  more of them than the scroll's tunnels did.
- **The walkable Labyrinth** (the Cyclops; ✅ the user, 2026-11-06: live at the Labyrinth's entrance,
  since 2026-11-13 as the Cyclops under Dungeon Crawling (labyrinth.md: the dungeon picker), locked till the Labyrinth opens; the old
  Labyrinth stays as it is; Klutz's quest run is walked too since 2026-11-20, a hand-made place of its own (klutz.md, the first quest; lib/dungeon/tutorialRun.ts);
  `/lab/newrun` → Labyrinth shows it without a save): `startWalkRun(…, dungeon 1)`, a
  Labyrinth run (its fee, run and clear counts, first clear, the Cyclops). Rolling its layout
  takes up to ~2 s, so the screen says "🔥 Lighting the torches…" first. Its rooms are the live Labyrinth's mix by the same code
  (map.ts `fillRooms`, shared with the scroll map: dens up front, mini bosses deeper, "?"
  rooms), on `labyrinthMap` (layout.ts). **Large rooms**: `LARGE_SHAPE` 14×9 blocks 🧪,
  `spec.large` of them up the middle of the layout, each an encampment, library or
  storehouse (`LARGE_MIX`, half marked, `LARGE_KNOWN`): its foes (a guarded storehouse's
  mini boss, a camp's Rares) look about as any room's, its cages along the top (an ambush
  springs as you open one), a library's codexes or a storehouse's crates to tap, or the
  librarian. **Pools and campfires**: half the pools are campfire rooms (`CAMPFIRE_SHARE`,
  a `campfire` room kind, always with a fire; no 15% extra fires in the Labyrinth), pools a
  stone ring of glowing water (PixelLab, a very faint pulsing glow), tapped for the room's
  window. **The card witch** walks about her room (PixelLab, a 4-way walk), stopping to
  face you as you come near; tap her for her game. The merchant, the librarian and a deck
  of cards stand in their rooms, tapped for the room's window. **The deck of cards** lies on a
  rickety table (the user, 2026-11-11), glowing the colour of its rarest card: its `DECK_CARDS` 5
  cards are rolled with the room (`Room.deck`, `rollDeck`: the same odds as before, only earlier; a
  room from before has none, no glow, and rolls them as you turn them over). Turned over, the cards
  show smaller than before (60%, so you see the room round them) and a tap off them closes the window
  (they're already yours). From world version 12 other rooms have a table now and then, most with a
  candle on (lit as a floor candle, by walking near): furniture, in the way, nothing to use. From world
  version 13 (the user, 2026-11-13; from 15, half the tables stand end-on, running north to south) there are no cards rooms: instead 5% of tables (`TABLE_DECK`) have a
  deck of cards on, in whatever room they stand, rolled and glowing the same way; walk up to it to turn
  it over (`Room.deckTaken`; the room is otherwise untouched). Their "?" share went to chests. (From world version 9 the
  witches, merchant and librarian wander the dungeon instead: §8.) Walking into a room ticks the
  witch's illness, and walking out mid-game leaves with your winnings, as down a tunnel.
  **The Cyclops** waits at the top of his lair (his sprite, drawn 2.6× a foe's size).
  (Its size, the guided rolling and the rule for a new dungeon's size: [walkable-layout.md](walkable-layout.md#size-and-guided-rolling).)
  Klutz's dynamite quest: the large room is its storehouse, marked. From world version 14 (the user,
  2026-11-14) the dynamite (the Labyrinth Stone since 2026-11-19: a carved stone glowing teal, its id still `dynamite`) lies on the storehouse's floor with
  a "!" over it, and so does the rugged backpack when the storehouse has it (out of its crates:
  `Room.packOnFloor`): walk up and pick each up (behind the storehouse's guard, if it has one). In older
  runs the dynamite's yours as you reach its crates.
  **Bookcases against a wall** (world version 14, the user, 2026-11-14): `SHELF_CHANCE` 25% of rooms
  (`SHELF_ROOMS`: not the entrance, the boss's or a library) have a bookcase with its back to the top
  wall (about one room in seven gets one: the wall must be clear of doors and wall torches),
  `SHELF_CANDLE` 40% with a floor candle beside it. Walk up to search it, once (`Room.shelfSearched`):
  `SHELF_CODEX` 10% have a codex tucked in, one, at the usual odds, found in a loot window titled "The bookcase" to take it from (the user, 2026-11-20; it went straight into the bag) (run.ts `shelfCodex`, `CODEX_ODDS`).
  A bookcase with nothing in it (a library's broken ones too) says so in a line, with no loot window.
  **A storehouse's crates and barrels** (world version 16, the user, 2026-11-15): an unguarded
  storehouse's stores are in `STORE_CRATES` 4–6 crates and barrels against its walls instead of one pile,
  shared out at random as the run's made with at least one left empty (migrate.ts `withCrates`,
  `Room.crates`). Walk up to search each, once (`Room.searched`): what's in it comes out to take, or a
  line says there's nothing worth having ("Rotten straw and rat droppings…").
  **Stockrooms** (world version 18, the user, 2026-11-20: "a room with odds to spawn as a mini storehouse"):
  an ordinary room, 6 in 100 (`WALK_ROOM_MIX`: from dens 45 → 41 and stashes 10 → 8; 🧪), never guarded. Its
  stores (`STOCKROOM_MATERIALS` 2–3 material stacks at a storehouse's rarities, a potion, now and then a
  weapon, torch or clairvoyance scroll) are in a small rickety chest (`crate:<room>:0`: all but the materials)
  and `STOCK_CRATES` 2–3 stacked crates and barrels against its walls (`stacked-crates`: the materials,
  shared out as a storehouse's), each searched once. Its candles are a lived-in room's. The stacked crates are
  three of the Materials Crate, two side by side and one across them (components/Decor3D.tsx `stack`).
  **Tucked-away corners** (world version 16): `CORNER_GROUP` 35% of a room's corners (two walls meeting,
  more than `CORNER_DOOR_GAP` 3 panels from every doorway; `CORNER_MOST` 2 a room; not the entrance or the
  boss's) hold a small group of the lab's decor suiting the room (`CORNER_THEMES`: bones and a nest in
  dens, barrels and crates in storehouses and camps, crates and pots in libraries…), in the way but
  nothing to use. Drawn upright, flat, as the lab drew them, till 3D or new art replaces them.
  **The way to the boss** (world version 16): pairs of standing torches either side of the line from the
  boss room's way in to where the boss stands (`BOSS_TORCH_STEP` 3 panels apart, `BOSS_TORCH_SIDE` 2 out),
  unlit; once your torch reaches one, they light a pair at a time from the door up (`CHAIN_STEP` 0.45 s,
  walkSim.ts). ✅ (2026-11-17) Rooms' corner barrels, crates and pots, a storehouse's barrels, the dynamite (glowing on the floor till it's taken) and a library's lectern are 3D models (`DECOR_3D`, components/Decor3D.tsx); from world version 17 a corner crate can be searched once (tapped from across the room, you walk up to it: from 2026-11-27, as with anything else you use), `CORNER_FIND` of the time holding one material bundle or consumable (`cornerCrateFind`, 🧪), and corners hold no nests. Its find (and a bookcase's, below) is marked as its own in the room's sack (`SackItem.find`): its window, "The crates", shows just those, the room's own chest or sack stays shut with its own contents, and tapping the searched crate again shows what you left or put in it (the user, 2026-12-06: a crate searched beside a chest drew the chest open and the two shared one loot window; a bookcase with a codex left in it wouldn't open again). Searched, the pair of crates stays a pair with the top one open (it turned into one plain open crate till 2026-12-06). ✅ A storehouse's crates are the Materials Crate in 3D since 2026-11-16 (`PROPS_3D["store-crates"]`:
  the chest's boxes in a crate's faces, standing open and bare once searched). ✅ Their own picture since 2026-11-16 (`WALK_STANDING_TORCH`, 1.2 u tall, one flame drawn on its bowl).
- **Flares, walking** (the user, 2026-11-06): lighting one shows the scroll on top as ever,
  and your light reaches twice as far (`FLARE_REACH`) for the next `FLARE_WALK` 90 tiles
  you walk (about half the walkable Encampment, 🧪). A new flare lights afresh.
- **The card witch** wanders on once her game's played out, but there's nothing more to tap
  her for (the user, 2026-11-06).
- **Campfire art** (the user, 2026-11-06): PixelLab, logs stacked in a teepee in a ring of
  stones, burning, and the same burnt out; a flickering glow and a tongue of flame are drawn
  over it, bigger the more it has left.
- **Rooms' insides** (pillars): [walkable-layout.md](walkable-layout.md#rooms-insides-pillars).
- **Candles** (the user, 2026-11-06: "the odd candle in the middle-ish of the rooms,
  unlit"; torch.ts `placeCandles`): `CANDLE_CHANCE` 35% of rooms 🧪 (never the entrance or
  the boss's room) have one on the floor 2–5 tiles from the middle, unlit. Walk near it (in
  sight) and it lights, keeping a little pool of light round it for good (`CANDLE_RADIUS`
  2.5 tiles 🧪). Once lit it's drawn lit wherever you've seen it, in sight or not (its pool of
  light needs you to see it, like a wall torch's). Placed from the run's seed and kept lit with the wall torches' list, so
  nothing new is saved. PixelLab art (the unlit one is the lit one with its flame taken off).
  > ⚠️ This is the candle rule for runs made before world version 5. New runs (v5 to v8) place candles, and extra wall torches, by each room's darkness: [world/placement.md](../world/placement.md#candles-and-extra-torches-world-versions-58).
- **Decor** (the user, 2026-11-06: "upgrades to the art, things that make the rooms less repetitive
  and more engaging"; `lib/dungeon/decor.ts`). The first samples (worn floor and wall tiles, banners, and
  things lying about by the room's kind, only ever in `/lab/newrun`'s Decor switch) went with the 2D view
  on 2026-11-24. In the game, bones, pots, nests, barrels and crates stand in rooms' corners, placed by the
  world's rules (`CORNER_THEMES`, lib/world/place.ts), and:
  - **Floor life (in the game, 2026-11-14; samples first in `/lab/chest`):** in 35% of rooms
    (`PUDDLE_CHANCE`) a sewer puddle lies on the floor, your torch glinting on its water, rippling
    as you walk through it and now and then on its own; in 25% (`RAT_CHANCE`) a mouse hole sits at
    the foot of the top wall, and a rat runs along the wall into it every few seconds (seen only in
    the light). The hole keeps clear of doors and wall torches; the rat's run to it may pass under a
    torch (2026-11-14: it had to keep clear of them too, and only about 2% of rooms had a hole). Come
    within `RAT_FLEE` 2.5 tiles of a rat out on its run and it bolts for its hole, `RAT_BOLT` 3 times as
    fast, then hides as after any run (the user, 2026-11-15; render3d/puddle.ts `ratBolt`).
  - **In the tiles themselves** (the user, 2026-11-15: "additional texture added to the current art", not
    pictures laid on top): the mouse hole is the wall's own tile with a hole at its foot (half a tile along
    from `RatHole.x`, where the rat runs to); `WEB_CHANCE` 30% of rooms' top corners (where the top wall
    meets a side wall, not by a torch or a door: `placeFloorLife` webs) have a cobweb in the wall's own
    tile; and floor tiles have moss in their cracks, half of those round a puddle (`MOSS_BY_PUDDLE`) and
    3% of the rest (`MOSS_ANY`). The Stone shader picks each variant by the art's repeat it's in
    (lib/render3d/tiles.ts, kit F only); each differs from the plain tile only where it adds something,
    so there are no seams. From the seed + 910, nothing saved: every run has them. Never in the entrance or the boss's room, by a door, or on a thing, fire or
    candle. Drawn only (`decor.ts placeFloorLife`, from the seed + 909; `components/WalkView3D.tsx`
    FloorLife; the glint: `lib/render3d/puddle.ts`), so nothing is saved and old runs get them too.
  - Ideas not drawn yet: moss patches as decals, side walls' faces, room-kind floors (a library's boards, a camp's dirt),
    cobwebs in corners, a darker pillar.
- **Still to come:** scenery, rubble art, the animated flame sprite, the old Encampment's retirement once
  New has been played (the user's call), and porting `/lab/walk` onto WalkView (it keeps its
  own copy of the drawing for now, with its testing switches).

## 7b. ✅ The lever and its sealed room (the user, 2026-11-28; world version 20; built 2026-11-29)

A mini quest in every walked Labyrinth run (the Cyclops's, the Hydra's, the Minotaur's; not the
Encampment, not the first quest's run). lib/dungeon/vault.ts; the numbers are 🧪, Claude's.
- **The lever** is on the top wall of a room 1–5 in (`LEVER_DEPTH`; an ordinary room: a den, a
  brute's, a chest, a stash, a pool, a campfire), placed as `lever:<room>` (place.ts pass 6g, off the
  doors and wall torches). Drawn as a PixelLab picture on the wall (public/sprites/props/lever/up.png and
  down.png, 22 × 38; WalkView3D `LEVER_ART`; since 2026-12-06, the user: nobody had noticed one), its handle up till
  it's pulled, then down, its brass knob glowing and lighting the floor by it (torch.ts `LEVER_RADIUS` 1.5), with a "!"
  over it till it's pulled. Walk up to it and it's pulled, once: it stays down.
- **The sealed room** is 10–14 rooms in (`VAULT_DEPTH`), in the other half of the dungeon from the
  lever (left ↔ right), reachable from it, the furthest across that fits; it's there whether you pull
  the lever or not. Till then its doorways are rock with rubble showing (a tunnel across too:
  torch.ts `sealed`), and the scroll shows a 🔒 on its mark. Pulled: the doorways open, the room is
  shown on the scroll (as a clairvoyance scroll shows one), and a line says which way it lies.
- **Inside**: a mini boss at the dungeon's strongest non-boss level (its `maxLevel`), never a golden
  chest, with three times a mini boss's gold (`VAULT_GOLD`). Its chest is a tier above a mini
  boss's (the user's pick): its usual finds plus `VAULT_DROPS` weapons and armour (3 in the Labyrinth,
  4 in the Deep, 5 deeper), each a rarity above the mini boss's own gear there (now and then two, by
  the band's step up), Legendary only from the Hydra on, as a golden chest's (`vaultDrops`).
- Rolled once as the run starts, from the run's seed (`vault:<seed>`), so nothing else the run
  rolls moves; saved in the rooms (`Room.lever`, `pulled`, `vault`, `unsealed`). Old runs have none.

### ✅ The barred pocket, in place of the sealed room (the user, 2026-12-06; world version 25)

The user had never met the sealed room, and drew instead a room within a room: "bars and doors that are locked, that the
lever would unlock". From world version 25 the lever opens a **barred pocket** (lib/dungeon/pocket.ts); runs made from
version 20 to 24 keep their sealed room as above.
- **Where:** a room `VAULT_DEPTH` in (10–14), on the other side of the dungeon from the lever and reachable from it, as the
  sealed room was; that room becomes a quiet one ("empty") holding the pocket. Never in a large room, the boss's, or the
  Encampment. A run where no room fits has no lever either.
- **Its shape** (the user: "1x1 on either side of the chest, then 4x3 in front of the chest, so roughly 4x4"): `POCKET_W`
  by `POCKET_D`, 4 × 4 tiles of floor against the room's north wall, in its left or right corner, so the camera looks in;
  the chest at the back in the middle. A wall of rock a tile thick down its inner side (in the layout's inner rock, so every
  rule sees it), and across its front a row of iron bars, one of them a padlocked gate. It keeps `POCKET_DOOR_GAP` (3) tiles
  off the doors and `POCKET_MIDDLE_GAP` (3) off the room's middle, and the rest of the room stays one piece. Its floor is
  kept clear of everything else (place.ts pass 0); a wall torch above its back row may light it.
- **Locked till the lever's pulled:** the bars and the gate are solid things (they block walking, never sight or light), so
  you see the chest through them from the moment you walk in, with a line saying a lever opens them; the scroll shows a 🔒
  on the room. Tapped (or walked up to and used), the shut bars or gate say "Hmm... Looks like a lever might have opened
  this." (the user's words, 2026-12-07). Pulled (`Room.pocketOpen`), the gate swings back and you walk in.
- **Pulling it, guided** (the user, 2026-12-07: "I'm not aware it's pulled, so guide me"): the arm slams down, the lever
  shakes, sparks fly from its axle and its knob flashes (WalkView3D `PULL`); the line says which way the gate lies; then,
  1.2 s later (`PULL_SCROLL_MS`, so you see the pull first), the scroll opens by itself at the pocket's room, ringed in
  pulsing gold (WalkScroll `goal`), at no cost in scroll looks. The ring stays on the scroll till you've opened its chest.
- **The chest** (the user: "2x mini boss loot rolled"): `POCKET_LOOT` mini bosses rolled at the room's depth, each one's
  gold, a piece of each foe's gear that drops, and its potions and scrolls (`pocketLoot`), rolled as it's opened, the gold
  in one heap. (A mini boss's gear doesn't always drop, so now and then the chest holds none.)
- **Art (🧪 draft, /lab/pocket):** built as prop recipes, as the vending machine is, every face pixel art at 48 a unit:
  the bars a tile wide and the walls' height (lib/props/recipes/pocket-bars.json), the gate a frame and a leaf hung on its
  left post (pocket-gate.json, pocket-gate-leaf.json), all painted with crops of the gate drawing (props/pocket/gate.png),
  its padlock and hinges the drawing's own; the leaf swings 75° into the pocket, its padlock gone, once pulled. The lever
  (the user, 2026-12-07: "a classic vertical lever, maybe one that is slightly lit"): a slotted iron plate (PixelLab,
  props/lever3d/plate.png, at its own size) on an iron block a third of a tile deep (nearer the wall, the game's view hides
  it), an iron arm and a red knob that glows a little (props/lever3d/knob.png); upright while locked, hanging straight down once
  pulled (never leaning out: an arm out towards you was drawn over you as you stood to pull it) (WalkView3D `BigLever`, `PocketBars`).
- Rolled once, as the run starts, from the run's seed (`pocket:<seed>`), so nothing else the run rolls moves.

## 7c. ✅ The vending machine (the user, 2026-12-06; world version 24; built 2026-12-06)

A humming machine with purple, gold and blue lights turning, found in walked runs (every dungeon; not the
scroll map, which has no objects). lib/dungeon/vend.ts; the user's numbers unless marked 🧪.
- **Where:** `VEND_CHANCE` 10% of rooms, foes or not, and the entrance `VEND_START` 30% of the time (an entrance
  with one gets a room record of its own, `kind: "entrance"`, `done`); never the boss's lair. Rolled from the run's
  seed and the room's id (`vend:<seed>:<room>`, walkRun.ts), so nothing else the run rolls moves. Placed against
  the room's top wall as the lever is (`vendor:<room>`, place.ts pass 6h, off the doors and wall torches); a room too
  full for it has none to use. Drawn as a prop recipe (lib/props/recipes/vendor.json, through Decor3D `vendor`): its front a PixelLab
  drawing in the dungeon palette (public/sprites/props/vendor3d/front.png, 48 × 47, square on screen at 48 a unit as the
  bookcase's is, so it stands 1 × 1.96 × 0.5 u: a tile wide, the user's "wider", 2026-12-06), its sides the shared stone tinted iron, outlined, toon lit, tinted by the
  light where it stands. **Its light** is the game's to draw (WalkView3D `VendingMachine`, as flames and the altar's
  halo are: the dungeon's light field has no colour): three glows in the glass, purple, gold and blue, sliding past each
  other so the colours turn; a soft halo of the three spilling out in front; three fans of colour on the floor from its
  front edge forward, side by side and swaying (never under it: the light comes from the glass); the dust in the air in
  front of it (`VENDOR_BEAM`, a cone 3.2 tiles forward) lit in the colour it's giving off just then, torch or no torch
  (Motes); the three lamps by the coin slot taking turns at the colours; and the cabinet catches its own light
  (`VENDOR.selfLit`), so in a pitch black room it shows (the user, 2026-12-06: "a pitch black room with the 3 colours
  emitted from within the glass"). **And it lights the room:** the machine is a light in the sim (torch.ts `thingLight`,
  `VENDOR_RADIUS` 3 tiles: the tiles round it count as lit and seen) and in the 3D light field as a **cool light**, a third
  kind beside your torch and the flames (stone.ts `Light3D.cool`, `LightField.cool`; the rock shader's blue channel and
  `uCool`), coloured on the floor and walls by the colour it's giving off just then (`vendorGlowRgb`), falling off with
  distance as every light does (the user: "a bit of glow fall off with the horizontal vision"). Lit from the moment you find it, paid for or not (its lure); dark for good once sold
  out; a "!" over it till then. Samples: art/vendor-2026-12-06.
- **Using it:** walk up and its window opens (components/dungeon/VendingWindow.tsx: one fixed shape). Put
  `VEND_ON` 50 gold in to turn it on (you need a free slot in your bag); its three things show with their prices,
  rolled when the run was made, each step of a range as likely as another (`VEND_PRICES`; the price says nothing
  about what you get). **Buy one thing and its light goes off for good** (`Room.vend.sold`). Gold spent counts in
  the run's `spent`. Each row says one line ("Donate health from an alive creature to reanimate a fallen one"), with
  the whole story behind its "i" (`VEND_RITUAL`, `VEND_BOX`, `VEND_POTIONS[].detail`; the user, 2026-12-06: "reduce
  the text on items to stop over explaining, just add an i button"); prices and your gold show the gold coin sprite.
  - 💀 **Reanimate Ritual** (100–250, steps of 25): a knocked-out creature of yours (you pick) comes back at full
    health but hits `RITUAL_WEAKER` 20% less hard for the rest of the run (`DungeonRun.vend.weakened`; Fighter.dealt);
    another of yours (you pick) pays `RITUAL_COST` 20% of its max HP, never below 1 HP. Greyed out when nobody's
    fallen, or nobody's standing to pay.
  - 🎁 **Mystery Box** (100–500, steps of 50): one of the seven trinkets, equal odds, settled when the run was made.
    Refused if the bag's full.
  - A **potion** (🧪 100–300, steps of 50), which one shown before you pay, drunk on the spot: **Frenzy** (your creatures
    deal and take `FRENZY` 30% more for the run), **Full Heal** (everyone still standing to full; the fallen stay down),
    or **Extreme Predijuice** (the race chart cuts both ways twice as deep for the run, your side and the foes' alike:
    effective ×2, resisted ×½, `VEND_RACE`, instead of 1.25 / 0.8).
- **The trinkets** are this run's only: a consumable item carrying `trinket`, stowed in the bag like a tool
  (`loot:<id>`), gone when the run ends (run.ts endRun `dropTrinkets`; the Den's bag emptier skips them too), never
  in the haul, working only while in the bag. "Leave it here" makes one vanish rather than lie on the floor.
  - 🧲 **Lucky Horseshoe:** `HORSESHOE_GOLD` 50% more gold taken out of any sack, chest or stash (the fight sacks too).
  - 👓 **Magnified Glasses:** your creatures' precise-hit chance ×`GLASSES_PRECISE` 2 (a Keen weapon's own chance too).
  - 🪨 **Magical Rock:** does nothing, takes a slot, can't be put down or sold.
  - 🎉 **Party Hats:** when a creature levels up after a fight, every other creature in the party (not maxed, not up
    that round) gets 🧪 `HATS_SHARE` a quarter of its next level's XP; if that takes one up, another round, up to
    `HATS_ROUNDS` 10. Confetti falls over the level-up show (LevelUpShow `confetti`).
  - 🕶️ **Enchanted Sunglasses:** your torch reaches 🧪 `SUNGLASSES_REACH` 70% as far (torch.ts `torchReach`'s `dim`;
    a flare still doubles it), and every shut chest sparkles where it stands, seen or not, lit or not (WalkView3D `Sparkle`).
  - 🧾 **No Refunds Receipt:** says NO REFUNDS.
  - 🪙 **Golden Nugget:** each room you walk into, a line says hotter or colder to the nearest shut golden chest, by rooms
    along the corridors (`nuggetDistance`, the last reading in `DungeonRun.vend.nugget`), or that none is left. A merchant
    buys it for `NUGGET_PRICE` 500.
- Saved in the rooms (`Room.vend`) and the run (`DungeonRun.vend`). Old runs have none. 🧪 To play-test: the potion's
  prices, the sunglasses' reach, the hats' share, and whether 10% of rooms is too many machines.

## 7d. ✅ Themed spots and open alcoves (the user, 2026-12-08; world version 26; built and released 2026-12-08)

(Held back from new runs for part of the day, `NEW_RUNS_V` 25, till the user picked the chair art, A, and signed it off.)

The user: rooms should "look a little like a place that people used to sit at tables", "a chair that can be found with a
table", and "pocket rooms in other rooms too, so that it feels more alive… sometimes it can have some boxes or a vending
machine". The numbers are 🧪, Claude's, unless marked the user's.
- **Themed spots** (lib/world/place.ts `THEMES`): a room that rolls a table (25% of rooms, as before) gets one of three
  spots, by weight: a **dining spot** (55: a table, 1–4 chairs round it, now and then one knocked over), a **guard post**
  (25: a table by a wall, 1–2 chairs, a crate to search or a barrel beside it) or a **study nook** (20: a bookcase against
  the top wall, a chair with its back to it and a table in front; the bookcase searched and holding a codex as any
  against a wall). The user picked them (and a card table, dropped: below).
  Chairs face their table and are in the way, nothing to use. The candle on a table as before (70%).
  - **The deck of cards** lies on any of their tables at the old odds (`TABLE_DECK` 5% of tables), one deck a room at most
    (the user, 2026-12-08: "keep current rules… only one would spawn in a room with multiple tables", after a card-table
    theme made decks three times as common).
- **Chairs** (art A, the user's pick): built in 3D (Props3D `Chair`) from their own PixelLab pictures, the chair from the front
  and its seat from above (props/chair3d; samples A, B and C in /lab/chairs, A the game's:
  props3d.ts `CHAIR_SAMPLES`, `CHAIR_PICK`), every face a crop at the props' density (48 a unit across, 24 up a face):
  a seat on four legs, two posts and the rails between; drawn tucked a little towards the table; a knocked-over one lies on
  its back, fallen away from it.
- **Open alcoves** (lib/dungeon/alcove.ts; the user picked an open front and an even mix): the barred pocket's 4 × 4 nook
  against a room's north wall, with its wall of rock down the inner side but no bars, in half the rooms it fits in
  (`ALCOVE_CHANCE`; it keeps 2 tiles off the doors and the room's middle, `ALCOVE_GAPS`; never the entrance, the boss's, a
  large room, the lever's or the pocket's): about one or two a run. Each holds, as likely as each other (the user's
  "even mix"): **crates and barrels** (3–4; the crates searched as a corner's are), **the room's vending machine** (one
  rolled for it if it had none, its prices rolled as any machine's), or **a small chest** holding a chest room's finds
  (opened once; its window shows only its own finds, so it never mixes with the room's own chest or loot).
- Rolled once as the run starts, from the run's seed and each room's id (`alcove:<seed>:<room>`); placed by the world's
  rules (place.ts pass 0 and 6b). Runs made before version 26 have neither.
- ✅ **Dug alcoves** (world version 27, built 2026-12-25; the user: the Labyrinth feels "a little too empty", "what if an alcove
  could have a corridor behind it?"). Today's alcoves fit in about 2.7 rooms a run (most rooms are too small for a 4 × 4
  nook taken out of their floor), so a run gets about 1.4. The draft digs the nook back into the rock behind a room's top
  wall instead (alcove.ts `addDugAlcoves`, `LayoutRoom.dug`): `DUG_W` × `DUG_D` (4 × 3) tiles, `DUG_ROCK` (3 tiles of rock behind it,
  2 at its sides: with only one, the room or tunnel beyond had a stray full-height wall and you saw down into the nook over
  its low south rim, the user's find), off the doors and the other nooks, in `DUG_CHANCE` (30%) of the rooms it fits behind:
  about 8 a run, the same fills. New runs only: runs made at 26 keep their open alcoves (above). /lab/alcoves
  shows both on a made-up run with no foes. 🧪 To play-test: how many, and the extra finds (about 2–3 more small chests,
  machines and crate corners a run).



## 8. ✅ People who wander, and the locators (the user, 2026-11-10; decision 39; built 2026-11-10)

A core mechanic, for every walkable dungeon; **built in the Cyclops first** (the Encampment has
no witches, merchant or librarian to wander). World version 9: runs already made keep today's
rules (version 8 is pinned: tests/placeV4Pinned.test.ts). Code: `lib/dungeon/people.ts` (who,
where they start, how they wander, the locators), the rooms in `walkRun.ts` (`addWanderersRooms`),
the walk in `lib/world/walkSim.ts`, what you tap in `walkWorld.ts thingsOf`, drawn by
`components/WalkView3D.tsx`; tests in tests/people.test.ts and the Labyrinth page test.

- **Who:** every dungeon has **4 card witches** (2 before world version 21, 2026-12-02: the user
  hardly met them once the Labyrinth had doubled to 60 rooms; 4 is about what the old witch rooms
  came to at that size), **1 merchant and 1 librarian**, wandering. They no
  longer take up a room of their own: each starts in a room that isn't hostile (the boss's lair
  left out, and from 2026-12-06 the entrance: the user, "you can spam start and leave to get lots of
  encounters"), as far from the others as can be (🧪 one of the `START_APART` = 3 rooms farthest from
  those placed before; v21), and walks the whole dungeon, but keeps out of any room with creatures in it.
  - **As built:** each is a room of the run of their own, `person~witch0`, `person~witch1`,
    `person~merchant`, `person~librarian` (like a big room's second den), holding their game or
    their cart, with a mark on the run's map that's never on the scroll. Talking to one (walk up
    and tap, as before) walks you "into" them, so the witch's, merchant's and librarian's windows
    work on them unchanged; walking into a room puts them back. Where each stands is saved in the
    run (`walk.people`, with the last room they were in), so they're where you left them.
  - **Wandering** (🧪 `WANDER_*` in people.ts): off to one of the 6 open rooms nearest them with no
    creatures in it (`WANDER_NEAR`); of those, one of the 3 farthest from the others who wander
    (`WANDER_APART`, 2026-12-02, so they spread out), and a room someone's in only if there's
    nowhere else they can get to; through rooms with none, at 0.6 of a foe's pace; a pause of
    4–10 s there (`WANDER_PAUSE`), then on. They stop and face you when you come within 4 tiles
    (`NPC_STILL`), as the witch did. Nobody moves while a window's open.
  - The merchant and the librarian walk without their carts for now (their standing pictures,
    sliding; ❓ walking art is for the user to choose); the witches use their 4-way walk.
- **Cut off:** one left somewhere you can no longer reach (their room behind you, or a tunnel
  that's fallen in round them) stops wandering for good (`stopped`). A locator used for them isn't
  used up; it says "It appears that they are no longer here…".
- **The rooms they leave** (`WALK_ROOM_MIX`, `WALK_MYSTERY_MIX` in run.ts): normal rooms, dens 40 →
  45 and a campfire share of 5 (besides the half of pools drawn as campfires); "?" rooms, the
  witch, librarian and merchant shares (18) go to dens +6, brutes +6 and campfires +6. **Half of
  campfires** have a stash beside them (`CAMPFIRE_STASH`, a stash's sack rolled as a stash's).
  Smaller rooms are empty **1 time in 5** (`EMPTY_CHANCE`; ❓ "smaller" read as the `small` shape,
  `EMPTY_SHAPES`): a new room kind, `empty`, done from the start.
- **Their light:** every wandering person gives off a light (`PERSON_LIGHT` 🧪, a wall torch's 4
  tiles: a candle's 2.5 was too small for the person drawn fully lit in it, the user, 2026-11-11; worked out where they stand each frame, and only while in your sight). A witch's goes
  out once you've played her, won or lost (or walked away with your winnings).
- **The witches:** each has her own game and winnings. Both can give illnesses, and illnesses
  stack: each counts down on its own, so two on one creature hurt twice as much (`illnesses` in
  the run, read from an older run's one `illness`; in a fight each is its own status, and what's
  left of each comes back out). This holds in every dungeon, the classic ones too.
- **The librarian** always starts in the large library (if the run has one; else any calm room),
  then wanders like the others. The large library no longer holds a librarian of its own selling
  books, nor codexes lying about: its codexes are in its broken bookcases, and it has a **locator
  lectern** (the Den's lectern art): using it finds the librarian as the librarian locator does,
  and from then on the scroll shows them (❓ as built: the lectern counts as a used librarian
  locator for the rest of the run). The room's window has the lectern's button too.
- **Broken bookcases:** every large library holds **3–5** of them (the battered bookcase art,
  den/bookcase-2.png), in a row along its top (kept clear of its doorways: world version 10), each a room of its own (`<library>~b<i>`) searched
  like a stash. They hold only codexes and clairvoyance scrolls, rolled separately (run.ts
  `rollBookcases`): **30%** hold no codex, the rest **1–2 codexes**, each at the usual rarity odds
  (Common 40, Uncommon 30, Rare 20, Epic 9, Legendary 1; Legendary counts as Epic until there's a
  Legendary codex: drops.ts `randomCodexOfRarity`, any codex of the rarity), and each bookcase has
  a **20%** chance of a clairvoyance scroll, at most **2** a library.
- **Later, planned by the user (not part of this decision):** codexes can be sold for half what
  they cost; a scan that gives a codex fixes its rarity, and which codex of that rarity is random.
- **Locators** (new tools, `LOCATORS` in materials.ts: Rare; the crystal ball and the librarian locator have
  their own art since 2026-11-16, the merchant's map a stand-in till its draft is approved): **5% per chest or stash** holds one, any of the three (`LOCATOR_FIND`; a stash's
  rolled with the run, a chest's as it's opened); the merchant sells **one**, at **200 gold** (in
  his cart's last slot if it's full).
  - **Merchant map**: where the merchant is;
  - **Crystal ball**: where a witch is (the closest one you can still reach and haven't played, as the crow
    flies: the user, 2026-11-11). Where nobody wanders (scroll-map runs, older walkable runs) a locator reveals the room they keep instead (`locateRoom`). The merchant and librarian use the tavern's 8-frame walks.
  - **Librarian locator**: where the librarian is.

  Using one (the bag's "Use it") opens the scroll, free (no look spent), with that person's icon at
  exactly where they are, among the rooms' marks: it shows nothing else (no rooms or tunnels).
  Every time the scroll's opened from then on (the Scroll button, its looks as ever) it shows where
  they are now. A locator is **used once and then works for the rest of the run** (`walk.tracking`);
  a second one of a kind you're already using opens the scroll and isn't spent.

## Later

- **Later (the user, 2026-11-05):** what's in a room stops being one thing: a room can hold
  e.g. a mini boss *and* a healing pool, or nothing. Several kinds of room, each in 1–3 styles.
  (This touches the room mix, a decided balance: present it as options when it comes up.)
