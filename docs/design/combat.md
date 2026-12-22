# Combat

Authoritative for the battle rules, moves, codexes, races (Combat V2) and planned effects. Part of the [game design index](../design.md); status tags (✅ 📌 🧪 ❓ ⏸ ✗) are explained in [docs/README.md](../README.md#status-tags). **The code is the truth for numbers:** if this file and a constant disagree, trust the code and fix this file.

Moved here word for word from design.md on 2026-11-09 (the original is in [archive/2026-11-09](../archive/2026-11-09/design.md)); section numbers are kept, so references like "design.md §N" still find their place.

## 6. Combat

### The rules (lib/combat)

- ✅ **Format:** teams of 3, one active creature each side. Swapping uses your turn and resolves
  before attacks, so the incoming creature takes the hit. The creature swapped out recovers 50% of
  its *missing* energy (`SWAP_ENERGY_RESTORE`).
- ✅ **Agility only decides who strikes first.** This threshold behaviour is intended: players
  judge how much to invest. Don't "fix" it.
- ✅ **Races, not the triangle** (Combat V2, below). The old class triangle (melee > ranged > magic,
  ±50%) and damage types are off; their code stays, for the sims.
- ✅ **Damage:** ratio formula, hit² / (hit + defence), so a bad matchup still chips (the user wants
  Pokémon-style chip damage, never ~0). A move's style (melee, ranged, magic) picks the attack and
  defence stats; then the race multipliers apply.
- ✅ **Hard counters are intended:** a counter means much less damage and a reason to swap, not
  invulnerability.
- ✅ **Energy:** max 100, +30 after each attack, so energy never falls below 30 once it has attacked.
- ✅ **Move costs compressed at the top** (the user's option B, 2026-12-21, decision 87): every creature move that cost
  more than 30 energy now costs 30 plus half the rest, to the nearest 5 (40 → 35, 45 and 50 → 40, 55 and 60 → 45, 70 → 50,
  75 → 55); moves of 30 or less are unchanged, and boss moves too. So the big moves come round more often instead of one or
  two then filler. Sim (every ranked rival against every other, Hard AI): big moves 63% → 82% of attacks in 3v3 Rare and
  55% → 78% in 5v5 Legendary; fights about 1 and 4 rounds shorter; the ladder held. Costs quoted further down this file
  from before 2026-12-21 are the old ones: the code (`energyCost`) is the source.
- ✅ **No resting** (the user, 2026-10-26): every set of moves keeps at least one **steady move**
  (30 energy or less, no cooldown: `isSteadyMove`, `STEADY_MAX_ENERGY`), so a creature can always
  attack. The Moves tab and the codex "forget which?" won't give up the last one; a set saved
  without one gets its first steady move back in the last slot (`resolveMoves`). The Rest button
  is gone (the engine's "pass" stays as a safety net: with nothing affordable, a creature rests by itself).
- ✅ **Who used what:** as each move is used, a note across the top of the stage says "Moss Wolf used
  Gore" ("Foe's …" for theirs), like the Labyrinth's notes, and stays 4 s (`MOVE_NOTE_MS`; the next move
  replaces it; the user, 2026-11-20: it was in the dock's line, gone with its step).
  Two fixed lines since 2026-12-14 (the user: one line got cut off): who, small ("Foe's Sylvaran", a long title
  cut at its comma), then the move in its style's colour (`whoUsed`, components/BattleScreen.tsx).
- ✅ **The current situation (🔍 in the dock):** two columns, yours and theirs (the user, 2026-12-14: "so it's super
  clear and only shows the current situation"): the conditions under each side's field (Caltrops, a cloud…), then the
  creature each side has out now with its stat changes in numbers (+75% melee attack, −40% magic attack, −30% defences)
  and its other effects with the rounds left (components/StatusPanel.tsx). Fear stays hidden till it strikes.
- ✅ **Precise hits:** 5% chance, ignoring 25% of defence, and 1.75× damage (`PRECISE_DAMAGE`, the user, 2026-10-24; a brief try at 75% ignored instead was reverted).
- **The armour gap was removed** (the user, 2026-10-25): repeating a move no longer raises the
  precise chance or cracks armour. The Perfectionist soul stone is the only thing that rewards
  repeating a move now. (Tank-vs-tank stalls can now run to the 100-round draw.)
- ✅ **Stances:** neutral, float, entrench (engine.ts). Float takes −10% from melee and +10% from
  ranged, and deals +10% ranged; Entrench is the mirror image (melee). The stance rules are
  provisional in the original design, and there's no elemental type chart.
- ✅ **Cripple** (the user, 2026-11-13; was 3 rounds and a 25% stumble): −50% agility for 3–5 rounds
  (`CRIPPLE_ROUNDS`–`CRIPPLE_ROUNDS_MAX`, or the move's own range: Enfeeble and the Cyclops's Stomp 3),
  and a 50% chance each attack is lost (`CRIPPLE.stumble`, for every cripple, Stomp's too), 10 points less each time
  it has stumbled while crippled: 50%, 40%, 30%, 20%, 10%, then no more, back to 50% once the cripple ends
  (`CRIPPLE.drop`, `stumbleChance`; the user, 2026-11-21).
- ✅ **Learnable moves:** Cripple, Crippling Shot, Hobble Hex (15 power, 60 energy, a 50% chance to
  cripple). (Haste/Quickcast and the precise moves were retired 2026-11-12.)
- ✅ **Race moves:** single-use codexes, learnable by that race (either of a creature's two), plus
  the species the user named (`alsoLearners`), minus any left out (`notLearners`) (the user,
  2026-10-31). The codex window no longer says who can learn it: tapping one greys out the rest.
  - Pounce (Beast; also Void Serpent, Deep Angler, Veilstalker, Cave Goblin; not Ironhide).
  - Rabid Bite (70 energy since 2026-11-12, was 50; Beast, Underkin and Toxic: `learnRaces`; it hits as Toxic; venom ticks even on
    the bench; Toxic creatures are immune).
  - Mirage (Divine; also Dust Sprite, Dustwraith, Swamp Witch, Mr. Shadows, Dreadpox, Thunderhead,
    Pale Rider, Skull Raven).
  - Corpsify (Undead; also Hollow Matriarch, Plague Rat; Dreadpox is already Undead).
  - Bombard (Barrage until 2026-12-05; Humanoid, hits every enemy; also Rotgut Fly, The Watcher, Thunderhead, Skull Raven,
    Hollow Matriarch; Leafblade Scout, Aurelius and Sylvaran are already Humanoid).
  - Erupt (Geo; also Swamp Witch, Mr. Shadows, Ironhide): magic, 25 damage, 60 energy (70 until the
    2026-11-25 retune), a 25% chance to cripple for 3–5 rounds.
- ✅ **Special moves** (the user's, 2026-10-27; `SPECIAL_MOVES` in creatureData.ts). Since 2026-11-13 each
  lands as its own race (`raceOfMove` reads `race`; before, they landed neutral). Each has its
  own codex rarity and a list of the species that can learn it (`learners`; not race-locked:
  the list is the user's pick). Their codexes come from librarians, chests, library rooms and the
  Cyclops (with the race codexes), and from scans at their rarity (Common / Uncommon / Rare pools;
  the Epic one only from the Labyrinth; a librarian charges 500 for it, 200 for the rest).
  - **Dark Seal** (Undead, magic, Rare): 5 damage, 50 energy, 5-round cooldown. The target can't
    swap out for 3 rounds, even if you swap. Dreadpox, Swamp Witch, Mr. Shadows, Flame Imp,
    Dustwraith, Thunderhead.
  - **Meditate** (Neutral, utility, Common): 0 energy, 3-round cooldown, +30 energy on top of the
    usual 30. Anyone, Klutz too.
  - **Healing Blessing** (Divine, utility, Uncommon): 50 energy, 5-round cooldown. Next round,
    after both sides have attacked (the user, 2026-11-01: it mends the hit just taken), whoever is
    on your side of the field heals 30% of its max HP, if it's still standing. (60% every 3 rounds
    for 40 energy until the 2026-11-25 retune: it won 88% of mirror fights as an Uncommon.)
    Thunderhead, Crystal Golem, Veilstalker, Flicker Wisp, Sylvaran.
  - **Corrosive Soak** (Toxic, utility, Rare): 40 energy, no damage. The target's three defences
    drop by 30% of their full value until it leaves the field; up to three stages since 2026-12-18 (each takes 30% of
    what's left; no stacking till then, the user's pick of energy, duration and stacking, now replaced by the three-stage rule). Bellow Toad, Rotgut Fly, Plague Rat, Glob, Deep Angler,
    Dreadpox, Void Serpent, Hollow Matriarch.
  - **Impale** (Underkin, ranged, Epic): 25 damage, 60 energy (80 until 2026-11-25); 60% chance the target can't swap
    out for 2 rounds. Deep Angler, Aurelius, Crystal Golem, Skull Raven, Sylvaran, The Pale Rider.
    The old melee Impale (a Rare scan codex) is retired: an old codex of it is now this one, and a
    creature that learned it keeps it only if it's on this list.
  - **Pin Down** (Humanoid, ranged, Rare): 10 damage, 60 energy, 5-round cooldown; the target
    can't swap out for 2 rounds, and 30% of the time a third. Thicket Archer, Aurelius, Skull
    Raven, Sylvaran, Hollow Matriarch, Rotgut Fly.
  - A sealed creature still gets replaced when it's knocked out: a seal only stops swaps.
    The AI knows a sealed creature can't swap out (until 2026-11-12 the simple AI, and the
    thinking AI's look-ahead, could try to, which crashed the fight).
  - **Brace** (Neutral, utility, Rare; the user, 2026-11-03): 40 energy (50 until 2026-11-25), always goes first; the next
    attack that lands on it this round does 90% less (at least 1). Anyone, Klutz too. 🧪 Claude's
    reading: it lasts that round only, and covers one hit (a barrage's second target isn't it).
  - **Divine Strength / Arcane Channel / Sureshot Blessing** (Divine, utility, Epic; the user,
    2026-11-03; strong on purpose: that turn does no damage, and it's best cast for free when your
    swap-in forces theirs out): 50 energy, 5-round cooldown, +50% melee / magic / ranged attack *stat* (`Fighter.boost`)
    until it leaves the field; doesn't stack. Learners: every creature whose archetype fights in
    that style, hybrids included (`learnStyles`, `stylesOf`); not Klutz. With typical gear that's
    about +45% damage (Common) to +58% (Legendary), as the damage formula squares the hit.
  - **Blood Sacrifice** (Undead, magic, Epic; the user, 2026-11-03): 70 energy, no damage; Dark
    Seal's learners. The caster pays 25% of its max HP, which can knock it out (the user, 2026-11-03). A **blood pool** lies
    under the foes (a *ground effect*, below): 5% max HP at the end of each round to whoever they
    have out, 20% to each creature that comes in, at once, a swap or a replacement (the user, 2026-11-20:
    replacements waited for the next round; caltrops the same; a poison cloud is breathed in at once
    and does its harm round by round; knocked out stepping in, another's sent in); the 3rd comer sets off a 25-power magic hit with the caster's stats, and the pool is
    gone. Whoever the caster's side has out heals 50% of all of it. Undead are untouched, and one
    coming in doesn't count. 🧪 Claude's picks: it's Undead-race (for the burst's race multiplier);
    casting it again replaces the pool (the count restarts). (Both confirmed by the user.)
- ✅ **Toxic creatures can't be poisoned** (the user, 2026-11-03; `poisonImmune`): no venom (Rabid
  Bite), no Toxic Skin poison, no Hydra cloud. Illness (the witch) isn't poison.
- ✅ **Ground effects** (2026-11-03; `BattleSide.ground`, components/GroundEffects.tsx): things lying
  under a side's field, drawn on the floor under it (the blood pool: a rippling pool with a drop per
  comer, lit as each is hit). Only blood so far. 📌 The user's direction (theorycraft, not decided):
  more of them, interacting, e.g. igniting a poison cloud (extra damage, burns the poison off),
  poison moves hitting harder on creatures standing in blood.
- ✅ **Move codexes:** since 2026-11-12 (decision 40) only moves that do something come as codexes:
  the race moves, the special moves and the three cripple moves. The plain moves don't (every
  creature knows its core moves). Every codex says who can read it ("Beast + 4 more",
  `codexLearners`) at the librarian, in the loot window and on the bookcase, and every move has a
  description (one without its own just says "A plain melee hit.": the user, 2026-10-27, doesn't
  want moves spelling out what they're strong against; the race chart is for that). A codex of a
  retired move (in a save, a run or a librarian's offer) becomes a codex of the same rarity
  (`retiredCodexMove`, seeded by its id: the same one every time).
- ✅ **A codex at a glance** (the user, 2026-11-13; components/CodexMove.tsx): its tablet, then three
  fixed lines: style and race; power (or "No damage"), energy and cooldown; its ability in a word or two
  (`abilityOf`, lib/creatures/moveAbility.ts: Venom, Bleed, Poison cloud…). Its "?" opens the full move
  card (MoveCard: "Power", not "Damage") and who can learn it. Shown on the bookcase, in the creature
  window, the loot window and at the librarian (whose own "?" it replaced). ⚠️ The bookcase still doesn't
  show who can read a codex before you tap Teach (the snapshot's "?" does).
- ✅ **Consumables from scans** (decided 2026-10-19) roll Common : Uncommon : Rare at 40 : 30 : 20. Common is a Common
  codex or a Lesser Potion, half each (`BASIC_CODEX_SHARE`). Uncommon is a learnable codex or an
  Uncommon special. Rare is a Rare codex or a Healing Potion, half each (`STRONG_CODEX_SHARE`). The
  Healing Potion is Rare everywhere now (it was Uncommon). ⚠️ Since the cut (decision 40) the only
  Common codex is Meditate, so half of Common consumables are Meditate until new Common moves are added.
- Dropped for now (2026-10-19): the **Codex of Stances** (Aerial Assault, Dig In), once a planned
  Cyclops reward. (Meditate is now a special move.)
- ✅ **Thinking AI** (Monte Carlo) with Easy / Normal / Hard. Since 2026-11-24 (the user, after his seven ranked wins:
  the rivals swapped onto his caltrops all match) three nudges lie over the lookahead, each scaled by a random
  ±50% so it misjudges now and then "to be more human-like": a voluntary swap costs the entry damage of what lies
  under its field (`entryCost`); a debuff is worth more when the foe looks about to swap (hurt, or swapped in the
  last two rounds: `foeSwapChance`), since it sticks to whoever comes in; laying a hazard is worth more while the
  foe has creatures benched. Hard plays 48 futures an option (was 32: too few to tell a hazard's cost from the
  noise). Numbers: `HAZARD_SWAP_WEIGHT`, `DEBUFF_BONUS`, `HAZARD_LAY_BONUS`, `NUDGE_JITTER` in lib/combat/thinkingAi.ts 🧪.
  Since 2026-12-05 each imagined future is scored with the race on the field played to its end first (`raceEnd`,
  `RACE_WEIGHT`): the user watched a ranked rival's tank sit in a 40-round slugfest it was slowly losing ("everyone
  can see I'd win if we both just spam basic moves"), because eight rounds of chip damage weighed less than the
  swap penalty. Now it swaps to a teammate that wins the race, and still stays in one it's winning.
  **Since 2026-12-06 every level looks two rounds ahead at most** (`THINKING.depth` 2; 5, 8 and 12 before) and
  **swapping is the exception** (the user, after ranked matches of "constant swapping... they even wind up a mega
  smash and then swap... I think we should make it so that AI predicts the next move, not 8 ahead, at most the 2nd
  move ahead, so I can plan what creature comes in and what move it would use"): a swap is only weighed while it's
  losing the matchup on the field (`swapBelow`: Normal under 0.6, Hard and Master under 1, "lower level AI should
  swap less"), and never within `SWAP_COOLDOWN` 3 rounds of its last swap, while wound up or locked into a move, or
  when its best hit knocks the foe out this round (`maySwap`, lib/combat/teamBattle.ts: the greedy AI and the
  imagined futures follow the same rules). The race's long end is still seen through `raceEnd`.
  **Since 2026-12-23 it sees damage still to come** (the user: Master barely threw Bone Boomerang and undervalued
  Brittle Snap): before the race is read, the creature in front loses what's on its way (`pendingOn`): Bone Boomerangs
  in the air at it, and on a brittle one, the extra the foe's best melee hit would do. The quick read (`aiChooseSkill`,
  which both sides play in the imagined futures) hits a brittle foe with melee when that's now the bigger hit, and
  counts Brittle Snap as its hit plus the extra on its own next melee hit.
- ✅ **Enemies' moves** (`enemyMoves`, `ENEMY_MOVE_LEVELS` in lib/dungeon/run.ts): its core moves,
  as yours (and now and then a rare cripple move it was born with). From Lv 5 a hybrid's empty
  fourth slot holds its second style's heavy move. (Until 2026-11-12 foes drew more of their race
  kits as they levelled; the kits are retired, so foes no longer change with level beyond that.)
  🧪 The level is Claude's draft. A creature Klutz catches keeps the moves it fought with.
- ✅ **Foes' codex moves** (the user, 2026-11-13, decision 43; `foeCodexes`, `FOE_CODEX` in
  lib/dungeon/run.ts): from the Labyrinth on, every foe carries a codex move of its own race in its
  fourth slot, if it can learn one at the dungeon's rarity (the Labyrinth up to Uncommon, the Deep
  Labyrinth up to Rare, the Abyss up to Epic; rarer ones rarer, by the item weights). Some also carry
  one of another race, in place of their first-strike move (🧪 a third, half, two thirds), which the
  AI thinks of only half the time (`OFF_RACE_USE`) so foes don't play too sharply. Never Healing
  Blessing or Blood Sacrifice; at most one Choking Smog a room. None in the Encampment. Foes play
  their race move where it lands well and a core move where it's resisted, so you can read them
  (their moves aren't shown). Picks are seeded by the foe's own rolls. ⚠️ Divine and Geo have no
  codex at Common or Uncommon yet, so their Labyrinth foes carry none of their own race (the user
  adds three Uncommon moves, Beast, Divine and Geo, later; the Beast cripple fills Beast's gap for now).
- 🧪 Balance in general: the user tunes by playing, and fights against the AI (the balance lab, /simulator and the sim scripts went 2026-11-04). Their
  goals: rarity raises the ceiling but a Legendary must not always win; well-fitted, well-rolled
  gear should beat raw rarity within a band; good play should matter more than it does now.
  Present changes to creature stats or move numbers as options. Don't apply them unasked.

### Combat V2: races (✅ live since 2026-10-26)

How it came about, round by round: history.md.

- ✅ **Live rules** (`LIVE_RULES`, `setCombatRules` in engine.ts): races on (each move's own race),
  triangle off (`TRIANGLE_RULES` kept for tests), damage types off (`damageTypes: false`: Force /
  Pierce / Arcane are gone; a move is just its style and race). **Magic stays** as a third style.
- ✅ **7 races:** Undead, Divine, Beast, Underkin, Geo (elemental, not just stone), Humanoid, Toxic
  (was Pestilence; id `toxic`). Creatures have 1 or 2 (`SPECIES_RACES`, lib/creatures/racesV2.ts;
  the user's race pass is in; the user is fine with lopsided races). Colours (`RACE_INFO`): Undead
  bone grey, Divine light gold, Beast green, Underkin brown, Geo red, Humanoid blue, Toxic purple;
  **Neutral** (no race) slate grey (in code still `BALANCED_INFO` / `BALANCED_MOVES`).
- ✅ **Multipliers 2× effective / 0.5× resisted, two races stacking** (`RACE_EFFECT`: a double weakness ×4, a double
  resistance ×0.25; Big moves, the user, 2026-12-12: [balance-refresh-2026-11.md](../balance-refresh-2026-11.md) "Big moves").
  Until then: **1.25× effective / 0.8× resisted** (dual races multiplied), plus
  1.15× for a move of the creature's own race, once (`MATCH_BONUS`). The user picked these over
  1.4× / 0.75× (2026-10-26): the race edge drops from 74% to 68% of even duels, and gear a rarity
  better can make up for a bad matchup. The chart (`RACE_BEATS`, lib/combat/raceChart.ts) is Claude's
  rebalance of the user's draft: each race beats 3 and is weak to 3, with 4 mutual pairs.
- ✅ **35 creatures** (`CREATURE_TEMPLATES`, `ROSTER_V2` in rosterV2.ts), one per rarity per race;
  the older 25 as they were are `PRE_V2_SPECIES`, for tests of battle mechanics. V2 style changes
  are `V2_RESTYLE` (main % moved to the new style, total unchanged). The Cave Bat is now the **Cave
  Goblin** (same id `cave_bat`). The Deep Angler is a melee Battlemage. The Deep Angler, Rotgut Fly
  and Dust Sprite PNGs are mirrored.
- ✅ **The user's restyles (2026-10-27,** `RESTYLED_SPECIES`**):** Cave Goblin melee (Bruiser), Dust
  Sprite magic (Arcanist), Amber Wasp melee (Bruiser) and Beast / Toxic, Crystal Golem melee +
  magic (Battlemage), Tunnel Wyrm melee (Bulwark), Thunderhead magic + melee (Battlemage). 🧪 Their
  new %s are Claude's: each one's attack %s add up to the same as before, moved to the new style
  (hybrids split; Crystal Golem atk 20 / mag 14, Thunderhead mag 44 / atk 38). Ones players already
  own move over once on load (`upgradeStyle`, `styleSet`): defence and agility rolls stay, the
  roll's attack gain or loss goes on the new main style, and they go back to their new starting
  moves (codex moves of the old style no longer fit).
- ✅ **Archetypes** (`ARCHETYPE_INFO`, Claude's draft, approved): Bruiser, Bulwark (melee tank),
  Sniper, Skirmisher, Arcanist, Warden (magic tank), and hybrids Ranger (melee + ranged), Battlemage
  (melee + magic), Spellbow (ranged + magic). An archetype decides which style kits a creature draws
  from. Since the restyles: 6 Bruisers, 5 Bulwarks, 5 Arcanists, 7 Battlemages, 4 Rangers, and 2
  each of Sniper, Skirmisher, Warden and Spellbow.
- ✅ **Core moves** (the user, 2026-11-12, decision 40; lib/creatures/raceKitsV2.ts `CORE_MOVES`):
  every creature knows 3 moves in each style it fights in (a hybrid: both styles', 6):

  | | Melee | Ranged | Magic |
  |---|---|---|---|
  | Light (30 power, 20⚡) | Strike | Shot | Zap |
  | Heavy (55 power, 40⚡) | Smash | Power Shot | Blast |
  | First (35 power, 40⚡, always first) | Rush | Quickshot | Blink |

  ✅ **Since 2026-11-12 (decision 41) they're neutral:** no race and no own-race bonus, so the race
  chart counts only for codex moves (a starter has its own race move for the guided first fight, and Klutz's tour
  and the Bestiary say so). Until then: each landed as its creature's **main race** (`asRace`, its first
  race), with the match bonus, so the race chart decides every hit. Klutz knows all 9 and lands
  neutral. Two first-strike moves in one round: the faster goes first. 🧪 The heavy names are
  Claude's placeholders. Everything else comes from codexes; the user adds new moves next.
- ✅ **Retired 2026-11-12:** the race kits (84 moves: a 30 and 50 energy move, a quick attack and a
  precise move per race and style), the 24 older plain moves (Slash, Fireball…) and the dash and
  precise learnables (6). A saved creature that knows one has it replaced by its **closest core
  move** (light for up to 20 damage or precise, heavy above, first-strike for quick and dash; if it
  already has that one, the next core move it doesn't, so it keeps as many moves: `replaceRetired`,
  `RETIRED_MOVES`), once, when the save loads; retired ones it learned from codexes are dropped.
  Their codexes become others of the same rarity. The older moves stay in the code for the old
  species in tests (`PRE_V2_SPECIES`). The old haste spell Blink was renamed **Quickcast** (now retired).
- ✅ **Starting moves** (`STARTING_MOVES`): every creature is born with its main style's 3 core moves
  (light, heavy, first). The fourth slot needs a codex. Klutz starts with 4 (Strike, Smash, Rush, Shot).
  Saves from before 2026-10-26 went back to their 3 once (`upgradeMoveSet`, `moveSet` = 2).
- 🧪 Sim (2026-11-12, one-on-one at Lv 15, no gear, starting moves, 4,200 fights): fights went from
  7.1 rounds to 5.2 (the heavy move is now a starting move, and every hit gets the match bonus);
  6.1 with no match bonus. The side whose race beats the other's wins about 94% (97% before).
- ✅ **Guided first fight** teaches races (the user, 2026-10-31): your creature fights with its own
  moves against the Baby Cyclops thief, who has **no race** (the user, 2026-11-20: "he is neutral"; until then he
  took a race your moves beat, `thiefRace`, now gone). The lesson is your creature's own race: Klutz
  names it, says its own race's moves hit harder from it (the match bonus), and has you hit the thief with the one it
  knows (every starter has one, `STARTER_RACE_MOVE`, creatures.md; it glows), then says "see? extra damage" and lets
  you carry on. What beats what (the race chart) is for later. It can't knock you out, but it's a long fight
  (the user, 2026-11-20: "put up a bit of a fight… 1 or 2 potions"): `THIEF_HP_MULT` 5.5 🧪, about 15 rounds, and about
  150% of your health in hits, so Klutz hands you two Lesser Potions as you go in (`TUTORIAL_POTIONS`, topped up to two)
  and, below 40% health (`TUTORIAL_DRINK_AT`), tells you to drink one, the Bag button glowing. Never a loss.
  Bosses (the Cyclops, the Hydra, the Warden's pack) have no race, so no party is hard-countered.
- ✅ **UI:** moves show their race; tablets are cut in their race's stone with a big style icon
  (impact / arrow / bolt). Cards show race squares under the sprite (not the style); creature
  windows and name plates show races spelled out. A hit says **EFFECTIVE!** or **RESISTED**. A move's
  (i) says how its race lands; no hint on the tile. The Bestiary's "How fights work" has the race
  chart and a calculator; Labyrinth fights have a race chart button (▲▼).
- ✅ **Style colours in a fight** (the user, 2026-10-30; `STYLE_COLOR` in components/BattleScreen.tsx):
  as a move is used, its name in the note at the top ("Foe's Moss Wolf used Gore") and the damage it
  does are in its style's colour: red melee, green ranged, blue magic (a precise or crippling hit's
  number keeps its own colour). Under the damage: EFFECTIVE! / RESISTED for its race, WEAK SPOT! for a
  boss's weak spot.
- 🧪 Soul stone pools for the six new Rare+ creatures are Claude's drafts.
- 🧪 Sim of the live roster (2026-10-26): spread within a rarity 3.3 (was 6.3); the race edge wins
  72% of even duels; swapping no longer pays (50%).
- ❓ `MOVE_RACES` gives the cripple moves draft races (Cripple Beast, Crippling Shot Humanoid,
  Hobble Hex Toxic). Race move rules beyond the core moves are open.

### The 2026-11 codex moves (decision 41)

✅ Built 2026-11-13. The user's 29 moves (names and what they do); Claude's numbers and learners, by
race and by how the creature looks (not race-locked), in `lib/creatures/codexMoves.ts`; they're
special moves, so their codexes come from scans, chests and librarians by rarity. Each lands as its
own race (`asRace`) and gets the own-race bonus for a creature of that race. 🧪 Numbers are Claude's,
from two sim rounds (3v3, Lv 5–30, Normal AI; the reports were published pages): most move a fight
by −3 to +5 points of win rate. Big hits use a damage multiplier (`mult`), not big power, because
power counts for less as attack grows.

- ✅ **The user's v2 codex review** (2026-11-16, the spreadsheet `codex-creatures-review v2.xlsx`):
  who can read each codex is now the user's list, for every codex but the three anyone can read
  (Cripple, Crippling Shot, Hobble Hex), Meditate and Brace: `learners` on each move, race codexes
  too (`raceMovesFor`). The Divine blessings (Divine Strength, Arcane Channel, Sureshot Blessing)
  are for anyone now, not by style. Races: Dark Seal lands Divine (was Undead; Undead again since 2026-11-20, the user), Impale Geo (was
  Underkin), Caltrops Humanoid (was neutral), Hobble Hex neutral (was Toxic). Mirage lasts 5 rounds
  (was 3). A creature that loses a codex move it had learned can no longer use it.
- **Rarity:** Common: Whiplash, Nibble, Crystal Armour, Poison Dart, Headbutt, Slap, Cleansing
  Water, Rock Toss (the user, 2026-11-20: Underkin's basic hit, ranged, 10 power (8 until 2026-11-25), 20 energy, no effect; learned by
  the Underkin creatures; the name is Claude's). Uncommon too: Blessed Bolt (the user, 2026-11-20: Divine's basic hit, ranged, 30 energy; 15
  power 🧪; learned by the Divine creatures). Nibble: +10% each time in a row, up to 10 times (+100%; the
  user, 2026-11-20; it was 5, +50%). A move with no damage (Caltrops, Crystal Armour…) shows as Utility
  everywhere, never by the style it's filed under (`isUtility`; Caltrops showed as Magic). Uncommon: Nullifying Voice, Vampiric Bite, Ambush, Bolas Shot, Enfeeble, Razor
  Arrows. Rare: Smoke Bomb, Obsidian Arrows, Septic Shock, Sun Blaze (Epic until 2026-12-12), Emulate, Voltage Surge, Flame
  Body, Haemorrhage, Soul Snatch, Bone Javelin, Force Push. Epic: Smite, Implode, Fissure, Mega Smash (Rare until 2026-12-12: the user swapped it with Sun Blaze), Caltrops (Uncommon until 2026-11-24; the user, after
  watching the ranked rivals walk onto them every swap: they last the whole fight and had no answer). ✅ Legendary (the v2
  review): Choking Smog, Haunting Scream. Legendary codexes cost 2,500 gold at a librarian
  (`codexPrice`), come from a library's bookcases 1 in 100 (`CODEX_ODDS`) and the other places
  every codex does, and are never on foes (no dungeon goes past Epic). The Choking Smog codexes
  found while it was Epic were taken back on load (the user, 2026-11-16; `dropTakenBack` in
  lib/save.ts); creatures that had already learned it keep it.
- **Clouds** (`GroundEffect` "cloud", lib/combat/battle.ts): Choking Smog, Implode and the Hydra's
  breath. Whoever stands in one is poisoned (10% a round for Smog and Implode), and keeps it 1–3
  rounds after it leaves or the cloud clears; the Hydra's poisons only as a creature comes in, for 20
  rounds. Toxic creatures and warded ones (Crystal Armour) aren't touched. Clouds don't stack (a new
  one replaces the old). Blood under a cloud (a Blood Sacrifice pool, Haemorrhage's) is soaked up: the
  blood goes and the cloud is 50% stronger. Cleansing Water washes the cloud under your team away,
  Flame Body burns only your own team's, Emulate burns the one under the target: it hits double, and the cloud goes up in flames for one more tick of it, as fire (so Toxic creatures take it too; the user, 2026-11-13).
- ✅ **Caltrops and Force Push** (the user, 2026-11-24): caltrops lie under the foes for the rest of the fight (10% of max
  HP from each creature that comes in), and nothing but Force Push moves them: a Rare Geo codex (magic, 5 power, 40
  energy since 2026-11-25, 60 before; learned by the Geo and the magic-looking creatures) that hits, shoves the caltrops and any cloud off your
  side (blood and gore stay), and hurls the caltrops at the target for 10% of its max HP, past armour. Without
  caltrops under you it's just the small hit. ✅ (the user, 2026-11-24) Caltrops hurt the Cyclops's hands as they
  tear free (each steps in for 10%), but never its Eye, which floats (`bossOnFoot`, bossAi.ts); the Hydra's heads and
  the Minotaur never come in after the start.
- ✅ **A creature knows only the moves in its slots** (the user, 2026-11-24: "moves a creature used to know should
  be removed"; option 1). Its Moves tab is the 4 slots and nothing else: no list of other moves to swap in. Reading
  a codex puts the move in a free slot, or in place of one you pick (and confirm), and the move it replaces is gone
  for good; codex moves are tagged in their slots. A save from before kept its born moves and every codex move
  beside its chosen slots: on load those are cut to the slots (`pruneMoves`, lib/creatures/instance.ts; `learned`
  becomes the slot moves that came from codexes). Klutz the same. Ascension carries the codex moves still in its slots.
- **Poison** keeps whichever has the most left (dose × rounds); a new one never shortens it.
- **Bleed** (Obsidian, Razor Arrows): until it leaves the field; Undead don't bleed. Since the
  2026-11-25 retune Obsidian Arrows is the sure slow bleed (always, 6% a round; was 10%) and Razor
  Arrows the gamble (25%, 10% a round; was 50%). **Weaken**
  (Nullifying Voice, Haunting Scream's fallback): an attack style, or all, down. **Ward** (Crystal
  Armour): clears its statuses, then none stick (cripple, poison, venom, bleed, seal, weaken, soak,
  fear) for 3 rounds. **Haunting Scream:** 70% the target flees for a random teammate, who doesn't
  act that round; otherwise its attacks are halved for 5 rounds (3 until 2026-11-25). **Smoke Bomb:** after its hit it swaps to its best matchup (in the game the player
  will pick: 🧪 for now it's chosen for you). **Mega Smash** winds up (paying 50), then can only
  strike or swap; the strike is free and still regains 30. **Fissure** hits every foe on the field
  (like Bombard). **Implode** goes last; if it acts, the user falls.
- ✅ **The user's third batch** (2026-11-19; moves, learners and rules all the user's, the learners
  ticked on a published page): Common: Flame Spit (ranged, Geo, 20 energy, 5% to burn), Claw (melee,
  Beast, 20, plain). Uncommon: Cursed Claw (melee, Undead, 40; if it strikes first, 10% the target
  is struck with Haunting Presence's fear and loses its attack). Rare: Bounce (melee, Beast; Smoke
  Bomb's 5 power, 40 energy, 3-round cooldown, but not first, and the player picks who comes in:
  `swapTo` on the attack, a "Bounce to…" panel on the battle screen; the AI gets the best matchup).
  Epic: Stalactite (ranged, Underkin, 50 energy and 2× a heavy hit since 2026-11-25 (65 and 1.5× before: it went unused), no cooldown). Legendary: Curse
  (magic, Undead, 60 energy, no hit, 3-round cooldown since 2026-11-25). "Usual damage" is the core moves' half a power per energy.
  🧪 Not simmed yet.
- **Burn** (Flame Spit): like poison, 5% max HP a round for 3–5 rounds, on the bench too, and the
  one with more left stays. Geo are immune. It can sit alongside poison, but not bleed: a burn puts
  out a bleed, and a new bleed puts out a burn (Claude's default for that way round; the user asked
  for burn over bleed). Cleansing Water washes burns off too (Claude's call).
- **Curse:** the target takes a power-6 magic hit (power 10 until 2026-11-25: it won 93% of mirror fights) each round for 2–3 rounds (worked out when cast:
  the caster's attack against its defences, races counted; on the bench too). Each time a cursed
  creature swaps out (any swap: a choice, Smoke Bomb, Bounce, Haunting Scream), 60% it passes the
  curse to a random benched teammate, not the one coming in, which takes it fresh; it keeps its own.
  It never stacks: catching it again restarts the clock. A ward keeps burn, curse and fear off.
- **Smite and Ambush** were retired kit moves' names: an old one in a save is wiped once
  (`wipeReusedNames`, `codexSet`), its slot getting its next core move; the names are the new moves'.
- 🧪 Round 2 (core moves neutral): Healing Blessing +21, Rabid Bite +13 at 50 energy (+8 at 70),
  Obsidian Arrows +10, Implode +7; Choking Smog as first drafted +35 (the user's foe-only version is
  built, not yet simmed). Cripple was weak (Cripple 0, Bolas +3, Enfeeble −2); at a 50% stumble +2 to +4 over 3 rounds, so the user made it 3–5 rounds at 50% (Enfeeble kept to 3, Erupt's chance kept at 25%).

- ✅ **The 2026-11-25 retune** (the user, from the codex move audit in docs/two-styles-sim-2026-11.md: every
  learnable move's facts and a 40-fight mirror sim; a rarity is a band of overall strength, so an Epic should
  beat a Rare, and nothing moves up a rarity: weaken in place, and bloat Rare rather than Epic). Weakened:
  Curse's tick power 10 → 6 and a 3-round cooldown (power alone did little: the tick is mostly the caster's attack);
  Healing Blessing heals 30% every 5 rounds for 50 energy (was 60% every 3 for 40); Obsidian Arrows bleeds
  6% a round (was 10%; still sure); Razor Arrows' bleed chance 50% → 25%; Headbutt's recoil 20% → 35%. Cheaper:
  Stalactite 65 → 50 energy and 1.5× → 2× a heavy hit, Impale 80 → 60, Erupt 70 → 60, Force Push 60 → 40,
  Brace 50 → 40, Cleansing Water 60 → 40, Whiplash 50 → 40, Choking Smog 90 → 75. Up: Rock Toss 8 → 10 power
  (Claw's), Haunting Scream's fallback weaken 3 → 5 rounds. The three cripples stay three separate Uncommon codexes at the same power (the
  user: a core, early mechanic). No codex changed rarity, so the registry's rules stand.

### The Mythiclaw's moves (the user, 2026-11-26; decision 68)

🧪 Built 2026-11-26. Names, rarities, races and what they do are the user's; the numbers are Claude's (`HORN_RUSH_AGILITY`,
`SPIRIT_BLADE` in lib/creatures/codexMoves.ts); learners are the user's ticks (2026-11-26, claude.ai/artifact/WVjJX83GUwcay7D1UzW9Yg).
  The Mythiclaw reads Horn Rush and Leg Sweep but not Spirit Blade (the user: "Horn Rush was its move; Spirit Blade is just an
  Epic melee move, as Epic needed another melee").
- **Horn Rush** (Rare, Beast, melee, 20 power, 50 energy): a melee hit that swings with **60% of its agility** in place of
  its melee attack (`agilstrike`, lib/combat/engine.ts calcDamage), still against melee defence. Why 60%: with gear, agility
  runs 1.6–1.8× melee attack on every creature, tanks included (Rare gear, Lv 25: Cinder Husk 54 attack / 94 agility,
  Gravewarden 22 / 64), so all of it would hit about twice as hard as any melee move. At 60% a fast melee creature's Horn Rush is
  about its own attack (0.9–1.25×), while a tank's or a caster's weak melee gets 1.2–1.9× (2.9× the Flame Imp's): the user gave it
  to horned and stony beasts (Ironhide, Rust Beetle, Crystalback, Crystal Golem, Tunnel Wyrm, the Mole Hag, the Flame Imp).
  Whiplash's +50% agility raises it; a slow or a cripple lowers it (`slowedAgil`).
- **Leg Sweep** (Common, neutral melee, 10 power, 30 energy): 30% chance the target loses 30% of its agility for 3 rounds
  (status `slow`; no stumble, unlike a cripple). A new sweep restarts it; it multiplies with a cripple; a ward keeps it
  off and Slap wipes it.
- **Spirit Blade** (Epic, Divine, melee, 20 power, 60 energy): each hit adds **6% of the target's max HP** (3% on a boss),
  past armour, brace and race. **Locked in:** it swings 3 rounds running (status `locked`; only it or a swap can be
  chosen), paid once; swapping out ends it. Strong against walls (their HP % swells their HP), and the counter is real:
  the foe can swap in a fast hitter while you can't change move. The AI counts the 6% when it weighs moves.

### The healing moves (the user, 2026-12-01)

🧪 Built 2026-12-01. Names, races and what they do are the user's (and Lick Wounds' rarity, heal and cooldown); the
other numbers and rarities are Claude's (`LEACHING_VINES`, `FEAST_HEAL`, `LICK_HEAL` in lib/creatures/codexMoves.ts).
Learners are Claude's draft for the user's tick chart. All three heal through Absorbent Skin (doubled).
Simmed (two identical Rare teams of three, Lv 16, Rare gear, Normal AI, the move in one side's fourth slot, 60 fights,
±12 points): Vampiric Bite 67% and Healing Blessing 88% as yardsticks; Leaching Vines 60% (at 60 energy 58%, at 25
power 50%), Feast 72%, **Lick Wounds 90%** (the strongest of them, as a Common: long AI fights flatter heals).
- **Leaching Vines** (Uncommon, Geo, ranged, 20 power, 50 energy): heals 30% of the damage it does. Vampiric Bite's
  heal at 10 less energy: at 60 it came out under Vampiric Bite and was used half as often.
- **Feast** (Uncommon, Beast, melee, 25 power, 60 energy since 2026-12-06 (50 before: it out-hit Vampiric Bite for less energy and carried the bigger heal; the user: "making it 60 energy so its actually used as a big finisher")): if it knocks the target
  out, it heals **30% of the fallen foe's max HP**. The greedy AI counts that heal when Feast would finish the foe.
- **Lick Wounds** (Common, Beast, utility, 40 energy, 5-round cooldown since the sim (4 simmed at 90%; the user: the hit
  that round still lands, and it heals only itself)): heals 30% of its max HP at once and stops
  its bleeding. It costs the turn.

### The 2026-12 codex moves (✅ the user, 2026-12-05; decision 75)

Twelve more codexes, the user's names, styles, races, rarities and what they do; Claude's numbers on the usual curve
(half a power per energy, a multiplier for big hits), drafted in [codex-moves-2026-12-draft.md](../codex-moves-2026-12-draft.md)
and built the same day. Learners are the user's ticks (the tick chart claude.ai/artifact/McU1x7yexTrZ1NGJEDrLH8; Hunter's
Mark kept Claude's draft list). In `lib/creatures/codexMoves.ts`; how they play in lib/combat/battle.ts. 🧪 Not simmed:
the user asked for them live to play-test.

- **Reckless Swing** (melee, Beast, Uncommon; 25 power, 40 energy, 1.5×): lands only 70% of the time; a miss costs the
  user half of what the swing would have done, worked out as the hit would have been.
- **Barrage** (ranged, Humanoid, Rare; 8 power a hit, 50 energy): 3 hits on the one target, then a 4th 50% of the time, a
  5th 30%, a 6th 10%, a 7th 5%, each rolled only if the last landed (3.67 on average). Each hit is its own hit (its own
  5% precise, Perfectionist, Toxic Skin and Spiked Plating in turn), paid once; a flurry stops when the target falls.
  **The old Barrage is Bombard now** (the Humanoid race move, hits every enemy on the field: `RENAMED_ONCE`, read once
  by a save's `moveSet`, in slots, learned lists, codexes and discoveries; the rivals' rosters renamed too).
- **Hunter's Mark** (utility, Humanoid, Common; 30 energy): the target is marked: Humanoid hits on it (a Humanoid
  creature's, or a move landing Humanoid) do +25% for 5 rounds, 3 on a boss. It goes when the target leaves the field;
  a ward keeps it off; casting again restarts it.
- **Hail of Blades** (melee, Divine, Rare; 8 power a hit, 50 energy): 2 to 5 hits, any count as likely.
- **Roar** (utility, Beast, Common; 30 energy, 5-round cooldown): the target's attacks (all styles) are halved for 2–4
  rounds. The longer of two weakens stays.
- **Ice Spike** (ranged, Geo, Uncommon; 25 power, 40 energy): a plain hit.
- **Reflect** (utility, Divine, Rare; 40 energy, 3-round cooldown): goes first; for the rest of the round any status
  aimed at it (poison, venom, bleed, burn, cripple, slow, seal, weaken, soak, fear, curse, a mark, brittleness) lands on
  whoever sent it instead, scaled to the sender's HP, and a poison cloud under it breathes on the foe in front. A warded
  sender still keeps them off; immunities hold (Toxic, Geo, Undead, Unstoppable Force). Damage effects (blood, curse
  ticks already running) aren't reflected.
- **Sun Blaze** (magic, Geo, Rare since 2026-12-12, Epic before; 25 power, 60 energy): winds up a turn, then strikes for 3× (free, still regains
  energy), as Mega Smash (2.5×, Epic since 2026-12-12) does.
- **Frost Armour** (utility, Geo, Common; 30 energy, 5-round cooldown): its three defences +50% (`guardOf`, engine.ts)
  this round and the next; as it runs out at the end of the second round the armour shatters on the foe in front for a
  power-10 ranged Geo hit from its own ranged attack. Swapping out loses it (no burst).
- **Soul Swap** (utility, Divine, Epic; 60 energy): the two creatures on the field trade soul stones for the rest of the
  fight (the stone is on the fighter: `soulStone`); one with no stone gives nothing, and against a boss it only costs
  you; nothing happens if neither has one. Using it again trades back.
- **Backstab** (melee, Underkin, Common; 10 power, 20 energy): a plain hit, but when the foe swaps out it strikes the
  one leaving before the swap, 2.5× (`backstabBeforeSwap`; then it has acted for the round). One bouncing out (Bounce)
  that it beats to the blow takes 2.5× too; Smoke Bomb is gone first. Its own fear or stumble still stop it (then it
  attacks in its turn as usual).
- **Brittle Snap** (magic, Geo, Uncommon; 15 power, 40 energy): the target turns brittle: the next melee hit on it does
  +50% and clears it; magic and ranged hits leave it. It stays on the bench; a ward keeps it off.
- **Reused names:** Hunter's Mark, Ice Spike and Backstab were retired kit moves' names (like Smite and Ambush): an old
  one in a creature saved before today is wiped once (`REUSED_NAMES_BY_SET`, `CODEX_SET` 2; from Klutz by `moveSet`).
- Attack effects: drafts from the approved set (`MOVE_FX`; Ice Spike the stalactite in frost, Sun Blaze the biggest
  burst in fire, Soul Swap a ghostly drain then an aura on the user), to review in /lab/fx.
- Tests: tests/codexMoves2026-12.test.ts.

### The 2026-12-13 codex moves (✅ the user, 2026-12-13; decision 82)

Seven more codexes: the user's names, styles, races, rarities and effects, and, from the tick chart
(claude.ai/artifact/TePMUaa3yJW2wgKzyRHZFP), the learners and the power and energy; the rest of the numbers and the
readings are Claude's draft ([codex-moves-2026-12-13-draft.md](../codex-moves-2026-12-13-draft.md)), built as drafted
because the user left its questions open (🧪 to play-test). In `lib/creatures/codexMoves.ts`; how they play in
lib/combat/battle.ts. Not simmed.

- **Bloodthirst** (melee, Underkin, Rare; 35 power, 45 energy): if it knocks out the foe in front, the swing waits
  (`BattleSide.thirst`) and lands on the replacement as it comes in (`sendInReplacement`), full strength, worked
  out afresh against the newcomer's defences and races. It doesn't chain a third time; nothing follows a boss part, a
  partner, a knockout by anything else, or a fight that's over.
- **Life Swap** (utility, Divine, Rare; 40 energy): the two on the field trade HP % (20% against 90%: you go to 90%,
  they to 20%; never below 1 HP). **Once a fight** per creature (`Skill.once`). A boss's life is out of reach
  (energy spent, nothing happens). Not a status: a ward or Reflect doesn't stop it.
- **Smell Weakness** (utility, Beast, Common; 20 energy): the target's lowest defence (melee, ranged or magic, as it
  stands) is marked on its card (👃 and that style's weapon) for the rest of the fight, bench included. Information
  only; the AI never needs it.
- ✅ **Stat stages** (the user, 2026-12-18; `STAT_STAGES` = 3, `stageUp` / `stageDown` in engine.ts): every stat change, up or
  down, stacks to three stages, each use taking a stage at its own size, so a weaker one still fills a slot; a fourth does
  nothing. Ups add (Whiplash +50% three times: +150%); downs take their share of what's left (three 50% slows leave 12.5%).
  Covers the attack boosts and weakens (their ladders: 175 / 250 / 300%, 60 / 40 / 20%), Whiplash's agility, Voltage
  Surge (four stages till then), Corrosive Soak, Frost Armour's guard, Leg Sweep's slow and Cull. A cripple has no stages: it
  halves whatever speed the creature has after its boosts and slows (a new one replaces it), and slows stack on top of it.
  Swapping out (or a Slap) clears them, as before.
- **Substitute** (utility, Humanoid, Common; 40 energy): a swap made with a move, with the swaps (before attacks; the
  one coming in takes the foe's hit), to the teammate you pick (the Swap list, as Bounce). The newcomer takes on
  `SUBSTITUTE_SHARE` (half) of each stat change the one leaving had: attack boosts (175% → 137.5%), Whiplash's
  agility, Voltage Surge, Cull, haste, a weaken (60% → 80%), soak, slow, Frost Armour's guard; a cripple comes over as
  a slow. A half step sits between ladder steps: the next buff or debuff climbs from the bottom. A ward keeps the
  downs off. Sealed or alone: the energy's spent and no one comes in. Backstab strikes it as it goes.
- **Copycat** (utility, Beast, Epic; 40 energy): goes first; each of the target's stat increases that beats its own
  becomes its own till it swaps out (attack boosts at their ladder step, Whiplash's agility, Voltage Surge, a haste,
  Cull's). Not the one-round guards (Frost Armour, Brace). Nothing to copy: energy spent.
- **Cull** (melee, Underkin, Rare; 55 power, 50 energy, 3-round cooldown, the user): each knockout with it adds
  `CULL_GAIN` (+50%) to its melee attack and agility, up to three stages since 2026-12-18 (no cap till then; `cullOf`, engine.ts; Horn Rush gets it
  once, through its agility), wiped on a swap or a Slap. Melee defence is untouched.
- **Crystal Focus** (utility, Geo, Uncommon; 30 energy): till it swaps out, Barrage's 4th to 7th hits roll on
  `FOCUS_ODDS` (75 / 55 / 30 / 15%, from 50 / 30 / 10 / 5: about 4.3 hits from 3.7) and Hail of Blades rolls 3–5 (from
  2–5). Spirit Blade's swings are fixed and don't count. Learners: mostly those who can learn Barrage or Hail of Blades.
- Attack effects: drafts from the approved set (`MOVE_FX`), to review in /lab/fx. Tests: tests/codexMoves2026-12-13.test.ts.

### The 2026-12-22 codex moves (✅ the user, 2026-12-22; decision 88)

Eleven more codexes: the user's names, styles, races, rarities, effects, power and energy (draft doc
claude.ai/artifact/45bq1XFWnFdyKhSbGuhDzQ; Cave-in at Impale's 80, Judgement 85 and melee, Venom Strike 35 energy, the
user's edits), and the learners from the tick chart (claude.ai/artifact/QvqxCzmEFfkbb6ufnbo2dc). The draft's
answers were confirmed by the user for Countdown, Bone Boomerang, the Harpoon and Judo Throw; the rest are as drafted
(🧪 to play-test). In `lib/creatures/codexMoves.ts`; how
they play in lib/combat/battle.ts. Not simmed; the AI plays them through its look-ahead, with nothing written for them.

- **Fire Bolt** (magic, Humanoid, Uncommon; 40 power, 30 energy; 45 till 2026-12-23, trimmed by the user after it won 63% against Brittle Snap with Master on both sides): `FIRE_BOLT_IGNITE` (10%) to set a poison cloud
  under the target alight, as Emulate does (this hit ×2, the cloud burns away). A fire move (`FIRE_MOVES`): an Inner
  Fire feeds on it, and it burns off the Brood Mother's silk.
- **Judo Throw** (melee, Humanoid, Common; 25 power, 30 energy): goes last (with Implode); then the target is thrown
  out and a random teammate comes in, as the Minotaur's Kick (a seal doesn't hold; not a boss).
- **Mud Bolt** (magic, Underkin, Common; 30 power, 20 energy): a plain hit.
- **Bone Boomerang** (ranged, Underkin, Uncommon; 80 power, 40 energy): no hit when thrown. It flies at the foes' side
  (`BattleSide.boomerangs`) and lands at the end of a round 2–5 later (`BOOMERANG_ROUNDS`), before the ground bites, on
  whoever is in front then: its damage worked out from a copy of the thrower as it was when thrown (boosts and debuffs
  then), against the target's defences and races. Several can be in the air; one still lands if its thrower has fallen.
  Nobody in front: it falls to the floor.
- **Conjure Cave-in** (magic, Underkin, Epic; 80 power, 45 energy, 2-round cooldown): a sure seal for 1 round.
- **Bone-barb Harpoon** (ranged, Underkin, Legendary; 75 power, 45 energy, 2-round cooldown): a random living foe off
  their bench is dragged in (the one in front goes back, sealed or not; the ground greets it), then takes the hit.
  Nobody on the bench, a boss, or a side with two on the field: it hits the one in front. The first Legendary move
  with power.
- **Jungle Echo** (magic, Beast, Common; 35 power, 30 energy): Nibble's build-up, +10% each use in a row up to +100%.
- **Venom Strike** (Venom Orb for its first day; a save's Venom Orb reads as it, `RENAMED_MOVES`) (magic, Toxic, Uncommon; 45 power, 35 energy): 5% to poison (5% max HP a round, 3–5 rounds), Flame
  Spit's numbers.
- **Toxbomb** (magic, Toxic, Rare; 35 power, 40 energy, 3-round cooldown): hits every foe on the field and marks each
  (💣 `toxbomb`, 2 rounds, `TOXBOMB.within`; a ward keeps it off). A marked creature that faints, by this hit or
  anything else in that time, leaves Implode's cloud under its team (10% a round for 3–5 rounds).
- **Judgement** (melee, Undead, Rare; 85 power, 40 energy, 4-round cooldown): a plain big hit. (A retired Divine kit
  move had the name; it was deleted, the user's call: a save that still knew it now knows this one.)
- **Countdown** (utility, Undead, Rare; 25 energy): a count of 3 (`COUNTDOWN_FROM`) on the foes' side, shown over their
  floor (⏳, a ground effect that nothing clears or smothers). Each Countdown from any of your creatures takes 1 off;
  at 0 the foe in front faints and the count goes. A boss pays it no heed.
- Attack effects: drafts from the approved set (`MOVE_FX`), to review in /lab/fx. Tests: tests/codexMoves2026-12-22.test.ts.

### Attack effects on screen (✅ the user, 2026-12-02)

- Every move plays an effect in the fight: the user's approved map (`lib/fx/moveFx.ts` `MOVE_FX`, tested in
  tests/moveFx.test.ts: every move in the game is on it). A move missing from it plays its style's effect
  (melee Smash, ranged Shot, magic Orb). The art: docs/design/art.md, "Attack effects".
- **One at a time, in the order they happen:** a round's events already play step by step (BattleScreen
  `playOut`); each move's step now lasts as long as its effect (`moveFxMs`, plus a short beat), so the first
  attacker's effect finishes before the second one's starts. A move with a second effect (Vampiric Bite's
  drain, Voltage Surge's aura) plays them back to back in its step.
- components/BattleFx.tsx draws it over the stage, between the sprites tagged `data-fx-spot`; the target
  flinches when the effect reaches it (a shot once it has flown: `fxHitMs`). What lies under a side (a poison
  cloud, Blood Sacrifice's pool, Haemorrhage's blood) is drawn with the Toxic Cloud and Blood Pool loops
  (components/GroundEffects.tsx).

### Planned

- 📌 More effects: vampirism, curse/blind, fear (blocks swapping). More moves from encounters,
  drops or daily quests.
- ❓ Making agility do more (e.g. a dodge chance): mentioned, needs the user's decision.

### ✅ The New stats (V2): the game's rules for everyone since 2026-12-19

⚠️ This passage wins over the older damage maths above (subtracted or ratio defence, gear × a creature's %s): those are
today's rules only in the labs that compare the two (/lab/statmodel, /lab/brood). The game plays the locked-identity stat
model everywhere (lib/combat/statModel.ts `STAT_MODEL_RULES`, set by components/GameScreen.tsx, the Labyrinth's page and the
ranked rounds' worker lib/pvp/roundWorker.ts): defence divides damage (power × attack ÷ defence × `DIVIDE_K` × the level
scale), a hit's bonuses add, bosses a few levels higher. It was the Testing account's switch from 2026-12-15; the user, 2026-12-19,
"push v2 live": every fight, a Labyrinth run started before then included (its saved `statModel` flag is no longer read);
the switch went, leaving the Testing account's extras (lib/statModelSwitch.ts); a new ranked season began, everyone at 1000
(supabase/migrations/20261219150000_ranked_new_season.sql). The rules (the user, 2026-12-17 on):
- a creature's birth rolls are a % of its own stat (a +12 roll is +12%), as on its card;
- a weapon adds its true rolls, a roll point a stat point; armour a % of the creature's own stat (`ARMOUR_PCT`: 0.44% defence,
  0.553% agility, 0.306% HP a roll point); item views show both (`gearStatShown`);
- a weapon's HP is flat HP, `STAT_TUNING.weaponHp` a roll point, the same at every level (the user, 2026-12-20: "keep HP and
  reduce the HP of creatures", "keep flat"; from 2026-12-17 it had counted for nothing, so tanks would carry some damage, with
  every creature's own HP ×1.135, `HP_FROM_WEAPONS`, instead). That ×1.135 now stays only on the Labyrinth's foes and bosses,
  who fight without gear (`foeToStatModel`). Flat can't match the old ×1.135 at every level: a Common weapon's ~17 HP is a big
  share of a Lv 5 creature's ~130, a Legendary's ~45 a small one of a Lv 50's ~965 (shields roll about twice that). 2 a point
  (64 simulated players' first four hours each at 1.5, 2 and 2.5, and ranked against the rivals: all close; 2 nearest the day
  before, the Cyclops beaten as often, ranked wins 66% as before, matches 25.8 rounds against 27.4);
- a creature's own attack, defence and agility are ×2 (`BASE_SCALE`), HP not, so it keeps its weight against true rolls;
- a double race weakness is ×3, not ×4 (`RACE_DOUBLE`; one weakness ×2 as ever; ×3.45 with a move of the attacker's own race);
- the bosses a few levels up (`STAT_TUNING.bossLevels`: Cyclops Lv 22, Hydra Lv 30 (pinned with a Lv 15 team, where players reach her), Minotaur Lv 50, Brood Mother Lv 54, re-pinned
  2026-12-17 to today's odds), the Brood Mother's own HP ×1.5 on top (`bossHp`; the user: her brood needs time to heal her), and the Minotaur's ×1.25 (the last
  challenge before the hardcore runs: from full HP Craig's team beat him 10% of the time today, 28% at ×1.25; in whole runs at
  ×1.5 Testing's team won 26% of the times it reached him against today's 67%, so ×1.25);
- room foes wear no gear in the fight (it stays their loot): their own stats ×1.2, HP ×1.1, a level within ±2 of the room's, and
  one codex move their level allows, power 60 at most (`FOE_V2`);
- in the Encampment, room foes are 4 levels higher (`FOE_V2.levelUp`; without gear, Lv 1–5 foes fell far behind a new
  player's weapon: simulated first hours cleared 95% of Encampment runs, 61% at +5, today 59%; +4 since 2026-12-20, when
  weapon HP came back flat and gear was locked by level: 64 simulated players cleared 44% in their first hour, 49% the day
  before, the Cyclops beaten in four hours about as often);
- in the Hydra's run, room foes are 4 levels higher (whole runs with a Lv 15 team: 83% reach her, 17% die on the way, today 80% / 20%);
- in the Brood Mother's run, room foes are 7 levels higher (whole runs: 67% reach her, 33% die on the way, today 68% / 33%);
- in the Minotaur's run, room foes are 7 levels higher (`FOE_V2.levelUp`; Lv 20–35 with the ±2, today 15–26: whole runs then
  reached him about as often as today's), and 70% of them open the fight with their style's priority move (Rush, Quickshot, Blink), learning it
  if they must (`OPENER_V2`, `withOpener`; the user, 2026-12-17: harder on the way to the last challenge before the hardcore runs);
- pace pinned on the overnight sims of 2026-12-17: `DIVIDE_K` × 1.15, the level scale's power 1.0; rarity's only bands are the
  roll budgets (Common 60 … Legendary 150), every roll point counting the same (`gearRarity` 0: the user, V2 doesn't copy
  today's gear gaps);
- Klutz (`KLUTZ_V2`): his own stats are 80% of an average Rare creature's at his level, and each point he's spent adds 0.5% of
  that Rare's stat, so a point is worth as much at any level; re-picking his points is free for now (`RESPEC_FREE`, lib/klutz.ts;
  back to the cost when the user says). Simmed hunts
  in Epic gear win about as often as today's (all-in builds and Legendary gear not simmed yet);
- the Testing account's extras in Settings (this device only): level caps, your creatures fighting the Hydra's run at no more
  than Lv 15 and the Minotaur's at Lv 30 (`TEST_LEVEL_CAPS`, their levels untouched), to feel those runs at the levels players
  reach them; and the 🛠 Admin log (`codex_creatures_adminlog_v1`), every fight's 📜 Log the Admin window
  (components/HitWhyLog.tsx): why each hit was its size.
