// lib/creatures/instance.ts
// Turning a creature from your inventory into what it fights as: its species
// template plus its own rolled %s, its moves and its equipped gear.

import type { CreatureOrItemDrop } from "../types";
import { buildFighter, combatSummary } from "../combat/loadout";
import { wornArmor } from "../items/armor";
import { fighterEnchants } from "../items/enchantments";
import type { ItemKey } from "../items/ceilings";
import { RESTYLED_SPECIES } from "./rosterV2";
import { combatRules } from "../combat/engine";
import { toStatModel } from "../combat/statModel";
import { defaultMoveNames, isRetiredMove, renamedMove, replaceRetired, resolveMoves, REUSED_NAMES_BY_SET, startingMoveCount, STARTING_MOVES, type CreatureProficiency, type CreatureTemplate, type Skill } from "./creatureData";

type Stats = Record<string, number> | undefined;

export function proficiencyOf(drop: CreatureOrItemDrop, t: CreatureTemplate): CreatureProficiency {
  // (One saved before a stat existed, the HP %, takes its species' value for it.)
  return drop.proficiency ? { ...t.proficiency, ...drop.proficiency } : t.proficiency;
}

// Combat V2's creatures start with 3 moves, and the rest of their kits need
// codexes (the user, 2026-10-26). One from before that (no moveSet) goes back
// to its starting 3 when the save loads; what it learned from codexes stays.
// Returns whether it changed (then its chosen move slots are cleared too).
export const MOVE_SET = 2;
export function upgradeMoveSet(c: CreatureOrItemDrop, t?: CreatureTemplate): boolean {
  if (c.moveSet === MOVE_SET || !t || startingMoveCount(t) !== STARTING_MOVES) return false;
  c.moves = defaultMoveNames(t);
  c.moveSet = MOVE_SET;
  return true;
}

// The plain moves were cut to the core ones on 2026-11-12 (the user): a
// creature that knows a retired move has it replaced by its closest core
// move, keeping as many moves as it had (replaceRetired). Ones it learned
// from codexes are dropped: it knows its core moves anyway.
// Returns the list with them replaced (the same list if none were).
export function retireMoves(names: string[] | undefined, t: CreatureTemplate): string[] | undefined {
  if (!names?.some((n) => isRetiredMove(renamedMove(n)) && !t.skills.some((m) => m.name === n))) return names;
  return replaceRetired(t, names.map(renamedMove));
}
export const retireLearned = (learned: string[] | undefined) => learned?.map(renamedMove).filter((n) => !isRetiredMove(n));

// Smite and Ambush were retired kit moves, and are now 2026-11 codex moves
// (REUSED_NAMES). A creature saved before those (no codexSet) has any old one
// wiped once, as the cut did (its closest core move); after that, a Smite or
// Ambush it knows is the new one. Returns whether its moves changed.
// Set 2 (2026-12-05): Hunter's Mark, Ice Spike and Backstab the same way; a creature at set 1 keeps its new Smite or
// Ambush and has only the newer names wiped (REUSED_NAMES_BY_SET).
// Set 3 (2026-12-22): Judgement.
export const CODEX_SET = 3;
export function wipeReusedNames(c: { moves?: string[]; learned?: string[]; codexSet?: number }, t: CreatureTemplate): boolean {
  const from = c.codexSet ?? 0;
  if (from >= CODEX_SET) return false;
  c.codexSet = CODEX_SET;
  const reused: Record<string, string> = Object.assign({}, ...Object.entries(REUSED_NAMES_BY_SET).filter(([set]) => Number(set) > from).map(([, names]) => names));
  if (c.learned) c.learned = c.learned.filter((n) => !(n in reused));
  if (!c.moves?.some((n) => n in reused)) return false;
  c.moves = replaceRetired(t, c.moves, reused);
  return true;
}

// Six species changed style on 2026-10-27 (RESTYLED_SPECIES). One you
// already own (no styleSet) moves over once when the save loads: its defence
// and agility rolls stay, its attack %s become the species' new ones with
// its roll's attack gain or loss on the new main style, and it goes back to
// its new starting moves (codex moves of its old style no longer fit it).
// Returns whether its moves changed (then its chosen move slots are cleared too).
export const STYLE_SET = 1;
const ATTACK_KEYS = ["atk", "rng", "mag"] as const;
const MAIN_KEY = { melee: "atk", ranged: "rng", magic: "mag" } as const;
export function upgradeStyle(c: CreatureOrItemDrop, t?: CreatureTemplate): boolean {
  if (c.styleSet === STYLE_SET || !t) return false;
  c.styleSet = STYLE_SET;
  if (!RESTYLED_SPECIES.includes(t.id)) return false;
  if (c.proficiency) {
    const sum = (p: CreatureProficiency) => ATTACK_KEYS.reduce((n, k) => n + (p[k] ?? 0), 0);
    const gain = sum(c.proficiency) - sum(t.proficiency);
    const p = { ...c.proficiency };
    for (const k of ATTACK_KEYS) p[k] = t.proficiency[k];
    p[MAIN_KEY[t.cls]] = Math.max(0, p[MAIN_KEY[t.cls]] + gain);
    c.proficiency = p;
  }
  c.moves = defaultMoveNames(t);
  return true;
}

// The species' %s changed on 2026-11-25 (the user): no zeros (a 0 is 3 now)
// and the Glob's goo (its defences down); and on 2026-11-26 every other
// creature's defences took the balance refresh's lean (docs/balance-refresh-2026-11.md
// §2: a weakness each, attackers less tanky). A creature or card you already
// own moves over once on load (pctSet says how far it has): each change since
// is added to its saved %s, so its own roll stays as it was. (Its HP % needs
// nothing: a saved creature without one takes its species'.)
export const PCT_SET = 3;
export const PCT_SHIFT_2026_11_25: Record<string, Partial<CreatureProficiency>> = {
  moss_wolf: { mag: 3 }, amber_wasp: { rng: 3, mag: 3 }, bellow_toad: { mag: 3 }, dire_wolf: { mag: 3 }, ironhide: { mag: 3 },
  cave_bat: { rng: 3, mag: 3 }, rust_beetle: { mag: 3 }, crystalback: { rng: 3 }, crystal_golem: { rng: 3 }, hollow_matriarch: { mag: 3 },
  dust_sprite: { rng: 3 }, flicker_wisp: { rng: 3 }, veilstalker: { rng: 3 }, the_watcher: { rng: 3 }, void_serpent: { rng: 3 },
  rattlebones: { mag: 3 }, shambler: { mag: 3 }, mr_shadows: { rng: 3 }, storm_phoenix: { mag: 3 }, thicket_archer: { mag: 3 },
  leafblade_scout: { mag: 3 }, aurelius: { mag: 3 }, swamp_witch: { rng: 3 }, sylvaran: { mag: 3 }, flame_imp: { rng: 3 },
  thunderhead: { rng: 3 }, deep_angler: { rng: 3 }, tunnel_wyrm: { rng: 3, mag: 3 }, plague_rat: { rng: 3, mag: 3 }, rotgut_fly: { mag: 3 },
  glob: { rng: 3, mag: 3, mdef: -6, rdef: -7, magdef: -18 }, dreadpox: { rng: 3 }, pale_rider: { rng: 3 },
};
export const PCT_SHIFT_2026_11_26: Record<string, Partial<CreatureProficiency>> = {
  moss_wolf: { mdef: 1, rdef: -1 }, amber_wasp: { mdef: 1, rdef: -2, magdef: 1 },
  bellow_toad: { mdef: -2, rdef: -1, magdef: -4 }, dire_wolf: { mdef: 2, rdef: -3, magdef: 1 },
  ironhide: { mdef: 16, rdef: 3, magdef: -19 }, rust_beetle: { mdef: -4, rdef: 16, magdef: -12 },
  crystalback: { mdef: -18, rdef: 6, magdef: 12 }, crystal_golem: { mdef: -20, rdef: 7, magdef: 13 },
  hollow_matriarch: { mdef: -6, rdef: -15, magdef: -1 }, dust_sprite: { mdef: -1, rdef: 1 },
  flicker_wisp: { mdef: -2, rdef: 1, magdef: 1 }, veilstalker: { mdef: 4, rdef: 2, magdef: -6 },
  the_watcher: { mdef: 2, rdef: -10, magdef: -2 }, void_serpent: { mdef: -5, rdef: -5, magdef: -16 },
  rattlebones: { mdef: -6, rdef: 3, magdef: -1 }, shambler: { mdef: 6, rdef: 2, magdef: -8 },
  dustwraith: { mdef: 2, rdef: 1, magdef: -3 }, mr_shadows: { mdef: 6, rdef: 2, magdef: -8 },
  storm_phoenix: { rdef: -16, magdef: 1 }, thicket_archer: { mdef: -1, rdef: 1 },
  leafblade_scout: { mdef: 1, rdef: 1, magdef: -2 }, aurelius: { mdef: -4, rdef: -1, magdef: -2 },
  swamp_witch: { mdef: -4, rdef: 2, magdef: 2 }, sylvaran: { mdef: -8, rdef: -2, magdef: -4 },
  gleamling: { mdef: -1, rdef: 1 }, flame_imp: { mdef: 1, rdef: -3, magdef: 2 },
  thunderhead: { rdef: -4, magdef: -16 }, deep_angler: { mdef: 2, magdef: -5 }, tunnel_wyrm: { mdef: 16, magdef: -16 },
  plague_rat: { mdef: -2, rdef: 1, magdef: -1 }, rotgut_fly: { mdef: 2, rdef: -3, magdef: 1 },
  dreadpox: { mdef: -12, rdef: 2, magdef: 10 }, pale_rider: { mdef: -4, rdef: -4, magdef: -18 },
};
// The Dire Wolf became the Mythiclaw (the user, 2026-11-26): speed for attack, a little magic, a lighter HP %.
export const PCT_SHIFT_MYTHICLAW: Record<string, Partial<CreatureProficiency>> = {
  dire_wolf: { atk: -8, rng: -1, mag: 3, agil: 14, mdef: -2, rdef: 1, magdef: 3, hp: -10 },
};
// Each set's change, in order: one at set n takes the ones after it.
const PCT_SHIFTS = [PCT_SHIFT_2026_11_25, PCT_SHIFT_2026_11_26, PCT_SHIFT_MYTHICLAW];
export function upgradePcts(c: CreatureOrItemDrop, t?: CreatureTemplate) {
  const from = c.pctSet ?? 0;
  if (from >= PCT_SET || !t) return;
  c.pctSet = PCT_SET;
  if (!c.proficiency) return;
  const p = { ...c.proficiency };
  for (const shift of PCT_SHIFTS.slice(from)) {
    for (const [k, d] of Object.entries(shift[t.id] ?? {}) as [keyof CreatureProficiency, number][]) p[k] = Math.max(0, (p[k] ?? 0) + d);
  }
  c.proficiency = p;
}

// A creature knows only the moves in its slots (the user, 2026-11-24: "moves a
// creature used to know should be removed": teaching a codex replaces a move
// for good; nothing waits in reserve). A save from before kept its born moves
// and every codex move beside its chosen slots: on load those are cut to the
// slots (the user's choice, option 1), and `learned` to the slot moves that
// came from codexes. Idempotent, so it runs on every load. Returns whether
// anything changed. (slots: its chosen move slots, loadout.moves.)
export function pruneMoves(c: { moves?: string[]; learned?: string[] }, slots: string[] | undefined, t: CreatureTemplate): boolean {
  const kept = resolveMoves(t, slots ?? c.moves).map((m) => m.name);
  const learned = (c.learned ?? []).filter((n) => kept.includes(n));
  const same = (a: string[] | undefined, b: string[]) => (a?.length ?? 0) === b.length && b.every((n, i) => a?.[i] === n);
  if (same(c.moves, kept) && (c.learned === undefined ? learned.length === 0 : same(c.learned, learned))) return false;
  c.moves = kept;
  if (c.learned !== undefined || learned.length) c.learned = learned;
  return true;
}

// Moves chosen in the move slots win; otherwise the creature's starting moves.
export function movesOf(drop: CreatureOrItemDrop, t: CreatureTemplate, chosen?: string[]): Skill[] {
  return resolveMoves(t, chosen ?? drop.moves);
}

// armor: the creature's armour pieces (helmet, chest, legs; missing = empty).
// weaponKey: the weapon's type, for its damage-type affinity. weaponItem: the
// weapon itself, for its enchantment (the armour pieces carry theirs).
export function fighterFor(drop: CreatureOrItemDrop, t: CreatureTemplate, weapon?: Stats, armor: (CreatureOrItemDrop | undefined)[] = [], chosenMoves?: string[], weaponKey?: ItemKey, weaponItem?: CreatureOrItemDrop) {
  const worn = wornArmor(armor);
  const f = buildFighter(t, weapon, worn.stats, chosenMoves ?? drop.moves, drop.proficiency, worn.set, weaponKey, drop.level ?? 1, drop.ascended ?? 0);
  const enchant = fighterEnchants(weaponItem, armor);
  // (Its own name, if you gave it one: lib/creatures/nickname.ts.)
  const out = { ...f, ...(drop.nick ? { name: drop.nick } : {}), ...(drop.soulStone ? { soulStone: drop.soulStone } : {}), ...(enchant ? { enchant } : {}) };
  // The stat-model lab's rules (app/lab/statmodel; never on in the game): its stats as the locked-identity model has them.
  return combatRules().divideK ? toStatModel(out, drop, t, weaponItem ?? (weapon ? ({ stats: weapon } as CreatureOrItemDrop) : undefined), armor) : out;
}

// A creature's own stats (no gear) at a level and a number of rarity steps, as fights use them (the New stats; under the old
// rules, in the labs that compare, the old fighter's): what the level-up show and the ascension show count.
export function ownStatsAt(drop: Partial<CreatureOrItemDrop>, t: CreatureTemplate, level: number, steps: number) {
  return combatSummary(fighterFor({ ...drop, level, ascended: steps } as CreatureOrItemDrop, t));
}
