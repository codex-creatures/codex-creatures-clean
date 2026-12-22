// lib/combat/battle.ts
// Turn-by-turn team battle engine (3v3 by default). It is used both for
// playing by hand (each round's actions are supplied one round at a time) and
// by the auto-battler / Balance Lab (lib/combat/teamBattle.ts), so the rules
// live in one place.
//
// Rules (confirmed by design):
// - One active creature per side, and each round both sides pick ONE action.
//   (Bosses can have a second creature on the field, its "partner"; then you
//   choose which of the two to attack; the Hydra has all three heads out.
//   A boss side is played by bossAi.ts.
//   An ordinary side can have a partner too — an ambush, two on one — and
//   the partner simply uses its hardest-hitting move: partnerAction.)
// - A fight can have a turn limit (a room rigged to blow): if side B still
//   has someone standing when the last round ends, side B wins.
// - Swaps resolve first, then attacks in Agility order (ties random). A side
//   that swaps gives the opponent a free hit on the creature coming in.
// - The creature swapped out restores 50% of its missing energy.
// - Attacking costs the move's energy, then +30 energy (max 100).
// - A fainted creature is replaced at the end of the round (free). The
//   replacement doesn't act until next round.
// - A side loses when all its creatures have fainted.
//
// Built to grow: new kinds of action (e.g. a battle-bag item or weapon
// swap) are added to BattleAction, and per-creature status effects
// (cripple, fear, blind, …) live in Combatant.statuses with a duration.

import {
  combatRules,
  calcDamage, cullOf, stageUp, stageDown, effectiveStats, poisonImmune, rollDamage, slowedAgil, CRIPPLE_AGILITY_LOSS, DEFENCE_STAT,
  MAX_ENERGY, ENERGY_REGEN, PRECISE_CHANCE, PRECISE_IGNORE,
  HIT_WHY,
  type Fighter,
  type HitWhy,
  type CombatItem,
} from "./engine";
import type { CombatClass, Skill } from "../creatures/creatureData";
import { raceOfMove, raceVsAll } from "./raceChart";
import { TOXBOMB } from "../creatures/codexMoves";
import { bossActions, bossEndOfRound, bossFallen, bossFeeds, bossMinHp, bossOnFoot, bossSelfMove, bossSetup, broodBurst, burnsSilk, silkPace, silkSide, BROOD, type BossKind, type BossState } from "./bossAi";
import { DEFLECT_CHANCE, NULLIFY_REFLECT, SET_BONUS, type ArmorKey } from "../items/armor";
import { ABSORBENT_MULT, SPIKED_REFLECT, ENERGIZED_START, FIRE_MOVES, HAUNT_CHANCE, INNER_FIRE_HEAL, PERFECTIONIST_STEP, RECKLESS_MULT, REVITALISE_HEAL, SOUL_STONES, TOXIC_SKIN,
  type SoulStoneKey } from "../creatures/soulStones";

export const SWAP_ENERGY_RESTORE = 0.5; // share of MISSING energy restored on swap-out
export const MAX_ROUNDS = 100;

// Cripple (from Cripple / Crippling Shot / Hobble Hex): the target loses
// agility for the next few rounds, and each time it tries to attack it may
// stumble and lose that attack. Re-crippling refreshes the duration; it
// doesn't stack. It keeps counting down while the creature is on the bench.
export { CRIPPLE_AGILITY_LOSS };
// The user, 2026-11-13: 3–5 rounds and a 50% stumble (were 3 rounds and 25%).
export const CRIPPLE_ROUNDS = 3;     // (the fewest; the shortest a cripple shows)
export const CRIPPLE_ROUNDS_MAX = 5;
// How long a cripple lasts: CRIPPLE_ROUNDS–CRIPPLE_ROUNDS_MAX, or a roll in the move's own range (Enfeeble: 3).
const crippleRounds = (fx: { minRounds?: number; maxRounds?: number }) => {
  const min = fx.minRounds ?? CRIPPLE_ROUNDS, max = fx.maxRounds ?? CRIPPLE_ROUNDS_MAX;
  return min + Math.floor(Math.random() * (max - min + 1));
};
// chance a crippled creature loses its attack (no energy spent): stumble the first time, then drop less
// each time it has stumbled while crippled (the user, 2026-11-21: 50%, 40%, 30%, 20%…, so a cripple can't lock
// it down); back to stumble once the cripple's gone (a re-cripple while it lasts doesn't reset it).
export const CRIPPLE = { stumble: 0.5, drop: 0.1 };
export const stumbleChance = (f: Combatant) => Math.max(0, CRIPPLE.stumble - CRIPPLE.drop * (f.stumbles ?? 0));

// Haste (from Dash Lash / Quick Bolt / Quickcast): extra agility for this
// round's turn order only, so it can strike first. Nothing carries over.

// Race moves (numbers on the moves themselves, in creatureData.ts):
// - Mirage: a chance to dodge each attack for a few rounds.
// - Corpsify: lasts the rest of this round and the next; a knockout in that
//   time brings the creature back with part of its HP instead.
// - Venom: ticks at the end of every round, on the field or the bench.
//   A new bite refreshes it; it doesn't stack.
// - Pounce: acts before everyone else this round.
export const CORPSIFY_ROUNDS = 2;

// Special moves (numbers on the moves, in creatureData.ts SPECIAL_MOVES):
// - Seal (Dark Seal, Impale, Pin Down): the target can't swap out for a few
//   rounds ("seal"). It's on the creature, so it holds even if the attacker
//   swaps. A knocked-out creature is still replaced.
// - Meditate: extra energy back, on top of the usual.
// - Healing Blessing: next round, after everyone has attacked, whoever is
//   on the blesser's side of the field heals (if it's still standing).
// - Corrosive Soak: the target's defences drop (defenceCut) until it leaves
//   the field. A new soak replaces the old: it doesn't stack.
// - Brace: goes first; the next attack that lands on it this round does
//   less ("brace", used up by the hit).
// - Divine Strength, Arcane Channel, Sureshot Blessing: its attack in one
//   style is higher (Fighter.boost) until it leaves the field: 175%, then 250% and 300% with each use (the
//   stat ladders, CombatRules.ladders, since 2026-12-12; +50% that didn't stack before).
// - Blood Sacrifice: costs HP, and leaves a blood pool under the foes (see
//   ground effects, below).
export const SOAK_ROUNDS = MAX_ROUNDS + 1; // (it ends when the creature leaves the field, not with time)
export const isSealed = (f: Combatant) => f.statuses.some((s) => s.id === "seal");

// Ground effects (the user, 2026-11-03: the first of several, e.g. poison
// clouds to ignite): something lying under a side's field (BattleSide.ground).
// - Blood (Blood Sacrifice): at the end of each round, whoever is on that
//   side's field loses tick of its max HP; each creature that comes in (a
//   swap, or a replacement as the next round starts) loses entry; the
//   entries'th comer sets it off: a burst-power magic hit from the caster
//   (by: its team index, on the other side), and the pool is gone. Undead
//   are untouched, and an Undead coming in doesn't count. Whoever the caster's
//   side has on the field heals leech of all of it.
//   Casting it again replaces the pool (the count starts over).
// - Cloud (Choking Smog, Implode, the Hydra's breath): for some rounds,
//   whoever is on that side's field is poisoned (tick of its max HP a
//   round), and keeps it tailMin–tailMax rounds after it leaves or the
//   cloud clears (onEntry: only as it comes in, the Hydra's). Toxic creatures and warded ones (Crystal Armour) aren't
//   poisoned. Clouds don't stack: a new one replaces the old. Blood (a pool
//   or Haemorrhage's) under a cloud is soaked up: the blood goes and the
//   cloud's poison is CLOUD_BLOOD_BOOST stronger.
// - Caltrops: each creature that comes in loses entry of its max HP. They last the
//   whole fight; only Force Push (the user, 2026-11-24) shoves them off, hurling
//   them at its target for the same share of its max HP (the cloud goes too).
// - Gore (Haemorrhage): for some rounds, toxic damage on that side (toxic
//   moves, venom, poison) is amp higher; Undead are untouched.
export type GroundEffect =
  | { kind: "blood"; move: string; by: number; count: number; tick: number; entry: number; entries: number; burst: number; leech: number }
  | { kind: "cloud"; move: string; rounds: number; tick: number; tailMin: number; tailMax: number; boost?: number; onEntry?: boolean }
  | { kind: "caltrops"; move: string; entry: number }
  | { kind: "gore"; move: string; rounds: number; amp: number }
  | { kind: "silk"; move: string; rounds: number } // the Brood Mother's Spread Silk (bossAi.ts SILK)
  | { kind: "countdown"; move: string; left: number }; // Countdown (the user, 2026-12-22): at 0, whoever is in front faints (not laid like the rest: nothing smothers it)
export const CLOUD_BLOOD_BOOST = 0.5;
type BloodPool = Extract<GroundEffect, { kind: "blood" }>;
type GroundKind = GroundEffect["kind"];
const groundOf = <K extends GroundKind>(s: BattleSide, kind: K) => s.ground?.find((g): g is Extract<GroundEffect, { kind: K }> => g.kind === kind);
const clearGround = (s: BattleSide, kinds: GroundKind[]) => { s.ground = (s.ground ?? []).filter((g) => !kinds.includes(g.kind)); };
const ALL_GROUND: GroundKind[] = ["blood", "cloud", "caltrops", "gore", "silk"];
function layGround(state: BattleState, key: SideKey, g: GroundEffect) {
  // Silk wipes whatever lies on the floor, either side, and nothing else can be laid on it (bossAi.ts SILK).
  const silk = silkSide(state);
  if (g.kind === "silk") for (const k of ["A", "B"] as SideKey[]) clearGroundLogged(state, k, ALL_GROUND);
  else if (silk) {
    const m = state.sides[silk].team[BROOD.MOTHER];
    state.log.push({ type: "effect", side: silk, index: BROOD.MOTHER, name: m.name, text: "'s silk smothers it: nothing can lie on the floor", hp: m.hp, statuses: m.statuses.map((x) => ({ ...x })), kind: "ability" });
    return;
  }
  const s = state.sides[key];
  clearGround(s, [g.kind]);
  s.ground = [...(s.ground ?? []), g];
  // Blood under a cloud is soaked up, and the cloud grows stronger.
  const cloud = groundOf(s, "cloud");
  if (cloud && (groundOf(s, "blood") || groundOf(s, "gore"))) {
    clearGround(s, ["blood", "gore"]);
    cloud.boost = 1 + CLOUD_BLOOD_BOOST;
  }
  state.log.push({ type: "ground", side: key, ground: s.ground.map((x) => ({ ...x })) });
  if (g.kind === "cloud") burnsCloud(state, key);
}
// Inner Fire: a creature with it on side key's field burns away the poison cloud under its team.
function burnsCloud(state: BattleState, key: SideKey) {
  const s = state.sides[key];
  if (!groundOf(s, "cloud")) return;
  const i = fieldOf(s).find((j) => s.team[j].hp > 0 && !s.team[j].hidden && s.team[j].soulStone === "inner_fire");
  if (i === undefined) return;
  const f = s.team[i];
  state.log.push({ type: "effect", side: key, index: i, name: f.name, text: `burns the poison cloud away (${SOUL_STONES.inner_fire.name})`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "ability" });
  clearGroundLogged(state, key, ["cloud"]);
}
export function clearGroundLogged(state: BattleState, key: SideKey, kinds: GroundKind[]) {
  const s = state.sides[key];
  if (!s.ground?.some((g) => kinds.includes(g.kind))) return;
  clearGround(s, kinds);
  state.log.push({ type: "ground", side: key, ground: s.ground!.map((x) => ({ ...x })) });
}
// Poison doesn't stack: a new one replaces the old only if it has more to give (the user, 2026-11-12).
export function poisonWith(f: Combatant, dmg: number, rounds: number): boolean {
  const old = f.statuses.find((s) => s.id === "poison");
  if (old && (old.dmg ?? 0) * old.rounds >= dmg * rounds) return false;
  f.statuses = [...f.statuses.filter((s) => s.id !== "poison"), { id: "poison", rounds, dmg }];
  return true;
}
// Warded (Crystal Armour): no new status effects, and clouds don't touch it.
export const WARD_BLOCKS = ["cripple", "venom", "poison", "bleed", "seal", "weaken", "soak", "fear", "burn", "curse", "slow", "marked", "brittle", "toxbomb"];
// The 2026-12-05 codex moves (lib/creatures/codexMoves.ts):
// - Reckless Swing: lands only part of the time; a miss costs the user a share of what the swing would have done.
// - Barrage, Hail of Blades ("multihit"): several hits in a row on the one target, each its own hit (its own
//   precise roll, Toxic Skin, Spiked Plating…), paid once. multiHits rolls how many.
// - Hunter's Mark ("marked"): Humanoid hits on it (a Humanoid creature's, or a move landing Humanoid) do gain more;
//   it goes when it leaves the field.
// - Reflect ("reflect", this round only, goes first): statuses aimed at it land on whoever sent them, a cloud's
//   breath on the foe in front; a ward on the sender still keeps them off.
// - Frost Armour ("frost"): its defences are gain higher (engine.ts guardOf); as it runs out at the end of a round
//   the armour shatters on the foe in front for a power-dmg ranged Geo hit (frostBurst). Swapping out loses it.
// - Soul Swap: the two on the field trade soul stones for the rest of the fight (nothing if neither has one).
// - Backstab: used as the foe swaps out, it strikes the one leaving before it goes, mult× (backstabBeforeSwap);
//   also mult× on one bouncing out that it beats to the blow. A plain hit otherwise.
// - Brittle Snap ("brittle"): the next melee hit on it does gain more and clears it; it stays on the bench.
// The 2026-12-13 codex moves (lib/creatures/codexMoves.ts):
// - Bloodthirst: a knockout leaves the swing waiting (BattleSide.thirst); it lands on the replacement as it
//   comes in (sendInReplacement), worked out afresh against it. It doesn't chain on.
// - Life Swap: the two on the field trade HP % (once a fight, Skill.once; never with a boss).
// - Smell Weakness ("sniffed": style = the foe's lowest defence, shown on its card for the rest of the fight).
// - Substitute: a swap (with the swaps, before attacks) to the teammate picked, who comes in with share of each
//   stat change the one leaving had (carryChanges).
// - Copycat (goes first): each of the foe's stat increases that beats its own is now its own too.
// - Cull ("cull", engine.ts cullOf): a knockout adds gain to its melee attack and agility, stacking, till it swaps out.
// - Crystal Focus ("focus"): its multi-hits roll with FOCUS_ODDS (odds moves) or one more at the least (even moves).
export const FOCUS_ODDS = [0.75, 0.55, 0.3, 0.15];
const multiHits = (fx: { min: number; max: number; odds?: number[] }, focused = false) => {
  if (!fx.odds) return roll(Math.min(fx.max, fx.min + (focused ? 1 : 0)), fx.max);
  const odds = focused ? FOCUS_ODDS : fx.odds;
  let n = fx.min;
  for (const p of odds) { if (n >= fx.max || Math.random() >= p) break; n++; }
  return n;
};
export const isWarded = (f: Combatant) => f.statuses.some((s) => s.id === "ward");
const cannotBleed = (f: Fighter) => !!f.races?.includes("undead");
const roll = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
// Burn (Flame Spit) works like poison, and can sit alongside it, but Geo are immune. Fire and
// blood don't mix: a burn puts out a bleed, and a new bleed puts out a burn (the user, 2026-11-19).
export const burnImmune = (f: Fighter) => !!f.races?.includes("geo") || f.soulStone === "inner_fire";
export function burnWith(f: Combatant, dmg: number, rounds: number): boolean {
  const old = f.statuses.find((s) => s.id === "burn");
  if (old && (old.dmg ?? 0) * old.rounds >= dmg * rounds) return false;
  f.statuses = [...f.statuses.filter((s) => s.id !== "burn" && s.id !== "bleed"), { id: "burn", rounds, dmg }];
  return true;
}
// Curse: creature `index` of side `key` is cursed by caster `by` of the other side, a fresh
// 2–3 rounds (a curse doesn't stack: a new one restarts the clock). Each round's hit is worked
// out now, the caster's magic against its defences, races counted.
function curseWith(state: BattleState, key: SideKey, index: number, by: number, skill: Skill) {
  const fx = skill.effect;
  const f = state.sides[key].team[index], caster = state.sides[other(key)].team[by];
  if (fx?.kind !== "curse" || !f || !caster) return;
  const hit: Skill = { name: skill.name, damage: fx.power, energyCost: 0, type: skill.type, dmgType: skill.dmgType, race: skill.race, asRace: skill.asRace };
  const dmg = Math.max(1, calcDamage(hit, caster, f, false, PRECISE_IGNORE, rollDamage()).damage);
  f.statuses = [...f.statuses.filter((s) => s.id !== "curse"), { id: "curse", rounds: roll(fx.minRounds, fx.maxRounds), dmg, by, move: skill.name, chance: fx.spread }];
}
// A cursed creature swapping out may pass the curse to a teammate on the bench (not the one
// coming in), each time it leaves while the curse lasts.
function spreadCurse(state: BattleState, key: SideKey, leavingIdx: number, comingIdx: number) {
  const s = state.sides[key];
  const curse = s.team[leavingIdx]?.statuses.find((st) => st.id === "curse");
  if (!curse || s.team[leavingIdx].hp <= 0 || Math.random() >= (curse.chance ?? 0)) return;
  const bench = s.team.flatMap((f, i) => (i !== leavingIdx && i !== comingIdx && i !== s.partner && f.hp > 0 && !f.hidden && !isWarded(f) ? [i] : []));
  if (bench.length === 0) return;
  const to = bench[Math.floor(Math.random() * bench.length)];
  const caster = state.sides[other(key)].team[curse.by ?? -1];
  const skill = caster?.skills.find((sk) => sk.name === curse.move);
  if (!skill) return;
  curseWith(state, key, to, curse.by!, skill);
  const f = s.team[to];
  state.log.push({ type: "effect", side: key, index: to, name: f.name, text: `catches the curse from ${s.team[leavingIdx].name}`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "ability" });
}
// A cloud under side key poisons creature index (not Toxic, not warded).
function cloudPoison(state: BattleState, key: SideKey, index: number) {
  const s = state.sides[key];
  const cloud = groundOf(s, "cloud");
  const f = s.team[index];
  if (!cloud || !f || f.hp <= 0 || f.hidden) return;
  // Reflecting: the cloud's breath goes to the foe in front instead (if it can be poisoned).
  if (f.statuses.some((st) => st.id === "reflect")) {
    const foe = state.sides[other(key)], t = activeOf(foe);
    if (!t || t.hp <= 0 || t.hidden || poisonImmune(t) || isWarded(t)) return;
    if (poisonWith(t, Math.max(1, Math.round(t.maxHp * cloud.tick * (cloud.boost ?? 1))), roll(cloud.tailMin, cloud.tailMax) + 1))
      state.log.push({ type: "effect", side: other(key), index: foe.active, name: t.name, text: `breathes in the poison cloud ${f.name} reflects`, hp: t.hp, statuses: t.statuses.map((x) => ({ ...x })), kind: "poisoned" });
    return;
  }
  if (poisonImmune(f) || isWarded(f)) return;
  // +1: the round it's applied in ticks too.
  if (poisonWith(f, Math.max(1, Math.round(f.maxHp * cloud.tick * (cloud.boost ?? 1))), roll(cloud.tailMin, cloud.tailMax) + 1))
    state.log.push({ type: "effect", side: key, index, name: f.name, text: "breathes in the poison cloud", hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "poisoned" });
}
// Smoke Bomb: the teammate it swaps to (the best matchup, then the most HP).
function smokeSwapTo(state: BattleState, key: SideKey): number | undefined {
  const s = state.sides[key];
  const them = activeOf(state.sides[other(key)]);
  const options = swapTargets(s);
  if (options.length === 0) return undefined;
  const edge = (f: Combatant) => (f.races?.[0] && them?.races?.length ? raceVsAll(f.races[0], them.races) : 1) / (them?.races?.[0] && f.races?.length ? raceVsAll(them.races[0], f.races) : 1);
  const score = (i: number) => edge(s.team[i]) + 0.5 * (s.team[i].hp / s.team[i].maxHp);
  return options.reduce((a, b) => (score(b) > score(a) ? b : a));
}
const untouchedByBlood = (f: Fighter) => !!f.races?.includes("undead");

// Armour set mechanics (a full helmet + chest + legs of one armour; see
// SET_BONUS in lib/items/armor.ts). The once-a-fight ones mark setUsed.
// - Hard Shell: the first hit it takes is halved.
// - Quickscale: its first attack goes before everyone (like a pounce).
// - Nullify: reflects some of the magic damage it takes.
// - Deflect: a chance for ranged attacks against it to miss.
// - Steadfast: can't be crippled.
// - Unstoppable: once, a knockout blow leaves it on 1 HP.
// (Second Wind heals between dungeon fights, so it lives in the dungeon.)
const hasSet = (f: Fighter, key: ArmorKey) => f.armorSet === key;

// A run: the same move used again and again in a row (on anyone). It ends
// when the creature uses a different move, rests, stumbles, uses an item or
// leaves the field. Only the Perfectionist soul stone cares: each use in the
// run hits PERFECTIONIST_STEP harder than the last (×1.1, ×1.21…).
// (The armour gap, which used runs to break stalls, was removed 2026-10-25.)
export type Streak = { move: string; hits: number };
export const perfectionistBonus = (f: Fighter, s?: Streak) =>
  f.soulStone === "perfectionist" && s ? (1 + PERFECTIONIST_STEP) ** (s.hits - 1) : 1;

// Soul stones (lib/creatures/soulStones.ts):
// - Toxic Skin: a melee hit on it may poison the attacker ("poison": ticks
//   like venom, on the bench too; a new poisoning replaces the old, with a
//   fresh 3–5 turns).
// - Haunting Presence: coming in (the start of the fight, a swap or a
//   replacement), the foe on the field may be struck with fear: it loses its
//   next attack this round (or next, if this round's attacks are over),
//   spending no energy.
// - Unstoppable Force: can't be crippled.
// - Perfectionist: see above.
// - Trickster: its utility moves (used on itself) go before everyone.
// - Revitalise: swapped out, it heals REVITALISE_HEAL of its max HP.
// - Spiked Plating: a melee hit on it sends SPIKED_REFLECT of its damage back.
// - Inner Fire (the user, 2026-12-01: Flame Body's cloud burning, not its burn back): a fire move
//   (FIRE_MOVES) heals it INNER_FIRE_HEAL of its max HP instead of hurting it, with none of its
//   effects; it can't be burned; while it's on the field no poison cloud stays under its team
//   (burnsCloud: one laid there, or there when it comes in, goes up in smoke before it poisons anyone).
// - Absorbent Skin: every heal on it is doubled (healOn).
// - Reckless: its hits and hits on it do RECKLESS_MULT as much.
// - Energized: starts the fight on ENERGIZED_START energy (more than MAX_ENERGY; it never tops back
//   up past MAX_ENERGY, but nothing takes the extra away either: gainEnergy).
const hasStone = (f: Fighter, key: SoulStoneKey) => f.soulStone === key;
// A heal on f, before it's capped at its max HP.
const healOn = (f: Fighter, amount: number) => (hasStone(f, "absorbent_skin") ? amount * ABSORBENT_MULT : amount);
// Energy back, up to MAX_ENERGY, but never down (an Energized creature can start above it).
const gainEnergy = (energy: number, gain: number) => Math.max(energy, Math.min(MAX_ENERGY, energy + gain));
const isFireMove = (s: Skill) => FIRE_MOVES.has(s.name);

export type SideKey = "A" | "B";

// target: which enemy to hit when they have two on the field (team index);
// missing = their main creature. swapTo: Bounce's teammate to swap to
// (missing, or gone by then: the best matchup, as Smoke Bomb picks).
// item: something from the battle bag used on your creature on the field
// (the screen takes it out of the bag); heal = HP it restores. revive: a
// Revival Elixir instead, on a knocked-out teammate (team index), bringing it
// back with share of its HP (it can then be swapped in).
export type BattleAction =
  | { kind: "attack"; skillName: string; target?: number; swapTo?: number }
  | { kind: "swap"; to: number }
  | { kind: "item"; item: string; heal: number; revive?: { index: number; share: number } }
  | { kind: "weapon"; name: string; weapon: CombatItem } // swap a weapon in from the bag (uses your turn)
  | { kind: "pass" }; // rest: only when no move is affordable; recovers energy

// Status effects (cripple; later fear, blind, vampirism…).
// `rounds` counts down at the end of each round; at 0 the status ends.
// loss: a cripple's agility loss (missing = CRIPPLE_AGILITY_LOSS).
// gain: a haste's agility gain.
// chance: a mirage's dodge chance. dmg: a venom's (or poison's) damage per round.
// fear (Haunting Presence): loses its next attack.
// hp: corpsify's share of HP to come back with.
// seal: can't swap out. soak: loss = its share of defences lost.
// brace: loss = the share the next hit loses. boost: gain = its attack's share up, in style.
// bleed: dmg a round until it leaves the field. weaken: loss of its attack (one style, or all).
// ward: no new statuses (Crystal Armour). flame: melee attackers take loss of their hit (Flame Body).
// charged: wound up for move (Mega Smash). burn: dmg a round, like poison.
// curse: dmg a round; by = the caster's team index, move its name, chance = to spread on a swap-out.
// slow (Leg Sweep): loss = its share of agility lost. locked (Spirit Blade): it swings move each round until it ends.
// fear: move = the move that struck it (missing: Haunting Presence).
export type StatusEffect = { id: string; rounds: number; loss?: number; gain?: number; chance?: number; dmg?: number; hp?: number; style?: CombatClass; move?: string; by?: number; stacks?: number };

// hidden: a boss creature that hasn't appeared yet (not shown on screen).
// cooldowns: move name → rounds until it can be used again.
// setUsed: its armour set's once-a-fight mechanic has been used.
// stumbles: how often it has stumbled in this cripple (stumbleChance; cleared when the cripple ends).
// used: its once-a-fight moves it has used (Life Swap).
export type Combatant = Fighter & { statuses: StatusEffect[]; streak?: Streak; hidden?: boolean; cooldowns?: Record<string, number>; setUsed?: boolean; stumbles?: number; used?: string[] };

export type BattleSide = {
  key: SideKey;
  team: Combatant[];
  active: number;
  partner?: number | null; // a second creature on the field (bosses, or an ambush)
  field?: number[];        // a boss with more than two on the field (the Hydra's heads, down or not)
  swaps: number;
  lastSwapRound: number;
  boss?: BossState;        // set when this side is a scripted boss
  blessing?: { round: number; heal: number; by: string }; // Healing Blessing: heals whoever is on the field in that round
  ground?: GroundEffect[]; // lying under this side's field (a blood pool)
  arrived?: number;        // (old saved fights) sent in between rounds: the ground greets it as the next round starts
  boomerangs?: { move: string; lands: number; thrower: Combatant }[]; // Bone Boomerangs in the air at this side: each lands at the end of round lands, thrown as hard as thrower was
  thirst?: { by: number; move: string }; // a Bloodthirst felled this side's creature: the foe's `by` strikes the replacement as it comes in
};

export type BattleEvent =
  | { type: "round"; round: number }
  | { type: "swap"; side: SideKey; from: string; to: string; toIndex: number; energyRestored: number }
  | { type: "attack"; side: SideKey; attacker: string; target: string; skill: Skill; damage: number; precise: boolean; missed: boolean;
      crippled: boolean; targetHpAfter: number; attackerEnergyAfter: number;
      streak: Streak; defenceIgnored: number; // defenceIgnored: share ignored by this hit (0 if not precise)
      poisoned?: StatusEffect; // Toxic Skin poisoned the attacker
      attackerIndex?: number; targetIndex?: number; crippleLoss?: number; crippleRounds?: number; hasted?: number;
      evaded?: boolean; venom?: StatusEffect; pounced?: boolean;
      ignited?: boolean; // it set the cloud under the target alight (Flame Spit, Emulate): the screen shows it burn
      sealed?: number; soaked?: number; // rounds it can't swap out; share of defences it lost
      braced?: boolean; // the target's Brace took most of it (and is used up)
      armorFx?: string; // an armour set mechanic that kicked in on this hit
      why?: HitWhy } // the stat-model lab only: why it came out as it did (engine.ts HIT_WHY)
  // Anything else that changes a creature: a self move, a venom tick, a
  // corpse rising. hp and statuses are the creature's values afterwards.
  | { type: "effect"; side: SideKey; index: number; name: string; text: string; hp: number; statuses: StatusEffect[];
      kind: "self" | "venom" | "poison" | "illness" | "revive" | "item" | "set" | "ability" | "stumble" | "fear" | "heal" | "poisoned" | "regrow" | "blood" | "burst" | "bleed" | "burn" | "curse"; damage?: number;
      reflected?: true } // damage (or a status) turned back on the one who dealt it: shown as ↩ and the number
  // What lies under a side's field now (after a change).
  | { type: "ground"; side: SideKey; ground: GroundEffect[] }
  // A boss changes who's on the field (new phase), or a partner takes over.
  | { type: "lineup"; side: SideKey; active: number; partner: number | null; reveal?: number[]; gone?: number[]; hide?: number[]; text?: string } // hide: gone from the screen (a Brood Mother's dead spiderlings)
  | { type: "pass"; side: SideKey; name: string }
  | { type: "faint"; side: SideKey; name: string }
  | { type: "sendIn"; side: SideKey; name: string; index: number }
  | { type: "end"; winner: SideKey | "draw" };

export type BattleState = {
  round: number;
  sides: Record<SideKey, BattleSide>;
  // Sides whose active creature fainted and must send in a replacement
  // before the next round.
  needsReplacement: SideKey[];
  winner: SideKey | "draw" | null;
  log: BattleEvent[];
  turnLimit?: number; // after this many rounds, if B still stands, B wins (side A is caught in the blast)
  // Running totals for the Balance Lab.
  hits: number;
  minDamageHits: number;
};

export const other = (k: SideKey): SideKey => (k === "A" ? "B" : "A");
export const activeOf = (s: BattleSide) => s.team[s.active];
// Team indexes of the creatures on the field (one, or two or three for some bosses).
export const fieldOf = (s: BattleSide): number[] => s.field ?? (s.partner != null ? [s.active, s.partner] : [s.active]);
export const aliveCount = (s: BattleSide) => s.team.filter((f) => f.hp > 0).length;

// startHp: creatures that start hurt (e.g. HP carried between dungeon
// rooms); missing = full health. Everyone starts with full energy.
// bossB: side B is that boss, played by its script.
// opts.pairB: side B's first two creatures are both on the field (an ambush).
// opts.turnLimit: see BattleState.
export function createBattle(teamA: Fighter[], teamB: Fighter[], startHp: Partial<Record<SideKey, number[]>> = {}, bossB?: BossKind,
  opts: { pairB?: boolean; turnLimit?: number } = {}): BattleState {
  const fresh = (t: Fighter[], hp?: number[]): Combatant[] =>
    t.map((f, i) => ({ ...f, hp: Math.max(1, Math.min(f.maxHp, hp?.[i] ?? f.maxHp)), energy: hasStone(f, "energized") ? ENERGIZED_START : MAX_ENERGY, statuses: [] }));
  const side = (key: SideKey, team: Fighter[]): BattleSide =>
    ({ key, team: fresh(team, startHp[key]), active: 0, swaps: 0, lastSwapRound: -99 });
  const B = side("B", teamB);
  if (bossB) bossSetup(B, bossB);
  else if (opts.pairB && B.team.length > 1) B.partner = 1;
  const state: BattleState = {
    ...(opts.turnLimit ? { turnLimit: opts.turnLimit } : {}),
    round: 0,
    sides: { A: side("A", teamA), B },
    needsReplacement: [],
    winner: null,
    log: [],
    hits: 0,
    minDamageHits: 0,
  };
  // The first creatures out: a Haunting Presence can strike fear straight away.
  haunt(state, "A");
  haunt(state, "B");
  return state;
}

// Haunting Presence: side `key`'s creature has just come onto the field. The
// foe's main creature may be struck with fear until the end of this round
// (between rounds: through the next one), losing its attack. It's silent: no
// log line, and the screen doesn't show it, until the creature tries to attack
// (seeing it up front would make it too easy to play around).
export function haunt(state: BattleState, key: SideKey) {
  const me = activeOf(state.sides[key]);
  if (!me || me.hp <= 0 || me.hidden || !hasStone(me, "haunting_presence")) return;
  const foe = state.sides[other(key)];
  const target = activeOf(foe);
  if (!target || target.hp <= 0 || target.hidden || Math.random() >= HAUNT_CHANCE) return;
  target.statuses = [...target.statuses.filter((s) => s.id !== "fear"), { id: "fear", rounds: 1 }];
}

// ── Status effects ─────────────────────────────────────────────────
export const isCrippled = (f: Combatant) => f.statuses.some((s) => s.id === "cripple");

// Agility right now (cripple, slow and haste included).
export function currentAgility(f: Combatant): number {
  const haste = f.statuses.find((s) => s.id === "haste");
  return slowedAgil(f) * (1 + (haste?.gain ?? 0));
}

// Agility used for this round's turn order: a dash move hastes you before
// anyone moves (replacing any haste you already had).
export function turnAgility(f: Combatant, action: BattleAction): number {
  const skill = action.kind === "attack" ? f.skills.find((s) => s.name === action.skillName) : undefined;
  if (skill?.effect?.kind !== "dash") return currentAgility(f);
  return currentAgility({ ...f, statuses: [...f.statuses.filter((s) => s.id !== "haste"), { id: "haste", rounds: 1, gain: skill.effect.agilityBonus }] });
}

// ── What a side is allowed to do right now ─────────────────────────
export function affordableSkills(f: Combatant): Skill[] {
  const wound = f.statuses.find((s) => s.id === "charged" || s.id === "locked");
  if (wound) return f.skills.filter((s) => s.name === wound.move);
  return f.skills.filter((s) => s.energyCost <= f.energy && (f.cooldowns?.[s.name] ?? 0) <= 0 && !(s.once && f.used?.includes(s.name)));
}

// Bench creatures this side could swap to (none while its creature is sealed).
export function swapTargets(s: BattleSide): number[] {
  if (s.boss || (activeOf(s) && isSealed(activeOf(s)))) return [];
  return s.team.map((f, i) => i).filter((i) => i !== s.active && i !== s.partner && s.team[i].hp > 0);
}

// Enemy creatures this side can attack right now (team indexes).
export function attackTargets(state: BattleState, key: SideKey): number[] {
  const foe = state.sides[other(key)];
  return fieldOf(foe).filter((i) => foe.team[i].hp > 0);
}

// A Revival Elixir can go on any knocked-out teammate (the one on the field
// never is: a knock-out there is replaced before you choose).
export const canRevive = (s: BattleSide, index: number) => !s.boss && !!s.team[index] && s.team[index].hp <= 0;
export const revivable = (s: BattleSide) => s.team.flatMap((_, i) => (canRevive(s, i) ? [i] : []));

export function isValidAction(state: BattleState, key: SideKey, a: BattleAction): boolean {
  const s = state.sides[key];
  const me = activeOf(s);
  switch (a.kind) {
    case "attack": return affordableSkills(me).some((sk) => sk.name === a.skillName)
      && (a.target === undefined || attackTargets(state, key).includes(a.target))
      && (a.swapTo === undefined || swapTargets(s).includes(a.swapTo));
    case "swap":   return swapTargets(s).includes(a.to);
    case "item":   return !s.boss && me.hp > 0 && (a.revive ? canRevive(s, a.revive.index) && a.revive.share > 0 : me.hp < me.maxHp && a.heal > 0);
    case "weapon": return !s.boss && me.hp > 0;
    case "pass":   return affordableSkills(me).length === 0;
  }
}

// ── Resolving a round ──────────────────────────────────────────────
// Mutates and returns `state` (clone first if you need the old one).
export function resolveRound(state: BattleState, actions: Record<SideKey, BattleAction>): BattleState {
  if (state.winner || state.needsReplacement.length > 0) return state;
  for (const k of ["A", "B"] as SideKey[]) {
    if (state.sides[k].boss) continue; // its script picks its actions
    if (!isValidAction(state, k, actions[k])) throw new Error(`Invalid action for side ${k}: ${JSON.stringify(actions[k])}`);
  }

  state.round++;
  state.log.push({ type: "round", round: state.round });

  // 0. A creature sent in between rounds meets whatever lies under its side.
  for (const k of ["A", "B"] as SideKey[]) {
    const s = state.sides[k];
    const i = s.arrived;
    s.arrived = undefined;
    if (i !== undefined && i === s.active) groundOnEntry(state, k, i);
  }

  // (A Bloodthirst waiting from last round's knockout, its replacement never came: it's gone.)
  for (const k of ["A", "B"] as SideKey[]) state.sides[k].thirst = undefined;

  // 1. Swaps resolve first (a Substitute is one). But a Backstab sees the foe turn to go, and strikes it before it does (then it has acted).
  const subs = Object.fromEntries((["A", "B"] as SideKey[]).map((k) => [k, substituteOf(state, k, actions[k])])) as Record<SideKey, Skill | undefined>;
  const struckFirst = new Set<SideKey>();
  for (const k of ["A", "B"] as SideKey[]) {
    const a = actions[k], foeKey = other(k);
    if (a.kind !== "attack" || (actions[foeKey].kind !== "swap" && !subs[foeKey]) || state.sides[k].boss || state.sides[foeKey].boss) continue;
    if (backstabBeforeSwap(state, k, a.skillName)) struckFirst.add(k);
  }
  const cameIn: SideKey[] = []; // (a Haunting Presence strikes once both sides have swapped)
  for (const k of ["A", "B"] as SideKey[]) {
    const a = actions[k], sub = subs[k];
    if ((a.kind !== "swap" && !sub) || state.sides[k].boss) continue;
    const s = state.sides[k];
    const leaving = activeOf(s);
    if (leaving.hp <= 0) continue; // the ground knocked it out as the round began: it's replaced instead
    const leavingIdx = s.active;
    let to = a.kind === "swap" ? a.to : -1;
    let carried: StatChanges | undefined;
    if (sub && a.kind === "attack") {
      // Substitute: paid as a move, then a swap to the teammate picked (or the best matchup), who takes on part of its stat changes.
      leaving.energy = gainEnergy(leaving.energy - sub.energyCost, ENERGY_REGEN);
      leaving.streak = undefined;
      if (sub.cooldown) leaving.cooldowns = { ...leaving.cooldowns, [sub.name]: sub.cooldown + 1 };
      const pick = a.swapTo !== undefined && swapTargets(s).includes(a.swapTo) ? a.swapTo : smokeSwapTo(state, k);
      state.log.push({ type: "effect", side: k, index: leavingIdx, name: leaving.name, text: pick === undefined ? `uses ${sub.name}, but no one can take its place` : `uses ${sub.name}`,
        hp: leaving.hp, statuses: leaving.statuses.map((x) => ({ ...x })), kind: "self" });
      if (pick === undefined) continue;
      to = pick;
      carried = changesOf(leaving);
    }
    const restored = Math.max(0, Math.round((MAX_ENERGY - leaving.energy) * SWAP_ENERGY_RESTORE));
    leaving.energy = gainEnergy(leaving.energy, restored);
    changeActive(state, k, to);
    s.swaps++;
    s.lastSwapRound = state.round;
    state.log.push({ type: "swap", side: k, from: leaving.name, to: activeOf(s).name, toIndex: to, energyRestored: restored });
    if (carried && sub?.effect?.kind === "substitute") carryChanges(state, k, to, carried, sub.effect.share, leaving.name);
    groundOnEntry(state, k, to); // into a blood pool?
    cameIn.push(k);
    // Revitalise: swapping out restores some HP.
    if (hasStone(leaving, "revitalise") && leaving.hp > 0 && leaving.hp < leaving.maxHp) {
      const healed = Math.min(leaving.maxHp - leaving.hp, Math.round(healOn(leaving, leaving.maxHp * REVITALISE_HEAL)));
      leaving.hp += healed;
      state.log.push({ type: "effect", side: k, index: leavingIdx, name: leaving.name, text: `is restored by ${SOUL_STONES.revitalise.name} (+${healed} HP)`,
        hp: leaving.hp, statuses: leaving.statuses.map((x) => ({ ...x })), kind: "ability", damage: healed });
    }
  }
  for (const k of cameIn) haunt(state, k);

  // 1b. Items (from the battle bag) are used before anyone attacks.
  for (const k of ["A", "B"] as SideKey[]) {
    const a = actions[k];
    if (a.kind === "weapon" && !state.sides[k].boss) {
      // A new weapon: its attack stats and damage-type affinity apply from
      // now on (its HP bonus waits until after the fight).
      const s = state.sides[k];
      const me = activeOf(s);
      me.weapon = { ...a.weapon, hp: me.weapon.hp };
      me.streak = undefined;
      state.log.push({ type: "effect", side: k, index: s.active, name: me.name, text: `switches to the ${a.name}`, hp: me.hp,
        statuses: me.statuses.map((x) => ({ ...x })), kind: "item" });
      continue;
    }
    if (a.kind !== "item" || state.sides[k].boss) continue;
    const s = state.sides[k];
    if (a.revive) {
      const f = s.team[a.revive.index];
      f.hp = Math.max(1, Math.round(f.maxHp * a.revive.share));
      f.statuses = [];
      state.log.push({ type: "effect", side: k, index: a.revive.index, name: f.name, text: `is brought back by a ${a.item} (${f.hp} HP)`, hp: f.hp,
        statuses: [], kind: "revive" });
      continue;
    }
    const me = activeOf(s);
    const healed = Math.min(Math.round(healOn(me, a.heal)), me.maxHp - me.hp);
    me.hp += healed;
    me.streak = undefined;
    state.log.push({ type: "effect", side: k, index: s.active, name: me.name, text: `drinks a ${a.item} (+${healed} HP)`, hp: me.hp,
      statuses: me.statuses.map((x) => ({ ...x })), kind: "item", damage: healed });
  }

  // 2. Attacks in Agility order (ties random). Dash moves add agility for
  //    this round; a crippled creature is slower. A boss acts with every
  //    creature it has on the field.
  const turns: { key: SideKey; index: number; action: BattleAction }[] = [];
  for (const k of ["A", "B"] as SideKey[]) {
    const s = state.sides[k];
    if (s.boss) turns.push(...bossActions(state, k).map((t) => ({ key: k, ...t })));
    else if (actions[k].kind !== "swap" && actions[k].kind !== "item" && actions[k].kind !== "weapon" && !struckFirst.has(k) && !subs[k]) turns.push({ key: k, index: s.active, action: actions[k] });
    if (!s.boss && s.partner != null && s.team[s.partner].hp > 0) turns.push({ key: k, index: s.partner, action: partnerAction(state, k) });
  }
  // A Trickster's utility move goes first of all; then a pounce (and a
  // Quickscale set's first attack); otherwise fastest first.
  const pounces = turnPriority;
  const quick = quickscaleTurn;
  const attackers = turns
    .map((t) => {
      const actor = state.sides[t.key].team[t.index];
      return { ...t, actor, agil: turnAgility(actor, t.action) * silkPace(state, t.key), first: pounces(actor, t.action) }; // (the Brood Mother's silk)
    })
    .sort((x, y) => (y.first - x.first) || (y.agil - x.agil) || (Math.random() - 0.5));

  const leader = attackers.find((t) => t.action.kind === "attack")?.actor; // for First Strike!
  const acted = new Set<Combatant>(); // (Cursed Claw's fear strikes only one that hasn't acted yet)
  for (const { key, index: actorIdx, actor, action } of attackers) {
    acted.add(actor);
    if (actor.hp <= 0) continue; // fainted before acting
    if (!state.sides[key].boss && !fieldOf(state.sides[key]).includes(actorIdx)) continue; // driven off the field this round (Haunting Scream)
    if (action.kind === "pass") {
      // Resting recovers the usual energy, so a creature whose cheapest move
      // costs more than it has can't get stuck.
      actor.energy = gainEnergy(actor.energy, ENERGY_REGEN);
      actor.streak = undefined;
      state.log.push({ type: "pass", side: key, name: actor.name });
      continue;
    }
    if (action.kind !== "attack") continue;
    // Struck with fear (Haunting Presence, Cursed Claw): it loses this attack (no energy spent).
    const fear = actor.statuses.find((s) => s.id === "fear");
    if (fear) {
      actor.statuses = actor.statuses.filter((s) => s.id !== "fear");
      actor.streak = undefined;
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `is crippled with fear (${fear.move ?? SOUL_STONES.haunting_presence.name}) — it can't attack this round`,
        hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "fear" });
      continue;
    }
    // Crippled: it may stumble and lose this attack (no energy spent).
    if (isCrippled(actor) && Math.random() < stumbleChance(actor)) {
      actor.streak = undefined;
      actor.stumbles = (actor.stumbles ?? 0) + 1;
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: "is crippled and stumbles — it can't attack this round",
        hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "stumble" });
      continue;
    }
    const quickscale = quick(actor, action);
    if (quickscale) actor.setUsed = true;
    const skill = actor.skills.find((sk) => sk.name === action.skillName)!;
    const fx = skill.effect;
    const woundUp = fx?.kind === "charge" && actor.statuses.some((s) => s.id === "charged");
    // Spirit Blade: paid once, then it swings on for free while it's locked in.
    const lockedIn = fx?.kind === "spiritblade" && actor.statuses.some((s) => s.id === "locked" && s.move === skill.name);
    { const left = actor.energy - (woundUp || lockedIn ? 0 : skill.energyCost); actor.energy = gainEnergy(left, ENERGY_REGEN); }
    // (Its swings this round and the next ones: it ticks at the end of each round, so swings rounds in all.)
    if (fx?.kind === "spiritblade" && !lockedIn && fx.swings > 1) actor.statuses = [...actor.statuses.filter((s) => s.id !== "locked"), { id: "locked", rounds: fx.swings, move: skill.name }];
    // Mega Smash: the first use winds up (and pays); the next strikes.
    if (fx?.kind === "charge" && !woundUp) {
      actor.streak = undefined;
      actor.statuses = [...actor.statuses, { id: "charged", rounds: 3, move: skill.name }];
      const wind = fx.kill ? "lowers its horns — next round it charges, and whoever stands in front of it falls" : `winds up ${skill.name}`;
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: wind, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "self" });
      continue;
    }
    if (skill.cooldown) actor.cooldowns = { ...actor.cooldowns, [skill.name]: skill.cooldown + 1 }; // +1: ticks at the end of this round
    if (skill.once) actor.used = [...(actor.used ?? []), skill.name];

    // Utility moves used on yourself.
    if (skill.self) {
      actor.streak = undefined;
      let text = `uses ${skill.name}`;
      if (fx?.kind === "mirage") {
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "mirage"), { id: "mirage", rounds: fx.rounds + 1, chance: fx.evade }];
        text += ` — ${Math.round(fx.evade * 100)}% to dodge each attack for ${fx.rounds} rounds`;
      }
      if (fx?.kind === "corpsify") {
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "corpsify"), { id: "corpsify", rounds: CORPSIFY_ROUNDS, hp: fx.reviveHp }];
        text += ` — if it falls before the end of next round, it rises again`;
      }
      // Lick Wounds: a heal now, and the bleeding stops.
      if (fx?.kind === "lick") {
        const bled = actor.statuses.some((s) => s.id === "bleed");
        actor.statuses = actor.statuses.filter((s) => s.id !== "bleed");
        const healed = Math.min(actor.maxHp - actor.hp, Math.round(healOn(actor, actor.maxHp * fx.heal)));
        actor.hp += healed;
        text += ` — +${healed} HP${bled ? ", and the bleeding stops" : ""}`;
      }
      if (fx?.kind === "meditate") {
        const gained = Math.max(0, Math.min(MAX_ENERGY - actor.energy, fx.energy));
        actor.energy += gained;
        text += ` — +${gained} energy`;
      }
      if (fx?.kind === "blessing") {
        state.sides[key].blessing = { round: state.round + 1, heal: fx.heal, by: actor.name };
        text += ` — next round, after the attacks, whoever is on the field heals ${Math.round(fx.heal * 100)}% HP`;
      }
      if (fx?.kind === "brace") {
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "brace"), { id: "brace", rounds: 1, loss: fx.cut }];
        text += ` — the next attack on it this round does ${Math.round(fx.cut * 100)}% less`;
      }
      if (fx?.kind === "empower") {
        const ladder = combatRules().ladders?.buff;
        const stacks = ladder ? Math.min(ladder.length - 1, (actor.statuses.find((s) => s.id === "boost" && s.style === fx.style)?.stacks ?? 0) + 1) : 1;
        const gain = ladder ? ladder[stacks] - 1 : fx.boost;
        actor.boost = { ...actor.boost, [fx.style]: gain };
        actor.statuses = [...actor.statuses.filter((s) => !(s.id === "boost" && s.style === fx.style)), { id: "boost", rounds: SOAK_ROUNDS, gain, style: fx.style, stacks }];
        text += ` — +${Math.round(gain * 100)}% ${fx.style} attack while it stays on the field${ladder && stacks > 1 ? ` (×${stacks})` : ""}`;
      }
      if (fx?.kind === "ward") {
        // (A boss's Cleanse covers every part of it on the field: bossAi.ts BOSS_CLEANSE.)
        const mine = state.sides[key];
        const who = mine.boss ? fieldOf(mine).filter((i) => mine.team[i].hp > 0 && !mine.team[i].hidden) : [actorIdx];
        for (const i of who) {
          const f = mine.team[i];
          f.statuses = [...f.statuses.filter((s) => !WARD_BLOCKS.includes(s.id) && s.id !== "ward"), { id: "ward", rounds: fx.rounds + 1 }];
          f.defenceCut = undefined;
          if (i !== actorIdx) state.log.push({ type: "effect", side: key, index: i, name: f.name, text: "is cleansed", hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "heal" });
        }
        text += ` — no status effects for ${fx.rounds} rounds`;
      }
      if (fx?.kind === "cleanse") {
        const washed = ["venom", "poison", "bleed", "burn"]; // (water puts out a burn too)
        state.sides[key].team.forEach((f, i) => {
          if (!f.statuses.some((s) => washed.includes(s.id))) return;
          f.statuses = f.statuses.filter((s) => !washed.includes(s.id));
          if (i !== actorIdx) state.log.push({ type: "effect", side: key, index: i, name: f.name, text: "is washed clean", hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "heal" });
        });
        clearGroundLogged(state, key, ["cloud", "blood", "gore"]);
        text += " — your team is washed clean";
      }
      if (fx?.kind === "flamebody") {
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "flame"), { id: "flame", rounds: fx.rounds + 1, loss: fx.reflect }];
        clearGroundLogged(state, key, ["cloud"]); // only the cloud under its own team (the user, 2026-11-12)
        text += ` — melee attackers get burned for ${fx.rounds} rounds`;
      }
      // Reflect: this round only (it ticks away at the end of it).
      if (fx?.kind === "reflect") {
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "reflect"), { id: "reflect", rounds: fx.rounds }];
        text += " — whatever's aimed at it this round is turned back";
      }
      // Frost Armour: guarded this round and the next; as it runs out, the armour shatters on the foe (frostBurst).
      if (fx?.kind === "frostarmour") {
        // (The ladder rules: another Frost Armour on a guarded one adds its guard, up to STAT_STAGES.)
        const old = actor.statuses.find((s) => s.id === "frost"), st = combatRules().ladders && old ? stageUp(old.gain, old.stacks, fx.guard) : undefined;
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "frost"), { id: "frost", rounds: fx.rounds, gain: st ? st.size : fx.guard, dmg: fx.burst, move: skill.name, ...(st ? { stacks: st.stacks } : {}) }];
        text += ` — defences +${Math.round(fx.guard * 100)}% for ${fx.rounds} rounds, then the armour shatters on the foe`;
      }
      // Crystal Focus: its multi-hits land more hits till it leaves the field (casting it again doesn't stack).
      if (fx?.kind === "focus") {
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "focus"), { id: "focus", rounds: SOAK_ROUNDS }];
        text += " — its flurries land more hits while it stays on the field";
      }
      const bossMove = state.sides[key].boss ? bossSelfMove(state, key, skill.name) : undefined; // the Hydra's breath
      text += bossMove?.text ?? "";
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "self" });
      state.log.push(...(bossMove?.events ?? []));
      if (bossMove?.cloud) { layGround(state, other(key), bossMove.cloud); cloudPoison(state, other(key), state.sides[other(key)].active); }
      if (bossMove?.silk) layGround(state, key, bossMove.silk);
      continue;
    }

    // Blood Sacrifice: pay the HP (it can knock the caster out), and the pool
    // spreads under the foes, replacing any there.
    if (fx?.kind === "blood") {
      actor.streak = undefined;
      const paid = Math.min(actor.hp, Math.round(actor.maxHp * fx.cost));
      actor.hp -= paid;
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `uses ${skill.name} — gives ${paid} HP, and blood pools under the foes`,
        hp: actor.hp, statuses: actor.statuses.map((x) => ({ ...x })), kind: "self", damage: paid });
      layGround(state, other(key), { kind: "blood", move: skill.name, by: actorIdx, count: 0, tick: fx.tick, entry: fx.entry, entries: fx.entries, burst: fx.burst, leech: fx.leech }); // (into a cloud: soaked up)
      if (actor.hp <= 0) knockedOut(state, key, actorIdx);
      continue;
    }

    // Bone Boomerang: no hit now. It's in the air at the foes' side, thrown as hard as the thrower is now
    // (a copy of it: its boosts and debuffs as they stand); it lands at the end of a round to come (boomerangLands).
    if (fx?.kind === "boomerang") {
      actor.streak = undefined;
      const lands = state.round + roll(fx.minRounds, fx.maxRounds);
      const foeSide = state.sides[other(key)];
      foeSide.boomerangs = [...(foeSide.boomerangs ?? []), { move: skill.name, lands, thrower: JSON.parse(JSON.stringify(actor)) as Combatant }];
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `throws ${skill.name} — it'll come back round in ${lands - state.round} rounds`,
        hp: actor.hp, statuses: actor.statuses.map((x) => ({ ...x })), kind: "ability" });
      continue;
    }

    // The chosen target, or whoever is still standing if it's gone. A
    // barrage hits everyone on the field.
    const foeKey = other(key);
    const foe = state.sides[foeKey];
    // Bone-barb Harpoon: a random foe off their bench is dragged in (the one in front goes back, a seal or not), and
    // takes the hit. Nobody on the bench (or a boss): it hits the one in front.
    if (fx?.kind === "harpoon" && !foe.boss && foe.partner == null) {
      const bench = foe.team.map((_, i) => i).filter((i) => i !== foe.active && foe.team[i].hp > 0 && !foe.team[i].hidden);
      if (bench.length > 0) {
        const to = bench[Math.floor(Math.random() * bench.length)], from = activeOf(foe).name;
        changeActive(state, foeKey, to);
        state.log.push({ type: "swap", side: foeKey, from, to: activeOf(foe).name, toIndex: to, energyRestored: 0 });
        groundOnEntry(state, foeKey, to);
      }
    }
    const standing = fieldOf(foe).filter((i) => foe.team[i].hp > 0);
    const chosen = action.target !== undefined && standing.includes(action.target) ? action.target : standing[0];
    if (chosen === undefined) continue;
    // (A multi-hit: the same target that many times over, each its own hit.)
    const swings = fx?.kind === "multihit" ? multiHits(fx, actor.statuses.some((s) => s.id === "focus")) : 1;
    const targets = (fx?.kind === "barrage" || fx?.kind === "toxbomb" ? standing : [chosen]).flatMap((t) => Array<number>(swings).fill(t));
    // Backstab on one bouncing out: if it hasn't gone yet, the blow lands as it turns (a chosen swap is struck before the swap, above).
    const foeAct = actions[foeKey];
    const foeBouncing = foeAct.kind === "attack" && !foe.boss && activeOf(foe).skills.find((sk) => sk.name === foeAct.skillName)?.effect?.kind === "bounce";

    // The same move again? Then the run continues (for a Perfectionist).
    const prev = actor.streak;
    const streak: Streak = prev && prev.move === skill.name ? { ...prev, hits: prev.hits + 1 } : { move: skill.name, hits: 1 };
    actor.streak = streak;
    const perfect = perfectionistBonus(actor, streak);

    // Haste only sped up this round's turn order (turnAgility); logged as First Strike! when it went first.
    const hasted = fx?.kind === "dash" && actor === leader ? fx.agilityBonus : undefined;

    for (const targetIdx of targets) {
      const target = foe.team[targetIdx];
      if (actor.hp <= 0) break;        // (felled mid-flurry: by a Spiked Plating, a recoil…)
      if (target.hp <= 0) continue;    // (a flurry's earlier hit felled it)
      // Precise moves can miss, but every hit is precise; other moves have
      // the normal (or armour-gap boosted) chance of a precise hit. A
      // mirage can make any attack miss.
      // The Minotaur's charge, wound up: whoever is in front falls, and nothing turns it aside.
      const lethal = woundUp && fx?.kind === "charge" && !!fx.kill;
      const mirage = target.statuses.find((s) => s.id === "mirage");
      const evaded = !lethal && !!mirage && Math.random() < (mirage.chance ?? 0);
      const deflected = !lethal && !evaded && skill.type === "ranged" && hasSet(target, "arrowward_mantle") && Math.random() < DEFLECT_CHANCE;
      const missed = evaded || deflected || (fx?.kind === "precise" && Math.random() >= fx.hitChance) || (fx?.kind === "reckless" && Math.random() >= fx.hit);
      const armorFx: string[] = []; // armour sets (and soul stones) that kicked in
      if (quickscale) armorFx.push(`${SET_BONUS.dragonscale_tunic.name}: strikes first`);
      if (deflected) armorFx.push(`${SET_BONUS.arrowward_mantle.name}: their armour turns it aside`);
      const precise = !missed && (fx?.kind === "precise" || Math.random() < Math.max(PRECISE_CHANCE, actor.enchant?.keen ?? 0) * (actor.preciseMult ?? 1)); // (a Keen weapon: its own chance; the Magnified Glasses: times preciseMult, lib/dungeon/vend.ts)
      const pounced = fx?.kind === "pounce" && target.hp < target.maxHp / 2;
      let damage = missed ? 0 : calcDamage(skill, actor, target, precise, PRECISE_IGNORE, rollDamage()).damage;
      if (pounced && fx?.kind === "pounce") damage = Math.round(damage * (1 + fx.lowHpBonus));
      let burnt: Extract<GroundEffect, { kind: "cloud" }> | undefined; // Emulate: the cloud it set alight
      let hurled = 0; // Force Push: the caltrops' damage to the target
      if (!missed && damage > 0) {
        let m = 1;
        if (fx?.kind === "execute" && target.hp < target.maxHp * fx.below) m *= 1 + fx.bonus;
        if (fx?.kind === "ambush" && target.hp >= target.maxHp) m *= 1 + fx.bonus;
        if (fx?.kind === "septic" && (target.statuses.some((s) => s.id === "bleed") || groundOf(foe, "blood") || groundOf(foe, "gore"))) m *= fx.mult;
        if (fx?.kind === "ignite" && groundOf(foe, "cloud") && !(fx.fireproof && burnImmune(target)) && (fx.chance === undefined || Math.random() < fx.chance)) { m *= fx.mult; burnt = groundOf(foe, "cloud"); } // (it burns away once the hit is logged, below)
        if (fx?.kind === "chain") m *= 1 + Math.min(fx.cap, fx.step * (streak.hits - 1));
        // Hunter's Mark: a Humanoid hit on a marked target. Brittle: a melee hit shatters it (once).
        const mark = target.statuses.find((s) => s.id === "marked");
        if (mark && (raceOfMove(skill) === "humanoid" || actor.races?.includes("humanoid"))) { m *= 1 + (mark.gain ?? 0); armorFx.push(`Hunter's Mark: +${Math.round((mark.gain ?? 0) * 100)}%`); }
        const brittle = skill.type === "melee" ? target.statuses.find((s) => s.id === "brittle") : undefined;
        if (brittle) { m *= 1 + (brittle.gain ?? 0); target.statuses = target.statuses.filter((s) => s !== brittle); armorFx.push(`Brittle: +${Math.round((brittle.gain ?? 0) * 100)}%`); }
        if (fx?.kind === "backstab" && foeBouncing && !acted.has(target)) { m *= fx.mult; armorFx.push(`Backstab: ×${fx.mult} as it turns to go`); }
        // Force Push: the caltrops under your team are hurled at the target (a share of its max HP, added after armour).
        if (fx?.kind === "forcepush" && groundOf(state.sides[key], "caltrops")) hurled = Math.max(1, Math.round(target.maxHp * fx.burst));
        if (foe.boss && actor.enchant?.bossbane) m *= 1 + actor.enchant.bossbane; // (a Bossbane weapon)
        const gore = groundOf(foe, "gore");
        if (gore && !cannotBleed(target) && raceOfMove(skill) === "toxic") m *= 1 + gore.amp;
        damage = Math.round(damage * m);
      }
      // Reckless: harder hits out, and in.
      if (!missed && damage > 0 && (hasStone(actor, "reckless") || hasStone(target, "reckless"))) {
        const both = (hasStone(actor, "reckless") ? RECKLESS_MULT : 1) * (hasStone(target, "reckless") ? RECKLESS_MULT : 1);
        damage = Math.round(damage * both);
        armorFx.push(`${SOUL_STONES.reckless.name}: +${Math.round((both - 1) * 100)}%`);
      }
      if (woundUp) actor.statuses = actor.statuses.filter((s) => s.id !== "charged");
      if (!missed && perfect > 1) {
        damage = Math.round(damage * perfect);
        armorFx.push(`${SOUL_STONES.perfectionist.name}: +${Math.round((perfect - 1) * 100)}%`);
      }
      // Braced: this hit loses most of its damage, and the brace is spent.
      const brace = !missed && damage > 0 ? target.statuses.find((s) => s.id === "brace") : undefined;
      if (brace) {
        damage = Math.max(1, Math.round(damage * (1 - (brace.loss ?? 0))));
        target.statuses = target.statuses.filter((s) => s !== brace);
        armorFx.push(`Brace: −${Math.round((brace.loss ?? 0) * 100)}%`);
      }
      if (!missed && damage > 0 && hasSet(target, "colossal_shellarmor") && !target.setUsed) {
        target.setUsed = true;
        damage = Math.ceil(damage / 2);
        armorFx.push(`${SET_BONUS.colossal_shellarmor.name} halves it`);
      }
      if (hurled) { damage += hurled; armorFx.push(`Caltrops hurled back: ${hurled}`); } // (past armour and brace; a last stand still counts)
      // Spirit Blade: a share of the target's max HP on top, past armour and brace (less against a boss).
      if (fx?.kind === "spiritblade" && !missed && damage > 0) {
        const pierce = Math.max(1, Math.round(target.maxHp * (foe.boss ? fx.bossShare : fx.share)));
        damage += pierce;
        armorFx.push(`${skill.name}: +${pierce} through the armour`);
      }
      if (actor.gentle && damage >= target.hp) damage = Math.max(0, target.hp - 1);
      if (damage >= target.hp && target.hp > 1 && hasSet(target, "juggernaut_platemail") && !target.setUsed) {
        target.setUsed = true;
        damage = target.hp - 1;
        armorFx.push(`${SET_BONUS.juggernaut_platemail.name}: hangs on with 1 HP`);
      }
      if (lethal) { damage = target.hp; armorFx.length = 0; }
      // Inner Fire: a fire move feeds it instead (none of the hit's damage or effects).
      const fed = !missed && !lethal && skill.damage > 0 && isFireMove(skill) && hasStone(target, "inner_fire") && target.hp > 0;
      if (fed) { damage = 0; armorFx.length = 0; armorFx.push(`${SOUL_STONES.inner_fire.name}: the fire feeds it`); }
      if (!missed && !fed && skill.damage > 0) {
        state.hits++;
        if (damage <= 1) state.minDamageHits++;
      }
      target.hp = Math.max(bossMinHp(state, foeKey, targetIdx), target.hp - damage);

      const statusesBefore = new Set(target.statuses), cutBefore = target.defenceCut;
      // Cripple lasts for the next CRIPPLE_ROUNDS rounds (+1: it ticks at the end of this one).
      const unstoppable = fx?.kind === "cripple" && !missed && hasStone(target, "unstoppable_force");
      const steadfast = fx?.kind === "cripple" && !missed && (unstoppable || hasSet(target, "polished_chainbolster"));
      if (steadfast) armorFx.push(`${unstoppable ? SOUL_STONES.unstoppable_force.name : SET_BONUS.polished_chainbolster.name}: can't be crippled`);
      const crippled = fx?.kind === "cripple" && !missed && !steadfast && target.hp > 0 && Math.random() < fx.chance;
      const crippleLoss = fx?.kind === "cripple" ? fx.agilityLoss : undefined;
      const crippledFor = crippled && fx?.kind === "cripple" ? crippleRounds(fx) : undefined;
      if (crippledFor) {
        // (A cripple has no stages, the user 2026-12-18: it halves whatever speed it has after its boosts and slows, slowedAgil;
        // a new one replaces it. Slows stack their stages on top.)
        target.statuses = [...target.statuses.filter((s) => s.id !== "cripple"), { id: "cripple", rounds: crippledFor + 1, loss: crippleLoss }];
      }
      // Venom ticks at the end of this round and the next few (3–5 ticks in all).
      let venom: StatusEffect | undefined;
      if (fx?.kind === "venom" && !missed && target.hp > 0 && !poisonImmune(target)) {
        const rounds = fx.minRounds + Math.floor(Math.random() * (fx.maxRounds - fx.minRounds + 1));
        venom = { id: "venom", rounds, dmg: Math.max(1, Math.round(target.maxHp * fx.tick)) };
        target.statuses = [...target.statuses.filter((s) => s.id !== "venom"), venom];
      }
      // Seal: the target can't swap out for the next few rounds (+1: it ticks at the end of this one).
      let sealed: number | undefined;
      if (fx?.kind === "seal" && !missed && target.hp > 0 && Math.random() < fx.chance) {
        sealed = fx.maxRounds ? fx.rounds + Math.floor(Math.random() * (fx.maxRounds - fx.rounds + 1)) : fx.rounds + (fx.extraChance && Math.random() < fx.extraChance ? 1 : 0);
        target.statuses = [...target.statuses.filter((s) => s.id !== "seal"), { id: "seal", rounds: sealed + 1 }];
      }
      // Soak: defences down until it leaves the field (a new one replaces the old).
      const soaked = fx?.kind === "soak" && !missed && target.hp > 0 ? fx.cut : undefined;
      if (soaked) {
        // (The ladder rules: another soak takes another stage of what's left, up to STAT_STAGES.)
        const old = target.statuses.find((s) => s.id === "soak"), st = combatRules().ladders && old ? stageDown(target.defenceCut, old.stacks, soaked) : undefined;
        target.defenceCut = st ? st.size : soaked;
        target.statuses = [...target.statuses.filter((s) => s.id !== "soak"), { id: "soak", rounds: SOAK_ROUNDS, loss: target.defenceCut, ...(st ? { stacks: st.stacks } : {}) }];
      }
      // The hit itself is logged now, so it plays before what it sets off
      // (a drain, a status, a burst, recoil…). Later parts are filled in below.
      const hit: Extract<BattleEvent, { type: "attack" }> = { type: "attack", side: key, attacker: actor.name, target: target.name, skill, damage, precise, missed, crippled, targetHpAfter: target.hp, attackerEnergyAfter: actor.energy,
        streak: { ...streak }, defenceIgnored: precise ? PRECISE_IGNORE : 0, attackerIndex: actorIdx, targetIndex: targetIdx, crippleLoss, crippleRounds: crippledFor, hasted,
        evaded: evaded || undefined, venom, pounced: pounced || undefined, ignited: burnt ? true : undefined, sealed, soaked, braced: brace ? true : undefined,
        ...(HIT_WHY.on && !missed && damage > 0 && HIT_WHY.last ? { why: HIT_WHY.last } : {}) };
      const hitAt = state.log.length;
      state.log.push(hit);
      // A fire move sets the Brood Mother's silk alight: it burns away (bossAi.ts SILK).
      const silk = silkSide(state);
      if (silk && burnsSilk(skill)) {
        clearGroundLogged(state, silk, ["silk"]);
        state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: "sets the silk alight: it burns away", hp: actor.hp, statuses: actor.statuses.map((x) => ({ ...x })), kind: "ability" });
      }
      let burntOut = false; // (the burst below already knocked it out)
      // Emulate: the cloud goes up in flames, one more tick of it as fire (so Toxic too). The cloud is cleared
      // only now, after the hit, so a fight on screen shows the cloud still there as the shot lands, then gone as its fire hits.
      if (burnt) {
        const fire = target.hp > 0 && !fed ? Math.min(target.hp - bossMinHp(state, foeKey, targetIdx), Math.max(1, Math.round(target.maxHp * burnt.tick * (burnt.boost ?? 1)))) : 0;
        clearGroundLogged(state, foeKey, ["cloud"]);
        if (fire > 0) {
          target.hp -= fire;
          state.log.push({ type: "effect", side: foeKey, index: targetIdx, name: target.name, text: `is caught as the cloud goes up in flames (${fire} damage)`, hp: target.hp, statuses: target.statuses.map((s) => ({ ...s })), kind: "burst", damage: fire });
        }
        if (fire > 0 && target.hp <= 0) { knockedOut(state, foeKey, targetIdx); burntOut = true; }
      }
      // The 2026-11 codex moves (numbers on the moves: lib/creatures/codexMoves.ts).
      const changed: string[] = [];
      if (!missed) {
        if (fx?.kind === "lifesteal" && damage > 0 && actor.hp > 0) {
          const healed = Math.min(actor.maxHp - actor.hp, Math.round(healOn(actor, damage * fx.share)));
          if (healed > 0) { actor.hp += healed; state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `drains ${healed} HP`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "heal", damage: healed }); }
        }
        // A Leeching (the Labyrinth) or Vampiric (PvP) weapon: a share of the hit back as health.
        const leech = (actor.enchant?.leeching ?? 0) + (actor.enchant?.vampiric ?? 0);
        if (leech > 0 && damage > 0 && actor.hp > 0) {
          const healed = Math.min(actor.maxHp - actor.hp, Math.round(healOn(actor, damage * leech)));
          if (healed > 0) { actor.hp += healed; state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `drinks ${healed} HP from the hit`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "heal", damage: healed }); }
        }
        // (The ladder rules: each Whiplash or Voltage Surge adds its gain, up to STAT_STAGES of them, the user 2026-12-18; Voltage
        // Surge took four till then. Else the strongest counts.)
        if (fx?.kind === "agility") {
          if (combatRules().ladders) { const st = stageUp(actor.agilityUp, actor.upStacks?.agil, fx.gain); actor.agilityUp = st.size; actor.upStacks = { ...actor.upStacks, agil: st.stacks }; }
          else actor.agilityUp = Math.max(actor.agilityUp ?? 0, fx.gain);
        }
        if (fx?.kind === "surge") {
          if (combatRules().ladders) { const st = stageUp(actor.surge, actor.upStacks?.surge, fx.gain); actor.surge = st.size; actor.upStacks = { ...actor.upStacks, surge: st.stacks }; }
          else actor.surge = Math.max(actor.surge ?? 0, fx.gain);
        }
        if (target.hp > 0) {
          // Sweeping Horns: knocked aside (a seal doesn't hold against it), and a random teammate comes in.
          const swept = (fx?.kind === "sweep" || fx?.kind === "judo") && !foe.boss ? foe.team.map((_, i) => i).filter((i) => i !== foe.active && i !== foe.partner && foe.team[i].hp > 0) : [];
          if (swept.length > 0) {
            const to = swept[Math.floor(Math.random() * swept.length)];
            changeActive(state, foeKey, to);
            state.log.push({ type: "swap", side: foeKey, from: target.name, to: activeOf(foe).name, toIndex: to, energyRestored: 0 });
            groundOnEntry(state, foeKey, to);
          } else if (fx?.kind === "weaken" && fx.forceSwap !== undefined && !isWarded(target) && !foe.boss && !isSealed(target) && swapTargets(foe).length > 0 && Math.random() < fx.forceSwap) {
            // Haunting Scream: it flees for a random teammate (who doesn't act this round).
            const bench = swapTargets(foe), to = bench[Math.floor(Math.random() * bench.length)];
            changeActive(state, foeKey, to);
            state.log.push({ type: "swap", side: foeKey, from: target.name, to: activeOf(foe).name, toIndex: to, energyRestored: 0 });
            groundOnEntry(state, foeKey, to);
          } else if (fx?.kind === "weaken" && (fx.chance === undefined || Math.random() < fx.chance)) {
            // (Roar: a roll of rounds. The longer of two weakens stays.)
            const rounds = fx.rounds ? fx.rounds + 1 : fx.minRounds ? roll(fx.minRounds, fx.maxRounds ?? fx.minRounds) + 1 : SOAK_ROUNDS;
            const old = target.statuses.find((s) => s.id === "weaken" && s.style === fx.style);
            const ladder = combatRules().ladders?.debuff;
            if (ladder) {
              const stacks = Math.min(ladder.length - 1, (old?.stacks ?? 0) + 1);
              target.statuses = [...target.statuses.filter((s) => !(s.id === "weaken" && s.style === fx.style)), { id: "weaken", rounds: Math.max(rounds, old?.rounds ?? 0), loss: 1 - ladder[stacks], style: fx.style, stacks }];
            } else if (!old || old.rounds < rounds) {
              target.statuses = [...target.statuses.filter((s) => !(s.id === "weaken" && s.style === fx.style)), { id: "weaken", rounds, loss: fx.loss, style: fx.style }];
            }
            changed.push("WEAKENED");
          }
          if (fx?.kind === "mark") {
            target.statuses = [...target.statuses.filter((s) => s.id !== "marked"), { id: "marked", rounds: (foe.boss ? fx.bossRounds : fx.rounds) + 1, gain: fx.bonus }];
            changed.push("MARKED");
          }
          if (fx?.kind === "brittle") {
            target.statuses = [...target.statuses.filter((s) => s.id !== "brittle"), { id: "brittle", rounds: SOAK_ROUNDS, gain: fx.bonus }];
            changed.push("BRITTLE");
          }
          if (fx?.kind === "soulswap" && (actor.soulStone || target.soulStone)) {
            const mine = actor.soulStone;
            actor.soulStone = target.soulStone;
            target.soulStone = mine;
            const name = (k?: SoulStoneKey) => (k ? SOUL_STONES[k].name : "nothing");
            state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `trades soul stones with ${target.name}: gives ${name(mine)}, takes ${name(actor.soulStone)}`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability" });
          }
          // Life Swap: the two trade HP % (a boss's life is out of reach).
          if (fx?.kind === "lifeswap") {
            if (foe.boss) state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `can't trade life with ${target.name}`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability" });
            else {
              const mine = actor.hp / actor.maxHp, theirs = target.hp / target.maxHp;
              actor.hp = Math.max(1, Math.round(theirs * actor.maxHp));
              target.hp = Math.max(1, Math.round(mine * target.maxHp));
              hit.targetHpAfter = target.hp;
              state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `trades life with ${target.name}: ${Math.round(mine * 100)}% for ${Math.round(theirs * 100)}%`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "heal" });
              state.log.push({ type: "effect", side: foeKey, index: targetIdx, name: target.name, text: `is left on ${Math.round(mine * 100)}% of its life`, hp: target.hp, statuses: target.statuses.map((s) => ({ ...s })), kind: "ability" });
            }
          }
          // Smell Weakness: its lowest defence is marked for the rest of the fight (bench too).
          if (fx?.kind === "sniff") {
            const st = effectiveStats(target), weakest = (["melee", "ranged", "magic"] as CombatClass[]).reduce((a, b) => (st[DEFENCE_STAT[b]] < st[DEFENCE_STAT[a]] ? b : a));
            target.statuses = [...target.statuses.filter((s) => s.id !== "sniffed"), { id: "sniffed", rounds: SOAK_ROUNDS, style: weakest }];
            changed.push(`WEAKEST TO ${weakest.toUpperCase()}`);
          }
          // Copycat: each of their stat increases that beats its own becomes its own.
          if (fx?.kind === "copycat") {
            const took = copyIncreases(actor, target);
            state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: took.length ? `copies ${target.name}'s ${took.join(", ")}` : `finds nothing on ${target.name} to copy`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability" });
          }
          if (fx?.kind === "bleed" && !cannotBleed(target) && Math.random() < fx.chance) {
            target.statuses = [...target.statuses.filter((s) => s.id !== "bleed" && s.id !== "burn"), { id: "bleed", rounds: SOAK_ROUNDS, dmg: Math.max(1, Math.round(target.maxHp * fx.tick)) }];
            changed.push("BLEEDING");
          }
          if (fx?.kind === "poison" && !poisonImmune(target) && Math.random() < fx.chance && poisonWith(target, Math.max(1, Math.round(target.maxHp * fx.tick)), roll(fx.minRounds, fx.maxRounds))) changed.push("POISONED");
          if (fx?.kind === "burn" && !burnImmune(target) && Math.random() < fx.chance && burnWith(target, Math.max(1, Math.round(target.maxHp * fx.tick)), roll(fx.minRounds, fx.maxRounds))) changed.push("BURNING");
          // Cursed Claw: fear, only on one that hasn't acted yet this round (it loses its attack).
          if (fx?.kind === "fright" && !acted.has(target) && Math.random() < fx.chance) {
            target.statuses = [...target.statuses.filter((s) => s.id !== "fear"), { id: "fear", rounds: 1, move: skill.name }];
            changed.push("STRUCK WITH FEAR");
          }
          if (fx?.kind === "curse") { curseWith(state, foeKey, targetIdx, actorIdx, skill); changed.push("CURSED"); }
          // Leg Sweep: slower for a few rounds (+1: it ticks at the end of this one); a new sweep restarts it.
          if (fx?.kind === "slow" && target.hp > 0 && Math.random() < fx.chance) {
            // (The ladder rules: a slow on a slowed one takes another stage, up to STAT_STAGES.)
            const old = target.statuses.find((s) => s.id === "slow"), st = combatRules().ladders && old ? stageDown(old.loss, old.stacks, fx.loss) : undefined;
            target.statuses = [...target.statuses.filter((s) => s.id !== "slow"), st ? { id: "slow", rounds: Math.max(fx.rounds + 1, old!.rounds), loss: st.size, stacks: st.stacks } : { id: "slow", rounds: fx.rounds + 1, loss: fx.loss }];
            changed.push("SLOWED");
          }
          if (fx?.kind === "slap" && Math.random() < fx.chance) {
            target.boost = undefined; target.defenceCut = undefined; target.agilityUp = undefined; target.surge = undefined; target.upStacks = undefined;
            target.statuses = target.statuses.filter((s) => !["soak", "boost", "weaken", "haste", "slow", "cull"].includes(s.id));
            changed.push("SLAPPED CLEAN");
          }
        }
        // Toxbomb: a creature it hit that faints within its rounds (this hit too) leaves a cloud under its team (knockedOut).
        if (fx?.kind === "toxbomb") target.statuses = [...target.statuses.filter((s) => s.id !== "toxbomb"), { id: "toxbomb", rounds: fx.within + 1, move: skill.name }];
        if (fx?.kind === "countdown") countDown(state, key, targetIdx, skill.name, fx.from);
        if (fx?.kind === "caltrops") layGround(state, foeKey, { kind: "caltrops", move: skill.name, entry: fx.entry });
        if (fx?.kind === "gore") layGround(state, foeKey, { kind: "gore", move: skill.name, rounds: fx.rounds + 1, amp: fx.amp });
        if (fx?.kind === "cloud") layGround(state, foeKey, { kind: "cloud", move: skill.name, rounds: roll(fx.minRounds, fx.maxRounds) + 1, tick: fx.tick, tailMin: fx.tailMin, tailMax: fx.tailMax });
        if (fx?.kind === "cloud") cloudPoison(state, foeKey, foe.active);
      }
      // Warded (or fed by the fire, Inner Fire): none of this hit's status effects stick.
      if (isWarded(target) || fed) {
        target.statuses = target.statuses.filter((s) => statusesBefore.has(s) || !WARD_BLOCKS.includes(s.id));
        target.defenceCut = cutBefore;
        changed.length = 0;
      }
      // Reflecting: this hit's new statuses (and a soak) go back onto the attacker instead, scaled to its own HP.
      if (!fed && target.statuses.some((s) => s.id === "reflect")) {
        const bounced = target.statuses.filter((s) => !statusesBefore.has(s) && WARD_BLOCKS.includes(s.id));
        const soakBack = target.defenceCut !== cutBefore ? target.defenceCut : undefined;
        if (bounced.length || soakBack !== undefined) {
          target.statuses = target.statuses.filter((s) => !bounced.includes(s));
          target.defenceCut = cutBefore;
          hit.crippled = false; hit.crippleRounds = undefined; hit.venom = undefined; hit.sealed = undefined; hit.soaked = undefined;
          changed.length = 0;
          const took: string[] = [];
          if (!isWarded(actor)) {
            for (const st of bounced) {
              if ((st.id === "poison" || st.id === "venom") && poisonImmune(actor)) continue;
              if (st.id === "burn" && burnImmune(actor)) continue;
              if (st.id === "bleed" && cannotBleed(actor)) continue;
              if (st.id === "cripple" && hasStone(actor, "unstoppable_force")) continue;
              const dmg = st.dmg !== undefined ? Math.max(1, Math.round((st.dmg * actor.maxHp) / target.maxHp)) : undefined;
              actor.statuses = [...actor.statuses.filter((s) => s.id !== st.id), { ...st, ...(dmg !== undefined ? { dmg } : {}) }];
              took.push(st.id === "marked" ? "mark" : st.id);
            }
            if (soakBack !== undefined) {
              actor.defenceCut = soakBack;
              actor.statuses = [...actor.statuses.filter((s) => s.id !== "soak"), { id: "soak", rounds: SOAK_ROUNDS, loss: soakBack }];
              took.push("soak");
            }
          }
          state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: took.length ? `is struck by its own ${took.join(", ")}: ${target.name} reflects it` : `has it turned back: ${target.name} reflects it`,
            hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability", reflected: true });
        }
      }
      if (changed.length) state.log.push({ type: "effect", side: foeKey, index: targetIdx, name: target.name, text: changed.join(" · ").toLowerCase(), hp: target.hp, statuses: target.statuses.map((s) => ({ ...s })), kind: "ability" });
      if (fed) {
        const healed = Math.min(target.maxHp - target.hp, Math.max(1, Math.round(target.maxHp * INNER_FIRE_HEAL)));
        if (healed > 0) {
          target.hp += healed;
          hit.targetHpAfter = target.hp;
          state.log.push({ type: "effect", side: foeKey, index: targetIdx, name: target.name, text: `is fed by the fire (+${healed} HP)`, hp: target.hp, statuses: target.statuses.map((x) => ({ ...x })), kind: "heal", damage: healed });
        }
      }
      // Force Push: whatever it can shove lying under your team goes (caltrops and the cloud; blood and gore stay), hit or miss.
      if (fx?.kind === "forcepush") clearGroundLogged(state, key, ["caltrops", "cloud"]);
      // Flame Body: a melee attacker takes a share of its hit (before armour).
      const flame = target.statuses.find((s) => s.id === "flame")?.loss ?? 0;
      if (flame > 0 && !missed && skill.type === "melee" && skill.damage > 0 && actor.hp > 0) {
        const raw = (skill.damage + effectiveStats(actor).atk) * (skill.mult ?? 1);
        const back = Math.min(actor.hp - bossMinHp(state, key, actorIdx), Math.max(1, Math.round(raw * flame)));
        if (back > 0) {
          actor.hp -= back;
          state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `is burned by ${target.name}'s flames (${back} damage)`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability", damage: back, reflected: true });
          if (actor.hp <= 0) knockedOut(state, key, actorIdx);
        }
      }
      // Spiked Plating: a melee hit sends a share of its damage back.
      if (!missed && damage > 0 && skill.type === "melee" && hasStone(target, "spiked_plating") && actor.hp > 0) {
        const back = Math.min(actor.hp - bossMinHp(state, key, actorIdx), Math.max(1, Math.round(damage * SPIKED_REFLECT)));
        if (back > 0) {
          actor.hp -= back;
          state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `is cut by ${target.name}'s ${SOUL_STONES.spiked_plating.name} (${back} damage)`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability", reflected: true, damage: back });
          if (actor.hp <= 0) knockedOut(state, key, actorIdx);
        }
      }
      // Headbutt: the user takes a share of the damage.
      if (fx?.kind === "recoil" && !missed && damage > 0 && actor.hp > 0) {
        const back = Math.min(actor.hp, Math.max(1, Math.round(damage * fx.share)));
        actor.hp -= back;
        state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `takes ${back} recoil damage`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability", damage: back });
        if (actor.hp <= 0) knockedOut(state, key, actorIdx);
      }
      // Reckless Swing: a miss costs it a share of what the swing would have done (as the hit would have been worked out).
      if (fx?.kind === "reckless" && missed && actor.hp > 0) {
        const would = calcDamage(skill, actor, target, false, PRECISE_IGNORE, rollDamage()).damage;
        const back = Math.min(actor.hp, Math.max(1, Math.round(would * fx.selfShare)));
        actor.hp -= back;
        state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `swings wide and hurts itself (${back} damage)`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability", damage: back });
        if (actor.hp <= 0) knockedOut(state, key, actorIdx);
      }
      // Toxic Skin: a melee hit may poison the attacker (a fresh 3–5 turns, replacing any poison it had).
      let poisoned: StatusEffect | undefined;
      if (!missed && skill.type === "melee" && hasStone(target, "toxic_skin") && actor.hp > 0 && !poisonImmune(actor) && Math.random() < TOXIC_SKIN.chance) {
        const rounds = TOXIC_SKIN.minRounds + Math.floor(Math.random() * (TOXIC_SKIN.maxRounds - TOXIC_SKIN.minRounds + 1));
        poisoned = { id: "poison", rounds, dmg: Math.max(1, Math.round(actor.maxHp * TOXIC_SKIN.tick)) };
        if (!poisonWith(actor, poisoned.dmg!, rounds)) poisoned = undefined;
        if (poisoned) armorFx.push(`${SOUL_STONES.toxic_skin.name}: poisoned for ${rounds} turns`);
      }
      if (poisoned) {
        hit.poisoned = poisoned;
        // The attacker's later snapshots in this hit (burned, recoil) carry the poison too, so it doesn't flicker off.
        for (const e of state.log.slice(hitAt + 1)) if (e.type === "effect" && e.side === key && e.index === actorIdx) e.statuses = actor.statuses.map((x) => ({ ...x }));
      }
      if (armorFx.length) hit.armorFx = armorFx.join(" · ");
      if (target.hp <= 0 && !burntOut) knockedOut(state, foeKey, targetIdx);
      // The Brood Mother feeds on her spiderlings' bites (bossAi.ts BROOD).
      if (!missed && damage > 0 && state.sides[key].boss) state.log.push(...bossFeeds(state, key, actorIdx));
      // Feast: a knockout feeds it, a share of the fallen foe's max HP.
      if (fx?.kind === "feast" && !missed && target.hp <= 0 && actor.hp > 0) {
        const healed = Math.min(actor.maxHp - actor.hp, Math.round(healOn(actor, target.maxHp * fx.share)));
        if (healed > 0) {
          actor.hp += healed;
          state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `feasts on ${target.name} (+${healed} HP)`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "heal", damage: healed });
        }
      }
      // Cull: a knockout adds to its melee attack and agility, kill on kill, till it swaps out.
      if (fx?.kind === "cull" && !missed && target.hp <= 0 && actor.hp > 0) {
        // (The ladder rules: up to STAT_STAGES knockouts' worth; else kill on kill.)
        const old = actor.statuses.find((s) => s.id === "cull"), st = combatRules().ladders ? stageUp(old?.gain, old?.stacks, fx.gain) : undefined;
        const gain = st ? st.size : cullOf(actor) + fx.gain;
        actor.statuses = [...actor.statuses.filter((s) => s.id !== "cull"), { id: "cull", rounds: SOAK_ROUNDS, gain, ...(st ? { stacks: st.stacks } : {}) }];
        state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `is spurred on by the kill: +${Math.round(gain * 100)}% melee attack and agility`, hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability" });
      }
      // Bloodthirst: a knockout of the one in front leaves the swing waiting for whoever replaces it (sendInReplacement).
      if (fx?.kind === "bloodthirst" && !missed && target.hp <= 0 && actor.hp > 0 && !foe.boss && targetIdx === foe.active) foe.thirst = { by: actorIdx, move: skill.name };

      // Nullify: some of a magic hit bounces back at the attacker.
      if (!missed && damage > 0 && skill.type === "magic" && hasSet(target, "arcane_nullifier") && actor.hp > 0) {
        const back = Math.min(actor.hp - bossMinHp(state, key, actorIdx), Math.max(1, Math.round(damage * NULLIFY_REFLECT)));
        if (back > 0) {
          actor.hp -= back;
          state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: `takes ${back} damage reflected by ${SET_BONUS.arcane_nullifier.name}`,
            hp: actor.hp, statuses: actor.statuses.map((s) => ({ ...s })), kind: "set", damage: back, reflected: true });
          if (actor.hp <= 0) { knockedOut(state, key, actorIdx); break; }
        }
      }
    }
    // Implode: the user falls, and a cloud lies under the foes.
    if (fx?.kind === "implode" && actor.hp > 0) {
      actor.hp = 0;
      state.log.push({ type: "effect", side: key, index: actorIdx, name: actor.name, text: "bursts", hp: 0, statuses: actor.statuses.map((s) => ({ ...s })), kind: "ability" });
      knockedOut(state, key, actorIdx);
      layGround(state, foeKey, { kind: "cloud", move: skill.name, rounds: roll(fx.minRounds, fx.maxRounds) + 1, tick: fx.tick, tailMin: fx.tailMin, tailMax: fx.tailMax });
      cloudPoison(state, foeKey, foe.active);
    }
    // Smoke Bomb, Bounce: then it swaps out (as a swap: its energy back, and the one coming in
    // takes their hit). Bounce's teammate is the player's pick.
    if ((fx?.kind === "smoke" || fx?.kind === "bounce") && actor.hp > 0) {
      const picked = fx.kind === "bounce" ? action.swapTo : undefined;
      const to = picked !== undefined && swapTargets(state.sides[key]).includes(picked) ? picked : smokeSwapTo(state, key);
      if (to !== undefined) {
        const s = state.sides[key];
        const restored = Math.max(0, Math.round((MAX_ENERGY - actor.energy) * SWAP_ENERGY_RESTORE));
        actor.energy = gainEnergy(actor.energy, restored);
        changeActive(state, key, to);
        s.swaps++;
        s.lastSwapRound = state.round;
        state.log.push({ type: "swap", side: key, from: actor.name, to: activeOf(s).name, toIndex: to, energyRestored: restored });
        groundOnEntry(state, key, to);
        haunt(state, key);
      }
    }
  }

  // 2a. A Healing Blessing from last round heals whoever is on the field
  //     now, once this round's attacks are done (so it mends the hit just taken).
  for (const k of ["A", "B"] as SideKey[]) {
    const s = state.sides[k];
    const b = s.blessing;
    if (!b || b.round > state.round) continue;
    s.blessing = undefined;
    const me = activeOf(s);
    if (b.round < state.round || me.hp <= 0) continue;
    const healed = Math.min(me.maxHp - me.hp, Math.round(healOn(me, me.maxHp * b.heal)));
    me.hp += healed;
    state.log.push({ type: "effect", side: k, index: s.active, name: me.name, text: `is healed by ${b.by}'s Healing Blessing (+${healed} HP)`,
      hp: me.hp, statuses: me.statuses.map((x) => ({ ...x })), kind: "heal", damage: healed });
  }

  // 3. End of round: the ground bites whoever stands on it, venom bites
  //    (field and bench), then status effects and cooldowns tick down.
  //    The witch's illness works the same way (lib/dungeon/run.ts: curse), each
  //    one a creature has biting on its own (they stack: decision 39).
  for (const k of ["A", "B"] as SideKey[]) boomerangsLand(state, k);
  for (const k of ["A", "B"] as SideKey[]) {
    const pool = groundOf(state.sides[k], "blood");
    if (!pool) continue;
    for (const i of fieldOf(state.sides[k])) bloodHit(state, k, i, pool, pool.tick);
  }
  for (const k of ["A", "B"] as SideKey[]) if (!groundOf(state.sides[k], "cloud")?.onEntry) for (const i of fieldOf(state.sides[k])) cloudPoison(state, k, i);
  for (const k of ["A", "B"] as SideKey[]) {
    const gore = groundOf(state.sides[k], "gore");
    state.sides[k].team.forEach((f, i) => {
      const biting = (["venom", "poison", "illness", "bleed", "burn", "curse"] as const).flatMap((id) => {
        const all = f.statuses.filter((s) => s.id === id);
        return (id === "illness" ? all : all.slice(0, 1)).map((st) => ({ id, st }));
      });
      for (const { id, st } of biting) {
        if (f.hp <= 0 || f.hidden) continue;
        const toxic = gore && (id === "venom" || id === "poison") && !cannotBleed(f) ? 1 + gore.amp : 1;
        const damage = Math.min(f.hp - bossMinHp(state, k, i), Math.round((st.dmg ?? 0) * toxic));
        if (damage <= 0) continue;
        f.hp -= damage;
        state.log.push({ type: "effect", side: k, index: i, name: f.name, text: id === "illness" ? `suffers an illness (${damage} damage)` : `takes ${damage} ${id} damage`,
          hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: id, damage });
        if (f.hp <= 0) knockedOut(state, k, i);
      }
    });
  }
  for (const k of ["A", "B"] as SideKey[]) for (const i of fieldOf(state.sides[k])) cleanse(state, k, i);
  // A Frost Armour on its last round shatters on the foe in front.
  for (const k of ["A", "B"] as SideKey[]) for (const i of fieldOf(state.sides[k])) frostBurst(state, k, i);
  for (const k of ["A", "B"] as SideKey[]) {
    for (const f of state.sides[k].team) {
      f.statuses = f.statuses.map((st) => ({ ...st, rounds: st.rounds - 1 })).filter((st) => st.rounds > 0);
      if (f.stumbles && !isCrippled(f)) f.stumbles = undefined; // (the cripple's worn off or been cleansed: a new one starts at 50% again)
      if (f.cooldowns) f.cooldowns = Object.fromEntries(Object.entries(f.cooldowns).map(([m, r]) => [m, r - 1]).filter(([, r]) => (r as number) > 0));
    }
    // Clouds and gore last a few rounds.
    const s = state.sides[k];
    if (s.ground?.some((g) => "rounds" in g)) {
      const before = s.ground.length;
      s.ground = s.ground.map((g) => ("rounds" in g ? { ...g, rounds: g.rounds - 1 } : g)).filter((g) => !("rounds" in g) || g.rounds > 0);
      if (s.ground.length !== before) state.log.push({ type: "ground", side: k, ground: s.ground.map((x) => ({ ...x })) });
    }
  }

  // 4. Bosses change phase; a fallen partner leaves the field (or, if the
  //    main creature fell, the partner takes its place).
  for (const k of ["A", "B"] as SideKey[]) {
    const s = state.sides[k];
    if (s.boss) {
      const events = bossEndOfRound(state, k);
      state.log.push(...events);
      // A part that runs in on foot steps on the caltrops (the Cyclops's hands; not its Eye, which floats: the user, 2026-11-24).
      for (const e of events) if (e.type === "lineup") for (const i of e.reveal ?? []) if (bossOnFoot(state, k, i)) caltropsOnEntry(state, k, i);
    }
    if (s.partner == null) continue;
    if (s.team[s.partner].hp <= 0) s.partner = null;
    else if (activeOf(s).hp <= 0) { s.active = s.partner; s.partner = null; }
    else continue;
    state.log.push({ type: "lineup", side: k, active: s.active, partner: s.partner ?? null });
  }

  // 5. Win check, then who must send in a replacement.
  checkWinner(state);
  if (!state.winner) {
    state.needsReplacement = (["A", "B"] as SideKey[]).filter((k) => !state.sides[k].boss && activeOf(state.sides[k]).hp <= 0);
  }
  return state;
}

// Which of a side's team (by index) dealt any damage with an attack (Bounty pays only them).
export function dealtDamage(log: BattleEvent[], side: SideKey, size: number): boolean[] {
  const dealt = Array<boolean>(size).fill(false);
  for (const e of log) if (e.type === "attack" && e.side === side && e.damage > 0 && e.attackerIndex !== undefined) dealt[e.attackerIndex] = true;
  return dealt;
}

// Victorious armour: a foe falling (whatever felled it) heals each creature of
// the other side on the field a share of its max HP (pieces add up).
function victorious(state: BattleState, key: SideKey, index: number) {
  const f = state.sides[key].team[index];
  const share = f.enchant?.victorious ?? 0;
  if (share <= 0 || f.hp <= 0) return;
  const healed = Math.min(f.maxHp - f.hp, Math.max(1, Math.round(healOn(f, f.maxHp * share))));
  if (healed <= 0) return;
  f.hp += healed;
  state.log.push({ type: "effect", side: key, index, name: f.name, text: `is heartened as a foe falls (+${healed} HP)`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "heal", damage: healed });
}

// Cleansing armour: at the end of each round, a chance (pieces add up) to shake
// off its latest harmful effect (WARD_BLOCKS: what a ward keeps off) that has a
// round left to run. No roll when there's nothing to shake off.
const CLEANSED: Record<string, string> = { soak: "soaking", weaken: "weakness", seal: "seal", cripple: "cripple", venom: "venom", poison: "poison", bleed: "bleeding", fear: "fear", burn: "burn", curse: "curse", slow: "slowness", marked: "mark", brittle: "brittleness" };

// Frost Armour (creature `index` of side `key`): on its last round, the armour shatters on the foe in front for a
// power-dmg ranged Geo hit, worked out with the wearer's own ranged attack. (Nothing once it has swapped out: the
// frost goes with it, changeActive.)
function frostBurst(state: BattleState, key: SideKey, index: number) {
  const f = state.sides[key].team[index];
  const frost = f?.statuses.find((s) => s.id === "frost" && s.rounds <= 1);
  if (!frost || f.hp <= 0 || f.hidden) return;
  const foeKey = other(key), foe = state.sides[foeKey], t = activeOf(foe);
  if (!t || t.hp <= 0 || t.hidden) return;
  const move: Skill = { name: frost.move ?? "Frost Armour", damage: frost.dmg ?? 10, energyCost: 0, type: "ranged", dmgType: "force", race: "geo", asRace: "geo" };
  const damage = Math.min(t.hp - bossMinHp(state, foeKey, foe.active), Math.max(1, calcDamage(move, f, t, false, PRECISE_IGNORE, rollDamage()).damage));
  if (damage <= 0) return;
  t.hp -= damage;
  state.log.push({ type: "effect", side: foeKey, index: foe.active, name: t.name, text: `is cut by the shards as ${f.name}'s ${move.name} shatters (${damage} damage)`, hp: t.hp, statuses: t.statuses.map((s) => ({ ...s })), kind: "burst", damage });
  if (t.hp <= 0) knockedOut(state, foeKey, foe.active);
}

// Backstab (side `key`'s creature, using `skillName`) as the foe's creature turns to swap out: it strikes it before
// it goes, mult× (its own stumble or fear still stop it: then it's left to attack in its turn). Returns whether it struck.
function backstabBeforeSwap(state: BattleState, key: SideKey, skillName: string): boolean {
  const s = state.sides[key], actor = activeOf(s), skill = actor?.skills.find((sk) => sk.name === skillName), fx = skill?.effect;
  if (!actor || !skill || fx?.kind !== "backstab" || actor.hp <= 0) return false;
  if (actor.statuses.some((st) => st.id === "fear") || (isCrippled(actor) && Math.random() < stumbleChance(actor))) return false;
  const foeKey = other(key), foe = state.sides[foeKey], targetIdx = foe.active, target = foe.team[targetIdx];
  if (!target || target.hp <= 0) return false;
  actor.energy = gainEnergy(actor.energy - skill.energyCost, ENERGY_REGEN);
  if (skill.cooldown) actor.cooldowns = { ...actor.cooldowns, [skill.name]: skill.cooldown + 1 };
  const prev = actor.streak;
  const streak: Streak = prev && prev.move === skill.name ? { ...prev, hits: prev.hits + 1 } : { move: skill.name, hits: 1 };
  actor.streak = streak;
  const mirage = target.statuses.find((st) => st.id === "mirage");
  const missed = !!mirage && Math.random() < (mirage.chance ?? 0);
  const precise = !missed && Math.random() < Math.max(PRECISE_CHANCE, actor.enchant?.keen ?? 0) * (actor.preciseMult ?? 1);
  let damage = missed ? 0 : Math.round(calcDamage(skill, actor, target, precise, PRECISE_IGNORE, rollDamage()).damage * fx.mult * perfectionistBonus(actor, streak));
  if (actor.gentle && damage >= target.hp) damage = Math.max(0, target.hp - 1);
  if (!missed && skill.damage > 0) { state.hits++; if (damage <= 1) state.minDamageHits++; }
  target.hp = Math.max(bossMinHp(state, foeKey, targetIdx), target.hp - damage);
  state.log.push({ type: "attack", side: key, attacker: actor.name, target: target.name, skill, damage, precise, missed, crippled: false, targetHpAfter: target.hp, attackerEnergyAfter: actor.energy,
    streak: { ...streak }, defenceIgnored: precise ? PRECISE_IGNORE : 0, attackerIndex: s.active, targetIndex: targetIdx, evaded: missed || undefined, armorFx: missed ? undefined : `Backstab: ×${fx.mult} as it turns to flee`,
    ...(HIT_WHY.on && !missed && damage > 0 && HIT_WHY.last ? { why: HIT_WHY.last } : {}) });
  if (target.hp <= 0) knockedOut(state, foeKey, targetIdx);
  return true;
}
// Substitute: the move side `key` is swapping with this round, if that's what it chose.
function substituteOf(state: BattleState, key: SideKey, a: BattleAction): Skill | undefined {
  if (a.kind !== "attack" || state.sides[key].boss) return undefined;
  const sk = activeOf(state.sides[key])?.skills.find((s) => s.name === a.skillName);
  return sk?.effect?.kind === "substitute" ? sk : undefined;
}
// A creature's stat changes, up or down (what the ladder rules wipe on a swap), for Substitute to pass on.
type StatChanges = { boost: Partial<Record<CombatClass, number>>; agilityUp?: number; surge?: number; defenceCut?: number; statuses: StatusEffect[] };
const STAT_CHANGE_IDS = ["boost", "weaken", "soak", "haste", "slow", "cripple", "frost", "cull"];
const DOWNS = ["weaken", "soak", "slow", "cripple"];
const changesOf = (f: Combatant): StatChanges => ({ boost: { ...f.boost }, agilityUp: f.agilityUp, surge: f.surge, defenceCut: f.defenceCut,
  statuses: f.statuses.filter((s) => STAT_CHANGE_IDS.includes(s.id)).map((s) => ({ ...s })) });
// Creature `index` of side `key` comes in with share of each change (150% melee → 125%; a 60% weaken → 80%). A half step
// sits between the ladder's steps: the next buff or debuff climbs from the bottom (stacks 0). A ward keeps the downs off;
// a cripple comes over as a slow (no stumbling).
function carryChanges(state: BattleState, key: SideKey, index: number, c: StatChanges, share: number, from: string) {
  const f = state.sides[key].team[index];
  if (!f || f.hp <= 0) return;
  const warded = isWarded(f);
  const part = (x: number) => x * share;
  let any = false;
  for (const [style, g] of Object.entries(c.boost) as [CombatClass, number][]) if (g) { f.boost = { ...f.boost, [style]: Math.max(f.boost?.[style] ?? 0, part(g)) }; any = true; }
  if (c.agilityUp) { f.agilityUp = Math.max(f.agilityUp ?? 0, part(c.agilityUp)); any = true; }
  if (c.surge) { f.surge = Math.max(f.surge ?? 0, part(c.surge)); any = true; }
  if (c.defenceCut && !warded) { f.defenceCut = part(c.defenceCut); any = true; }
  for (const st of c.statuses) {
    if (warded && DOWNS.includes(st.id)) continue;
    const next: StatusEffect = st.id === "cripple" ? { id: "slow", rounds: st.rounds, loss: part(st.loss ?? CRIPPLE_AGILITY_LOSS) }
      : { ...st, ...(st.gain !== undefined ? { gain: part(st.gain) } : {}), ...(st.loss !== undefined ? { loss: part(st.loss) } : {}), ...(st.dmg !== undefined ? { dmg: Math.max(1, Math.round(part(st.dmg))) } : {}), ...(st.stacks !== undefined ? { stacks: 0 } : {}) };
    f.statuses = [...f.statuses.filter((s) => !(s.id === next.id && s.style === next.style)), next];
    any = true;
  }
  if (any) state.log.push({ type: "effect", side: key, index, name: f.name, text: `takes on ${Math.round(share * 100)}% of ${from}'s stat changes`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "ability" });
}
// Copycat: `me` takes each of `them`'s stat increases that beats its own (attack boosts at their step, Whiplash's agility,
// Voltage Surge, a haste, Cull's). Not the one-round guards (Frost Armour, Brace). Returns what it took, for the log.
function copyIncreases(me: Combatant, them: Combatant): string[] {
  const took: string[] = [];
  for (const st of them.statuses.filter((s) => s.id === "boost" && s.style)) {
    const g = them.boost?.[st.style!] ?? st.gain ?? 0;
    if (g <= (me.boost?.[st.style!] ?? 0)) continue;
    me.boost = { ...me.boost, [st.style!]: g };
    me.statuses = [...me.statuses.filter((s) => !(s.id === "boost" && s.style === st.style)), { ...st, gain: g, rounds: SOAK_ROUNDS }];
    took.push(`+${Math.round(g * 100)}% ${st.style} attack`);
  }
  if ((them.agilityUp ?? 0) > (me.agilityUp ?? 0)) { me.agilityUp = them.agilityUp; took.push(`+${Math.round(them.agilityUp! * 100)}% agility`); }
  if ((them.surge ?? 0) > (me.surge ?? 0)) { me.surge = them.surge; took.push(`+${Math.round(them.surge! * 100)}% magic damage`); }
  const haste = them.statuses.find((s) => s.id === "haste");
  if (haste && (haste.gain ?? 0) > (me.statuses.find((s) => s.id === "haste")?.gain ?? 0)) { me.statuses = [...me.statuses.filter((s) => s.id !== "haste"), { ...haste }]; took.push("haste"); }
  if (cullOf(them) > cullOf(me)) {
    me.statuses = [...me.statuses.filter((s) => s.id !== "cull"), { id: "cull", rounds: SOAK_ROUNDS, gain: cullOf(them) }];
    took.push(`+${Math.round(cullOf(them) * 100)}% melee attack and agility`);
  }
  return took;
}
// Bloodthirst: side `key`'s replacement `index` has just come in after one of the foe's Bloodthirsts felled the last:
// the same swing lands on it, worked out afresh against it (a plain hit: it doesn't chain on).
function bloodthirstOnEntry(state: BattleState, key: SideKey, index: number) {
  const s = state.sides[key], thirst = s.thirst;
  s.thirst = undefined;
  if (!thirst) return;
  const actor = state.sides[other(key)].team[thirst.by], f = s.team[index];
  const skill = actor?.skills.find((sk) => sk.name === thirst.move);
  if (!actor || !skill || actor.hp <= 0 || !f || f.hp <= 0 || f.hidden) return;
  let damage = Math.min(f.hp, Math.max(1, calcDamage(skill, actor, f, false, PRECISE_IGNORE, rollDamage()).damage));
  if (actor.gentle && damage >= f.hp) damage = Math.max(0, f.hp - 1);
  if (damage <= 0) return;
  f.hp -= damage;
  state.log.push({ type: "effect", side: key, index, name: f.name, text: `is struck as it comes in: ${actor.name}'s ${skill.name} (${damage} damage)`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "burst", damage });
  if (f.hp <= 0) knockedOut(state, key, index);
}
function cleanse(state: BattleState, key: SideKey, index: number) {
  const f = state.sides[key].team[index];
  const share = f.enchant?.cleansing ?? 0;
  if (share <= 0 || f.hp <= 0 || f.hidden) return;
  const last = f.statuses.filter((s) => WARD_BLOCKS.includes(s.id) && s.rounds > 1).pop();
  if (!last || Math.random() >= share) return;
  f.statuses = f.statuses.filter((s) => s !== last);
  if (last.id === "soak") f.defenceCut = undefined;
  state.log.push({ type: "effect", side: key, index, name: f.name, text: `shakes off its ${CLEANSED[last.id] ?? last.id}`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "ability" });
}

// Who goes first in a round, before agility: 2 a Trickster's utility move (any
// move with no damage), 1 a first-strike move (and a Quickscale set's first
// attack), -1 Implode and Judo Throw (last), 0 the rest.
export const isUtilityMove = (s: Skill) => s.damage <= 0;
export function turnPriority(f: Combatant, a: BattleAction): number {
  const sk = a.kind === "attack" ? f.skills.find((s) => s.name === a.skillName) : undefined;
  if (sk && isUtilityMove(sk) && hasStone(f, "trickster")) return 2;
  const k = sk?.effect?.kind;
  if (k === "implode" || k === "judo") return -1; // Implode and Judo Throw go last
  return k === "pounce" || k === "quick" || k === "brace" || k === "smoke" || k === "ambush" || k === "reflect" || k === "copycat" || quickscaleTurn(f, a) ? 1 : 0;
}
// A Quickscale set's first attack of the fight.
const quickscaleTurn = (f: Combatant, a: BattleAction) => a.kind === "attack" && hasSet(f, "dragonscale_tunic") && !f.setUsed;

// A creature has just hit 0 HP: it faints, unless Corpsify brings it back.
function knockedOut(state: BattleState, key: SideKey, index: number) {
  const f = state.sides[key].team[index];
  const corpse = f.statuses.find((s) => s.id === "corpsify");
  if (!corpse) {
    state.log.push({ type: "faint", side: key, name: f.name });
    for (const i of fieldOf(state.sides[other(key)])) victorious(state, other(key), i);
    if (state.sides[key].boss) state.log.push(...bossFallen(state, key, index)); // (the Brood Mother's brood scatters with her)
    const burst = state.sides[key].boss ? broodBurst(state, key, index) : 0;
    if (burst) spiderBurst(state, other(key), burst);
    // Toxbombed lately: a poison cloud spreads under its team (Implode's cloud).
    if (f.statuses.some((s) => s.id === "toxbomb")) {
      f.statuses = f.statuses.filter((s) => s.id !== "toxbomb");
      layGround(state, key, { kind: "cloud", move: "Toxbomb", rounds: roll(TOXBOMB.minRounds, TOXBOMB.maxRounds) + 1, tick: TOXBOMB.tick, tailMin: TOXBOMB.tailMin, tailMax: TOXBOMB.tailMax });
    }
    return;
  }
  f.hp = Math.max(1, Math.round(f.maxHp * (corpse.hp ?? 0.5)));
  f.statuses = f.statuses.filter((s) => s !== corpse);
  state.log.push({ type: "effect", side: key, index, name: f.name, text: `rises again with ${f.hp} HP!`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "revive" });
}

// Countdown: side `key` counts the foes' side down by one (starting at `from`); at 0, the foe in front (`index`)
// falls (the hit's own knockout, in resolveRound, sees to it) and the count is gone. A boss doesn't count down.
function countDown(state: BattleState, key: SideKey, index: number, move: string, from: number) {
  const foeKey = other(key), foe = state.sides[foeKey], f = foe.team[index];
  if (foe.boss) {
    state.log.push({ type: "effect", side: foeKey, index, name: f.name, text: `pays ${move} no heed`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "ability" });
    return;
  }
  const old = groundOf(foe, "countdown"), left = (old ? old.left : from) - 1;
  foe.ground = (foe.ground ?? []).filter((g) => g.kind !== "countdown");
  if (left > 0) foe.ground.push({ kind: "countdown", move, left });
  state.log.push({ type: "ground", side: foeKey, ground: foe.ground.map((g) => ({ ...g })) });
  if (left > 0) {
    state.log.push({ type: "effect", side: foeKey, index, name: f.name, text: `hears the count: ${left}…`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "ability" });
    return;
  }
  f.hp = 0;
  state.log.push({ type: "effect", side: foeKey, index, name: f.name, text: "hears the count reach 0, and falls", hp: 0, statuses: f.statuses.map((s) => ({ ...s })), kind: "curse" });
}

// Bone Boomerangs due back at side `key` land on whoever is in front, as hard as they were thrown (their race
// against its races); with nobody standing in front, they fall to the floor.
function boomerangsLand(state: BattleState, key: SideKey) {
  const s = state.sides[key];
  const due = (s.boomerangs ?? []).filter((b) => b.lands <= state.round);
  if (!due.length) return;
  s.boomerangs = s.boomerangs!.filter((b) => b.lands > state.round);
  if (!s.boomerangs.length) s.boomerangs = undefined;
  for (const b of due) {
    const f = s.team[s.active];
    const skill = b.thrower.skills.find((sk) => sk.name === b.move);
    if (!f || f.hp <= 0 || f.hidden || !skill) continue;
    const damage = Math.min(f.hp - bossMinHp(state, key, s.active), calcDamage(skill, b.thrower, f, false, PRECISE_IGNORE, rollDamage()).damage);
    if (damage <= 0) continue;
    f.hp -= damage;
    state.log.push({ type: "effect", side: key, index: s.active, name: f.name, text: `is struck by ${b.thrower.name}'s ${b.move} as it comes back round (${damage} damage)`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "burst", damage });
    if (f.hp <= 0) knockedOut(state, key, s.active);
  }
}

// A spiderling bursts as it dies (bossAi.ts BROOD.BURST): side `key`'s creature in front takes BURST × n of its max HP.
function spiderBurst(state: BattleState, key: SideKey, n: number) {
  const s = state.sides[key], f = s.team[s.active];
  if (!f || f.hp <= 0 || f.hidden) return;
  const damage = Math.min(f.hp, Math.max(1, Math.round(f.maxHp * BROOD.BURST * n)));
  f.hp -= damage;
  state.log.push({ type: "effect", side: key, index: s.active, name: f.name, text: `is splashed as the spiderling bursts (${damage} damage${n > 1 ? `, ×${n}` : ""})`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "burst", damage });
  if (f.hp <= 0) knockedOut(state, key, s.active);
}

// The blood under side `key` takes share of creature `index`'s max HP (not
// an Undead's), and the caster's side heals some of it. Returns the damage.
function bloodHit(state: BattleState, key: SideKey, index: number, pool: BloodPool, share: number, text = "bleeds in the blood pool"): number {
  const f = state.sides[key].team[index];
  if (!f || f.hp <= 0 || f.hidden || untouchedByBlood(f)) return 0;
  const damage = Math.min(f.hp - bossMinHp(state, key, index), Math.max(1, Math.round(f.maxHp * share)));
  if (damage <= 0) return 0;
  f.hp -= damage;
  state.log.push({ type: "effect", side: key, index, name: f.name, text: `${text} (${damage} damage)`, hp: f.hp, statuses: f.statuses.map((s) => ({ ...s })), kind: "blood", damage });
  if (f.hp <= 0) knockedOut(state, key, index);
  bloodLeech(state, other(key), pool, damage);
  return damage;
}
// Whoever the caster's side has on the field heals pool.leech of the damage.
function bloodLeech(state: BattleState, key: SideKey, pool: BloodPool, damage: number) {
  const s = state.sides[key];
  const me = activeOf(s);
  const healed = Math.min(me.maxHp - me.hp, Math.round(healOn(me, damage * pool.leech)));
  if (me.hp <= 0 || me.hidden || healed <= 0) return;
  me.hp += healed;
  state.log.push({ type: "effect", side: key, index: s.active, name: me.name, text: `drinks from the blood (+${healed} HP)`, hp: me.hp, statuses: me.statuses.map((x) => ({ ...x })), kind: "heal", damage: healed });
}

// Creature `index` steps onto side `key`'s caltrops, if any lie there: entry
// damage. (Also the Cyclops's hands as they run in; not its Eye, which floats.)
function caltropsOnEntry(state: BattleState, key: SideKey, index: number) {
  const s = state.sides[key];
  const f = s.team[index];
  const trops = groundOf(s, "caltrops");
  if (!trops || !f || f.hp <= 0 || f.hidden) return;
  const damage = Math.min(f.hp - bossMinHp(state, key, index), Math.max(1, Math.round(f.maxHp * trops.entry)));
  if (damage <= 0) return;
  f.hp -= damage;
  state.log.push({ type: "effect", side: key, index, name: f.name, text: `steps on the caltrops (${damage} damage)`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "blood", damage });
  if (f.hp <= 0) knockedOut(state, key, index);
}

// Creature `index` has just come onto side `key`'s field: whatever lies
// there greets it. Blood: entry damage (an Undead walks through untouched,
// and doesn't count); the last comer sets off the burst, and the pool's gone.
function groundOnEntry(state: BattleState, key: SideKey, index: number) {
  const s = state.sides[key];
  const f = s.team[index];
  caltropsOnEntry(state, key, index);
  burnsCloud(state, key); // (an Inner Fire coming in: before the cloud can poison it)
  cloudPoison(state, key, index);
  const pool = groundOf(s, "blood");
  if (!pool || !f || f.hp <= 0 || untouchedByBlood(f)) return;
  bloodHit(state, key, index, pool, pool.entry, "steps into the blood pool");
  const count = pool.count + 1;
  const last = count >= pool.entries;
  s.ground = (s.ground ?? []).flatMap((g) => (g !== pool ? [g] : last ? [] : [{ ...g, count }]));
  if (last && f.hp > 0) {
    // The burst: a magic hit with the caster's own stats.
    const caster = state.sides[other(key)].team[pool.by];
    const move = { name: pool.move, damage: pool.burst, energyCost: 0, type: "magic" as const, dmgType: "force" as const, race: "undead" as const };
    const damage = Math.min(f.hp - bossMinHp(state, key, index), calcDamage(move, caster, f, false, PRECISE_IGNORE, rollDamage()).damage);
    if (damage > 0) {
      f.hp -= damage;
      state.log.push({ type: "effect", side: key, index, name: f.name, text: `is caught as the blood pool bursts (${damage} damage)`, hp: f.hp, statuses: f.statuses.map((x) => ({ ...x })), kind: "burst", damage });
      if (f.hp <= 0) knockedOut(state, key, index);
      bloodLeech(state, other(key), pool, damage);
    }
  }
  state.log.push({ type: "ground", side: key, ground: (s.ground ?? []).map((g) => ({ ...g })) });
}

// A new creature steps in (swap or replacement). The one leaving loses its
// run (a Perfectionist starts again), any soak and any boost; the newcomer starts fresh.
export function changeActive(state: BattleState, key: SideKey, index: number) {
  const s = state.sides[key];
  const leaving = activeOf(s);
  leaving.streak = undefined;
  leaving.defenceCut = undefined;
  leaving.boost = undefined;
  leaving.statuses = leaving.statuses.filter((st) => !["soak", "boost", "bleed", "weaken", "charged", "locked", "marked", "frost", "reflect", "focus", "cull"].includes(st.id));
  // (The ladder rules: every stat change goes with it, its speed's too: haste, slow, cripple, Whiplash, and guards.)
  if (combatRules().ladders) {
    leaving.agilityUp = undefined;
    leaving.surge = undefined;
    leaving.upStacks = undefined;
    leaving.statuses = leaving.statuses.filter((st) => !["haste", "slow", "cripple", "brace"].includes(st.id));
  }
  spreadCurse(state, key, s.active, index);
  s.active = index;
  activeOf(s).streak = undefined;
}

export function sendInReplacement(state: BattleState, key: SideKey, index: number): BattleState {
  const s = state.sides[key];
  if (!state.needsReplacement.includes(key)) return state;
  if (index === s.active || !s.team[index] || s.team[index].hp <= 0) throw new Error(`Invalid replacement ${index} for side ${key}`);
  changeActive(state, key, index);
  state.needsReplacement = state.needsReplacement.filter((k) => k !== key);
  state.log.push({ type: "sendIn", side: key, name: activeOf(s).name, index });
  // Whatever lies there greets it at once, as it does a swap (the user, 2026-11-20; it waited for the next round):
  // caltrops and a blood pool hit now; a cloud's poison is breathed in now and does its harm round by round.
  groundOnEntry(state, key, index);
  bloodthirstOnEntry(state, key, index);
  // Knocked out stepping in: the fight may be over, or it needs another.
  if (activeOf(s).hp <= 0) {
    checkWinner(state);
    if (!state.winner) state.needsReplacement = [...state.needsReplacement, key];
  }
  return state;
}

function checkWinner(state: BattleState) {
  const a = aliveCount(state.sides.A), b = aliveCount(state.sides.B);
  const timeUp = !!state.turnLimit && state.round >= state.turnLimit;
  if (a > 0 && b > 0 && state.round < MAX_ROUNDS && !timeUp) return;
  state.winner = a > 0 && b === 0 ? "A" : b > 0 && (a === 0 || timeUp) ? "B" : "draw";
  state.log.push({ type: "end", winner: state.winner });
}

// An ambush partner's turn (an ordinary side with two on the field): its
// hardest-hitting affordable move on the foe's main creature, or a rest.
export function partnerAction(state: BattleState, key: SideKey): BattleAction {
  const s = state.sides[key];
  const me = s.team[s.partner!];
  const them = activeOf(state.sides[other(key)]);
  const best = affordableSkills(me)
    .map((sk) => ({ sk, dmg: calcDamage(sk, me, them, false).damage }))
    .sort((x, y) => y.dmg - x.dmg)[0];
  return best ? { kind: "attack", skillName: best.sk.name } : { kind: "pass" };
}

// Deep-enough copy for React state updates.
export function cloneBattle(state: BattleState): BattleState {
  const side = (s: BattleSide): BattleSide => ({
    ...s,
    team: s.team.map((f) => ({ ...f, statuses: f.statuses.map((st) => ({ ...st })), streak: f.streak && { ...f.streak }, cooldowns: f.cooldowns && { ...f.cooldowns } })),
    boss: s.boss && { ...s.boss, ...(s.boss.down ? { down: [...s.boss.down] } : {}) },
    ...(s.field ? { field: [...s.field] } : {}),
    blessing: s.blessing && { ...s.blessing },
    ground: s.ground && s.ground.map((g) => ({ ...g })),
  });
  return {
    ...state,
    sides: { A: side(state.sides.A), B: side(state.sides.B) },
    needsReplacement: [...state.needsReplacement],
    log: [...state.log],
  };
}
