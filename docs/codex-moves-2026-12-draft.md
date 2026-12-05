# Draft: the 2026-12-05 codex moves and two new creatures

**Status: the twelve moves are built (2026-12-05, the user: "correct on the spells"; decision 75, the as-built rules in
[design/combat.md](design/combat.md#the-2026-12-codex-moves--the-user-2026-12-05-decision-75)); the two creatures await
the user's pick of their art drafts (art/new-creatures-2026-12-05).** The draft below is kept as it was. The moves, races, styles and
rarities are the user's (2026-12-05); the numbers, learners and the questions are Claude's, drafted against the
rules in [design/combat.md](design/combat.md) (the 2026-11 codex moves and the 2026-11-25 retune) so they sit on
the same curve. Once the user has answered the questions, the build is: the move kinds in lib/combat/battle.ts, the
moves in lib/creatures/codexMoves.ts, a mirror sim (as docs/two-styles-sim-2026-11.md did), then
`npm run registry:rules` and the migration, because every new codex rarity changes what scans can give.

**The curve the numbers follow.** "Usual damage" is half a power per energy (Claw 10 power for 20; Blessed Bolt
15 for 30; Headbutt 25 for 50). Big hits use a multiplier (`mult`) rather than big power, because power counts for
less as attack grows. A rarity is a band of overall strength: an Uncommon should edge a Common, a Rare an Uncommon,
and nothing should be bought up a rarity by its effect alone. Utility moves (no damage) show as Utility whatever
style they're filed under. Energy is in tens.

## The moves

| # | Move | Style | Race | Rarity | Power | Energy | Effect (draft) | Engine |
|---|---|---|---|---|---|---|---|---|
| 1 | Reckless Swing | melee | Beast | Uncommon | 25 (1.5× a hit) | 40 | 70% to hit; a miss costs it half of what the swing would have done | new kind `reckless` |
| 2 | Barrage (new) | ranged | Humanoid | Rare | 8 a hit | 50 | 3 hits, then 50% a 4th, 30% a 5th, 10% a 6th, 5% a 7th (stops at the first miss) | new kind `multihit`; old Barrage → Bombard |
| 3 | Hunter's Mark | utility | Humanoid | Common | — | 30 | the target takes +25% from Humanoid hits for 5 rounds (3 on a boss) | new status `marked` |
| 4 | Hail of Blades | melee | Divine | Rare | 8 a hit | 50 | 2 to 5 hits, each count as likely | `multihit` |
| 5 | Roar | utility | Beast | Common | — | 30 | the target's attacks are halved for 2–4 rounds; 5-round cooldown | existing `weaken` + a rounds range |
| 6 | Ice Spike | ranged | Geo | Uncommon | 25 | 40 | nothing: a plain hit | none |
| 7 | Reflect | utility | Divine | Rare | — | 40 | goes first; this round every status aimed at it lands on the one who sent it; 3-round cooldown | new kind `reflect` |
| 8 | Sun Blaze | magic | Geo | Epic | 25 (3× after the wind-up) | 60 | winds up a turn, then strikes (free, still regains energy), as Mega Smash | existing `charge`, `mult: 3` |
| 9 | Frost Armour | utility | Geo | Common | — | 30 | its three defences +50% for 2 rounds; at the start of the 3rd the armour bursts: a power-10 ranged Geo hit on the foe in front; 5-round cooldown | new kind `frostarmour` |
| 10 | Soul Swap | utility | Divine | Epic | — | 60 | the two creatures on the field trade soul stones till the fight ends | new kind `soulswap` |
| 11 | Backstab | melee | Underkin | Common | 10 | 20 | 2.5× if the target is swapping out this turn (it strikes before the swap) | new kind `backstab` |
| 12 | Brittle Snap | magic | Geo | Uncommon | 15 | 40 | the target is brittle: the next melee hit on it does +50% and clears it | new status `brittle` |

### Notes and questions, move by move

**1. Reckless Swing.** 0.7 × 1.5 = 1.05× the usual damage for 40 energy, paid for with a 30% chance of a wasted
turn and a self-hit. The miss uses the engine's existing miss path (`precise` can already miss). "Some damage" on
a miss: half of what the swing would have done, worked out as the hit would have been (so a Reckless Swing into a
Geo wall hurts you less than one into a wisp). Alternative: a flat 10% of its own max HP, simpler to read.
A soul stone is already called Reckless (+20% both ways); a Reckless creature with Reckless Swing stacks both,
which seems right. Learners: the Beasts, plus the brawlers that look it (Troglodyte Brute, Gutsnout, Klutz?).

**2. Barrage, and the old one.** Read as 3 to 7 hits **on the one target** (the old Barrage, "hits every enemy on
the field", becomes Bombard). The odds roll in turn and stop at the first failure, so the average is 3.67 hits:
at 8 power a hit that's 29 power's worth for 50 energy (1.17× usual, a Rare's edge; 24 at worst, 56 at best).
Small hits lose more to armour than one big one (hit² / (hit + defence)), so Barrage is a wall-breaker's nightmare
and a wisp-killer; the per-hit power is set a touch above the even split for that. Each hit rolls its own 5%
precise and counts for Perfectionist. The rename is safe: `RENAMED_MOVES` (Blink → Quickcast) already turns old
names in saves into new ones on load, so every old Barrage becomes Bombard before the new Barrage is looked up.
Race codexes are named after the move, so the Humanoid race codex is "Bombard" from then on; `moveFx.ts` keeps
its effect. **Question:** did "3–7 enemies" mean the hits spread across the foe's team (bench included)? Then
it's a different move: say so and I'll redraft it.

**3. Hunter's Mark.** A mark on the target, not a buff on you: it stays if you swap, and it goes if the target
leaves the field (like soak). "Humanoid damage" is read as both hits from Humanoid creatures and moves that land as
Humanoid (Bombard, Whiplash, Caltrops), so a non-Humanoid archer with a Humanoid codex still gets it. 5 rounds, 3
on a boss. Doesn't stack; casting again restarts it. A ward keeps it off. Learners: the Humanoids and the hunters
(Thicket Archer, Leafblade Scout, Sylvaran, Aurelius, Swamp Witch, the new Tribal Marksman).

**4. Hail of Blades.** "Randomly" read as each count equally likely (25% each of 2, 3, 4, 5: 3.5 hits on
average, 28 power's worth for 50 energy, 16 to 40). Same kind as Barrage with different odds. Melee, so each hit
triggers Toxic Skin and Spiked Plating in turn: a Hail of Blades into a Toxic Skin is 2 to 5 poison rolls, which
is a fair counter. Learners: the Divines and the bladed (Sylvaran, Cinder Husk, Veilstalker, Pale Rider).

**5. Roar.** The `weaken` kind already halves attacks (Nullifying Voice: magic only, until it leaves; Haunting
Scream's fallback: all, 5 rounds). Roar is all three styles for 2–4 rounds with a 5-round cooldown, so it's up
about half the time at best: Common is right. The longer of two weakens stays. Learners: the Beasts and anything
with a mouth to roar with.

**6. Ice Spike.** The user said 25 damage, a basic attack. 25 power at 40 energy is 1.25× the usual curve (an
Uncommon's edge as a plain hit, like Blessed Bolt's 15 for 30); at 50 it's exactly usual and dull. It is not a
steady move either way (30 energy or less), so it can't be a creature's last steady move. **Question:** 40 or 50?
Learners: the Geos, Crystalback, Gloom Gnome, the Mole Hag, the Labyrinth Sprite.

**7. Reflect.** Goes first (as Brace does), and for the rest of the round anything that would put a status on
it (poison, venom, bleed, burn, cripple, slow, weaken, seal, fear, curse, brittle, a Hunter's Mark) lands on the
one that sent it instead, with the same numbers. A cloud under it this round poisons the foe in front instead.
Caltrops only bite the creature coming in, and the one casting Reflect is already in, so caltrops don't come into
it unless Reflect lasted into a later swap. **Questions:** (a) should it also reflect *damage* effects like
Haemorrhage's blood or Curse's ticks, or only statuses? (b) one round, or until it next acts? One round with a
3-round cooldown keeps it a read, not a wall. The Hard AI will need to see a Reflect coming in its look-ahead.
Learners: the Divines, Crystalback, Crystal Golem, the Watcher, the Gleamling.

**8. Sun Blaze.** Mega Smash is Rare: 25 power, 50 energy, 2.5× after a wind-up. Sun Blaze as its Epic is 25
power, 60 energy and 3×, magic, landing Geo. **Option:** a 25% burn on the strike (it's the sun), as Flame Spit's
burn but surer; left out of the table because it wasn't asked. Learners: the Geos, Flame Imp, Cinder Husk, Storm
Phoenix, the Thunderhead, the Swamp Witch.

**9. Frost Armour.** Self, no hit: +50% to melee, ranged and magic defence for 2 rounds, and at the start of the
3rd it shatters for a power-10 ranged Geo hit on the foe in front (so about a Flame Spit's worth, from its own
ranged attack, which for most tanks is small: "low range damage"). Without a cooldown it would be up 2 rounds in 3
for 30 energy; with 5 it's 2 in 5. Compare Brace (40 energy, the next hit on it cut). Swapping out before the 3rd
round: the armour goes with it and never bursts (simplest), or bursts on whoever's in front when it's back?
Draft: it goes. Learners: the Geos, Crystalback, Ironhide, Rust Beetle, Gravewarden, Glob.

**10. Soul Swap.** The engine keeps a stone on each fighter for the fight (`soulStone` on the Fighter), so a
swap is one field each way and lasts the fight by itself; swapping out and back keeps the traded stone. Cases:
one side has no stone (bosses never do, nor most Commons and Uncommons): it takes yours and you're left with none,
so against a boss it only ever costs you. Draft rule: **no effect, energy still spent, if neither has a stone**;
otherwise the trade happens even if one side gives nothing (that's the gamble, and the AI won't do it blind).
Stones that act once (Energized's start energy, Haunting Presence on entry) do nothing new when traded mid-fight;
Revitalise, Perfectionist, Reckless, Toxic Skin, Spiked Plating, Inner Fire, Absorbent Skin, Trickster, Unstoppable
Force all work at once. Using it twice swaps back. 60 energy, no cooldown. **Question:** should the card and the
Bestiary say what a creature's stone is *now* during a fight (the battle screen would need a small mark)?
Learners: the Divines and the spirit-looking (Dustwraith, Flicker Wisp, Dust Sprite, Hexed Puppet).

**11. Backstab.** In this engine swaps resolve before attacks and the one coming in takes the hit. Two readings:
(a) Backstab lands on the newcomer at 2.5× (punishes the whole team for swapping; harsh on a fresh creature);
(b) **Backstab strikes before the swap, hitting the one leaving at 2.5×**, the only attack that beats a swap. (b)
is the move the name describes and rewards reading a swap, which the user has said is the kind of play they want.
Draft is (b). Counts: chosen swaps and Bounce (the player picked it). Doesn't count: Smoke Bomb (it goes first and
is already gone), Haunting Scream's flight, Sweep. A plain 10-power, 20-energy steady hit otherwise, like Rock
Toss. Learners: the Underkin and the sneaks (Veilstalker, Mr. Shadows, Gloom Gnome, the Mole Hag).

**12. Brittle Snap.** 15 power for 40 energy (a little under usual) plus the brittle status: the next melee hit on
the target does +50% and clears it. It stays on the bench and until it's hit; a ward keeps it off; casting it
again doesn't stack. Pairs with the Battlemages (Veilstalker, Deep Angler, Mole Hag) who can snap then hit.
Learners: the Geos, the Battlemages, the Mole Hag, the Gloom Gnome.

### Things to settle before building

- **Rarity pools and the registry.** Twelve new codexes change the Common, Uncommon, Rare and Epic scan pools, so
  `npm run registry:rules` must run and the migration be applied the same day it's pushed (a test fails until then).
- **New kinds:** reckless, multihit, marked, reflect, frostarmour, soulswap, backstab, brittle (8), plus a rounds
  range on weaken and the Barrage → Bombard rename. Each gets a battle test, and the Hard and Master AI need to
  know Reflect, Backstab and Soul Swap (the rest they can treat as hits or buffs).
- **Attack effects** (lib/fx): each new move needs one of the 31 approved clips or a new one; Ice Spike and Sun
  Blaze want their own. Drafts in /lab/fx first.
- **Sim before shipping**, as the 2026-11 batch had: a 40-fight mirror per move at Lv 5–30, reported as win-rate
  shifts so the user can trim. Multi-hits and Backstab are the ones most likely to surprise.

## The two new creatures

Both follow the roster's rules (lib/creatures/rosterV2.ts): an archetype sets which styles' core moves they
know, their %s follow today's creatures of the same rarity and archetype, soul stones only from Rare up
(`POOLS`), and their size is looks only (lib/creatures/sizes.ts). Both need PixelLab art (front, back and, later,
a walk) to the approved style: samples in /lab/art before anything goes in, and the user's go-ahead before credits.

### Mazziki — Beast, Rare, size 4

*An orangutan of the deep woods with a gnarled staff and a battered wizard's hat: a magic attacker that can take a
hit.*

- **Archetype:** Warden (magic tank), but with more magic than the Crystalback and less wall: draft %s
  `atk 8, rng 3, mag 24, agil 8, mdef 14, rdef 10, magdef 14, hp 30`, base HP 105 (the Gloom Gnome is the
  Uncommon magic-with-HP creature at mag 20 / hp 25; the Crystalback the Rare wall at magdef 42 / hp 70).
- **Races:** Beast. (Beast's Rare today is the Bellow Toad; two Rares in a race is fine now, as the 2026-11-26
  newcomers showed.)
- **Soul stone pool (draft):** Absorbent Skin, Unstoppable Force, Energized.
- **Codexes it could read:** Sun Blaze, Frost Armour, Roar, Reckless Swing, Mega Smash, Brittle Snap, Crystal
  Armour, Nullifying Voice.
- **Art brief:** russet fur, long arms, a knotted staff taller than itself, a dark blue hat with a bent tip;
  front view sitting on its haunches, back view for its side of a fight; size 4 (big beast). Walk: the 4-legged
  set is still to come, so it stands and bobs till then.
- **Packs** (lib/dungeon/packs.ts): none unless the user wants one.

### Tribal Marksman — Humanoid / Toxic, size 3, rarity to pick

*A painted hunter with feathers in his hair and a blowpipe, wooden plates strapped on, brown skin and bark, with
bright green, red and purple paint as if daubed on.*

- **Rarity:** not given. **Draft: Rare** (a ranged creature with magic on the side and a Toxic race edge is a lot
  for Uncommon; Humanoid's Rare is Aurelius, Toxic's the Glob). Uncommon would mean smaller %s than below.
- **Archetype:** Spellbow (ranged main, magic second). Draft %s `atk 6, rng 22, mag 12, agil 18, mdef 5, rdef 8,
  magdef 6, hp 15`, base HP 86 (Aurelius is rng 22 / hp 25 with melee; the Dustwraith the Rare Spellbow at mag 20 /
  agil 32).
- **Races:** Humanoid and Toxic: its core kit is the Humanoid ranged moves plus a Toxic one (`coreFor`), and
  Poison Dart suits it.
- **Soul stone pool (draft):** Toxic Skin, Perfectionist, Trickster.
- **Codexes it could read:** Barrage, Hunter's Mark, Poison Dart, Ice Spike, Razor Arrows, Bolas Shot, Caltrops.
- **Art brief:** person-sized (3), three-quarter stance with the blowpipe raised, feather crest, bark-and-plank
  armour over the chest and one shoulder, paint in the three bright colours on the face, arms and wood; front and
  back; a biped, so its 8-frame walk can follow the other 19.

### Questions for the user

1. Barrage: 3–7 hits on one target, or spread across their team?
2. Ice Spike: 40 energy (an Uncommon's edge) or 50 (the plain curve)?
3. Reflect: statuses only, or blood and curse ticks too? One round, or until it next acts?
4. Backstab: strike the leaver before the swap (draft), or the newcomer after it?
5. Soul Swap against a creature with no stone: trade anyway (draft) or no effect?
6. Tribal Marksman's rarity, and whether either creature joins a pack.
7. Sun Blaze: add a 25% burn on the strike, or keep it a clean hit?
