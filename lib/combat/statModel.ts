// lib/combat/statModel.ts — 🧪 the "locked identity" stat model, for the lab only (app/lab/statmodel, the user, 2026-12-15).
// Not the game's model: the game builds fighters with lib/combat/loadout.ts. This turns a fighter built today into the
// one the stat-identity study's round 2 picked (docs/ideas/stat-identity-sim-2026-12.md §11–12):
// - every creature has a locked identity: a main, second and weak attack style (drawn by who it is) and one weak
//   defence (tanks: two strong, one weak; Ironhide none, paying with less attack and agility);
// - about 70% of a Lv 50 creature's stats come from its species and level, about 30% from Legendary gear;
// - the weapon adds flat stats, the armour a % of the creature's own;
// - defence divides damage (CombatRules.divideK in engine.ts), switched on with STAT_MODEL_RULES.
// Items keep their rolls: only how a roll becomes a stat changes. The numbers are the sim's (its Lv 50 tier).

import { CREATURE_BY_ID, CREATURE_TEMPLATES, type CombatClass, type CreatureProficiency, type CreatureTemplate } from "../creatures/creatureData";
import { SPECIES_RACES } from "../creatures/racesV2";
import { rollsOf } from "../creatures/levels";
import { ascendBonus, ascendHp } from "../creatures/ascendStats";
import type { Rarity } from "../items/budgets";
import type { CreatureOrItemDrop } from "../types";
import { combatRules, LIVE_RULES, type CombatRules, type Fighter } from "./engine";

const M: CombatClass = "melee", R: CombatClass = "ranged", G: CombatClass = "magic";
// Main and second style, drawn by who each creature is (round 2); the third is its weak style.
export const IDENTITY: Record<string, [CombatClass, CombatClass]> = {
  moss_wolf: [M, G], amber_wasp: [M, R], bellow_toad: [R, M], dire_wolf: [M, G], ironhide: [M, R],
  cave_bat: [M, G], rust_beetle: [M, R], crystalback: [G, R], crystal_golem: [G, M], hollow_matriarch: [M, R],
  dust_sprite: [G, R], flicker_wisp: [G, R], veilstalker: [M, G], the_watcher: [G, R], void_serpent: [G, M],
  rattlebones: [M, R], shambler: [M, R], dustwraith: [G, R], mr_shadows: [G, M], storm_phoenix: [R, G],
  thicket_archer: [R, M], leafblade_scout: [R, M], aurelius: [R, M], swamp_witch: [G, R], sylvaran: [R, G],
  gleamling: [G, R], flame_imp: [G, R], thunderhead: [G, M], deep_angler: [M, G], tunnel_wyrm: [M, R],
  plague_rat: [M, G], rotgut_fly: [R, M], glob: [M, R], dreadpox: [G, R], pale_rider: [M, G],
  skinwing: [M, R], gutsnout: [M, R], grub_keeper: [M, R], mole_hag: [G, M], gloom_gnome: [G, M],
  cinder_husk: [M, G], troglodyte_brute: [M, R], gravewarden: [M, G], hexed_puppet: [G, M], labyrinth_sprite: [G, R],
  mazziki: [G, M], tribal_marksman: [R, G],
};
export const TANKS = new Set(["ironhide", "rust_beetle", "crystalback", "crystal_golem", "shambler", "tunnel_wyrm", "glob", "dreadpox", "gravewarden"]);
// No weak defence: Ironhide pays with a quarter off its attack and agility.
export const ALL_ROUND = new Set(["ironhide"]);
export const ALL_ROUND_COST = 0.75;
// How each budget is shared: attack main / second / weak; defence strong / middle / weak (tanks two strong).
export const ATK_SHAPE = [100, 60, 25];
export const DEF_SHAPE = [100, 80, 35];
export const TANK_DEF_SHAPE = [100, 100, 30];

const STYLES: CombatClass[] = ["melee", "ranged", "magic"];
const ATK_P = { melee: "atk", ranged: "rng", magic: "mag" } as const;
const DEF_P = { melee: "mdef", ranged: "rdef", magic: "magdef" } as const;
export type Identity = { atk: CombatClass[]; def: CombatClass[]; tank: boolean; allRound: boolean };
// Its styles (main, second, weak) and defences (strongest first; the last is the chink). A creature not drawn yet keeps
// today's class as its main and its next-best % as its second.
export function identityOf(id: string): Identity {
  const t = CREATURE_BY_ID[id], p = t.proficiency;
  const drawn = IDENTITY[id];
  const main = drawn?.[0] ?? t.cls;
  const second = drawn?.[1] ?? STYLES.filter((s) => s !== main).sort((a, b) => p[ATK_P[b]] - p[ATK_P[a]])[0];
  const atk = [main, second, STYLES.find((s) => s !== main && s !== second)!];
  // Defences in today's order; on a tie magic is the weak one first, then ranged.
  const def = [...STYLES].sort((a, b) => p[DEF_P[b]] - p[DEF_P[a]] || STYLES.indexOf(a) - STYLES.indexOf(b));
  return { atk, def, tank: TANKS.has(id), allRound: ALL_ROUND.has(id) };
}
// Its species' %s reshaped by its identity (each budget kept, only the shape moves).
export function shapedProf(id: string): CreatureProficiency {
  const p = CREATURE_BY_ID[id].proficiency, I = identityOf(id), o = { ...p };
  const atkBudget = p.atk + p.rng + p.mag, defBudget = p.mdef + p.rdef + p.magdef;
  const aSum = ATK_SHAPE.reduce((a, b) => a + b, 0);
  I.atk.forEach((s, i) => { o[ATK_P[s]] = (atkBudget * ATK_SHAPE[i]) / aSum * (I.allRound ? ALL_ROUND_COST : 1); });
  const shape = I.allRound ? [1, 1, 1] : I.tank ? TANK_DEF_SHAPE : DEF_SHAPE, dSum = shape.reduce((a, b) => a + b, 0);
  I.def.forEach((s, i) => { o[DEF_P[s]] = (defBudget * shape[i]) / dSum; });
  if (I.allRound) o.agil = p.agil * ALL_ROUND_COST;
  return o;
}

// ── Numbers (the sim's, round 2) ──────────────────────────────────────
// The level curve: share of a creature's Lv 50 base at a level.
// (No cap: a boss can be past Lv 50 under the model, the user 2026-12-16 "There is no cap for bosses"; creatures stop at 50.)
export const curve = (level: number) => 0.1 + 0.9 * Math.pow((Math.max(1, level) - 1) / 49, 1.3);
// %s to stat units at Lv 50: attack c·(% + 8), defence c·(% + 10), agility c·(% + 10), HP c·(base HP × (1 + HP%))^0.65.
const OFFS = { atk: 8, def: 10, agil: 10 }, HP_POW = 0.65;
export const CREATURE_SHARE = 0.7;
// Today's average Lv 50 creature in fitted Legendary gear (main attack, mean defence, agility, HP): the 100%.
export const TODAY_LV50 = { atk: 119.3, def: 140.07, agil: 120.11, hp: 1078.8 };
// A weapon adds its true rolls (the user, 2026-12-17: "keep the true rolls on items"): a roll point is a stat point, as in
// the game today (0.585 a point to attack till then, to hold gear to 30%). Armour is a % of the creature's own stat
// (ARMOUR_PCT; the user, 2026-12-17: "Armour scales"), so it protects what the creature already is; flat for a day, it
// swamped low levels' own defence.
// A weapon's HP roll is flat HP again, STAT_TUNING.weaponHp a point, the same at every level (the user, 2026-12-20: "keep HP
// and reduce the HP of creatures", "keep flat"). From 2026-12-17 it had counted for nothing ("to encourage people to try build
// some damage on tanks"), with every creature's own HP ×HP_FROM_WEAPONS instead; that now stays only on the Labyrinth's foes and
// bosses, who fight without gear (foeToStatModel).
// A creature's own attack, defence and agility ×2 alongside them (the user, 2026-12-17: "2x for all bar hp"), so the creature
// keeps its weight against true rolls; HP as it was. (Damage is attack ÷ defence, so both ×2 leaves hits their size.)
export const BASE_SCALE = { atk: 2, def: 2, agil: 2, hp: 1 };
// Armour's % per roll point (a Legendary chest's 40 defence is +17.6% to that defence), every rarity alike: its budget
// already makes a lower one smaller.
export const ARMOUR_PCT = { def: 0.44, agil: 0.553, hp: 0.306 };
// What a Lv 50 creature's HP gained from a Legendary weapon on average (×1.135; shields ×1.15–1.20, Epic weapons ×1.08, Rare
// ×1.05), now in its own HP, so fights at the model's Lv 50 Legendary pin keep their length.
export const HP_FROM_WEAPONS = 1.135;
// bossLevels: levels a boss gains under the model (shown on it): its own damage bonus adds rather than multiplies there, and its
// low level shrinks it, so the model's bosses came out far softer than today's at their own level (the night sims, 2026-12-16).
// A higher level rather than HP and attack multipliers (the user, 2026-12-16: "isnt that a better fix"). These gave a test party
// about today's odds (20 / 13 / 3 / 52%). Re-pinned 2026-12-17 after the day's changes (true rolls, no rarity factor, the creature
// ×2) left them soft (60 / 45 / 10 / 60% at the old levels): a sweep of 20 fights a step gave Cyclops +13 (Lv 19), Hydra +22
// (Lv 38), Minotaur +30 (Lv 50), Brood Mother +28 (Lv 54); between steps, so about ±20%. Re-pinned again after the
// pace change (the level scale's power 1.0 let hits on high-level bosses count for more) and gear's rarity factor coming off:
// the Cyclops +16 (Lv 22, 20%), the Hydra +27 (Lv 43), 20 fights a step. The Hydra +14 (Lv 30) since 2026-12-18: whole runs with
// Testing's team capped at Lv 15 (where players reach her) beat her 5% of the times they reached her at Lv 43, 60% at Lv 30, against
// today's 63%, her rooms +4 (FOE_V2.levelUp). The Brood Mother's rooms +7: whole runs with Testing's team reached her 98% of the
// time at +0 (3% died on the way), 67% at +7 (33%), against today's 68% (33%); +3 also matched, +5 came out easier (30 runs a step).
// Room foes under the model (lib/dungeon/run.ts enemyFighter; the user, 2026-12-17: "no more creature that 1 shots you and
// then that same creature deals almost no damage next time"): no gear in the fight (it stays their loot), their own stats ×
// stat (attack, defence, agility) and HP × hp in its place, about what semi-optimised gear gives; variety from a level within
// ±levelSpread of the room's and up to codexMoves codex moves their level allows (lib/creatures/codexLevel.ts), none of
// power over codexMaxPower ("I dont want them crazy high damage"). 🧪 Numbers to pin in sims.
// (The overnight sims of 2026-12-17: ×1.2 and HP ×1.1 kept rooms nearest today's pace, every room still won; one codex move,
// not two, as two spread a foe's hits wider than today's gear did.)
// levelUp: levels a run's room foes gain, by dungeon. The Minotaur's +7 (the user, 2026-12-17: his run came out easier on the way
// to him than today's): with gear's rarity factor off, whole runs with Testing's team reached him 95% of the time at +6 (5% died
// on the way), 60% at +8 (40%), against today's 65% (30%); his run's foes then range Lv 20–35 (today 15–26). The Encampment's
// +5 (the user, 2026-12-18: "increase the levels until its in line"): with no gear, Lv 1–5 foes fell far behind a new
// player's flat weapon rolls; 60 simulated first hours cleared 95% of Encampment runs at +0, 69% at +4, 61% at +5, against
// today's 59% (38% died, today 40%). Then +4 (the user, 2026-12-20: "ease the Encampment"): with weapon HP flat again and gear
// locked by level (no Rare before Lv 10), 64 simulated players' first hours cleared 38% of Encampment runs at +5, 44% at +4,
// 59% at +3, against 49% the day before; the Cyclops beaten in 4 hours about as often (34–45%, noisy).
export const FOE_V2 = { stat: 1.2, hp: 1.1, levelSpread: 2, codexMoves: 1, codexMaxPower: 60, levelUp: { 0: 4, 2: 4, 3: 7, 4: 7 } as Record<number, number> };
// The Minotaur's run under the model (the user, 2026-12-17: harder on the way to him, the last challenge before the hardcore
// runs): this share of its room foes open the fight with their style's priority move (Rush, Quickshot, Blink), chipping in first.
export const OPENER_V2 = { dungeon: 4, chance: 0.7 };
// bossHp: a boss's own HP × this under the model, on top of its level (the user, 2026-12-17, the Brood Mother ×1.5: "she needs
// more HP, it takes a few turns for healing brood to come out to help her sustain"; her damage left as it is); the Minotaur ×1.5
// (the user, 2026-12-17: the last challenge before the hardcore runs; playtesters should reach him and struggle to cross the line):
// from full HP Craig's team (3, Lv 22–45) won 10% today, 38% under V2 at ×1, 28% at ×1.25, 8% at ×1.5; Testing's 5 won 100% /
// 100% / 96% / 82%. Whole runs (his rooms +5 levels) at ×1.5: Testing's team beat him 26% of the times it reached him, today 67%;
// so ×1.25 (the user, 2026-12-17).
// gearRarity: how much of the rarity table (STAT_TUNING.rarity) gear's effect takes on top of its budget: 0 none, 1 all of it (an
// Epic piece counts 0.775 of its rolls). 0: the roll budgets are rarity's only bands (the user, 2026-12-17: "We had a budget,
// which each weapon / armour got... I want those bands to still persist"; V2 isn't meant to copy today's gear gaps, where gear
// decides fights). The overnight sims had set 1 for a day (Legendary v Epic 75%, today 73%).
// levelPow: see LEVEL_SCALE_POW.
export const STAT_TUNING = { rarity: { common: 0.25, uncommon: 0.375, rare: 0.58, epic: 0.775, legendary: 1 } as Record<Rarity, number>, hpPace: 1.278, weaponHp: 2, bossLevels: { cyclops: 16, hydra: 14, minotaur: 30, broodmother: 28 } as Record<string, number>, bossHp: { broodmother: 1.5, minotaur: 1.25 } as Record<string, number>, gearRarity: 0, levelPow: 1.0 };
// Pace: HP × this keeps a Lv 50 fight to today's hits a knockout; and the division constant (CombatRules.divideK).
// (3.837 from the round-2 sims, × 0.981 pinned on the night sims of 2026-12-16 with additive bonuses, × 1.15 on the overnight
// sims of 2026-12-17 after the day's changes (true rolls, the creature ×2, armour %): Lv 50 back to today's 9.6 hits a knockout.)
export const DIVIDE_K = 3.764 * 1.15;
// A hit × its target's level curve to this power: HP follows the curve in full, so fights at Lv 15 would end in two or three
// hits; at 0.8 a Lv 15 fight takes about today's hits (4.2 against 4.4), a Lv 50 one is unchanged. (Pinned on the night
// sims, 2026-12-16: 0.35 left Lv 15 at 3.4, 0.55 at 3.7.)
// (1.0 since the overnight sims of 2026-12-17, with DIVIDE_K × 1.15: Lv 15 4.4 hits a knockout against today's 4.6, Lv 30 7.1
// against 7.0, Lv 50 9.6 against 9.6.)
export const LEVEL_SCALE_POW = 1.0; // (the default of STAT_TUNING.levelPow)
// A double race weakness ×3 here, not ×4 (the user, 2026-12-17: "2X for effective, 3X for double effective"; with a move of the
// attacker's own race, ×1.15, ×3.45).
export const RACE_DOUBLE = 3;
export const STAT_MODEL_RULES: CombatRules = { ...LIVE_RULES, divideK: DIVIDE_K, additive: true, raceDouble: RACE_DOUBLE, levelScale: (f) => Math.pow(curve(f.level ?? 50), STAT_TUNING.levelPow) };

type S8 = { atk: number; rng: number; mag: number; agil: number; mdef: number; rdef: number; magdef: number; hp: number };
const zero8 = (): S8 => ({ atk: 0, rng: 0, mag: 0, agil: 0, mdef: 0, rdef: 0, magdef: 0, hp: 0 });
const hpShape = (baseHp: number, hpPct: number) => Math.pow(baseHp * (1 + Math.max(0, hpPct) / 100), HP_POW);
function rawBase(t: CreatureTemplate, p: CreatureProficiency, steps: number): S8 {
  return { atk: p.atk + OFFS.atk, rng: p.rng + OFFS.atk, mag: p.mag + OFFS.atk, agil: p.agil + OFFS.agil,
    mdef: p.mdef + OFFS.def, rdef: p.rdef + OFFS.def, magdef: p.magdef + OFFS.def, hp: hpShape(t.baseHp + ascendHp(t, steps), p.hp) };
}
// The unit constants: the pool's mean Lv 50 base is CREATURE_SHARE of today's mean.
let units: { atk: number; def: number; agil: number; hp: number } | null = null;
function unitsOf() {
  if (units) return units;
  const pool = CREATURE_TEMPLATES.filter((t) => !t.boss && !t.companion && SPECIES_RACES[t.id]), s = { atk: 0, def: 0, agil: 0, hp: 0 };
  for (const t of pool) { const r = rawBase(t, shapedProf(t.id), 0); s.atk += r[ATK_P[identityOf(t.id).atk[0]]]; s.def += (r.mdef + r.rdef + r.magdef) / 3; s.agil += r.agil; s.hp += r.hp; }
  const n = pool.length;
  units = { atk: (CREATURE_SHARE * TODAY_LV50.atk) / (s.atk / n), def: (CREATURE_SHARE * TODAY_LV50.def) / (s.def / n), agil: (CREATURE_SHARE * TODAY_LV50.agil) / (s.agil / n), hp: (CREATURE_SHARE * TODAY_LV50.hp) / (s.hp / n) };
  return units;
}
const KEY8: Record<string, keyof S8> = { melee: "atk", ranged: "rng", magic: "mag", agility: "agil", mDef: "mdef", rDef: "rdef", magDef: "magdef", hp: "hp" };
// (The model's stats are named as a creature's %s are, so a roll finds its stat by name.)
const PROF_KEY: Record<keyof S8, keyof CreatureProficiency> = { atk: "atk", rng: "rng", mag: "mag", agil: "agil", mdef: "mdef", rdef: "rdef", magdef: "magdef", hp: "hp" };
// What a piece's roll points count for, by its rarity (STAT_TUNING.gearRarity: 1 at 0).
const rarityShare = (r: Rarity | undefined) => 1 - STAT_TUNING.gearRarity * (1 - (STAT_TUNING.rarity[r ?? "common"] ?? 1));
// Gear's true rolls, stat by stat (a weapon's HP left out).
function rollsIn(items: (CreatureOrItemDrop | undefined)[]): S8 {
  const o = zero8();
  for (const it of items) if (it?.stats) for (const [k, v] of Object.entries(it.stats)) if (KEY8[k]) o[KEY8[k]] += (v ?? 0) * rarityShare(it.rarity as Rarity) * (k === "hp" && it.itemCategory === "weapon" ? STAT_TUNING.weaponHp : 1);
  return o;
}

// A creature's stats under the model: its species %s reshaped, with ascension on top, at its level; its birth rolls a % of
// its own stat (the user, 2026-12-17: "the birth rolls should still be some %'s"; a +12 roll is +12%, as on its card); then
// its weapon's true rolls on top, and its armour as a %.
export function modelStats(drop: Pick<CreatureOrItemDrop, "proficiency" | "level" | "ascended">, t: CreatureTemplate, weapon?: CreatureOrItemDrop, armour: (CreatureOrItemDrop | undefined)[] = []): S8 {
  const steps = drop.ascended ?? 0, shaped = shapedProf(t.id), rolls = rollsOf(t, drop.proficiency), bonus = ascendBonus(t, steps);
  const p = {} as CreatureProficiency;
  for (const k of Object.keys(shaped) as (keyof CreatureProficiency)[]) p[k] = shaped[k] + (bonus[k] ?? 0);
  const r = rawBase(t, p, steps), u = unitsOf(), g = curve(drop.level ?? 1), w = rollsIn([weapon]), a = rollsIn(armour);
  const group = (k: keyof S8) => (k === "agil" ? "agil" : k === "hp" ? "hp" : k === "mdef" || k === "rdef" || k === "magdef" ? "def" : "atk");
  const o = zero8();
  const rolled = (k: keyof S8) => 1 + (rolls[PROF_KEY[k]] ?? 0) / 100;
  const kz = t.companion ? klutzOwn(drop.level ?? 1, drop.proficiency) : undefined; // (Klutz: his own, KLUTZ_V2)
  for (const k of Object.keys(o) as (keyof S8)[]) {
    const own = kz ? kz[k] : r[k] * u[group(k)] * g * rolled(k) * BASE_SCALE[group(k)] * (k === "hp" ? STAT_TUNING.hpPace : 1);
    o[k] = (own + w[k]) * (1 + (ARMOUR_PCT[group(k) as keyof typeof ARMOUR_PCT] ?? 0) / 100 * a[k]);
  }
  return o;
}
// Klutz under the model (the user, 2026-12-18: "flat base stats that go up, plus each level additional... which you get to
// pick", scaled so a point is worth as much at any level): his own stats are base × an average Rare creature's at his level
// (its main attack for his, the others' for his other styles), and each point he's spent adds perPoint × that Rare's stat.
// Pinned on sims of his trips (Epic gear, points half attack half melee defence, 50 trips a level): base 0.8 with points at 0.5%
// won 93 / 80 / 69 / 74 / 74% of his fights at Lv 5 / 10 / 20 / 30 / 40, against today's 92 / 78 / 78 / 71 / 69%; 0.7 and 0.3%
// fell to about 60% past Lv 20. 🧪 All-in builds and Legendary gear not simmed yet.
export const KLUTZ_V2 = { base: 0.8, perPoint: 0.005 };
const rareAt = new Map<number, S8>();
function rareAverage(level: number): S8 {
  const hit = rareAt.get(level);
  if (hit) return hit;
  const pool = CREATURE_TEMPLATES.filter((t) => !t.boss && !t.companion && SPECIES_RACES[t.id] && t.rarity === "rare"), o = zero8();
  for (const t of pool) {
    const m = modelStats({ level }, t), main = ATK_P[identityOf(t.id).atk[0]], others = (["atk", "rng", "mag"] as const).filter((x) => x !== main);
    o.atk += m[main]; o.rng += (m[others[0]] + m[others[1]]) / 2; o.mag += (m[others[0]] + m[others[1]]) / 2;
    o.agil += m.agil; o.mdef += m.mdef; o.rdef += m.rdef; o.magdef += m.magdef; o.hp += m.hp;
  }
  for (const k of Object.keys(o) as (keyof S8)[]) o[k] /= pool.length;
  rareAt.set(level, o);
  return o;
}
function klutzOwn(level: number, points: Partial<CreatureProficiency> = {}): S8 {
  const rare = rareAverage(level), o = zero8();
  for (const k of Object.keys(o) as (keyof S8)[]) o[k] = rare[k] * (KLUTZ_V2.base + KLUTZ_V2.perPoint * (points[PROF_KEY[k]] ?? 0));
  return o;
}

// Today's fighter, rebuilt under the model: moves, races, set, enchantments and soul stone stay; the stats and HP change.
export function toStatModel(f: Fighter, drop: Pick<CreatureOrItemDrop, "proficiency" | "level" | "ascended">, t: CreatureTemplate, weapon?: CreatureOrItemDrop, armour: (CreatureOrItemDrop | undefined)[] = []): Fighter {
  const s = modelStats(drop, t, weapon, armour), hp = Math.max(1, Math.round(s.hp));
  return {
    ...f, hp, maxHp: hp, cls: identityOf(t.id).atk[0],
    proficiency: { atk: 0, rng: 0, mag: 0, agil: 0, mdef: 0, rdef: 0, magdef: 0, hp: 0 },
    weapon: { ...f.weapon, atk: s.atk, rng: s.rng, mag: s.mag, agil: s.agil, mdef: 0, rdef: 0, magdef: 0, hp: 0 },
    armor: { atk: 0, rng: 0, mag: 0, agil: 0, mdef: s.mdef, rdef: s.rdef, magdef: s.magdef, hp: 0 },
  };
}

// What one item adds under the model, stat by stat, as the gear picker shows it: a weapon's true roll (its HP × weaponHp), an
// armour piece's %. rawKey: the item's stat name (melee, ranged, magic, agility, hp, mDef, rDef, magDef).
export function itemModelStat(item: CreatureOrItemDrop, rawKey: string): { value: number; pct: boolean } {
  const roll = ((item.stats as Record<string, number> | undefined)?.[rawKey] ?? 0) * rarityShare(item.rarity as Rarity);
  if (item.itemCategory === "weapon") return { value: Math.round(roll * (rawKey === "hp" ? STAT_TUNING.weaponHp : 1)), pct: false };
  const k = rawKey === "agility" ? ARMOUR_PCT.agil : rawKey === "hp" ? ARMOUR_PCT.hp : rawKey === "mDef" || rawKey === "rDef" || rawKey === "magDef" ? ARMOUR_PCT.def : 0;
  return { value: Math.round(roll * k), pct: true };
}

// What a piece shows for a stat wherever items are looked at (the user, 2026-12-17: armour still showed its rolls, not a
// %): under the model, what it adds (a weapon "+14", an armour piece "+12%"); with today's rules, its roll as before.
export function gearStatShown(item: CreatureOrItemDrop | undefined, rawKey: string): { value: number; unit: "" | "%" } {
  if (!item) return { value: 0, unit: "" };
  if (!combatRules().divideK) return { value: (item.stats as Record<string, number> | undefined)?.[rawKey] ?? 0, unit: "" };
  const s = itemModelStat(item, rawKey);
  return { value: s.value, unit: s.pct ? "%" : "" };
}

// A foe or a boss under the model (lib/dungeon/run.ts enemyFighter, lib/creatures/bosses.ts bossTeam): their gear is plain
// stats with a rarity, so it's read as one weapon and one armour piece. A weapon's HP isn't theirs (its HP roll was nothing to them
// before weapon HP came back, 2026-12-20); their own HP keeps the ×HP_FROM_WEAPONS creatures had, so foes are as they were.
export function foeToStatModel(f: Fighter, t: CreatureTemplate, level: number, proficiency: CreatureProficiency | undefined,
  weapon?: { stats?: Record<string, number>; rarity?: Rarity }, armour?: { stats?: Record<string, number>; rarity?: Rarity }): Fighter {
  const asItem = (g: { stats?: Record<string, number>; rarity?: Rarity } | undefined, itemCategory: "weapon" | "armor") =>
    g?.stats ? ({ id: itemCategory, dropType: "item", itemCategory, rarity: g.rarity ?? "legendary", stats: g.stats } as unknown as CreatureOrItemDrop) : undefined;
  const noHp = Object.fromEntries(Object.entries(weapon?.stats ?? {}).filter(([k]) => k !== "hp"));
  const out = toStatModel(f, { level, proficiency }, t, asItem(weapon && { ...weapon, stats: noHp }, "weapon"), [asItem(armour, "armor")]);
  const hp = Math.max(1, Math.round(out.maxHp * HP_FROM_WEAPONS));
  return { ...out, hp, maxHp: hp };
}
