// lib/creatures/creatureRoll.ts
// Every creature (and creature card) is an individual: its proficiency %s
// are rolled around its species' values, and it starts with its own moves.
//
// % roll (the user, 2026-12-18: "larger chunks that are more meaningful"): 1, 2 or 3 rolls (a third each); each is 3% or 5%
// (half each), up on one random stat and down by as much on another (the user, 2026-12-21: "if you are +5 somewhere, you need
// to -5% somewhere else"), so the total never changes; no stat more than ROLL_CAP from its species value (nor below 0).
// (Till then points moved between stats one at a time, rollProficiencyOld: the Labyrinth's foes still roll that way, as their
// rolls are made while a run's map is built and a new roll would reshuffle every map after it.)
//
// Starting moves: the species' own (3 in Combat V2), and a small chance
// (RARE_MOVE_CHANCE) of a rare learnable move in the empty fourth slot.

import { LEARNABLE_MOVES, MOVE_SLOTS, defaultMoveNames, type CreatureProficiency, type CreatureTemplate } from "./creatureData";
import { rollSoulStone, type SoulStoneKey } from "./soulStones";

export const ROLL_COUNTS = [1, 2, 3];      // how many rolls, each as likely
export const ROLL_CHUNKS = [3, 5];         // each roll's size in %, each as likely
export const ROLL_CAP = 10;                // no stat more than this from its species value
// The old roll's (foes only, rollProficiencyOld):
export const ROLL_SPREAD_SHARE = 0.04;    // max ± per stat, as a share of the species' total %s
export const ROLL_SPREAD_MIN = 2;
export const ROLL_TRANSFER_SHARE = 0.08;  // most 1-point moves, as a share of the total
export const ROLL_TRANSFERS_MIN = 4;
export const RARE_MOVE_CHANCE = 0.1;   // per move slot
// A move some species are always born knowing, in the fourth slot (in place of the rare roll): its signature move.
// The Labyrinth Sprite's Mirage (the user, 2026-11-26: "good utility move (I pick)").
export const BORN_MOVES: Record<string, string> = { labyrinth_sprite: "Mirage" };

type Rng = () => number;
type ProfKey = keyof CreatureProficiency;
const KEYS: ProfKey[] = ["atk", "rng", "mag", "agil", "mdef", "rdef", "magdef"];

const randInt = (min: number, max: number, rng: Rng) => min + Math.floor(rng() * (max - min + 1));
const pick = <T,>(arr: T[], rng: Rng) => arr[Math.floor(rng() * arr.length)];

const total = (p: CreatureProficiency) => KEYS.reduce((s, k) => s + (p[k] ?? 0), 0);
export const rollSpread = (base: CreatureProficiency) => Math.max(ROLL_SPREAD_MIN, Math.round(total(base) * ROLL_SPREAD_SHARE));
export const rollTransfers = (base: CreatureProficiency) => Math.max(ROLL_TRANSFERS_MIN, Math.round(total(base) * ROLL_TRANSFER_SHARE));

export function rollProficiency(base: CreatureProficiency, rng: Rng = Math.random): CreatureProficiency {
  const p = { ...base };
  // Its HP % can take part too (a species with one).
  const keys: ProfKey[] = base.hp === undefined ? KEYS : [...KEYS, "hp"];
  const rolls = pick(ROLL_COUNTS, rng);
  for (let i = 0; i < rolls; i++) {
    const size = pick(ROLL_CHUNKS, rng);
    // Only stats with room for the whole chunk: an even pair or none.
    const up = pick(keys.filter((k) => (p[k] ?? 0) + size <= (base[k] ?? 0) + ROLL_CAP), rng);
    const down = pick(keys.filter((k) => k !== up && (p[k] ?? 0) - size >= Math.max(0, (base[k] ?? 0) - ROLL_CAP)), rng);
    if (!up || !down) continue;
    p[up] = (p[up] ?? 0) + size;
    p[down] = (p[down] ?? 0) - size;
  }
  return p;
}

// Whether the even roll (rollProficiency) could have made these %s: their differences from the species' are at most
// ROLL_COUNTS' most pairs of one ROLL_CHUNKS size up and as much down. (Klutz brought foes home with the old roll till
// 2026-12-24: this finds them.)
export function isEvenRoll(base: CreatureProficiency, p: CreatureProficiency): boolean {
  const keys: ProfKey[] = base.hp === undefined ? KEYS : [...KEYS, "hp"];
  const d = keys.map((k) => (p[k] ?? 0) - (base[k] ?? 0));
  const biggest = Math.max(...ROLL_CHUNKS) * 2;
  const undo = (left: number): boolean => {
    if (d.every((x) => x === 0)) return true;
    if (left === 0 || d.reduce((s, x) => s + Math.abs(x), 0) > left * biggest) return false;
    for (const size of ROLL_CHUNKS) for (let up = 0; up < d.length; up++) for (let down = 0; down < d.length; down++) {
      if (up === down) continue;
      d[up] -= size; d[down] += size;
      const ok = undo(left - 1);
      d[up] += size; d[down] -= size;
      if (ok) return true;
    }
    return false;
  };
  return undo(Math.max(...ROLL_COUNTS));
}

// An even roll in the image of an old one (the user's option B, 2026-12-25): as many rolls of each size as the even roll
// makes, each going up on a stat the old roll raised and down on one it lowered (the more it moved a stat, the likelier),
// so the creature keeps its leanings at the even roll's size. An old roll that moved nothing gets a plain even roll.
export function evenRollLike(base: CreatureProficiency, old: CreatureProficiency, rng: Rng = Math.random): CreatureProficiency {
  const keys: ProfKey[] = base.hp === undefined ? KEYS : [...KEYS, "hp"];
  const moved = (k: ProfKey) => (old[k] ?? 0) - (base[k] ?? 0);
  const ups = keys.filter((k) => moved(k) > 0), downs = keys.filter((k) => moved(k) < 0);
  if (!ups.length || !downs.length) return rollProficiency(base, rng);
  const weighted = (ks: ProfKey[]) => {
    let x = rng() * ks.reduce((s, k) => s + Math.abs(moved(k)), 0);
    return ks.find((k) => (x -= Math.abs(moved(k))) < 0) ?? ks[ks.length - 1];
  };
  const p = { ...base };
  const rolls = pick(ROLL_COUNTS, rng);
  for (let i = 0; i < rolls; i++) {
    const size = pick(ROLL_CHUNKS, rng);
    const upOk = ups.filter((k) => (p[k] ?? 0) + size <= (base[k] ?? 0) + ROLL_CAP);
    const downOk = downs.filter((k) => (p[k] ?? 0) - size >= Math.max(0, (base[k] ?? 0) - ROLL_CAP));
    const up = upOk.length ? weighted(upOk) : undefined, down = downOk.length ? weighted(downOk) : undefined;
    if (!up || !down) continue;
    p[up] = (p[up] ?? 0) + size;
    p[down] = (p[down] ?? 0) - size;
  }
  return p;
}

// The roll before 2026-12-18, kept for the Labyrinth's foes (see the top of this file).
export function rollProficiencyOld(base: CreatureProficiency, rng: Rng = Math.random): CreatureProficiency {
  const p = { ...base };
  const spread = rollSpread(base);
  const transfers = randInt(1, rollTransfers(base), rng);
  // Its HP % can take part too (a species with one), though the spread
  // stays sized by its other %s.
  const keys: ProfKey[] = base.hp === undefined ? KEYS : [...KEYS, "hp"];
  for (let i = 0; i < transfers; i++) {
    const from = keys.filter((k) => (p[k] ?? 0) > Math.max(0, (base[k] ?? 0) - spread));
    const fromKey = pick(from, rng);
    const to = keys.filter((k) => k !== fromKey && (p[k] ?? 0) < (base[k] ?? 0) + spread);
    if (!fromKey || to.length === 0) continue;
    const toKey = pick(to, rng);
    p[fromKey] = (p[fromKey] ?? 0) - 1;
    p[toKey] = (p[toKey] ?? 0) + 1;
  }
  return p;
}

export function rollMoves(c: CreatureTemplate, rng: Rng = Math.random): string[] {
  // Its species' starting moves (Combat V2: its main style's 3 core moves;
  // the rest come from codexes).
  const own = defaultMoveNames(c);
  // A rare move fills the empty slot, never replacing a starting move (the
  // user, 2026-10-26). Older species (all 4 slots full) have no room for one.
  // (A born move takes the slot; the roll is still made, so what's rolled after it is as it always was.)
  if (own.length >= MOVE_SLOTS) return own;
  const lucky = rng() < RARE_MOVE_CHANCE;
  const born = BORN_MOVES[c.id];
  if (born && !own.includes(born)) return [...own, born];
  if (!lucky) return own;
  const options = LEARNABLE_MOVES.filter((m) => m.type === c.cls && !own.includes(m.name));
  return options.length > 0 ? [...own, pick(options, rng).name] : own;
}

// soulStone: the passive power some Rare+ creatures are born with (lib/creatures/soulStones.ts); null: none.
export type CreatureRoll = { proficiency: CreatureProficiency; moves: string[]; soulStone?: SoulStoneKey | null };

// oldRoll: the Labyrinth's foes (lib/dungeon/run.ts makeEnemy), whose rolls are made while a run's map is built.
export function rollCreature(c: CreatureTemplate, rng: Rng = Math.random, oldRoll = false): CreatureRoll {
  const proficiency = (oldRoll ? rollProficiencyOld : rollProficiency)(c.proficiency, rng);
  const moves = rollMoves(c, rng);
  return { proficiency, moves, soulStone: rollSoulStone(c, rng) ?? null };
}
