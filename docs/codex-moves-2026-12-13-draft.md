# Draft: the 2026-12-13 codex moves

**Status: built 2026-12-14 (decision 82; as built: [design/combat.md](design/combat.md#the-2026-12-13-codex-moves--the-user-2026-12-13-decision-82)).** The user's ticks set the learners and Bloodthirst 35 / 45, Life Swap 40, Smell Weakness 20 and Substitute 40 energy; the questions below were left open, so the drafted answers were built (🧪). Two readings changed in building: the 3-round stay is the AI's own rule (players can swap any time), so Substitute has none; and Cull leaves Horn Rush's double count out. The draft below is kept as it was. The names, styles, races, rarities and what each
move does are the user's (2026-12-13; Cull's 3-round cooldown too). The numbers, the readings and the questions are
Claude's, drafted on today's rules: the Big moves powers (decision 81; Claw 30 for 20 energy, Ice Spike 60 for 40,
Horn Rush 60 for 50, Feast 70 for 60) and the stat ladders (`STAT_LADDERS`, engine.ts: buffs 175% → 250% → 300%,
debuffs 60% → 40% → 20%, every stat change wiped on a swap). 🧪 numbers throughout.

Once answered, the build is as decision 75's was: new kinds in lib/combat/battle.ts, the moves in
lib/creatures/codexMoves.ts, a test file, the AI taught the ones it must see coming, attack effects from the approved
set, combat.md, then `npm run registry:rules` and its migration (seven codexes change the scan pools).

## The moves

| # | Move | Style | Race | Rarity | Power | Energy | Effect (draft) | Engine |
|---|---|---|---|---|---|---|---|---|
| 1 | Bloodthirst | melee | Underkin | Rare | 60 | 50 | if it knocks the foe out, the same swing lands on the replacement as it comes in | new kind `bloodthirst` |
| 2 | Life Swap | utility | Divine | Rare | — | 50 | the two on the field trade HP % | new kind `lifeswap` |
| 3 | Smell Weakness | utility | Beast | Common | — | 10 | shows which of the foe's three defences is lowest, for the rest of the fight | new kind `sniff` |
| 4 | Substitute | utility | Humanoid | Common | — | 20 | swaps with a creature you pick; it comes in with half of every stat change you had | new kind `substitute` |
| 5 | Copycat | utility | Beast | Epic | — | 40 | goes first; copies every stat increase the foe has, till it swaps out | new kind `copycat` |
| 6 | Cull | melee | Underkin | Rare | 55 | 50 | on a knock-out: +50% melee attack and +50% agility, stacking; 3-round cooldown | new kind `cull` |
| 7 | Crystal Focus | utility | Geo | Uncommon | — | 30 | its multi-hit moves land more hits, till it swaps out | new kind `focus` |

## Notes and questions, move by move

**1. Bloodthirst.** A knocked-out creature is replaced at the end of the round, so the follow-up lands then, on the
newcomer as it arrives (like caltrops do), worked out afresh against the newcomer's defences and race. It's free and
it can knock that one out too, but it doesn't chain a third time. Nothing follows if the foe has no one left, or if the
knock-out came from something else that round (poison, a cloud). 60 power for 50 energy is a plain Rare hit; the
follow-up is its edge. **Question:** full strength on the newcomer, or half? Full is a big swing in 5v5.

**2. Life Swap.** Both sides' HP become the other's share of their own max (you at 20%, the foe at 90%: you go to
90%, the foe to 20%). That's the strongest comeback in the game for a Rare, so: **Questions:** (a) a cooldown, or
once per fight per creature? Draft: once per fight. (b) Bosses: draft is that a boss can't be swapped with (energy
still spent), as a boss at 100% would hand a near-dead creature full health and drop the boss to a sliver. Or should
it work on bosses at a cap (e.g. at most 25% moved)? (c) Does a ward (Crystal Armour) or Reflect stop it? Draft: no,
it's not a status.

**3. Smell Weakness.** Only useful if the player can't already see the foe's defences in a fight. They can't:
the battle screen's stats line (`StatsLine`, BattleScreen.tsx) is shown for your own creature only. So the sniff
marks the weakest (melee, ranged or magic) on the foe's card until it falls, bench included. The
AI knows every number already, so it never uses it. It takes the creature's turn. **Question:** as asked it's pure
information for a turn. Keep it so (10 energy, cheap to make up for it), or give it a small bite, e.g. your next hit
of that style on that foe does +25%?

**4. Substitute.** A swap you make with a move, so it resolves as swaps do (before attacks; the one coming in takes
the foe's hit). The newcomer gets half of each change: 150% melee → 125%, 250% → 175%; a 60% weaken → 80%; Voltage
Surge, Whiplash agility and guards the same way. Statuses that aren't stat changes (poison, bleed, marks) stay with the
one leaving. Under the ladder rules a plain swap wipes everything, so this is the only way to carry a buff over.
**Questions:** (a) does it obey the 3-round stay (a creature that just came in can't swap out yet), or is getting out
early part of the point? Draft: it obeys it. (b) A half step sits between ladder steps: the next buff from there
climbs to the next full step (125% → 175%). OK?

**5. Copycat.** Goes first (as Brace does), then takes each of the foe's stat increases where they're higher than
its own: attack boosts at their ladder step, Voltage Surge, Whiplash's agility, haste. Not one-round things (Frost
Armour's guard, Brace). A snapshot: buffs the foe gains later aren't copied. It keeps them till it swaps out (the
ladder rule would wipe them anyway). Copycat on a foe with no buffs does nothing, energy spent. Epic at 40 energy:
it's a hard counter to stacking, which is what the AI's next build teaches it to do.

**6. Cull.** 55 power, 50 energy, 3-round cooldown (the user). On a knock-out: +50% melee attack and +50% agility.
**Questions:** (a) "melee stats": melee attack only, or melee defence too? Draft: attack only. (b) Stacking: draft
adds +50% a kill (150%, 200%, 250%…) with no cap, wiped on a swap like every stat change. Cap it at the ladder's
top (300%)? (c) Bloodthirst and Cull are both Underkin Rare melee "on a kill" moves; fine together, or should one
move rarity?

**7. Crystal Focus.** Lasts till it swaps out; casting again doesn't stack. Barrage's extra-hit odds go from 50 / 30 /
10 / 5% to 75 / 55 / 30 / 15% (4.3 hits on average, from 3.7); Hail of Blades' 2–5 even becomes 3–5 even (4, from
3.5). **Concern:** only Barrage and Hail of Blades are multi-hit (Spirit Blade's three swings are fixed; Bombard hits
everyone once), so Crystal Focus is a dead codex on any creature without one of them. **Questions:** (a) give it to
learners of Barrage or Hail of Blades only? (b) count Spirit Blade (+1 swing) too?

## Things to settle before building

- **Learners, power and energy:** the user's, on the tick chart (claude.ai/artifact/TePMUaa3yJW2wgKzyRHZFP; its db:
  `learners/<move>`, `numbers/<move>`, `notes/general`).
- **The AI:** Bloodthirst and Cull it can treat as hits that like finishing blows; Life Swap (use when low against a
  healthy foe), Copycat (when the foe has stacked) and Substitute (to carry buffs) need teaching, and it must see
  Copycat coming before stacking buffs. Smell Weakness it skips.
- **Screens:** Substitute needs the bench picker on a move; Smell Weakness needs a mark on the foe's card.
- **Registry:** seven codexes change the Common, Uncommon, Rare and Epic pools: `npm run registry:rules` and the
  migration the same day it's pushed.
