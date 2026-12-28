# The Trials: fixed dungeons, chapter by chapter

Authoritative for the Trials (decision 92). Status tags as in [README.md](../README.md#status-tags). **The code is the
truth for numbers** (lib/trials/): if this file and a constant disagree, trust the code and fix this file.

## 1. What it is

✅ (the user, 2026-12-26, play-test build) A campaign of **fixed** dungeons next to the random Labyrinth: the maps, rooms,
furniture, foes (species, level, moves) and container contents are written by hand and the same for every player. Each
dungeon is a lock and your roster is the keys: every foe in a dungeon is one race, using that race's moves, so a team
that ignores the race should mostly lose and a team built for it should mostly win.

- ✅ **Testing only for now.** Only the Testing account (`STAT_MODEL_TESTER`, lib/statModelSwitch.ts, as the 🛠 Admin
  fight log) sees the Trials button at the Labyrinth's entrance, opens `/trials`, or changes Trials progress
  (lib/trials/access.ts; `npm run dev` lets anyone in, for local testing). Nobody else's game changes.
- ✅ **Alongside the Labyrinth**, not in place of it. Its own run, its own bag, its own health: nothing in it touches
  the Labyrinth's run, its injuries or its counts (runs, clears, the daily and campaign quests, the Challenge).
- ✅ **No XP from Trials fights, and no foe drops** (guardians included). What it gives is one-time: a reward for each
  dungeon's first clear, and what lies in its containers (§5).
- ⏸ Shelved by the user: stars, turn limits and other replay challenges.
- The quest board's Campaign tab (lib/campaign.ts) is a different thing and keeps its name; these are "the Trials"
  (one constant, `TRIALS_NAME`, for the name on screen).

## 2. Chapters, dungeons and stages

✅ A **chapter** is an ordered list of **dungeons**; a dungeon is an ordered list of **stages**; a stage is one
hand-made walkable map (4–6 rooms). Every one has a stable id that's never shown (lib/trials/chapters.ts): progress is
saved by id, never by name or position.

- ✅ **Chapter I, the 1–1–3 shape** (the user): two short dungeons of one stage each, then a three-stage expedition of
  one race. 📌 The rhythm the user intends for later chapters: dungeons 4 and 5 single, then 6 a three-stage Toxic
  expedition. Not hard-coded: a chapter's dungeons say their own stages.
- ✅ A dungeon opens once the one before it is cleared (the first is open). The Cyclops is the balance benchmark (§6),
  not a gate.
- ✅ You choose your team (3, as the Labyrinth's), its moves and gear freely before each dungeon; from then on it's
  **locked** till that dungeon ends (§4).

### Chapter I: The Hollow Below

🧪 Names, words, room plans and the first two races are Claude's; the 1–1–3 shape and the all-Undead crypt are the
user's. Each stage's plan is written at the top of its data (lib/trials/chapter1/).

| Dungeon | Stage | Race | What it teaches | Guardian | Optional |
|---|---|---|---|---|---|
| 1. The Abandoned Quarry | 1 of 1 | Geo | Break a durable defence: Frost Armour (+50% defences for 2 rounds), Crystalbacks that shrug off magic | The Quarry Foreman (Crystal Golem, Lv 13, HP ×2) | The breach: a Cinder Husk (Flame Body) keeps a chest |
| 2. The Bandit Outpost | 1 of 1 | Humanoid | Which foe first: a Thicket Archer's Hunter's Mark makes every Humanoid hit on its target 25% harder | The Bandit Captain (Aurelius, Lv 16, HP ×3.6) | The stores: a Gravewarden (Caltrops) keeps a chest |
| 3. The Crypt of the Fallen | 1 of 3 · The Burial Chambers | Undead | The dead get back up (Corpsify); a forgiving first room | The Crypt Keeper (Mr. Shadows, Lv 11, HP ×1.5) | The niches: a Shambler keeps a chest |
| | 2 of 3 · The Catacombs | Undead | Endurance and move choice (Soul Snatch, Enfeeble, Haunting Scream); a risky detour | The Undead Knight (the Pale Rider, Lv 10, HP ×1): Countdown, so swap | The bone pit: two keep two Healing Potions |
| | 3 of 3 · The King's Tomb | Undead | Everything at once | The Hollow King (Hexed Puppet, Lv 13, HP ×1.8): Curse spreads on swaps, Haunting Scream makes you swap, Corpsify | The sepulchre (a Dustwraith); the secret (below) |

Counters (on each dungeon's "?"): Geo takes double from Humanoid and Underkin moves and lands at half on them (Undead
trades double both ways); Humanoids take double from Undead and Toxic and land at half on them (Beasts trade double);
Undead take double from Divine and Beast and land at half on them (Geo trades double). So the chapter asks for three
different teams.

**The thread** (each line where it's found; the main path's room lines carry it, the bookcases add to it): the quarry
broke into old dressed stone and a block with a crown on it was sold to men with a cart (the yard's ledger, the
foreman's note) → the bandits were paid to set it in the old chapel's floor, and the gravedigger hears knocking from
below (the barracks' delivery note, the captain's log) → in the crypt every crown faces inward; the masons' note says
it was a warning, not an honour: the crowned stone was the seal that kept the king in → the throne's step: the bandits'
silver, green and smelling of the marsh. Someone paid to wake him (the Toxic chapter, later). The crown is the detail
you see twice and understand differently the second time.

**The secret** (spoiler): in the King's Tomb, the processional's line says every crown faces in "but the last, by the
top wall, which faces out". The lever is there; it opens the barred pocket in the reliquary off to the right
(lib/dungeon/pocket.ts), whose chest holds the king's grave goods (a Greater Healing Potion and a Tattered XP Scroll,
🧪). Optional, one-time, and still there on a replay if you missed it.

### How a stage is made

✅ Like the first quest's run (lib/dungeon/tutorialRun.ts): the layout, every room and every placement written by hand
(`TrialStage`, lib/trials/stage.ts), saved at **world version 27** (`TRIALS_WORLD_V`) as made, with `walk.trial` (its
ids and its own cobwebs, puddles and rats), so a later world version never moves it. Never rolled from a seed.

- Every foe fights with its race's moves, a steady one included (Flame Spit for Geo; Judo Throw, Fire Bolt or Hunter's Mark
  for Humanoid; Nibble or Countdown for Undead), so its race is in every hit and a counter team takes half from it: in the
  sims, 84–100% of the foes' hits are their race's. (The few neutral moves left: Rattlebones' Smash and Rush, the
  Dustwraiths' Zap, which their species can't replace.)
- Foes are `fixed` (lib/dungeon/run.ts `Enemy.fixed`): their level and moves exactly as written, under today's stat
  rules too (no level spread, no extra codex move); a guardian carries its title (`Enemy.name`). No gear (today's rules
  fight foes without it).
- **A fight you have to win** has a foe standing right by the way on (within `SIGHT_NEAR`, any way it faces): you can't
  get past without being seen. **An optional fight** is a side room whose guards patrol round their chest; from the main
  path you can see it and walk past. **The guardian** waits at the top of its room, standing torches lit a pair at a
  time on the way up, its chest behind it. tests/trials.test.ts walks every stage to check all of this.
- Each room has a line as you first walk in, a bookcase may hold a note, and the guardian has a line as it falls. Lines
  you've read aren't repeated (a retry, a replay).

## 3. Lore and words

✅ Klutz opens the chapter with one line the first time; each dungeon card has a one- or two-sentence hook; the crypt's
end shows the chapter's three closing lines. No cutscenes, long windows, compulsory reading or journal.

## 4. Expeditions, checkpoints and losing

✅ **The hall** (components/trials/TrialsHall.tsx) is laid out as the Labyrinth's entrance (the user, 2026-12-28: "make it
the same as entering a labyrinth"): the chapter's dungeons as medallions in a row (each its guardian's face; ✓ cleared,
⏳ under way, 🔒 locked), one two-line panel on the one picked (its name and (i), race, stages and fights, or the stage
you're on), then who goes in: Free pick or one of your teams (its first 3), with the entrance's own cards
(components/dungeon/PartyCard.tsx, shared). Enter, Resume or Start again sit in the dock with the rules behind "?".

✅ (lib/trials/progress.ts) One expedition at a time: the dungeon you're in, its stage, the team you took and what they
wore and knew, and the **checkpoint**: each creature's health as they came into this stage, before its campfire.

- **Health** is the Trials' own (the run's, from full at each dungeon's start), never the Labyrinth's injuries. Within
  the crypt it carries from stage to stage, knockouts included. Stages 2 and 3 start with a campfire (lib/dungeon/campfire.ts,
  unchanged). Going down saves the checkpoint first.
- **Losing** (everyone down): the defeat screen says what did the damage (the fight's log: the foe moves that hurt most,
  how often they got back up; lib/trials/lesson.ts) and the stage's own advice, then **Try again**: the stage made fresh,
  your team at the checkpoint's health (its fire full again, so healing never stacks across tries), its fights back,
  what you've opened still opened and what you've drunk still gone. Free: no fee, no stamina.
- **Leaving** (the Den, a reload, closing the game) is never giving up: the stage is saved as it stands, a fight too,
  and the dungeon's card says **Resume**.
- **Starting again from the dungeon's entrance** (any time, from its card, with a new team) ends the expedition: its
  checkpoints are lost (it says so first), what you found comes home, clears and opened containers stay.
- **The locked loadout:** coming back to an expedition whose team has changed (other gear, other moves, a creature
  gone) asks first: put their gear and moves back (if everything's still yours) or start again. Gear can't be changed
  inside a Trials stage.
- **Replays:** a cleared dungeon can be played again for practice and for containers you missed; no clear reward. It
  can't start while another expedition is under way.
- The Trials' run is saved in its own field (`trialRun`), the Labyrinth's screen playing it unchanged; a Labyrinth run
  in progress is never touched.

## 5. Rewards

🧪 All numbers Claude's, modest by the user's rule (lib/trials/rewards.ts, chapter1/index.ts):

| Event | First time only |
|---|---|
| The quarry cleared | a Tattered XP Scroll and an Uncommon Basalt Bulwark |
| The outpost cleared | a Tattered XP Scroll and an Uncommon Arrowward Mantle (chest piece) |
| The Crypt Keeper, the Undead Knight | the next stage and its checkpoint; their chests hold 2 Lesser Potions each (one-time) |
| The Hollow King (the chapter) | an Experience Scroll, a Rare Chainbound Aegis, and one roll on `BOSS_TABLE`: Rare weapon 45, Rare armour 45, Epic weapon 5, Epic armour 5 (10% Epic) |
| Optional chests | the breach: 2 Lesser Potions and a Tattered XP Scroll; the stores: a Healing Potion, a Lesser Potion and a Tattered XP Scroll; the niches: a Healing and a Lesser Potion; the bone pit: 2 Healing Potions; the sepulchre: a Healing and a Lesser Potion |
| The secret | a Greater Healing Potion and a Tattered XP Scroll |

- Gear is rolled by the game's own rollers (any such piece's stats); only which piece and its rarity are the Trials'.
- ✅ A clear's reward is rolled **once**, as the guardian falls, and kept in the save until it's all in your storage:
  closing the window, a full storehouse, a double tap, a reload, an export and import never lose it, give it twice or
  roll it again (each drop handed over only if it isn't already yours). Containers are opened once, ever (a stable id
  each); an emptied one stands open and empty, and an optional room whose chest you've emptied stands beaten.
- No trophy: the game has no trophy support to reuse. Concept for later: a chapter's commemorative trophy in the Den.

## 6. Balance

🧪 Target: players who've just beaten the Cyclops and not the Hydra. The user's bands, per dungeon (the crypt: all three
stages in one go, health carried, its campfires used):

| Party (comparable investment) | Clear rate |
|---|---|
| Actively disadvantaged | 0–10% |
| A typical general-purpose Cyclops party | 15–35% |
| A sensible, accessible counter | 65–80% |
| A highly optimised counter | 85–95% |

The measured results are in §7 (tests/trialsSim.test.ts). Only the Trials' own numbers are tuned (foe levels, HP
multipliers, moves); never shared stats, races, move powers, AI defaults or item budgets.

## 7. Measured

🧪 tests/trialsSim.test.ts (2026-12-27; `SIM_TRIALS=1 SIM_N=30`; seeded, so repeatable): each dungeon's main path, as the game
plays it (today's rules, the foes as the game builds them, both sides the Hard thinking AI), health carried, the crypt's
campfires used, no potions, optional fights skipped. The team at **Lv 10 in Rare gear** (the first level Rare gear can be
worn). 30 teams a kind (each a fresh random draw), so each figure is ±9 points or so. First is clearing it in one go;
retries allows two retries a stage from its checkpoint, as the game does.

| Dungeon | Disadvantaged | Typical (any Unc./Rare) | Accessible counter (Com./Unc.) | Optimised (Rare/Epic counter) |
|---|---|---|---|---|
| The Abandoned Quarry | 0% (0%) | 43% (70%) | 60% (77%) | 100% (100%) |
| The Bandit Outpost | 0% (3%) | 37% (60%) | 100% (100%) | 100% (100%) |
| The Crypt of the Fallen, all 3 stages | 0% (0%) | 30% (33%) | 33% (40%) | 93% (100%) |

(First attempt, then within two retries a stage, in brackets.) Crypt, each stage on the first try, health carried: typical
77% / 43% / 30%, accessible counter 100% / 57% / 33%. Where teams fell: the quarry at the foreman; the outpost at the
captain and in the barracks; the crypt at the Undead Knight (typical teams) and the King's guard (counters).

How it got here, each step measured (one dungeon at a time):
- Outpost: barracks foes Lv 12 → 13 → 14, the stores' Gravewarden Lv 13 → 14, the captain Lv 14 → 15 → 16 at HP ×2.2 →
  2.8 → 3.2 → 3.6. Typical 73% → 60% → 50% → 37%.
- Crypt: the Knight HP ×1.2 → 1 and Lv 11 → 10, the King's guard Lv 10 → 9 → 8. Counter 20% → 43% → 40% → 33%, typical
  30% → 30% → 20% → 30%: past the first step these are inside the noise (±9 points), so the guard's level isn't what
  stops a counter there.

**Against the targets (§6):**
- ✅ Disadvantaged teams lose (0–3%) everywhere; optimised counters win (93–100%).
- ✅ Typical teams: quarry 43% (a little high), outpost 37% (at the top of the band), crypt 30%.
- ⚠️ The **accessible counter** (Common and Uncommon) is in the 65–80% band nowhere: it walks the outpost (100%) and
  finds the crypt hard (33%), falling at the King's guard, three foes that Corpsify, met late with the health carried
  down. The sim drinks no potions and skips the chests, and a player won't, so the real figure should be higher. Options for
  the user: give that room two foes instead of three, put a potion chest before it, or leave it as the chapter's wall.
- The quarry's round 2 (foreman HP ×2.3) wasn't run; it stays at the measured ×2.
- Optimised counters at 100% in the quarry and the outpost are above the 85–95% band: the guardians could take a little more HP.
