// lib/combat/thinkingAi.ts
// The "thinking" AI: for each action it could take this turn, it plays the
// battle forward a few rounds in its head, many times over, and picks the
// action that turns out best on average (Monte Carlo lookahead).
//
// It plays those imagined rounds with the real battle engine, so it
// understands every mechanic automatically (cripple, dash, soul stones, and
// anything added later) without move-specific rules. Inside its imagined
// futures both sides play the simple greedy AI from teamBattle.ts.
//
// Levels:
// - easy:   the greedy AI (biggest move, swaps only when clearly losing)
// - normal: the lookahead plus a little noise, so it sometimes misjudges; swaps only out of a matchup
//           it's clearly losing
// - hard:   no noise; swaps out of any matchup it's losing
// - master: the champion rivals' (the user, 2026-12-02: "the frontrunners that people really struggle
//           to surpass"): more futures played, so its judgement is steadier.
//
// Since 2026-12-06 every level looks at most two rounds ahead (THINKING.depth; 5, 8 and 12 before), the
// user: "AI predicts the next move, not 8 ahead, at most the 2nd move ahead, so I can plan what creature
// comes in and what move it would use. Currently it is too broken to play." A race's long end is still
// seen (evaluate's raceEnd). And a swap is only an option when it's losing the matchup on the field
// (SWAP_BELOW, looser the better the AI plays: "lower level AI should swap less"), never within
// SWAP_COOLDOWN rounds of its last, wound up, or able to knock the foe out this round (teamBattle.ts
// maySwap): "none of the AI should be spam swapping instead of fighting".

import {
  activeOf, affordableSkills, attackTargets, cloneBattle, fieldOf, other, resolveRound, sendInReplacement, swapTargets,
  type BattleAction, type BattleState, type SideKey,
} from "./battle";
import { aiChooseAction, aiChooseReplacement, expectedDamage, matchupAdvantage, maySwap } from "./teamBattle";
import { OFF_RACE_USE, effectiveAgil, poisonImmune } from "./engine";

export type AiLevel = "easy" | "normal" | "hard" | "master";

type Thinking = { rollouts: number; depth: number; noise: number; swapBelow: number };
// depth: rounds played out, this one included (2: this move and the next). swapBelow: it thinks of swapping
// only while its matchup advantage (teamBattle.ts matchupAdvantage; 1 = even) is under this.
export const THINKING: Record<Exclude<AiLevel, "easy">, Thinking> = {
  normal: { rollouts: 12, depth: 2, noise: 0.01, swapBelow: 0.6 },
  hard:   { rollouts: 48, depth: 2, noise: 0, swapBelow: 1 }, // (32 rollouts until 2026-11-24: too few to tell a hazard's cost from the noise)
  master: { rollouts: 128, depth: 2, noise: 0, swapBelow: 1 },
};
export const MAX_DEPTH = 2;

export const AI_LEVEL_LABELS: Record<AiLevel, string> = { easy: "Easy", normal: "Normal", hard: "Hard", master: "Master" };

// ── Entry points ──────────────────────────────────────────────────
export function chooseAiAction(state: BattleState, key: SideKey, level: AiLevel): BattleAction {
  if (state.sides[key].boss) return { kind: "pass" }; // bosses are played by their script
  return level === "easy" ? aiChooseAction(state, key, { canSwap: true }) : think(state, key, THINKING[level]);
}

export function chooseAiReplacement(state: BattleState, key: SideKey, level: AiLevel): number {
  return level === "easy" ? aiChooseReplacement(state, key) : thinkReplacement(state, key, THINKING[level]);
}

// ── Lookahead ─────────────────────────────────────────────────────
function candidates(state: BattleState, key: SideKey, t: Thinking): BattleAction[] {
  const side = state.sides[key];
  // (A foe's off-race codex move: it doesn't always think of it; if it's all it can afford, it does.)
  const me = activeOf(side);
  const all = affordableSkills(me), others = all.filter((s) => s.name !== me.offRace);
  const moves = others.length && all.length > others.length && Math.random() >= OFF_RACE_USE ? others : all;
  // Two enemies on the field: every move against each of them.
  const targets = attackTargets(state, key);
  const acts: BattleAction[] = targets.length > 1
    ? moves.flatMap((s) => targets.map((target): BattleAction => ({ kind: "attack", skillName: s.name, target })))
    : moves.map((s) => ({ kind: "attack", skillName: s.name }));
  // Swapping is an option only while it's losing the matchup on the field (and maySwap allows it); the
  // lookahead then weighs it against hitting as before.
  const them = activeOf(state.sides[other(key)]);
  if (maySwap(state, key, them) && matchupAdvantage(me, them) < t.swapBelow) for (const i of swapTargets(side)) acts.push({ kind: "swap", to: i });
  if (moves.length === 0) acts.push({ kind: "pass" });
  return acts;
}

// How good the position is for `key`: a win/loss outweighs any HP lead. The two creatures on the
// field have their race played to its end first (RACE_WEIGHT of it): a tank-against-tank slugfest
// takes 40 rounds, far past the lookahead, and until 2026-12-05 the AI couldn't see it was losing
// one (the user, after a ranked match: "everyone can see I'd win if we both just spam basic moves",
// and the rival never swapped) because 8 rounds of chip damage weighed less than the swap penalty.
export const RACE_WEIGHT = 1;
function evaluate(state: BattleState, key: SideKey): number {
  if (state.winner) return state.winner === key ? 2 : state.winner === "draw" ? 0 : -2;
  const race = raceEnd(state);
  const hp = (k: SideKey) => {
    const side = state.sides[k], team = side.team;
    return team.reduce((t, f, i) => t + (i === side.active && race ? race[k] : f.hp) / f.maxHp, 0) / team.length;
  };
  return hp(key) - hp(other(key));
}

// Where the race between the two active creatures ends if both keep hitting (teamBattle's reading
// of a matchup): the loser's HP goes, the winner loses what it takes meanwhile. Not with a boss
// (a script, not a race) or an ambush pair on the field.
function raceEnd(state: BattleState): Record<SideKey, number> | null {
  const A = state.sides.A, B = state.sides.B;
  if (A.boss || B.boss || fieldOf(A).length > 1 || fieldOf(B).length > 1) return null;
  const a = activeOf(A), b = activeOf(B);
  if (a.hp <= 0 || b.hp <= 0) return null;
  const dA = expectedDamage(a, b), dB = expectedDamage(b, a);
  if (dA <= 0 && dB <= 0) return null;
  const aNeeds = dA > 0 ? Math.ceil(b.hp / dA) : Infinity, bNeeds = dB > 0 ? Math.ceil(a.hp / dB) : Infinity;
  const aFirst = effectiveAgil(a) >= effectiveAgil(b);
  const aWins = aFirst ? aNeeds <= bNeeds : aNeeds < bNeeds;
  // The loser lands one hit fewer than the winner needs if it strikes second.
  const hitsTaken = aWins ? aNeeds - (aFirst ? 1 : 0) : bNeeds - (aFirst ? 0 : 1);
  const end = aWins
    ? { A: Math.max(1, a.hp - hitsTaken * dB), B: 0 }
    : { A: 0, B: Math.max(1, b.hp - hitsTaken * dA) };
  return { A: a.hp + (end.A - a.hp) * RACE_WEIGHT, B: b.hp + (end.B - b.hp) * RACE_WEIGHT };
}

// A cheap copy for imagined futures (no need to copy the log).
const scratch = (state: BattleState) => cloneBattle({ ...state, log: [] });

const greedy = (s: BattleState, k: SideKey) => aiChooseAction(s, k, { canSwap: true });

function fillReplacements(s: BattleState) {
  // (Until none's needed: one can be knocked out stepping in, onto caltrops or blood.)
  for (let k = s.needsReplacement[0]; k && !s.winner; k = s.needsReplacement[0]) sendInReplacement(s, k, aiChooseReplacement(s, k));
}

// Play `rounds` more rounds with the greedy AI on both sides.
function playOn(s: BattleState, rounds: number) {
  for (let d = 0; d < rounds && !s.winner; d++) {
    resolveRound(s, { A: greedy(s, "A"), B: greedy(s, "B") });
    fillReplacements(s);
  }
}

// Small nudges for near-equal options, as a player would: keep a run of
// the same move going (a Perfectionist's grows), and don't swap for nothing
// (stops swap ping-pong).
//
// Three more since 2026-11-24 (the user, after watching the rivals walk into
// caltrops all match: "it should be considered", "not 100%, to be more
// human-like"). The lookahead already plays these out, but their worth is
// smaller than its noise, so on its own it ignored them:
// - a voluntary swap costs the entry damage of what lies under your field;
// - a foe that looks about to swap makes a debuff worth more (it sticks to
//   whoever comes in, while a kill shot hits the newcomer's full HP);
// - laying a hazard is worth more while the foe has creatures benched to
//   walk onto it.
// Each is scaled by a random 1 ± NUDGE_JITTER, so the AI sometimes misjudges.
const RUN_BONUS = 0.004;   // per hit in the current run (capped)
const SWAP_PENALTY = 0.01;
export const HAZARD_SWAP_WEIGHT = 1;  // × the entry damage's share of the team's HP (evaluate's units)
export const DEBUFF_BONUS = 0.03;     // × how likely the foe looks to swap this round
export const HAZARD_LAY_BONUS = 0.012; // × each foe standing on the bench
export const NUDGE_JITTER = 0.5;
const DEBUFFS = ["cripple", "weaken", "soak", "seal", "curse", "mark", "brittle"];
const HAZARDS = ["caltrops", "cloud", "gore", "blood"];

const jitter = () => 1 + (Math.random() * 2 - 1) * NUDGE_JITTER;

// What side `key`'s creature `to` would lose stepping onto its own field now, in evaluate's units.
export function entryCost(state: BattleState, key: SideKey, to: number): number {
  const side = state.sides[key], f = side.team[to];
  let share = 0;
  for (const g of side.ground ?? []) {
    if (g.kind === "caltrops" || g.kind === "blood") share += g.entry;
    else if (g.kind === "cloud" && !poisonImmune(f)) share += g.tick;
  }
  return share / side.team.length;
}

// How likely the foe looks to swap this round, 0 to 1: hurt, or hopping lately.
export function foeSwapChance(state: BattleState, key: SideKey): number {
  const foe = state.sides[other(key)];
  if (foe.boss || !swapTargets(foe).length) return 0;
  const f = activeOf(foe), hp = f.hp / f.maxHp;
  let chance = hp < 0.3 ? 0.35 : hp < 0.5 ? 0.15 : 0;
  // Swapped in the last two rounds? (The log's rounds are marked.)
  let rounds = 0;
  for (let i = state.log.length - 1; i >= 0 && rounds < 2; i--) {
    const e = state.log[i];
    if (e.type === "round") rounds++;
    else if (e.type === "swap" && e.side === other(key)) { chance += 0.35; break; }
  }
  return Math.min(0.8, chance);
}

function nudge(state: BattleState, key: SideKey, a: BattleAction): number {
  if (a.kind === "swap") return -SWAP_PENALTY - HAZARD_SWAP_WEIGHT * entryCost(state, key, a.to) * jitter();
  if (a.kind !== "attack") return 0;
  let n = 0;
  const me = activeOf(state.sides[key]), run = me.streak;
  if (run?.move === a.skillName) n += RUN_BONUS * Math.min(run.hits, 8);
  const kind = me.skills.find((s) => s.name === a.skillName)?.effect?.kind;
  if (kind && DEBUFFS.includes(kind)) n += DEBUFF_BONUS * foeSwapChance(state, key) * jitter();
  if (kind && HAZARDS.includes(kind)) {
    const foe = state.sides[other(key)];
    const benched = foe.team.filter((f, i) => f.hp > 0 && !fieldOf(foe).includes(i)).length;
    if (benched && !foe.ground?.some((g) => g.kind === kind)) n += HAZARD_LAY_BONUS * benched * jitter();
  }
  return n;
}

function pickBest<T>(options: T[], score: (o: T) => number, noise: number): T {
  let best = options[0], bestScore = -Infinity;
  for (const o of options) {
    const v = score(o) + (Math.random() - 0.5) * 2 * noise;
    if (v > bestScore) { best = o; bestScore = v; }
  }
  return best;
}

function think(state: BattleState, key: SideKey, t: Thinking): BattleAction {
  const options = candidates(state, key, t);
  if (options.length === 1) return options[0];
  return pickBest(options, (action) => {
    let total = 0;
    for (let r = 0; r < t.rollouts; r++) {
      const s = scratch(state);
      const theirs = greedy(s, other(key));
      resolveRound(s, key === "A" ? { A: action, B: theirs } : { A: theirs, B: action });
      fillReplacements(s);
      playOn(s, t.depth - 1);
      total += evaluate(s, key);
    }
    return total / t.rollouts + nudge(state, key, action);
  }, t.noise);
}

function thinkReplacement(state: BattleState, key: SideKey, t: Thinking): number {
  const side = state.sides[key];
  const options = side.team.map((f, i) => i).filter((i) => i !== side.active && side.team[i].hp > 0);
  if (options.length <= 1) return options[0];
  return pickBest(options, (index) => {
    let total = 0;
    for (let r = 0; r < t.rollouts; r++) {
      const s = scratch(state);
      sendInReplacement(s, key, index);
      fillReplacements(s); // the other side, if it also needs one
      playOn(s, t.depth);
      total += evaluate(s, key);
    }
    return total / t.rollouts;
  }, t.noise);
}
