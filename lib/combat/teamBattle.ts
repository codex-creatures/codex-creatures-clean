// lib/combat/teamBattle.ts
// The auto-battler for team battles: decides a side's action (thinkingAi.ts
// builds on it). The rules themselves live in battle.ts, so AI battles and
// battles played by hand follow exactly the same rules.
//
// The AI swaps when its matchup is clearly losing and a teammate would
// clearly win it, even after taking the free hit.

import { ENERGY_REGEN, OFF_RACE_USE, calcDamage, chooseSkill, effectiveAgil, type Fighter } from "./engine";
import {
  activeOf, affordableSkills, attackTargets, currentAgility, isCrippled, other, swapTargets,
  CRIPPLE_AGILITY_LOSS,
  type BattleAction, type BattleSide, type BattleState, type Combatant, type SideKey,
} from "./battle";
import type { Skill } from "../creatures/creatureData";

export { SWAP_ENERGY_RESTORE, MAX_ROUNDS } from "./battle";

// Swap when my matchup advantage is below this (0.5 = they'd KO me in
// half the hits I need)...
export const SWAP_WHEN_ADVANTAGE_BELOW = 0.5;
// ...and a teammate's advantage, after taking the free hit, is at least this.
export const SWAP_TO_ADVANTAGE_AT_LEAST = 1;
// A creature that came in by choice fights at least this many rounds before the AI swaps again (the
// user, 2026-12-06, after ranked matches of "constant swapping... they even wind up a mega smash and
// then swap": every AI, greedy or thinking, and the thinking AI's imagined futures too).
export const SWAP_COOLDOWN = 3;

// Whether the AI may swap its active creature out by choice right now. Never: within SWAP_COOLDOWN
// rounds of its last swap; while it's wound up or locked into a move (the swap would throw the wind-up
// away); when its best hit knocks the foe out this round (the user: "they could have hit me for a basic
// attack and killed me"); or when it's sealed in (swapTargets is empty).
export function maySwap(state: BattleState, key: SideKey, them: Fighter): boolean {
  const s = state.sides[key], me = activeOf(s);
  if (swapTargets(s).length === 0) return false;
  if (state.round - s.lastSwapRound < SWAP_COOLDOWN) return false;
  if (me.statuses.some((st) => st.id === "charged" || st.id === "locked")) return false;
  if (expectedDamage(me, them) >= them.hp) return false;
  return true;
}

export type AiOptions = {
  canSwap: boolean;
  swapWhenBelow?: number;
  swapToAtLeast?: number;
  // false = send in the next creature in team order after a faint
  // instead of the best matchup.
  smartReplace?: boolean;
};

// ── Matchup reading (what the auto-battler "thinks") ───────────────
export function expectedDamage(atk: Fighter, def: Fighter): number {
  const s = chooseSkill(atk, def);
  return s ? calcDamage(s, atk, def, false).damage : 0;
}

export function hitsToKo(atk: Fighter, def: Fighter): number {
  const d = expectedDamage(atk, def);
  return d <= 0 ? Infinity : Math.ceil(def.hp / d);
}

// > 1: I knock them out before they knock me out.
// The faster creature strikes first, worth roughly half a hit's head start.
export function matchupAdvantage(me: Fighter, them: Fighter): number {
  const theyNeed = hitsToKo(them, me);
  const iNeed = hitsToKo(me, them);
  if (!isFinite(theyNeed) && !isFinite(iNeed)) return 1;
  if (!isFinite(iNeed)) return 0;
  if (!isFinite(theyNeed)) return Infinity;
  const meFirst = effectiveAgil(me) >= effectiveAgil(them);
  return (theyNeed + (meFirst ? 0.5 : 0)) / (iNeed + (meFirst ? 0 : 0.5));
}

// Best teammate to send in vs `them`; `takesFreeHit` models a voluntary swap.
function bestReplacement(s: BattleSide, them: Fighter, takesFreeHit: boolean): { index: number; adv: number } | null {
  let best: { index: number; adv: number } | null = null;
  for (let i = 0; i < s.team.length; i++) {
    const f = s.team[i];
    if (i === s.active || i === s.partner || f.hp <= 0) continue; // (an ambush partner is already on the field)
    const incoming = takesFreeHit ? { ...f, hp: f.hp - expectedDamage(them, f) } : f;
    if (incoming.hp <= 0) continue;
    const adv = matchupAdvantage(incoming, them);
    if (!best || adv > best.adv) best = { index: i, adv };
  }
  return best;
}

// ── AI decisions ───────────────────────────────────────────────────
export function aiChooseAction(state: BattleState, key: SideKey, opts: AiOptions): BattleAction {
  const s = state.sides[key];
  if (s.boss) return { kind: "pass" }; // bosses are played by their script
  const me = activeOf(s);
  const foe = state.sides[other(key)];
  // Two enemies on the field? Focus the one closest to going down.
  const targets = attackTargets(state, key);
  const targetIdx = targets.length > 1
    ? targets.reduce((a, b) => (foe.team[b].hp / foe.team[b].maxHp < foe.team[a].hp / foe.team[a].maxHp ? b : a))
    : undefined;
  const them = targetIdx !== undefined ? foe.team[targetIdx] : activeOf(foe);

  // A creature that came in stays SWAP_COOLDOWN rounds (stops ping-ponging), and one that can finish the
  // foe, or is wound up, hits (maySwap). A sealed one (Dark Seal, Pin Down, Impale) can't swap out at all.
  if (opts.canSwap && maySwap(state, key, them) && matchupAdvantage(me, them) < (opts.swapWhenBelow ?? SWAP_WHEN_ADVANTAGE_BELOW)) {
    const best = bestReplacement(s, them, true);
    if (best && best.adv >= (opts.swapToAtLeast ?? SWAP_TO_ADVANTAGE_AT_LEAST)) return { kind: "swap", to: best.index };
  }

  const skill = aiChooseSkill(me, them);
  return skill ? { kind: "attack", skillName: skill.name, target: targetIdx } : { kind: "pass" };
}

// Move choice with the special moves in mind. Plain moves are valued by the
// damage they'd do (so without special moves this picks what chooseSkill
// picks); special moves add what a sensible player would see in them:
// - Precise: expected damage = hit chance × precise-hit damage (good vs tanks).
// - Cripple: worth an extra hit when it would make me faster than them.
// - Dash: worth their whole next hit when going first lets me knock them out before it lands.
export function aiChooseSkill(me: Combatant, them: Combatant): Skill | undefined {
  // Utility moves (Mirage, Corpsify) are left to the thinking AI's lookahead.
  // (A foe's off-race codex move: it doesn't always think of it.)
  // (If that leaves nothing, wound up for an off-race Mega Smash, say, it uses what it can: a pass isn't
  // allowed while a move's affordable, and the fight threw. thinkingAi.ts candidates does the same.)
  const all = affordableSkills(me), thought = all.filter((s) => s.name !== me.offRace || Math.random() < OFF_RACE_USE);
  const usable = thought.length > 0 ? thought : all;
  if (usable.length === 0) return undefined;
  const attacks = usable.filter((s) => !s.self);
  const affordable = attacks.length > 0 ? attacks : usable;
  // Any style: the value below already weighs races and armour.
  const pool = affordable;

  const myAgil = currentAgility(me), theirAgil = currentAgility(them);
  const theirHit = expectedDamage(them, me);
  // Brittle (Brittle Snap): their next melee hit does more, so a melee move now, or a Brittle Snap now for the melee hit after.
  const brittle = them.statuses.find((s) => s.id === "brittle")?.gain ?? 0;
  const bestMelee = () => Math.max(0, ...pool.filter((s) => s.type === "melee" && s.damage > 0).map((s) => calcDamage(s, me, them, false).damage));
  // Damage past a knockout is worth nothing (overkill = false only for the walled check).
  const value = (s: Skill, overkill = false) => {
    const fx = s.effect;
    // (Spirit Blade's share of their max HP lands on top of the hit.)
    const hit = Math.round((calcDamage(s, me, them, fx?.kind === "precise").damage + (fx?.kind === "spiritblade" ? Math.round(them.maxHp * fx.share) : 0)) * (s.type === "melee" ? 1 + brittle : 1));
    const counted = overkill ? hit : Math.min(hit, them.hp);
    let v = fx?.kind === "precise" ? counted * fx.hitChance : counted;
    // Brittle Snap: worth the extra its own next melee hit will do (none if they're brittle already, or it has no melee).
    if (fx?.kind === "brittle" && !brittle && hit < them.hp) v += Math.min(them.hp - hit, fx.bonus * bestMelee());
    if (fx?.kind === "cripple" && !isCrippled(them) && theirAgil >= myAgil && theirAgil * (1 - CRIPPLE_AGILITY_LOSS) < myAgil) {
      v += fx.chance * expectedDamage(me, them);
    }
    // Feast: a knockout heals it too.
    if (fx?.kind === "feast" && hit >= them.hp) v += Math.min(me.maxHp - me.hp, them.maxHp * fx.share);
    // Haste is this round only, so going first is only worth it for a knockout.
    if (fx?.kind === "dash" && hit >= them.hp && theirAgil >= myAgil && myAgil * (1 + fx.agilityBonus) > theirAgil) {
      v += theirHit;
    }
    return v;
  };

  // Walled (nothing gets through)? Then hammer the same spot: keep the
  // current run going with a move that pays for itself (it can't run dry).
  if (Math.max(...pool.map((s) => value(s, true))) <= WALLED_DAMAGE) {
    const sustainable = pool.filter((s) => s.energyCost <= ENERGY_REGEN);
    const run = sustainable.find((s) => s.name === me.streak?.move);
    if (run) return run;
    if (sustainable.length > 0) return sustainable.reduce((best, s) => (s.damage > best.damage ? s : best));
  }

  return pool.reduce((best, s) => {
    const d = value(s) - value(best);
    return d > 0 || (d === 0 && s.damage > best.damage) ? s : best;
  });
}

// A hit this small means the defender has walled the attacker.
export const WALLED_DAMAGE = 3;

export function aiChooseReplacement(state: BattleState, key: SideKey, smart = true): number {
  const s = state.sides[key];
  if (smart) {
    const best = bestReplacement(s, activeOf(state.sides[other(key)]), false);
    if (best) return best.index;
  }
  return s.team.findIndex((f) => f.hp > 0);
}
