// lib/dungeon/brood.ts — the Brood Mother's spiderlings, out patrolling the Abyss (the user, 2026-12-09: "her brood being
// found throughout the dungeon too… they spawn alone and patrol, sometimes as groups of 2 that you have to fight at once").
// BROOD_SHARE of the Abyss's creature dens hold her brood instead: one spiderling, or BROOD_PAIR of the time two that move
// about as one (a pack, lib/dungeon/packs.ts: "brood"). They always walk (place.ts). Every bite of theirs that lands on your
// creatures makes her bigger for the boss fight (run.ts broodBites, broodGrowth). Rolled as the run starts (walkRun.ts),
// each room from the run's seed and its id (`brood:<seed>:<room>`), so nothing else the run rolls moves. 🧪 Claude's numbers.
import { makeEnemy, rollEnemyDrops, type DungeonId, type Room } from "./run";
import type { BattleEvent } from "../combat/battle";

export const BROOD_DUNGEON: DungeonId = 3;  // the Abyss
export const BROOD_SHARE = 0.5;             // of its creature dens (0.25 till 2026-12-10, the user: "I think we add more")
export const BROOD_PAIR = 0.3;              // …of them two spiderlings, fought at once
export const BROOD_SPECIES = "brood_spiderling";
// Patrols are her small fry (the user, 2026-12-10: "lower level and hp, around 140 hp on average, but have some variance on the
// level you can find"): each spiderling BROOD_LEVEL_DROP below its den's level, give or take BROOD_LEVEL_SPREAD, never under
// BROOD_LEVEL_MIN (the Abyss's dens are Lv 18–26: so Lv 5–21, about 140 HP on average with their gear, 50–240).
export const BROOD_LEVEL_DROP = 9;
export const BROOD_LEVEL_SPREAD = 4;
export const BROOD_LEVEL_MIN = 5;
export const BROOD_PACK = "brood";          // a pair's pack id (not one of PACKS: no other room picks it)
type Rng = () => number;

// A den, perhaps made a brood room: its spiderlings below the den's level (BROOD_LEVEL_DROP), Rare, their gear a rarity up as
// every Abyss foe's.
export function withBrood(r: Room, dungeon: DungeonId, rng: Rng): Room {
  if (dungeon !== BROOD_DUNGEON || r.kind !== "easy" || !r.enemies?.length || rng() >= BROOD_SHARE) return r;
  const n = rng() < BROOD_PAIR ? 2 : 1, den = r.enemies[0].level;
  const levelOf = () => den === undefined ? undefined : Math.max(BROOD_LEVEL_MIN, den - BROOD_LEVEL_DROP + Math.floor(rng() * (2 * BROOD_LEVEL_SPREAD + 1)) - BROOD_LEVEL_SPREAD);
  const enemies = Array.from({ length: n }, () => makeEnemy("rare", "epic", [], rng, levelOf(), BROOD_SPECIES));
  rollEnemyDrops(enemies, rng);
  const { pack: _pack, ...rest } = r;
  void _pack;
  return { ...rest, enemies, brood: true, ...(n === 2 ? { pack: BROOD_PACK } : {}) };
}

// The bites a fight's spiderlings landed on your creatures (side A): what grows her (run.ts broodBites).
export const broodBitesIn = (log: BattleEvent[]): number =>
  log.filter((e) => e.type === "attack" && e.side === "B" && e.attacker === "Spiderling" && !e.missed && e.damage > 0).length;
