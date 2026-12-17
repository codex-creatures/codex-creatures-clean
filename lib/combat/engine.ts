// lib/combat/engine.ts

import type { CombatClass, CreatureProficiency, DamageType, Skill } from "../creatures/creatureData";
import type { RaceV2 } from "../creatures/racesV2";
import { raceMultiplier, RACE_EFFECT, type MoveRaceMode, type RaceEffect } from "./raceChart";

// Which damage rules are in force. The live game is Combat V2 (since
// 2026-10-26): no class triangle; a move's race against the target's races
// instead (lib/combat/raceChart.ts; "drafted": each move's own race).
// Combat V2 also drops damage types (the user, 2026-10-26: style and race are
// enough), so every move hits as PLAIN_DAMAGE. damageTypes: on unless false.
// Only the sims and tests change this; TRIANGLE_RULES are the old rules, kept
// for them.
// powerModel (the balance refresh study, docs/balance-refresh-2026-11.md, 2026-11-25): how a move's power meets
// the creature's attack. "add" (today): power + weapon × %. "multiply": power × (weapon × %) / SWING_UNIT, so a
// power-15 move is always one and a half times a power-10 one and the creature stays the bigger factor. Only the
// sims and the PvP lab switch it on; missing means "add".
// ladders (the PvP lab's Big moves, the user's 2026-12-11; off in the game): stat changes stack in steps instead of the
// strongest one counting. buff: the stat's share at 0, 1, 2, 3 stacks (a blessing: 175%, 250%, 300%); debuff likewise (a
// weaken: 60%, 40%, 20%). Every stat change is wiped when the creature swaps out.
export type StatLadders = { buff: number[]; debuff: number[] };
// divideK (the stat-identity lab, app/lab/statmodel, 2026-12-15; off in the game): defence divides the hit, power × attack ÷
// defence × divideK, armour counting in full (lib/combat/statModel.ts).
// additive (with divideK only; the user, 2026-12-16): a hit's bonuses add instead of multiplying (a weakness ×2 and an empower
// ×1.75 make ×2.75, not ×3.5), while its penalties (a resisted hit, a weaken) still multiply, so walled hits stay as they are.
// levelScale (with divideK): a hit × this for its target (the model's: its level curve, gentler), since attack ÷ defence is
// the same at every level while HP grows with it; without it, low-level fights end in a hit or two (the night sims, 2026-12-16).
export type CombatRules = { triangle: boolean; races: MoveRaceMode | null; damageTypes?: boolean; powerModel?: "add" | "multiply"; ladders?: StatLadders; divideK?: number; additive?: boolean; levelScale?: (target: Fighter) => number;
  raceDouble?: number }; // a double race weakness comes to this, not ×4 (the New stats test, the user 2026-12-17: ×3)
// The race chart's numbers under the rules in play (raceDouble on top of a fighter's own, if any).
export const raceEffectUnder = (rules: CombatRules, own?: RaceEffect): RaceEffect | undefined =>
  rules.raceDouble ? { ...(own ?? RACE_EFFECT), double: rules.raceDouble } : own;
// Stat changes stack on ladders (the user, 2026-12-12): a pure buff (the blessings) 175% → 250% → 300%, a pure debuff (a weaken)
// 60% → 40% → 20%; every stat change goes when the creature swaps out.
export const STAT_LADDERS: StatLadders = { buff: [1, 1.75, 2.5, 3], debuff: [1, 0.6, 0.4, 0.2] };
// Every stat change, up or down, takes up to this many stages (the user, 2026-12-18: "every boost from everything or every
// negative from everything should be able to go up 3 stages... if you use a weaker boost, that still takes up one"): each use
// fills a stage with its own size. Ups add up; downs multiply (three 50% slows leave 12.5%), so nothing goes below nothing.
export const STAT_STAGES = 3;
// One more stage, if there's room: an up adds its gain, a down takes its share of what's left. Returns the new size and count.
export function stageUp(size: number | undefined, stacks: number | undefined, gain: number): { size: number; stacks: number } {
  const n = stacks ?? (size ? 1 : 0);
  return n >= STAT_STAGES ? { size: size ?? 0, stacks: n } : { size: (size ?? 0) + gain, stacks: n + 1 };
}
export function stageDown(loss: number | undefined, stacks: number | undefined, more: number): { size: number; stacks: number } {
  const n = stacks ?? (loss ? 1 : 0);
  return n >= STAT_STAGES ? { size: loss ?? 0, stacks: n } : { size: 1 - (1 - (loss ?? 0)) * (1 - more), stacks: n + 1 };
}
export const LIVE_RULES: CombatRules = { triangle: false, races: "drafted", damageTypes: false, ladders: STAT_LADDERS };
// Under "multiply", power 10 is one swing: the creature's attack as it stands (so a 58-attack wolf's Strike is 58).
export const SWING_UNIT = 10;
// …and an unarmed creature still swings with this much, so a hit never falls to nothing.
export const BARE_SWING = 10;
export const TRIANGLE_RULES: CombatRules = { triangle: true, races: null };
let rules: CombatRules = LIVE_RULES;
export const combatRules = () => rules;
export const setCombatRules = (r: CombatRules) => { rules = r; };
export const damageTypesOn = () => rules.damageTypes !== false;

// Why a hit came out as it did (the stat-model lab's 🛠 Admin window, the user 2026-12-16: "explains why it was so big or
// small"). Off in the game: only a lab turns HIT_WHY.on, and then each calcDamage notes its factors in HIT_WHY.last, which
// the battle puts on the hit's log entry (BattleEvent attack .why).
export type HitWhy = {
  power: number; attack: number; boost: number; weaken: number; cull: number; agilstrike: boolean; // the attacker's side
  defence: number; defenceCut: number; guard: number; ignored: number; // the defender's side (defence as it counts in the model)
  model: "divide" | "add" | "multiply"; K: number; roll: number; base: number; // the formula and what it gave
  race: number; triangle: number; weakSpot: number; precise: number; mult: number; dealt: number; taken: number; stance: number; braced: boolean;
  added?: number; // additive rules: all its multipliers together (bonuses added, penalties multiplied); the attack in base is then before buffs
  damage: number;
};
export const HIT_WHY: { on: boolean; last?: HitWhy } = { on: false };

// Type guard for brace skill
function isBraceSkill(skill: Skill): boolean {
  return (skill as { isBrace?: boolean }).isBrace === true;
}
export type Stance = "neutral" | "float" | "entrench";

export type CombatItem = {
  atk: number;    // melee
  rng: number;    // ranged
  mag: number;    // magic
  agil: number;
  mdef: number;   // melee defence
  rdef: number;   // ranged defence
  magdef: number; // magic defence
  hp: number;
  affinity?: DamageType; // weapons: moves of this damage type hit harder with it
};

export type Fighter = {
  name: string;
  hp: number;
  maxHp: number;
  energy: number;
  proficiency: CreatureProficiency;
  cls: CombatClass; // primary class (the triangle)
  neutral?: boolean; // outside the triangle (Klutz): see triangleFor
  skills: Skill[];
  weapon: CombatItem;
  armor: CombatItem;
  stance: Stance;
  elemental: "inferno" | "aqua" | "naturist" | null;
  braceActive?: boolean;
  braceConsecutiveCount?: number;
  armorSet?: import("../items/armor").ArmorKey; // wearing a full set: its mechanic applies
  soulStone?: import("../creatures/soulStones").SoulStoneKey; // a passive power it was born with (lib/creatures/soulStones.ts)
  level?: number; // its level (lib/creatures/levels.ts)
  hpMult?: number; // its HP was multiplied (an encampment's potion-drunk foes): arcane's cap grows with it
  gentle?: boolean;
  opener?: string; // 🧪 V2, the Minotaur's run: a priority move it opens the fight with (lib/dungeon/run.ts withOpener; thinkingAi) // its hits never knock anyone out (they leave 1 HP): the guided first fight's thief
  races?: RaceV2[]; // Combat V2 races (lib/creatures/racesV2.ts): only count when the rules' races are on
  defenceCut?: number; // share of its defences lost (Corrosive Soak), until it leaves the field
  boost?: Partial<Record<CombatClass, number>>; // share added to its attack in a style (Divine Strength and the like), until it leaves the field
  weakTo?: CombatClass; // a boss part's weak spot: moves of this style hit it WEAK_SPOT harder (the Hydra's heads)
  agilityUp?: number; // share added to its agility for the rest of the fight (Whiplash)
  surge?: number;     // share added to its magic damage for the rest of the fight (Voltage Surge)
  upStacks?: { agil?: number; surge?: number }; // how many of STAT_STAGES its agilityUp and surge have taken (the ladder rules)
  enchant?: import("../items/enchantments").FighterEnchants; // its gear's enchantments (createBattle keeps the ones that work in the fight)
  offRace?: string;   // a foe's codex move of another race, which the AI doesn't always think to use (lib/dungeon/run.ts foeCodexes)
  // The Labyrinth's vending machine (lib/dungeon/vend.ts vendMods), for the rest of a run:
  dealt?: number;     // its hits' damage is multiplied by this (a Frenzy Potion; a creature the Reanimate Ritual brought back)
  taken?: number;     // …and the damage it takes (Frenzy)
  preciseMult?: number; // times its chance of a precise hit (the Magnified Glasses; battle.ts)
  raceEffect?: { strong: number; resisted: number; noStack?: boolean }; // the race chart's multipliers for its hits, instead of RACE_EFFECT (Extreme Prejuice; the PvP lab's Big moves)
};
// How often an AI-played foe considers its offRace move on a turn.
export const OFF_RACE_USE = 0.5;

// Status effects that change damage live on the battle's creatures
// (lib/combat/battle.ts Combatant.statuses); a plain Fighter has none.
type StatusLike = { id: string; loss?: number; gain?: number; style?: CombatClass };
const statusesOf = (f: Fighter): StatusLike[] => (f as Fighter & { statuses?: StatusLike[] }).statuses ?? [];
// How much of its attack in this style a weaken takes (Nullifying Voice: one style; Haunting Scream: all).
export const weakenOf = (f: Fighter, style: CombatClass) =>
  Math.max(0, ...statusesOf(f).filter((s) => s.id === "weaken" && (!s.style || s.style === style)).map((s) => s.loss ?? 0));
// How much its defences are raised (Frost Armour's "frost": gain = the share added), all three styles.
export const guardOf = (f: Fighter) => Math.max(0, ...statusesOf(f).filter((s) => s.id === "frost").map((s) => s.gain ?? 0));
// How much Cull's knockouts have added to its melee attack and agility ("cull": gain = the share added, till it swaps out).
export const cullOf = (f: Fighter) => statusesOf(f).find((s) => s.id === "cull")?.gain ?? 0;
// A cripple's agility loss when its move doesn't give one (re-exported by battle.ts, where cripples are dealt).
export const CRIPPLE_AGILITY_LOSS = 0.5;
// Its agility with the slowing statuses counted: a cripple, and Leg Sweep's slow (they multiply). A haste only
// orders the round (battle.ts turnAgility), so it isn't counted here.
export const slowedAgil = (f: Fighter) => statusesOf(f).reduce((a, s) =>
  s.id === "cripple" ? a * (1 - (s.loss ?? CRIPPLE_AGILITY_LOSS)) : s.id === "slow" ? a * (1 - (s.loss ?? 0)) : a, effectiveAgil(f));
// A charge move (Mega Smash) does its damage only once wound up.
export const isWoundUp = (f: Fighter) => statusesOf(f).some((s) => s.id === "charged");

function stanceDamageDealt(stance: Stance, moveType: CombatClass): number {
  if (stance === "entrench" && moveType === "melee")  return 1.10;
  if (stance === "float"    && moveType === "ranged") return 1.10;
  return 1.0;
}

function stanceDamageTaken(stance: Stance, moveType: CombatClass): number {
  if (stance === "float"    && moveType === "melee")  return 0.90;
  if (stance === "entrench" && moveType === "ranged") return 0.90;
  if (stance === "float"    && moveType === "ranged") return 1.10;
  if (stance === "entrench" && moveType === "melee")  return 1.10;
  return 1.0;
}

function elementalModifier(atk: Fighter["elemental"], def: Fighter["elemental"]): number {
  if (!atk || !def || atk === def) return 1.0;
  if (atk === "inferno"  && def === "naturist") return 1.05;
  if (atk === "naturist" && def === "aqua")     return 1.05;
  if (atk === "aqua"     && def === "inferno")  return 1.05;
  if (atk === "naturist" && def === "inferno")  return 0.95;
  if (atk === "aqua"     && def === "naturist") return 0.95;
  if (atk === "inferno"  && def === "aqua")     return 0.95;
  return 1.0;
}

// Toxic creatures can't be poisoned (the user, 2026-11-03): no venom, no poison.
export const poisonImmune = (f: Fighter) => !!f.races?.includes("toxic");

function withProf(stat: number, profPct: number): number {
  return stat * (1 + (profPct ?? 0) / 100);
}

// ── The combat triangle ─────────────────────────────────
// Melee beats ranged, ranged beats magic, magic beats melee. A move's style
// against the target's primary class.
export const TRIANGLE = { strong: 1.5, weak: 0.5 }; // +50% / −50% damage
// A boss part's weak spot (Fighter.weakTo): the old triangle's +50%, with no
// resisted side (the user, 2026-10-30: the Hydra's heads).
export const WEAK_SPOT = TRIANGLE.strong;
export const BEATS: Record<CombatClass, CombatClass> = { melee: "ranged", ranged: "magic", magic: "melee" };

export function triangleModifier(moveStyle: CombatClass, targetClass: CombatClass): number {
  if (BEATS[moveStyle] === targetClass) return TRIANGLE.strong;
  if (BEATS[targetClass] === moveStyle) return TRIANGLE.weak;
  return 1;
}

// A neutral fighter (Klutz, who hunts alone and can't swap out of a bad
// matchup) is outside the triangle: nothing counters him, and his moves never
// do less. A move of his that would counter the target still does
// NEUTRAL_COUNTER, so training him in every style (by his weapon) pays off.
export const NEUTRAL_COUNTER = 1.25;
export function triangleFor(moveStyle: CombatClass, attacker: Fighter, defender: Fighter): number {
  if (attacker.neutral) return BEATS[moveStyle] === defender.cls && !defender.neutral ? NEUTRAL_COUNTER : 1;
  if (defender.neutral) return 1;
  return triangleModifier(moveStyle, defender.cls);
}

// ── Damage types ────────────────────────────────────────
// mult: the hit after armour; pen: share of armour it ignores;
// maxHp: arcane moves also take this share of the target's max HP per
// ARCANE_REF_POWER of move power (capped at ARCANE_CAP per hit, times the
// target's hpMult: arcane is the answer to a foe with swollen HP).
export const DAMAGE_TYPES: Record<DamageType, { mult: number; pen: number; maxHp: number }> = {
  force:  { mult: 1.1,  pen: 0,    maxHp: 0 },
  pierce: { mult: 0.95, pen: 0.5,  maxHp: 0 },
  arcane: { mult: 0.9,  pen: 0.2,  maxHp: 0.04 },
};
// With damage types off (Combat V2) every move hits like this.
export const PLAIN_DAMAGE = { mult: 1, pen: 0, maxHp: 0 };
export const ARCANE_REF_POWER = 25; // a 25-power arcane move takes 4% of max HP
export const ARCANE_CAP = 15;
export const AFFINITY_BONUS = 0.15; // weapon affinity matches the move's damage type

// Which stats a move uses.
export const ATTACK_STAT: Record<CombatClass, "atk" | "rng" | "mag"> = { melee: "atk", ranged: "rng", magic: "mag" };
export const DEFENCE_STAT: Record<CombatClass, "mdef" | "rdef" | "magdef"> = { melee: "mdef", ranged: "rdef", magic: "magdef" };

export function effectiveAgil(f: Fighter): number {
  return withProf(f.weapon.agil + f.armor.agil, f.proficiency.agil) * (1 + (f.agilityUp ?? 0)) * (1 + cullOf(f));
}

export function effectiveStats(f: Fighter) {
  return {
    atk:    withProf(f.weapon.atk,  f.proficiency.atk) * (1 + (f.boost?.melee ?? 0)) * (1 + cullOf(f)),
    rng:    withProf(f.weapon.rng,  f.proficiency.rng) * (1 + (f.boost?.ranged ?? 0)),
    mag:    withProf(f.weapon.mag ?? 0, f.proficiency.mag) * (1 + (f.boost?.magic ?? 0)),
    agil:   effectiveAgil(f),
    mdef:   withProf(f.armor.mdef,  f.proficiency.mdef) * (1 - (f.defenceCut ?? 0)) * (1 + guardOf(f)),
    rdef:   withProf(f.armor.rdef,  f.proficiency.rdef) * (1 - (f.defenceCut ?? 0)) * (1 + guardOf(f)),
    magdef: withProf(f.armor.magdef ?? 0, f.proficiency.magdef) * (1 - (f.defenceCut ?? 0)) * (1 + guardOf(f)),
  };
}

// roll: the hit's damage roll before armour (rollDamage()); 1 = the
// average, used for previews and the AI.
export function calcDamage(
  skill: Skill,
  attacker: Fighter,
  defender: Fighter,
  precise: boolean,
  preciseIgnore = PRECISE_IGNORE, // share of defence a precise hit ignores
  roll = 1,
): { damage: number; braceBlocked: boolean; braceFailed: boolean } {
  // A move with no damage (Corrosive Soak, the utility moves) does none.
  if (isBraceSkill(skill) || skill.damage <= 0 || (skill.effect?.kind === "charge" && !isWoundUp(attacker))) {
    return { damage: 0, braceBlocked: false, braceFailed: false };
  }

  const moveType = skill.type;

  let braceBlocked = false;
  let braceFailed  = false;

  if (defender.braceActive && !precise) {
    const consecutive = (defender.braceConsecutiveCount ?? 0) > 1;
    if (consecutive && Math.random() < 0.5) {
      braceFailed = true;
    } else {
      braceBlocked = true;
    }
  }

  const typed = rules.damageTypes !== false;
  const dmgType = typed ? DAMAGE_TYPES[skill.dmgType ?? "force"] : PLAIN_DAMAGE;
  const atkKey = ATTACK_STAT[moveType], defKey = DEFENCE_STAT[moveType];
  // (Horn Rush swings with a share of its agility in place of its attack: the user, 2026-11-26.)
  const swing = skill.effect?.kind === "agilstrike" ? slowedAgil(attacker) * skill.effect.share : withProf(attacker.weapon[atkKey] ?? 0, attacker.proficiency[atkKey]);
  const effectiveAtk = swing * (1 + (attacker.boost?.[moveType] ?? 0)) * (1 - weakenOf(attacker, moveType)) * (moveType === "melee" && skill.effect?.kind !== "agilstrike" ? 1 + cullOf(attacker) : 1); // (Cull: Horn Rush has it already, in its agility)
  const affinity     = typed && attacker.weapon.affinity && attacker.weapon.affinity === skill.dmgType ? 1 + AFFINITY_BONUS : 1;
  const raw          = (rules.powerModel === "multiply" ? (skill.damage * Math.max(BARE_SWING, effectiveAtk)) / SWING_UNIT : skill.damage + effectiveAtk) * roll;

  const atkStance    = stanceDamageDealt(attacker.stance, moveType);
  const defStance    = stanceDamageTaken(defender.stance, moveType);
  const elemental    = elementalModifier(attacker.elemental, defender.elemental);
  const triangle     = rules.triangle ? triangleFor(moveType, attacker, defender) : 1;
  const race         = rules.races ? raceMultiplier(skill, attacker, defender, rules.races, raceEffectUnder(rules, attacker.raceEffect)) : 1;
  const weakSpot     = defender.weakTo === moveType ? WEAK_SPOT : 1;

  // Armour defence counts at ARMOR_DEFENCE_WEIGHT. Penetration and precise
  // hits each ignore a share of what's left.
  const effectiveDef   = withProf(defender.armor[defKey] ?? 0, defender.proficiency[defKey]) * ARMOR_DEFENCE_WEIGHT * (1 - (defender.defenceCut ?? 0)) * (1 + guardOf(defender));
  // (A Piercing weapon ignores a share of it too.)
  const defenseApplied = effectiveDef * (1 - dmgType.pen) * (precise ? 1 - preciseIgnore : 1) * (1 - (attacker.enchant?.piercing ?? 0));

  // Attack against defence as a ratio: defence always cuts damage, but a hit
  // never drops to nothing (a hit as big as the counted defence does half).
  // (Additive bonuses: the attack's own buffs, an empower and Cull, leave the attack and join the sum below.)
  const additive = !!(rules.divideK && rules.additive);
  const atkUp = additive ? (1 + Math.max(0, attacker.boost?.[moveType] ?? 0)) * (moveType === "melee" && skill.effect?.kind !== "agilstrike" ? 1 + cullOf(attacker) : 1) : 1;
  const afterArmor = rules.divideK
    ? (skill.damage * Math.max(1, effectiveAtk / atkUp) * roll * rules.divideK * (rules.levelScale?.(defender) ?? 1)) / Math.max(1, defenseApplied / ARMOR_DEFENCE_WEIGHT)
    : raw > 0 ? (raw * raw) / (raw + defenseApplied) : 0;
  const arcane = Math.min(ARCANE_CAP * (defender.hpMult ?? 1), defender.maxHp * dmgType.maxHp * (skill.damage / ARCANE_REF_POWER));

  const preciseMult = precise ? PRECISE_DAMAGE : 1;
  const mult = (skill.mult ?? 1) * (moveType === "magic" ? 1 + (attacker.surge ?? 0) : 1);
  // (The vending machine's run-long effects last: Fighter.dealt and .taken.)
  const factors = [affinity, atkStance, defStance, elemental, triangle, race, weakSpot, preciseMult, mult, attacker.dealt ?? 1, defender.taken ?? 1, atkUp];
  const together = (1 + factors.reduce((sum, f) => sum + Math.max(0, f - 1), 0)) * factors.reduce((p, f) => p * Math.min(1, f), 1);
  let finalDmg = additive
    ? Math.max(1, Math.round((afterArmor * dmgType.mult + arcane) * together))
    : Math.max(1, Math.round((afterArmor * dmgType.mult * affinity + arcane) * atkStance * defStance * elemental * triangle * race * weakSpot * preciseMult * mult * (attacker.dealt ?? 1) * (defender.taken ?? 1)));
  if (braceBlocked) finalDmg = Math.max(1, Math.floor(finalDmg * 0.5));
  if (HIT_WHY.on) HIT_WHY.last = {
    power: skill.damage, attack: Math.round(swing), boost: attacker.boost?.[moveType] ?? 0, weaken: weakenOf(attacker, moveType),
    cull: moveType === "melee" && skill.effect?.kind !== "agilstrike" ? cullOf(attacker) : 0, agilstrike: skill.effect?.kind === "agilstrike",
    defence: Math.round(effectiveDef / ARMOR_DEFENCE_WEIGHT / (1 - (defender.defenceCut ?? 0) || 1) / (1 + guardOf(defender))), defenceCut: defender.defenceCut ?? 0, guard: guardOf(defender),
    ignored: 1 - (defenseApplied / (effectiveDef || 1)),
    model: rules.divideK ? "divide" : rules.powerModel === "multiply" ? "multiply" : "add", K: rules.divideK ?? 1, roll, base: Math.round(afterArmor * dmgType.mult * affinity + arcane),
    race, triangle, weakSpot, precise: preciseMult, mult, dealt: attacker.dealt ?? 1, taken: defender.taken ?? 1, stance: atkStance * defStance * elemental, braced: braceBlocked,
    ...(additive ? { added: together } : {}),
    damage: finalDmg,
  };

  return { damage: finalDmg, braceBlocked, braceFailed };
}

// ── Energy & precise hits ───────────────────────────────
export const MAX_ENERGY = 100;
export const ENERGY_REGEN = 30;     // after each attack
export const PRECISE_CHANCE = 0.05; // chance of a precise hit (a Keen weapon's, in PvP: its own)…
export const PRECISE_IGNORE = 0.25; // …which ignores 25% of defence
export const PRECISE_DAMAGE = 1.75; // …and does 1.75× damage (the user, 2026-10-24)

// Armour pieces each roll a whole budget, so a full set shows about three
// times the defence one roll used to; it counts at a third, blocking what it
// always did (lib/items/armor.ts).
export const ARMOR_DEFENCE_WEIGHT = 1 / 3;

// Every hit rolls its damage (before armour) within ±DAMAGE_VARIANCE of the
// average, so fights don't settle into the same numbers every round.
export const DAMAGE_VARIANCE = 0.05;
export const rollDamage = (rng: () => number = Math.random) => 1 - DAMAGE_VARIANCE + rng() * 2 * DAMAGE_VARIANCE;

// ── Auto-battle move choice ─────────────────────────────
// Auto-battle: the affordable move that hurts this opponent most (its
// damage already accounts for the triangle, armour and damage types).
export function chooseSkill(atk: Fighter, def: Fighter): Skill | undefined {
  const affordable = atk.skills.filter(s => !isBraceSkill(s) && !s.self && s.energyCost <= atk.energy);
  if (affordable.length === 0) return undefined;
  const dmg = (s: Skill) => calcDamage(s, atk, def, false).damage;
  return affordable.reduce((best, s) => (dmg(s) > dmg(best) ? s : best));
}
