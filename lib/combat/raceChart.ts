// lib/combat/raceChart.ts
// Combat V2's race chart (live since 2026-10-26; the switch: LIVE_RULES in
// engine.ts). Each race is effective against 3 others and weak to 3. Some
// pairs are effective against each other, and that's intended.
//
// A move against one defending race:
// - effective (the move's race beats it): RACE_EFFECT.strong
// - resisted (the defender's race beats the move's race, and not both ways): RACE_EFFECT.resisted
// - otherwise neutral.
// Against two races the two multiply (1.25 × 1.25 ≈ 1.56 for a double weakness).
// A move of one of the attacker's own races gets MATCH_BONUS, once.

import type { Skill } from "../creatures/creatureData";
import { MOVE_RACES, type RaceV2 } from "../creatures/racesV2";

// ×2 / ×0.5 (Big moves, the user, 2026-12-12; ×1.25 / ×0.8 till then, the user's option B of 2026-10-26, which was 1.4 / 0.75).
// Two defending races stack (the user: "race charts do stack"): a double weakness ×4, a double resistance ×0.25.
export const RACE_EFFECT: RaceEffect = { strong: 2, resisted: 0.5 };
export const MATCH_BONUS = 1.15;
// double: a double weakness comes to this in place of strong × strong (the New stats test: ×3, not ×4).
export type RaceEffect = { strong: number; resisted: number; noStack?: boolean; double?: number };

export const RACE_BEATS: Record<RaceV2, RaceV2[]> = {
  undead:     ["geo", "toxic", "humanoid"],
  divine:     ["undead", "toxic", "underkin"],
  beast:      ["underkin", "humanoid", "undead"],
  underkin:   ["toxic", "geo", "divine"],
  geo:        ["beast", "divine", "undead"],
  humanoid:   ["geo", "underkin", "beast"],
  toxic:      ["beast", "humanoid", "divine"],
};

// One move race against one defending race.
// (`effect`: other multipliers than the chart's own, e.g. the vending machine's Reverse Predijuice: lib/dungeon/vend.ts.)
export function raceVs(move: RaceV2, defender: RaceV2, effect: RaceEffect = RACE_EFFECT): number {
  if (RACE_BEATS[move].includes(defender)) return effect.strong;
  if (RACE_BEATS[defender].includes(move)) return effect.resisted;
  return 1;
}

// One move race against all the defender's races (none: neutral). noStack: two races don't multiply, the whole stays between
// resisted and strong.
export const raceVsAll = (move: RaceV2, defender: RaceV2[] = [], effect: RaceEffect = RACE_EFFECT) => {
  const m = defender.reduce((m, r) => m * raceVs(move, r, effect), 1);
  if (effect.noStack) return Math.min(effect.strong, Math.max(effect.resisted, m));
  return effect.double && m > effect.strong ? effect.double : m;
};

// How a move's race is decided:
// - "own": the attacker's own race (two races: whichever lands better), so
//   the match bonus always applies. Stands in until moves have real races.
// - "drafted": the move's race from MOVE_RACES (none: neutral).
export type MoveRaceMode = "own" | "drafted";

type Side = { races?: RaceV2[] };

// A move's race: the draft race of an older move (MOVE_RACES), the race a
// codex move lands as (asRace), or its own (race: the special moves, e.g.
// Dark Seal, Impale; they landed neutral until 2026-11-13); none for the core
// moves (neutral since 2026-11-12), the bosses' moves and Klutz's.
export const raceOfMove = (skill: { name: string; asRace?: RaceV2; race?: RaceV2 }): RaceV2 | undefined => MOVE_RACES[skill.name] ?? skill.asRace ?? skill.race;

// The move's race in this matchup, or none.
export function moveRace(skill: Skill, attacker: Side, defender: Side, mode: MoveRaceMode): RaceV2 | undefined {
  if (mode === "drafted") return raceOfMove(skill);
  const own = attacker.races ?? [];
  if (own.length === 0) return undefined;
  return own.reduce((best, r) => (raceVsAll(r, defender.races) > raceVsAll(best, defender.races) ? r : best));
}

// The whole race multiplier for a hit: effectiveness × match bonus.
export function raceMultiplier(skill: Skill, attacker: Side, defender: Side, mode: MoveRaceMode, effect: RaceEffect = RACE_EFFECT): number {
  const r = moveRace(skill, attacker, defender, mode);
  if (!r) return 1;
  const match = attacker.races?.includes(r) ? MATCH_BONUS : 1;
  return raceVsAll(r, defender.races, effect) * match;
}
