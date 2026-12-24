# Creatures, levels and XP

Authoritative for species, rolls, cards, cages, soul stones, levels and XP. Part of the [game design index](../design.md); status tags (✅ 📌 🧪 ❓ ⏸ ✗) are explained in [docs/README.md](../README.md#status-tags). **The code is the truth for numbers:** if this file and a constant disagree, trust the code and fix this file.

Moved here word for word from design.md on 2026-11-09 (the original is in [archive/2026-11-09](../archive/2026-11-09/design.md)); section numbers are kept, so references like "design.md §N" still find their place.

## 4. Creatures

- ✅ 47 scannable species (the Labyrinth Sprite, 2026-11-26, made 45; the Mazziki and the Tribal Marksman, 2026-12-05, 47) (`CREATURE_TEMPLATES`, lib/creatures/creatureData.ts and rosterV2.ts): the 35 (7 races × one of
  each rarity) and the user's 9 picks of 2026-11-26 (decision 66): Skinwing, Gutsnout, Grub Keeper (Commons), Mole Hag,
  Gloom Gnome (Uncommons), Cinder Husk, Troglodyte Brute, Gravewarden (Rares), Hexed Puppet (Epic); chosen from 50 drafts
  (art/creature-candidates, with their specs). Each has a rarity, a main **style** (`cls`: melee / ranged / magic),
  an **archetype** (which style kits it draws from, §6) and **one or two races** (Undead, Divine,
  Beast, Underkin, Geo, Humanoid, Toxic). Plus Klutz (no race) and the boss parts. (The 7 species retired before V2 were removed
  on 2026-11-04: no save from after the fresh start can hold one.)
- ✅ **Individual rolls** (the user, 2026-12-18: "larger chunks that are more meaningful"): each creature's %s are the
  species' values with 1, 2 or 3 rolls (a third each), each 3% or 5% (half each), up on one random stat and down by as much on
  another (the user, 2026-12-21: "if you are +5 somewhere, you need to -5% somewhere else"; from 2026-12-18 to 12-21 each roll
  was only up or only down), HP % included, so the total never changes; no stat more than 10% from the species' value nor below 0
  (`ROLL_COUNTS`, `ROLL_CHUNKS`, `ROLL_CAP` in creatureRoll.ts). Till then a small zero-sum spread, one point at a time (`ROLL_SPREAD_*`), bigger for rarer creatures; the
  Labyrinth's foes still roll that way, as theirs are made while a run's map is built. Creatures born with the uneven roll (from
  2026-12-17 21:00 UTC, `ROLL_V2_FROM`) were re-rolled evenly once on load; creatures born before it are moved onto the even roll
  once on load in their old roll's image (the user's option B, 2026-12-25, `evenRollLike`): as many rolls of each size as the
  even roll makes, each up on a stat the old roll raised and down on one it lowered, so a creature keeps its leanings at the even
  roll's size (old rolls moved about 5 points in all, even ones about 13); cards from
  before the even roll were re-rolled with it, once, on load (`CARD_ROLL_V`, now 3; the user: "no one tracks them"). Klutz brought his catches home with the foe's old roll till
  2026-12-24: a catch now gets an even roll of its own, and one already home (no barcode, born since `ROLL_V2_FROM`, %s the
  even roll couldn't have made: `isEvenRoll`) gets an even roll in its old roll's image once on load; about a quarter of old rolls look like even
  ones and are kept. 4 move slots: it's
  born with its 3 starting moves (§6), and a 10% chance (`RARE_MOVE_CHANCE`) of a rare learnable
  move of its style in the empty fourth (the user, 2026-10-26: never in place of a starting move).
- ✅ **Cards:** a card shows one specific rolled creature. Summon with 3 cards of a species
  (`CARDS_TO_SUMMON`) at the **Soul Altar** (app/altar, its Summon tab; the user, 2026-11-18: only
  there): **choose** a card to get exactly that creature, or **random** for a fresh
  roll. **The summoning circle** (the user, 2026-12-21: "it looks like you are committing to summoning a card before
  you get to review your collection"; components/altar/SummonCircle.tsx, built like the ascension ritual): it opens on an
  empty circle of rune rings (three card places round the spirit to be) over a tray of every card you hold, its kind's count
  on each. Tap any card to look at it in full (soul stone, birth rolls, moves) without committing to anything; drag it up, or
  Place it. Once a card's in, only its kind can join (another kind's card offers Swap, starting again with it). The spirit
  takes the creature's shape as its cards go in, faint with a "?" for a fresh roll; ★ Keep on a card in the circle summons
  exactly that card's creature, and the spirit shows it whole. A card you could summon, tapped in the Pit or the Storehouse, goes
  straight there (the user, 2026-12-21: the card window first was "a dead page"; `/altar?summon=<id>&card=<id>`), with that
  creature's first 3 cards in the circle, the tapped one among them and in view (straight there: the altar's two choices
  aren't drawn on the way, the user 2026-12-21); nothing is kept till you choose. Fewer than 3
  (or the altar still broken) open the card window. The summoning plays out (the user, 2026-11-02; components/SummonShow.tsx): the 3 cards are
  set on the Soul Altar, whirl up into a whirlwind that climbs the rarity colours like a Code Cache
  (`summonStages`, lib/scanReveal.ts) to the creature's, then burst into it. Tap to skip.
- ✅ **Cage:** holds 1 creature, then 3 and 5 as it's built up ([items.md](items.md): the cage in stages). A new game's first creature waits in
  the cage (`starterCreature`, Lv 3). It knows its style's three core moves and one move of its own (main)
  race, `STARTER_RACE_MOVE` (the user, 2026-11-20: that race's least damaging, least complicated attack, whatever
  its style): Beast Claw, Geo Flame Spit, Undead Nibble, Toxic Poison Dart, Humanoid Whiplash, Underkin Rock
  Toss (made for it, 2026-11-20), Divine Blessed Bolt (the user's, 2026-11-20: ranged, Uncommon, 30 energy; 15
  power 🧪, Claude's). It keeps it whatever its species could learn from a codex (a gift;
  codexes still follow their learners). Releasing a creature gives nothing. A captured creature joins
  your creatures (the starter is also the first free pick at the Labyrinth's entrance).
- ✅ **Ascension** (see below): give up creatures of a kind at the Soul Altar to raise one a rarity.
- ✅ **Naming** (the user, 2026-11-24; lib/creatures/nickname.ts): tap a creature's name in its window and it's a
  text box; what you type (up to `NICK_MAX` = 14 letters, the longest species name's; empty puts the species' name
  back) stands in for its species' name everywhere (lists, cards' owners, battles, the Labyrinth, Klutz's crate,
  PvP: a fighter built from it carries it). Kept on the drop as `nick`; its `name` is set to it on load, so every
  screen shows it without knowing. The species shows small under a given name. Klutz suggests naming your first
  creature once he's helping (`nameTipDue`, till you've heard him or named one: `nameTipRead`).
- ✅ The card design is settled (CardFace, the stone card). The Skull Raven (id `storm_phoenix`) is
  the quality benchmark for sprites and cards.
- ✅ **The Mythiclaw replaced the Dire Wolf** (the user, 2026-11-26, decision 68: "never liked the Dire Wolf as a design, too
  basic"): a white unicorn-like beast with one coiled horn and hawk talons for hooves; Epic, Beast + Divine (still Beast's Epic first), a fast melee
  Bruiser (base HP 110; 34 / 3 / 6, agility 36, defences 12 / 6 / 14, HP % 15; size 4). It keeps the id `dire_wolf`, so
  every Dire Wolf and card players own is a Mythiclaw now (its %s move over once, `PCT_SHIFT_MYTHICLAW`, pctSet 3, keeping
  its own roll). The wolf's old art went on 2026-12-20 (unused since the camp showed the Baby Cyclops). It walks on
  all fours in the Labyrinth and the Den and rears up as a fight opens, fighting reared (the user, 2026-12-20; art.md Walks).
- ✅ **The Labyrinth Sprite** (the user, 2026-11-26): a pixie, Uncommon, Divine, magic Arcanist, the fastest Uncommon and
  frail (base HP 66; 3 / 3 / 18, agility 26, defences 2 / 5 / 7, HP % 4; size 1, floats). Its %s are Claude's (the Flame
  Imp's total, magic and HP traded for agility). Every one is born knowing **Mirage** in its fourth slot, its signature move (the user's pick, `BORN_MOVES` in
  lib/creatures/creatureRoll.ts; in place of the 10% rare-move roll). Its codexes and the
  Mythiclaw's are the user's ticks (2026-11-26).
- ✅ **The Mazziki and the Tribal Marksman** (the user, 2026-12-05; art picked over four rounds, 2026-12-06,
  art/new-creatures-2026-12-05): the **Mazziki**, "an orangutan type creature with a staff and wizard hat", Beast, Rare,
  size 4, a magic Warden with more magic than the Crystalback and less wall (base HP 105; 8 / 3 / 24, agility 8,
  defences 15 / 7 / 16, HP % 30); the **Tribal Marksman**, a masked, mythical blowgun hunter, Humanoid/Toxic, size 3,
  a ranged Spellbow (base HP 86; 6 / 22 / 12, agility 18, defences 4 / 9 / 6, HP % 15), Rare (the user left its rarity
  open; Claude's call). Their %s, flavour and soul stone pools (Mazziki: Absorbent Skin, Unstoppable Force, Energized;
  Marksman: Perfectionist, Trickster, Energized) and their codexes are the user's ticks (2026-12-06, claude.ai/artifact/E6t4QwBPJHxX6YieYYC5LD; the %s and flavour Claude's, docs/codex-moves-2026-12-draft.md). Among the 2026-12 moves the
  Mazziki reads Reckless Swing, Roar, Reflect, Sun Blaze and Brittle Snap, the Marksman Barrage, Ice Spike and Backstab
  (and Mirage, though not Divine). Both have back views (first tries, to the
  three-quarter standard) and 8-frame walks. 🧪 Not simmed.
- ✅ The 35 are one per rarity per race (a dual-race creature counts under its first race); since the 2026-11-26 picks a
  race can have more than one of a rarity (by first race: Underkin 9, Beast 7, Undead 7, Humanoid 6, Geo 6, Divine 5, Toxic 4). The plan is to roughly
  double Epic and below; Geo and Divine are the next to grow (the user, 2026-11-26).
- 🧪 **Sizes** (the user, 2026-11-26; lib/creatures/sizes.ts): every creature is sized 1–5 (1 tiny like the
  Flicker Wisp, 2 small, 3 person-sized like the Leafblade Scout, 4 big beast like the Crystalback, 5 huge or a
  rider on a mount like Ironhide or the Pale Rider). **Looks only**: it sets how tall a creature stands wandering the
  Labyrinth (size 3 is the hero's height), in a fight (a size 5 stands 40% of the stage's height, `STAGE_TALL`; in the boss's lair the boss counts as a size beyond 5, so your creature stands a size smaller than its own (a 5 as a 4…, a 1 stays 1; `smallerHeight`) with a size 5 at 1/1.4 of the boss's body, `BOSS_SIZE`: the user, 2026-11-26, "more like a 6 than a 5") and on the pedestal of its creature window (size 5 fills the 180px box);
  cards keep their picture filling the card. Heights are shares of size 5 (`SIZE_HEIGHT`, first guesses). From
  world version 19 it also sets how much floor a foe is given in new runs, replacing the 2026-11-08 size classes
  (the user: "this new decision should override the previous"; [world/persistence.md](../world/persistence.md#world-versions)). The
  user's sorting is in the doc they filled in (claude.ai/artifact/PSJAyTWcB1PEA9TFKFUiQM). Changed since (the user, 2026-11-27): the Troglodyte Brute up to 5, the Glob (wide and low, it looked too big) down to 2. As looks only: placement still gives them the room it did (`V19_LOOK`, lib/world/creatures.ts), so runs under way don't move.
- ❓ **Secondary classes** (Shaman, Rogue, Brute, Trickster, Cleric were floated): largely answered
  by Combat V2's archetypes (§6); anything more is undefined and deferred. A **Celestial** race was mentioned as a future race.

### Ascension (the user, 2026-11-18, decision 49; lib/creatures/ascend.ts)

- ✅ **The Soul Altar starts broken** (the user, 2026-11-20; lib/dungeon/run.ts `altarMended`): no summoning and
  no ascending (its two choices greyed out, "The altar is cracked and cold…") until the Encampment's chief is
  beaten: he drops the gem that mends it (the first-win line says so). Anyone past him already has a working altar.
  The 3D Den draws it cracked and cold till then (the sample recipe `altar-broken`).
- ✅ **The Soul Altar's screen** (the user, 2026-11-18; app/altar, components/altar/AltarBackdrop.tsx):
  you stand over the altar, its soul-fire cauldron big at the bottom (the Den art's 8 frames,
  spirit motes rising), and pick from two borderless floating panels side by side: **Spirit
  Summon** (from cards) and **Ascend** (from creatures), each saying what you could do now.
- ✅ **The ritual** (Ascend, components/AscendRitual.tsx): a circle of turning rune rings hovers over
  the cauldron, lit in the next rarity's colour: the creature to raise in the middle, the offerings
  round it, 4 for the first step (`ASCEND_FIRST` = 5 in all), 2 for each after (`ASCEND_AFTER` =
  3), each tied to the middle by a thread of light. Under it, rarity now → next and its stats
  now → after (at its level and at the top level, Lv 50: its HP and its stats' total, in the stats fights use, the user
  2026-12-21; till then the old %s); then an inspect panel for the creature you tapped (its
  soul stone, birth rolls, moves with codex ones marked, gear, and a Raise / Offer / Take out
  button); then your creatures in a tray you swipe sideways and drag up into the circle (onto a
  slot, or anywhere in it for the next free one; dropped on the middle when one's there, it's an
  offering: only Raise changes the one in the middle). Up to Legendary, so a Common takes 5 / 15 /
  45 / 135 of its kind to reach Uncommon / Rare / Epic / Legendary.
- ✅ **Who can take part:** creatures only (not cards), all the same species and the same rarity at
  the time (an Uncommon Moss Wolf is raised with Uncommon Moss Wolves, each from its own ritual),
  every one Lv 5 or more (`ASCEND_MIN_LEVEL`; an XP scroll gets one there). One on a run or in the
  pit can't take part; one in a team (a PvP one too) can be raised but not given up.
- ✅ **What happens:** the kept one keeps its level, XP, roll, moves, codex moves and soul stone. The
  others are gone, with their soul stones and codex moves; their gear comes off and stays yours. A
  warning first if one given up has a soul stone or an Epic or Legendary codex move
  (`WARN_CODEX_FROM`). The summoning's whirlwind plays with the creatures, climbing to the new
  rarity, and ends on what it gained: each stat now, its rise, and its rise by Lv 50 (the stats fights use).
- ✅ **Its stats** (lib/creatures/ascendStats.ts): each step adds that rarity's budget to its
  species' level-15 values: `ASCEND_STATS` +16 / 24 / 25 / 59 %s and `ASCEND_HP` +15 / 19 / 23 / 23
  base HP for Uncommon / Rare / Epic / Legendary (the gaps between the rarities' average species on
  2026-11-18). The %s follow the species' own shape (a stat it has none of stays none), shared out
  exactly; no randomness, so its birth roll is its only variance. Like the species' %s, the bonus
  grows with level (`levelFactor`): small at Lv 5, all of it at Lv 15, double by Lv 30 and three and a half times by Lv 50. So an
  ascended creature at any level has what that level gives at its rarity, however and whenever it
  climbed. The ritual's window shows its stats now and after, and at the top level (`MAX_LEVEL`).
- ✅ **Nothing is stored but the steps** (`ascended` on the creature; missing = none). Its stats are
  worked out from them every time (`proficiencyAt` and `hpAt` take the steps, so nothing that
  shows a creature can leave them out; enemies and cards pass 0), its saved %s are never touched,
  and its `rarity` is its species' plus its steps (put right whenever a save loads).
- ✅ **Its rarity counts everywhere**: PvP brackets (an Epic Bellow Toad is out of the Rare formats;
  a Rare Moss Wolf is in them), card trim, quests that ask for a rarity. It isn't a summon. ★ on its
  tile and window marks each step.
- 🧪 **What it costs** (a sim on 2026-11-18, the Encampment's chief's cage and chest only, a party
  picked to narrow the cage): 15 of one Common ≈ 370 Encampment runs or ≈ 1,400 new scans; 45 ≈
  1,100 runs. With scans and runs together, Epic in about four weeks of steady play. The user
  judged 5-then-3 balanced.

### Soul stones (✅ the user's spec, 2026-10-25; lib/creatures/soulStones.ts)

- A passive power some creatures are born with, shown under the weapon in the creature window
  (and on cards). They **replaced the old abilities** (Keen Eye, Divine Healing), which are gone.
- Only Rare or better, and not guaranteed: Rare 25%, Epic 60%, Legendary 100% (`SOUL_STONE_CHANCE`),
  cards included. Summoning "choose" keeps the card's stone; "random" rolls a new one.
- Each Rare+ species has a pool of **2 to 4** stones (the user, 2026-12-01: "2-3, max 4"; `POOLS`, picked by
  Claude to fit each creature; the user may re-sort them), so two of a species can differ. Trickster only goes on
  races with a utility move (Divine: Mirage; Undead: Corpsify).
- Creatures and cards from before soul stones get theirs rolled once on load (`soulStoneOf`,
  seeded by the drop's id). Save field `soulStone` on the drop: a key, or `null` for none.
- Enemies roll them too, at the same rates (the user, 2026-10-25: `makeEnemy`, and the practice
  battles), and a creature Klutz catches keeps its stone. In a fight, each creature's stone is
  written out under it (plain text for now, while they're tested). The first quest's thief and
  the Cyclops have none.
- The starter creature always has one, from its pool (the user, 2026-10-25).
- **Klutz:** he can't just pick one: you give him one of your loose soul stones from his Equip
  window (tap the soul stone slot), on the same terms as a creature (free into an empty slot,
  5,000 gold to replace his, the old one destroyed), and only while he's home (the user,
  2026-10-31; before that you chose his stone for free, and a stone he got then he keeps). Only the eight that do
  something for him (`KLUTZ_STONES`): no Revitalise (he never swaps out), no Trickster (no
  utility move) and no Absorbent Skin (nothing much heals him on his trips). Saved as `KlutzState.soulStone` (missing = none).
- **Loose soul stones** (the user, 2026-10-25): a stone found on its own, as a consumable item
  (`stone` on the drop, `soulStoneDrop`), always one particular stone of the eleven.
  - Scans: 1% of outcomes (`SCAN_ODDS.soul_stone`, taken from armour: now 26%), **only for the
    first ever to scan the barcode**; anyone after gets gold (`claimedOutcome`). Online, "first"
    means first of all players (the global registry, §12).
  - Boss chests: the Cyclops 2% (`CYCLOPS_SOUL_STONE`), the strongbox (the Hydra's, the Warden's) 5%
    (`WARDEN_SOUL_STONE`). Not in ordinary Labyrinth chests (`CHEST_ODDS`).
  - Set in **any creature** (any rarity, any stone, not just its species pool; not cards) by tapping
    its soul stone slot: free into an empty slot, 5,000 gold to replace one
    (`SOUL_STONE_REPLACE_COST`), and the old stone is destroyed (`setStoneIn`).
  - 📌 Later (the user's plan): 1 in 500 creature drops (real creatures, not cards) a cosmetic
    variant, only for the first to scan that barcode, for trading. Needs the global registry to
    mean much.
- The altar says **"First to find this Code Cache!"** when nobody had scanned the barcode before,
  and **"You've already looted this Code Cache"** on a rescan (the user, 2026-10-25).
- The six (the user's numbers):
  - **Toxic Skin**: hit by a melee attack, 50% to poison the attacker: 5% of its max HP each turn
    for 3–5 turns, on the bench too. A new poisoning replaces the old one with a fresh 3–5 roll.
  - **Haunting Presence**: when it enters (the start of the fight or a swap; not when sent in
    after a knockout, which the user confirmed is right, 2026-10-26), 25% that the enemy
    on the field is "crippled with fear": it loses its next attack and spends no energy. Swaps
    resolve first, so swapping it in can stop the attack due that same turn. The fear is hidden
    (no status icon, no log line) until the creature tries to attack and loses it.
  - **Unstoppable Force**: can't be crippled.
  - **Perfectionist**: each use of the same move in a row does 10% more than the last, compounding
    (10 → 11 → 12.1, ±5% spread), with no cap. Resets on a different move, a rest, a stumble or
    fear, an item, or swapping out (the foe swapping doesn't reset it).
  - **Trickster**: its utility moves go before everyone, whatever the agility. ✅ (the user,
    2026-11-16) Every utility move counts, any move that does no damage, the ones aimed at a foe
    too (Nullifying Voice, Caltrops, Choking Smog…), not just those used on itself as before
    (`turnPriority`, lib/combat/battle.ts). Its text: "Its utility moves always go first." (Attacks
    with a side effect, like Cripple, are attacks: not included.)
  - **Revitalise**: swapped out to the bench, heals 25% of its max HP.
- ✅ **The second five** (the user's names and effects, 2026-12-01; built the same day). 🧪 A first sim (two identical
  Rare teams of three, Lv 16, Rare gear, Normal AI, 200 fights each, the stone on every creature of one side; the first six
  for comparison: Toxic Skin 79%, Perfectionist 73%, Revitalise 68%, Haunting Presence 58%, Unstoppable Force 53%,
  Trickster 53%): Spiked Plating 79%, Energized 61%, Reckless 50% (it cuts both ways), Inner Fire 48% and Absorbent
  Skin 48%. Those two need the right fight: fire moves and poison clouds for Inner Fire (91% while it also burned melee
  attackers back, taken out the same day), heals for Absorbent Skin.
  Their pictures were approved by the user on 2026-12-03 (PIXELLAB.md). Spiked Plating was Bramble Armour until the user renamed it, the same day, before it went live.
  - **Spiked Plating**: hit by a melee attack, the attacker takes 10% of the damage back (`SPIKED_REFLECT`).
  - **Inner Fire** (the user, 2026-12-01: Flame Body's other side, not its burn back): a fire move (`FIRE_MOVES`:
    Flame Spit, Flame Burst, Ember Sling, Eruption, Erupt, Firebolt, Fireball, Sacred Flame, Emulate; Claude's list of
    "anything that uses flame", any race) heals it 20% of its max HP instead of hurting it, with none of its effects;
    it can't be burned; and while it's on the field no poison cloud stays under its team: one laid there, or there
    when it comes in, burns away before it poisons anyone (the Hydra's breath too).
  - **Absorbent Skin**: every heal on it in a fight is doubled: Vampiric Bite and Soul Snatch's drain, a Leeching or
    Vampiric weapon, Blood Sacrifice's pool, Healing Blessing, potions, a Victorious armour piece's heal as a foe falls,
    Revitalise. Not revivals, and not potions drunk between Labyrinth rooms.
  - **Reckless**: its hits do 20% more, and hits on it 20% more (the hit itself: not poison, burns or recoil).
  - **Energized**: starts every fight on 120 energy instead of 100. Nothing takes the extra 20 away (a rest, a
    swap or Meditate never brings it down to 100), but energy never tops back up past 100.
- 📌 More stones later: the user plans to expand the list.
- ❓ A slave trader who buys creatures (with the Tavern's encounters): mentioned, not designed.

### Cursed and blessed (✅ the user, 2026-12-03, decision 74; lib/creatures/variants.ts)

- An ultra-rare look, so there's always a reason to scan: a scanned creature or card is one 1 in
  1,000 (`VARIANT_CHANCE`), then half and half **cursed** or **blessed** (1 in 2,000 each). Exactly the creature it would have been
  (stats, moves, soul stone): **purely for show**.
- **Cursed**: black smoke curling up off it, souls-like, over a dark pool, with a dark shroud round its
  outline. **Blessed**: motes of light rising and four-point sparkles twinkling round it, with a soft
  golden glow. Drawn in code (components/VariantAura.tsx), not art, on its card, its tile, its window,
  the scan reveal (whose title says "Cursed Moss Wolf!"), summoning, the dungeon party, the fight
  (your own creatures) and duels (both sides: a friend's, or a rival's, line-up and fight). The look is approved (the user, 2026-12-03); /lab/variants (live, saves nothing) shows it.
- **Only from scans** (lib/scanning.ts `scanDrop`, the calibration scans too), rolled by each player
  like a creature's %s: the registry doesn't know about it, so two players scanning one barcode roll
  their own. Never in the Labyrinth (chests, foes, the haul), quests or summoning's fresh roll on its own.
- **Only players have them**, and two of the ranked rivals (the user, 2026-12-03; lib/pvp/rivals.ts
  `RIVAL_VARIANTS`): Dusk's strongest creature is cursed and Crag's blessed, drawn at random, one
  each at most. Any other a rival gets in its simulated scanning is taken off as it loads.
- **Summoning keeps it** (`summonedVariant`): the kept card's look, else any of the three cards',
  so a cursed or blessed card is never lost by keeping another card or taking a fresh roll.
- Saved as a creature or card's `variant` (missing: neither). Ascension keeps it.
- Not yet shown: the 3D Den and dungeon (creatures walking).

## 5. Levels and XP

- ✅ Levels 1–50 (`MAX_LEVEL`; the user, 2026-11-23: it was 30, which the veterans' whole teams had reached by
  hour 13 to 24). The curve carries on as it was: Lv 30 to 50 takes about 42,400 XP a creature (Lv 1 to 30:
  17,300), and a Lv 50 creature has its species' %s three and a half times over and twice its Lv 15 HP.
  Nothing in the Labyrinth is above Lv 26, so levels past 30 are for getting through the Abyss and for
  PvP's formats (which set their own level). Klutz stays at 30 (`KLUTZ_MAX_LEVEL`: his trips, points and
  the campaign's last quest were set for it), and so does your explorer level. The Bestiary shows every
  creature's stats at Lv 15, 30 or 50 (a row of three buttons over the list; `STAT_LEVELS` in app/guide).
  The species' listed %s are its level-15 values (`REF_LEVEL`). At
  Lv 1 a creature has only its roll, so two creatures of a rarity are close and the species shows
  as they level. HP is ×2.25 overall (`HP_SCALE`; ×1.5 until Big moves, 2026-12-12, which made it half as much again to keep fights as long). (lib/creatures/levels.ts)
- ✅ **HP %** (the user, 2026-11-25, decision 65): a % like the others (`hp` in the %s), levelling the same way, that multiplies a
  creature's whole HP, gear included (`withHpPct` in buildFighter). The species' values are the balance refresh's draft
  (walls 50–80, bruisers 15–30, casters and snipers 3–25; the Glob 50 with base HP 118, its defence being its goo). A
  birth roll can move points onto or off it; ascension grows it by the same share as the other %s, outside the step's
  budget. A creature saved before it takes its species' value. Bosses have their own (`BOSS_HP_PCT`, lib/creatures/creatureData.ts),
  set by sim so their win rates hold (tests/bossSim.test.ts, run on request: the Cyclops 50, the Hydra 22; the Minotaur's 15 is an
  estimate until its sim is run, ❓). Shown in the creature window (the Health row, and a Health box with the multipliers),
  cards, the Bestiary, the level-up and the Soul Altar.
- ✅ **No zeros** (the user, 2026-11-25): every species % is at least 3; the zeros were filled without taking from other stats.
  Creatures already owned were moved over once on load (`upgradePcts`, `pctSet`), rivals' rosters too.
- ✅ **Defences lean, with a weakness each** (the user, 2026-11-25, built 2026-11-26): a creature's three defences follow
  what it's made of: one high, or one high and one middling with the third low, or all three middling-to-low for
  an even spread; attackers carry less defence than walls. The values are the balance refresh's table
  (docs/balance-refresh-2026-11.md §2, with its twelve lowered rows; the Glob keeps the user's 20/13/4, and the nine
  new creatures came with theirs). Only the Void Serpent (15/15/8, aggressive and even) and the Gloom Gnome (5/5/5)
  are left even. Creatures already owned move over once on load (`pctSet` 2, `PCT_SHIFT_2026_11_26`), keeping
  their rolls. The ascension budgets (`ASCEND_STATS`) were not re-derived. The sided plates (step 2's other half) are
  not built.
- ✅ XP per KO depends on the enemy's level and rarity. A boss part gives 200. A fight's XP is
  shared by impact (damage dealt + half the damage taken, at least 10% each); a level-30 creature
  takes half its share and the rest goes to the others (`MAXED_SHARE`, the user, 2026-11-11). No XP for a lost
  fight. Levelling is 1.5× slower than first built (`XP_PACE`), at the user's request.
- ✅ **After a won fight** (the user, 2026-11-09; components/FightWon.tsx, `xpShown`): a Victory
  window shows each creature's XP counting up from what it had to what it has now ("120 / 300
  XP"), its level bar filling with it and on through each level it gains, then **Leave** (on the left; the loot stays on the floor to open later) or **Loot** (opens what they dropped; a
  fight with nothing to loot, the thief's, has just Carry on). Level-up shows follow it. (Each the screen's width, its creature a third of it, so it's the same size on a computer as on a phone: components/LevelUpShow.tsx, 2026-11-27.) Its stats are the creature's own as fights use them (the New stats, no gear: the same numbers as its creature window), counting up from the old level's with a +N each (the user, 2026-12-21; till then the old %s, which a minus roll could take below 0 at low levels). Not
  when a win ends the run at the top (classic): the haul screen shows it, as before.
- ✅ **Explorer level** (you, `save.player`) gets every fight's full XP and gates scan rarity
  (section 2).
- ✅ **XP scrolls**, three kinds (the user, 2026-12-16; `SCROLLS` in lib/creatures/levels.ts, the item's `scroll` field, missing =
  the Experience Scroll):
  | Kind | Rarity | XP | Merchant sells at | Picture |
  |---|---|---|---|---|
  | Tattered XP Scroll | Uncommon | 150 | 80 | items/xp_scroll_tattered.png (today's scroll, torn) |
  | Experience Scroll | Rare | 400 (`SCROLL_XP`, about Lv 1 → 5) | 200 | items/xp_scroll.png |
  | Greater XP Scroll | Epic | 1,000 | 600 | items/xp_scroll.png (for now) |
  The 400 XP scroll was called the Tattered XP Scroll until 2026-12-16; old saves' scrolls are renamed by kind on load. Read
  from the creature window: one 📜 XP Scroll button opens a chooser of the kinds you hold (components/ScrollChooser.tsx); works
  on Klutz. Or from the Inventory (the user, 2026-11-20): tap the scroll, 📜 Read, and pick who reads it, Klutz first (once
  he's helping), then your creatures (components/ScrollTargetPicker.tsx). Several small scrolls are worth more than one big
  one of the same XP (more reads, finer aim).
  - 🧪 Where they come from: Experience Scrolls in mini-boss chests 25%, boss chests 50% (Claude's numbers); a scan's Uncommon
    consumable is a Tattered scroll 35% of the time (`SCAN_TATTERED_SHARE`, else an Uncommon codex); corner crates hold a
    Tattered scroll at weight 15 (`CORNER_CONSUMABLES`); every merchant may stock each kind ([labyrinth.md](labyrinth.md)).
  - Quests (the user, 2026-12-16: some Greater, some Experience; on top only for a quest about levels, "XP based so extra XP"):
    15,000 gold pays 1 Greater and 50,000 gold 2 Greater (were 3 and 5 Experience Scrolls); Klutz Lv 15 pays 3 Experience + 1
    Greater and Klutz Lv 20 5 + 2; 10 spars stays 3 Experience Scrolls.
- ✅ **Codex level lock** (the user, 2026-12-16, `lib/creatures/codexLevel.ts`): a creature learns a Rare codex from Lv 10,
  an Epic from Lv 20, a Legendary from Lv 30 (Common and Uncommon at any level; Klutz by his level). Moves it already
  knows stay. The codex window shows a locked codex dimmed with its level, and tapping Read on it says "It needs to be Lv 20
  first to learn …"; the bookcase says "Needs Lv 20", and tapping that creature says the same.
- ✅ Enemy levels come in bands by depth (`DUNGEONS[d].levels`). Cyclops Lv 6, Hydra Lv 16, Warden Lv 25 (the Abyss).
- ❓ Cards still show level-15 %s; Pit fights give no XP.
