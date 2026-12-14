// lib/sim/teamSim.ts — the AI sims' gear box, team builder and battles (docs/ai-sim-plan.md, phase a).
// Dev-time only: no screen imports it. A team is plain data (Build[]), so workers can pass teams round as JSON.

import { createBattle, resolveRound, sendInReplacement, activeOf, type SideKey } from "../combat/battle";
import { chooseAiAction, chooseAiReplacement, type AiPlayer } from "../combat/thinkingAi";
import { calcDamage, effectiveStats, ENERGY_REGEN, type Fighter } from "../combat/engine";
import {
  CREATURES_BY_RARITY, CREATURE_BY_ID, MOVE_SLOTS, RACE_MOVES, SPECIAL_MOVES, canLearnFromCodex, isSteadyMove, isUtility, moveOf, stylesOf,
  type CombatClass, type CreatureProficiency, type CreatureTemplate, type Skill,
} from "../creatures/creatureData";
import { SPECIES_RACES } from "../creatures/racesV2";
import { rollProficiency } from "../creatures/creatureRoll";
import { stonesFor, type SoulStoneKey } from "../creatures/soulStones";
import { fighterFor } from "../creatures/instance";
import { ITEM_KEYS } from "../items/ceilings";
import { ARMOR_KEYS, ARMOR_SLOTS } from "../items/armor";
import { rollItemStats } from "../items/rollItemStats";
import { rollArmorPiece } from "../items/rollArmorStats";
import { canEnchant, rollEnchant, SCAN_ENCHANT } from "../items/enchantments";
import { RARITIES } from "../items/gear";
import type { Rarity } from "../items/budgets";
import type { CreatureOrItemDrop } from "../types";

export type Rng = () => number;
export const dice = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: readonly T[], rng: Rng): T => xs[Math.floor(rng() * xs.length)];
export const shuffled = <T,>(xs: readonly T[], rng: Rng): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// The user's six bands. Creatures, gear and codexes are all within the band's rarities (codexes: up to its highest).
export type Band = { id: number; level: number; rarities: Rarity[] };
export const BANDS: Band[] = [
  { id: 1, level: 5, rarities: ["common", "uncommon"] },
  { id: 2, level: 10, rarities: ["rare"] },
  { id: 3, level: 15, rarities: ["rare", "epic"] },
  { id: 4, level: 20, rarities: ["epic"] },
  { id: 5, level: 30, rarities: ["epic", "legendary"] },
  { id: 6, level: 50, rarities: ["legendary"] },
];
export const TEAM_SIZE = 5;
export const BOX_WEAPONS = 50, BOX_ARMOUR = 200; // of each rarity (the user)
export const speciesOf = (b: Band) => b.rarities.flatMap((r) => CREATURES_BY_RARITY[r]);

// ── The box ───────────────────────────────────────────────────────
export type Item = Pick<CreatureOrItemDrop, "id" | "itemCategory" | "itemKey" | "armorKey" | "armorSlot" | "rarity" | "stats" | "enchant">;
export type Box = { weapons: Item[]; armour: Item[] };
export function rollBox(b: Band, rng: Rng): Box {
  const enchant = (d: Item): Item => (canEnchant(d) && rng() < SCAN_ENCHANT ? { ...d, enchant: rollEnchant(d, rng) } : d);
  const weapons: Item[] = [], armour: Item[] = [];
  for (const rarity of b.rarities) {
    for (let i = 0; i < BOX_WEAPONS; i++) {
      const itemKey = pick(ITEM_KEYS, rng);
      weapons.push(enchant({ id: `w-${rarity}-${i}`, itemCategory: "weapon", itemKey, rarity, stats: { ...rollItemStats(itemKey, rarity, rng).stats } }));
    }
    for (let i = 0; i < BOX_ARMOUR; i++) {
      const armorKey = pick(ARMOR_KEYS, rng), armorSlot = pick(ARMOR_SLOTS, rng);
      armour.push(enchant({ id: `a-${rarity}-${i}`, itemCategory: "armor", armorKey, armorSlot, rarity, stats: rollArmorPiece(armorKey, rarity, rng) }));
    }
  }
  return { weapons, armour };
}

// ── Kitting a creature ────────────────────────────────────────────
// attacker: all damage and speed, one self-buff at most; tank: HP and armour, %-HP moves and heals;
// support: pins, weakens and lays hazards, then swaps.
export type Role = "attacker" | "tank" | "support";
export const ROLES: Role[] = ["attacker", "tank", "support"];
export type Build = { id: string; role: Role; style: CombatClass; level: number; prof: CreatureProficiency; stone?: SoulStoneKey; weapon: Item; armour: Item[]; moves: string[] };

type Wants = { hit: number; agility: number; hp: number; def: number };
const WANTS: Record<Role, Wants> = {
  attacker: { hit: 1, agility: 0.5, hp: 0.4, def: 0.12 },
  tank:     { hit: 0.6, agility: 0.1, hp: 1, def: 0.35 },
  support:  { hit: 0.6, agility: 0.5, hp: 0.8, def: 0.25 },
};
const HAND = 0.5;      // a creature picks from a random half of what's left in the box, so kits vary
const SET_WORTH = 1.08; // a full set's mechanic, as a share of its stats
const worth = (i: Item, w: Wants, style: CombatClass) => {
  const s = i.stats ?? {};
  return w.hit * (s[style] ?? 0) + w.agility * (s.agility ?? 0) + w.hp * (s.hp ?? 0) + w.def * ((s.mDef ?? 0) + (s.rDef ?? 0) + (s.magDef ?? 0)) + (i.enchant ? 4 : 0);
};
const best = (xs: Item[], f: (i: Item) => number): Item | undefined => xs.reduce<Item | undefined>((b, x) => (!b || f(x) > f(b) ? x : b), undefined);

function takeGear(box: Box, taken: Set<string>, role: Role, style: CombatClass, rng: Rng): { weapon: Item; armour: Item[] } {
  const hand = (xs: Item[]) => xs.filter((x) => !taken.has(x.id) && rng() < HAND);
  const pick = bestGear(hand(box.weapons), hand(box.armour), role, style);
  const weapon = pick.weapon ?? box.weapons.find((x) => !taken.has(x.id))!, armour = pick.armour;
  for (const i of [weapon, ...armour]) taken.add(i.id);
  return { weapon, armour };
}

// The best weapon and armour for a role and style from what's given: the best piece for each slot, against the best
// full set of each armour (the rivals' gear too since 2026-12-15: lib/pvp/rivalSim.ts regearRival).
export function bestGear(weapons: Item[], pieces: Item[], role: Role, style: CombatClass): { weapon?: Item; armour: Item[] } {
  const w = WANTS[role], f = (i: Item) => worth(i, w, style);
  const outfit = (key?: string) => ARMOR_SLOTS.map((s) => best(pieces.filter((p) => p.armorSlot === s && (!key || p.armorKey === key)), f)).filter((p): p is Item => !!p);
  const total = (o: Item[]) => o.reduce((t, p) => t + f(p), 0);
  let armour = outfit(), top = total(armour);
  for (const k of ARMOR_KEYS) { const o = outfit(k); if (o.length === 3 && total(o) * SET_WORTH > top) { armour = o; top = total(o) * SET_WORTH; } }
  return { weapon: best(weapons, f), armour };
}

// Codexes as rare as lib/drops.ts codexRarityOf has them.
const codexRarity = (m: Skill): Rarity => m.codexRarity ?? (m.race ? "epic" : "uncommon");
const LEARNABLES = [...RACE_MOVES, ...SPECIAL_MOVES];
const order = (r: Rarity) => RARITIES.indexOf(r);
export function movePool(t: CreatureTemplate, b: Band): Skill[] {
  const cap = Math.max(...b.rarities.map(order));
  const names = new Set([...t.skills.map((m) => m.name), ...LEARNABLES.filter((m) => order(codexRarity(m)) <= cap && canLearnFromCodex(t, m.name)).map((m) => m.name)]);
  return [...names].map((n) => moveOf(t, n));
}

// What a move's effect is worth to a role, in shares of a good plain hit.
const FX: Partial<Record<NonNullable<Skill["effect"]>["kind"], Partial<Record<Role, number>>>> = {
  empower: { attacker: 0.9, tank: 0.4 }, surge: { attacker: 0.3 }, agility: { attacker: 0.25, support: 0.2 },
  lifesteal: { attacker: 0.25, tank: 0.5 }, feast: { attacker: 0.15, tank: 0.2 }, quick: { attacker: 0.1 }, pounce: { attacker: 0.2 }, ambush: { attacker: 0.2 },
  venom: { attacker: 0.4, tank: 0.9, support: 0.6 }, poison: { tank: 0.5, support: 0.4 }, bleed: { attacker: 0.3, tank: 0.6, support: 0.5 }, burn: { tank: 0.1 },
  cloud: { tank: 0.9, support: 1 }, blood: { tank: 0.5, support: 0.9 }, curse: { tank: 0.5, support: 0.7 }, caltrops: { tank: 0.5, support: 1 }, gore: { support: 0.4 },
  lick: { attacker: 0.3, tank: 0.9 }, blessing: { tank: 0.8, support: 0.8 }, corpsify: { attacker: 0.4, tank: 0.6, support: 0.4 }, frostarmour: { tank: 0.6 },
  ward: { tank: 0.4 }, reflect: { tank: 0.3 }, flamebody: { tank: 0.4 }, brace: { tank: 0.4 }, mirage: { attacker: 0.4, tank: 0.6, support: 0.4 }, meditate: { attacker: 0.2 },
  weaken: { tank: 0.7, support: 0.8 }, soak: { support: 0.8, attacker: 0.3 }, seal: { support: 0.6 }, cripple: { attacker: 0.2, tank: 0.3, support: 0.7 }, fright: { support: 0.2 },
  slow: { support: 0.2 }, mark: { support: 0.5 }, brittle: { support: 0.5 }, slap: { support: 0.2, tank: 0.2 }, smoke: { support: 0.7 }, bounce: { support: 0.7, attacker: 0.2 },
  forcepush: { support: 0.3 }, cleanse: { support: 0.3 }, soulswap: { support: 0.2 },
};
const NOISE = 0.5; // each move's worth is ±50%, so the same creature comes with different kits (and the sims say which win)

const dummy: Fighter = { name: "dummy", hp: 400, maxHp: 400, energy: 100, proficiency: { atk: 0, rng: 0, mag: 0, agil: 0, mdef: 0, rdef: 0, magdef: 0, hp: 0 },
  cls: "melee", skills: [], weapon: { atk: 0, rng: 0, mag: 0, agil: 0, mdef: 0, rdef: 0, magdef: 0, hp: 0 }, armor: { atk: 0, rng: 0, mag: 0, agil: 0, mdef: 60, rdef: 60, magdef: 60, hp: 0 },
  stance: "neutral", elemental: null };
// A move's average hit on a plain target, with its energy counted: it pays for what it costs past what comes back each round.
function hitWorth(m: Skill, f: Fighter): number {
  const fx = m.effect;
  let d = calcDamage(fx?.kind === "charge" ? { ...m, effect: undefined } : m, f, dummy, false).damage;
  if (m.damage <= 0) return 0;
  if (fx?.kind === "charge") d /= 2;
  if (fx?.kind === "multihit") d *= fx.odds ? 3.67 : (fx.min + fx.max) / 2;
  if (fx?.kind === "reckless") d *= fx.hit;
  if (fx?.kind === "implode") d *= 0.3;
  if (fx?.kind === "recoil") d *= 0.8;
  if (fx?.kind === "spiritblade") d += dummy.maxHp * fx.share;
  return d * Math.min(1, Math.sqrt((ENERGY_REGEN + 10) / Math.max(1, m.energyCost)));
}

// must: move names it has to carry; bans: ones it may not. The worth's noise is per move from `seed`, so a
// creature kitted twice with a different must/bans differs only in those moves.
export function pickMoves(t: CreatureTemplate, b: Band, f: Fighter, role: Role, style: CombatClass, seed: number, must: string[] = [], bans: (n: string) => boolean = () => false): string[] {
  const pool = movePool(t, b).filter((m) => must.includes(m.name) || !bans(m.name));
  const hits = pool.map((m) => hitWorth(m, f)), top = Math.max(1, ...hits);
  const scored = pool.map((m, i) => {
    const fx = m.effect;
    let v = hits[i] / top + (fx ? FX[fx.kind]?.[role] ?? 0 : 0);
    if (fx?.kind === "empower" && fx.style !== style) v = 0;
    // (The noise is keyed by the move's name.)
    let h = seed; for (const c of m.name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return { m, v: v * (1 + NOISE * (dice(h)() * 2 - 1)) };
  }).sort((x, y) => y.v - x.v);
  const out: Skill[] = pool.filter((m) => must.includes(m.name));
  const add = (ok: (m: Skill) => boolean) => { const s = scored.find((x) => ok(x.m) && !out.includes(x.m)); if (s && out.length < MOVE_SLOTS) out.push(s.m); };
  const hitsWell = (m: Skill) => !isUtility(m) && hits[pool.indexOf(m)] > top * 0.3;
  if (!out.some((m) => isSteadyMove(m) && hitsWell(m))) add((m) => isSteadyMove(m) && hitsWell(m));
  while (out.filter(hitsWell).length < 2 && out.length < MOVE_SLOTS) { const n = out.length; add(hitsWell); if (out.length === n) break; }
  const utilities = role === "attacker" ? 1 : 2;
  while (out.length < MOVE_SLOTS) {
    const n = out.length;
    add((m) => !isUtility(m) || out.filter(isUtility).length < utilities);
    if (out.length === n) { add(() => true); if (out.length === n) break; }
  }
  return out.map((m) => m.name);
}

const itemDrop = (i: Item) => i as unknown as CreatureOrItemDrop;
export function toFighter(x: Build): Fighter {
  const t = CREATURE_BY_ID[x.id];
  const drop = { id: x.id, dropType: "creature", name: t.name, rarity: t.rarity, creatureId: t.id, proficiency: x.prof, moves: x.moves, level: x.level, soulStone: x.stone ?? null } as unknown as CreatureOrItemDrop;
  return fighterFor(drop, t, x.weapon.stats, x.armour.map(itemDrop), x.moves, x.weapon.itemKey, itemDrop(x.weapon));
}

export function buildCreature(t: CreatureTemplate, b: Band, box: Box, taken: Set<string>, rng: Rng, role: Role = pick(ROLES, rng)): Build {
  const style = pick(stylesOf(t).length ? stylesOf(t) : [t.cls], rng);
  const stones = stonesFor(t.id);
  const x: Build = { id: t.id, role, style, level: b.level, prof: rollProficiency(t.proficiency, rng), ...takeGear(box, taken, role, style, rng), moves: [] };
  if (stones.length) x.stone = pick(stones, rng);
  x.moves = pickMoves(t, b, toFighter(x), role, style, Math.floor(rng() * 2 ** 31));
  return x;
}

// A team from one box: no species twice, and nothing in the box worn twice. fixed: members it must have.
export const itemsOf = (team: Build[]) => new Set(team.flatMap((x) => [x.weapon.id, ...x.armour.map((a) => a.id)]));
export function buildTeam(b: Band, box: Box, rng: Rng, fixed: Build[] = []): Build[] {
  const taken = itemsOf(fixed), has = new Set(fixed.map((x) => x.id));
  const rest = shuffled(speciesOf(b).filter((t) => !has.has(t.id)), rng).slice(0, TEAM_SIZE - fixed.length);
  return [...fixed, ...rest.map((t) => buildCreature(t, b, box, taken, rng))];
}

// ── Battles ───────────────────────────────────────────────────────
// uses: how many turns each move was picked, by "side-index-move" (null: not counted).
export type Uses = Record<string, number>;
// aiB: side B's player, if not the same as A's.
export function play(A: Fighter[], B: Fighter[], ai: AiPlayer, uses?: Uses, aiB: AiPlayer = ai): { score: number; rounds: number } {
  const s = createBattle(A, B);
  while (!s.winner && s.round < 200) {
    const actions = { A: chooseAiAction(s, "A", ai), B: chooseAiAction(s, "B", aiB) };
    if (uses) for (const k of ["A", "B"] as SideKey[]) {
      const a = actions[k], i = `${k}-${s.sides[k].team.indexOf(activeOf(s.sides[k]))}-`;
      const key = i + (a.kind === "attack" ? a.skillName : a.kind);
      uses[key] = (uses[key] ?? 0) + 1;
    }
    resolveRound(s, actions);
    if (s.log.length > 400) s.log.splice(0, s.log.length - 200); // (the AI reads only the last rounds)
    for (let k = s.needsReplacement[0]; k && !s.winner; k = s.needsReplacement[0]) sendInReplacement(s, k, chooseAiReplacement(s, k, k === "A" ? ai : aiB));
  }
  return { score: s.winner === "A" ? 1 : s.winner === "B" ? 0 : 0.5, rounds: s.round };
}

// Each move's race, if it's one of its user's own (the match bonus).
export const ownRaceMoves = (x: Build) => x.moves.filter((n) => { const r = moveOf(CREATURE_BY_ID[x.id], n).race; return !!r && (SPECIES_RACES[x.id] ?? []).includes(r); }).length;
export { effectiveStats };
