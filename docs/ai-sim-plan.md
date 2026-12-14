# The AI sim project (planned 2026-12-12; phase (a) done)

The user's brief, 2026-12-12: the ranked AI rivals are too weak ("I still beat every one pretty easy"), and the game's AI
doesn't play Big moves (decision 81): it doesn't stack the stat ladders on purpose, debuff walls, swap out to clear
debuffs, or save energy for the right moment (a cheap move when it expects a wall to come in). Run a great many battles
in the background, learn what wins, and build **seven AI levels**: 1 a basic bot, 7 one the user loses to most of the
time. Real **synergies**, not random teams: a tank that uses %-HP moves, a fast hard-hitting attacker with a self-buff,
creatures that pin a foe so a teammate's best move lands, race moves on creatures of that race (the match bonus), etc.

## The sims (the user's spec)

A **box of 50 weapons and 200 armour pieces of each rarity** to kit teams from, and these bands:

| Band | Level | Rarities |
|---|---|---|
| 1 | 5 | up to Uncommon |
| 2 | 10 | Rare |
| 3 | 15 | Epic and Rare |
| 4 | 20 | Epic |
| 5 | 30 | Epic and Legendary |
| 6 | 50 | Legendary |

## How (keep it cheap: the user's budget is the limit, not the machine)

The user's usage is spent on Claude's turns (writing code, reading output), not on sims running, so:

- **Sims run as background scripts that write compact summary files** (one line a result, a few KB). Never read raw battle
  logs; never print a fight to the conversation.
- **One AI with settings, not seven AIs**: a policy with knobs (how many turns it looks ahead; whether it reads the
  opponent's likely swap and guards against a wall coming in; energy planning; playing the ladders: stacking buffs when
  safe, stacking debuffs on a wall, swapping out when stacked against; team-building quality). Level 1 has them all off,
  level 7 all on with the strongest synergy teams. Levels are tuned by playing each other (cheap), then the user plays
  level 7 in /lab/match (the real test).
- **Phases, each worth having alone**, with a short report and a stopping point after each:
  - **(a) The harness and the first sims**: the gear box, a team builder (kits creatures from the box: weapon style,
    armour, moves incl. race moves on their race), the six bands, many battles in parallel → which teams, pairings and
    moves win, per band. Report: the top synergies, with numbers.
    **Built** (`npm run sim:ai`; lib/sim/, tests/aiSim.test.ts in worker mode, scripts/ai-sim.mjs; resumable,
    results in `sims/<run>/report.md`, gitignored). First full run (desktop, 197 min): no creature or move pair wins
    beyond its parts once checked on fresh data, and none of 14 combos tested head on does either (Haemorrhage +
    poison does worse together); Hail of Blades and Barrage lead from Rare up; attackers beat tanks and supports in
    every band; Dragonscale Tunic is the set on nearly every top team; best teams win 78-96% against random teams.
    Caveat: both sides played today's hard AI, which misjudges setup moves, so phase (b) may change this.
  - **(b) The AI brain**: the settings above, built on lib/combat/thinkingAi.ts; the ranked rivals (lib/pvp/rivals.ts)
    moved onto it.
    **Built** (2026-12-11): `Brain` in thinkingAi.ts, settings readSwap, energy and ladders (0 to 1); the four levels
    are brains with them off and play as before; rivals take a level or a brain (`Rival.ai`). Trial
    (`npm run sim:ai -- --brains`, each setting against Hard, same teams both ways, 2,160 games each): all three 53%,
    energy 52% (57% at Lv20), readSwap 51%, ladders 49%, Master 50%. More futures don't help: the imagined futures
    are the limit (both sides only hit there), so the next step is smarter imagined play.
    Tried the same evening: `imagine` (both sides buff, debuff, swap and save energy in the imagined futures; kept,
    off). Against Hard: imagine 49%, imagine + all three 51%, Master with all of it 52%; all three again 51% (the 53%
    was partly noise). Between two AIs the teams decide (best teams beat random 78-96%), not the play, so phase (c)
    leans on teams, some unpredictability (the user beats rivals by planning round the AI) and the user's own games.
  - **(c) The seven levels**, tuned by self-play; level 7 checked against the user.
    **Started from the user's games** (2026-12-14): their 35 logged ranked games (docs/ideas/ai-lessons-from-ranked-2026-12.md)
    and the principles of competitive play (docs/ideas/pvp-principles-2026-12.md) gave `Brain.discipline` and
    `Brain.mix` (thinkingAi.ts `TACTICS`), now the Hard and Master rivals' play (docs/design/online.md, the rivals).
    49% against Hard (±7) with a third of its swaps; judged next by the user's own games against it.
- **Rules that hold**: game rules stay as they are (this changes how the AI plays, and the rivals' teams, not the
  numbers); `npm run pvp:rivals` only when the user asks (every player meets those rosters); slow sims are background
  jobs and one at a time on a machine short of memory; nothing pushed without the user's go.

## Machines (`npm run sim:bench`)

Standard battles (tests/simBench.test.ts: 5v5 Epics Lv 20, the hard AI both sides), one core then every spare core.

| Machine | One core | All cores | 10,000 battles |
|---|---|---|---|
| Laptop: i5-1145G7, 8 cores, 17 GB RAM (2–3 GB free) | 0.41 battles/s | 1.54/s (7 workers) | ~108 min |
| Desktop: Ryzen 7 7800X3D, 16 cores, 33 GB RAM (18 GB free) | 1.19 battles/s | 7.02/s (15 workers) | ~24 min |
