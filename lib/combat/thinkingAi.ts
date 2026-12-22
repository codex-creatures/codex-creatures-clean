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
//
// The brain (docs/ai-sim-plan.md phase b, 2026-12-12): one AI with settings (Brain) instead of fixed
// levels. The four levels above are brains with the new settings off, so they play exactly as before;
// the settings that phase (c) tunes into seven levels:
// - readSwap: it reads the foe's likely swap and guards against the wall that would come in (part of its
//   imagined futures has the foe swapping to its best matchup);
// - energy: it pays for its moves when it reads a race to its end (a 45-energy move can't be spammed), so
//   it sees a foe running dry, and saves its own;
// - ladders: it plays the stat ladders: stacks its buffs while it's winning, stacks debuffs on a foe that
//   outlasts it, and swaps out to clear what's stacked against it;
// - imagine: in its imagined futures both sides play like people too (imagined, below), not just hit: they
//   buff while winning, debuff a foe that's beating them, swap out from under stacked debuffs, and don't
//   spend the last of their energy on a hit that doesn't need it. (The trial of 2026-12-11 found more
//   futures didn't help Master at all: what it imagined was the limit.)

import {
  activeOf, affordableSkills, attackTargets, cloneBattle, fieldOf, other, resolveRound, sendInReplacement, swapTargets,
  type BattleAction, type BattleState, type Combatant, type SideKey,
} from "./battle";
import { aiChooseAction, aiChooseReplacement, expectedDamage, hitsToKo, matchupAdvantage, maySwap } from "./teamBattle";
import { ENERGY_REGEN, MAX_ENERGY, OFF_RACE_USE, calcDamage, combatRules, effectiveAgil, poisonImmune, type Fighter } from "./engine";

export type AiLevel = "easy" | "normal" | "hard" | "master";

// depth: rounds played out, this one included (2: this move and the next; never past MAX_DEPTH). swapBelow: it
// thinks of swapping only while its matchup advantage (teamBattle.ts matchupAdvantage; 1 = even) is under this.
// readSwap, energy, ladders: 0 (off, or missing) to 1 (full), the brain's settings above.
export type Brain = {
  name: string; rollouts: number; depth: number; noise: number; swapBelow: number;
  readSwap?: number; energy?: number; ladders?: number; imagine?: boolean;
  discipline?: boolean; mix?: number;
};
// Who plays a side: a level, or a brain with its own settings.
export type AiPlayer = AiLevel | Brain;
export const THINKING: Record<Exclude<AiLevel, "easy">, Brain> = {
  normal: { name: "normal", rollouts: 12, depth: 2, noise: 0.01, swapBelow: 0.6 },
  hard:   { name: "hard", rollouts: 48, depth: 2, noise: 0, swapBelow: 1 }, // (32 rollouts until 2026-11-24: too few to tell a hazard's cost from the noise)
  master: { name: "master", rollouts: 128, depth: 2, noise: 0, swapBelow: 1 },
};
type Thinking = Brain;
// The brain a player thinks with (none: the greedy AI, "easy").
export const brainOf = (p: AiPlayer): Brain | null => (typeof p !== "string" ? p : p === "easy" ? null : THINKING[p]);
export const aiName = (p: AiPlayer) => (typeof p === "string" ? p : p.name);
export const MAX_DEPTH = 2;

export const AI_LEVEL_LABELS: Record<AiLevel, string> = { easy: "Easy", normal: "Normal", hard: "Hard", master: "Master" };

// ── Entry points ──────────────────────────────────────────────────
export function chooseAiAction(state: BattleState, key: SideKey, level: AiPlayer): BattleAction {
  if (state.sides[key].boss) return { kind: "pass" }; // bosses are played by their script
  // (A foe with an opener, the Minotaur's run under V2: its first action is that move, if it can afford it.)
  const side = state.sides[key], me = side.team[side.active];
  if (me?.opener && !state.log.some((e) => e.type === "attack" && e.side === key && (e.attackerIndex ?? -1) === side.active)
    && affordableSkills(me).some((s) => s.name === me.opener)) return { kind: "attack", skillName: me.opener };
  const b = brainOf(level);
  return b ? think(state, key, b) : aiChooseAction(state, key, { canSwap: true });
}

export function chooseAiReplacement(state: BattleState, key: SideKey, level: AiPlayer): number {
  const b = brainOf(level);
  return b ? thinkReplacement(state, key, b) : aiChooseReplacement(state, key);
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
  if (t.discipline) return disciplined(state, key, acts, moves.length === 0);
  if (maySwap(state, key, them) && (matchupAdvantage(me, them) < t.swapBelow || (t.ladders && stackedAgainst(me, them)))) for (const i of swapTargets(side)) acts.push({ kind: "swap", to: i });
  if (moves.length === 0) acts.push({ kind: "pass" });
  return acts;
}

// Brain.discipline (the user's ranked games against the rivals, 2026-12-14, docs/ideas/ai-lessons-from-ranked-2026-12.md:
// the rivals swapped 4.7 times a game to the user's 1.9, 60% of what they swapped in went out again, almost every swap
// handed over a free hit, they walked into Caltrops about 7 times a game and never cleared it, and let a stacked
// attacker sweep). Fighting as a good player does (docs/ideas/pvp-principles-2026-12.md):
// - a swap must pay for itself: it's thought of only when the matchup is clearly lost (TACTICS.swapBelow), and only to a
//   creature that clearly wins it after taking the free hit and the hazard on the way in (TACTICS.swapTo); one that
//   came in by choice fights TACTICS.cooldown rounds first;
// - a creature too hurt to matter later stays in and fights (TACTICS.sacrificeBelow) rather than handing over a hit;
// - a threat is answered: a foe that has stacked a buff or a surge, or is wound up, or a weaken stacked on itself, opens
//   a swap to its best answer whatever the matchup;
// - Force Push only when there's something under its own field to push;
// - no hazard laid that's already down, nor in front of a creature that has Force Pushed this fight (the user,
//   2026-12-14: a rival laid Caltrops three rounds running, twice while they were down, into a Crystalback that
//   pushed them away each time).
export const TACTICS = { swapBelow: 0.7, swapTo: 1.2, cooldown: 4, sacrificeBelow: 0.3, mix: 0.015, threatBonus: 0.03 };
export function threatened(me: Combatant, them: Combatant): boolean {
  return stackedAgainst(me, them) || stacksOf(them, "boost") >= 1 || (them.surge ?? 0) >= 0.5 || them.statuses.some((x) => x.id === "charged");
}
function disciplined(state: BattleState, key: SideKey, acts: BattleAction[], none: boolean): BattleAction[] {
  const side = state.sides[key], me = activeOf(side), them = activeOf(state.sides[other(key)]);
  const hazard = (side.ground ?? []).some((g) => HAZARDS.includes(g.kind));
  const foe = state.sides[other(key)];
  const pusher = state.log.some((e) => e.type === "attack" && e.side === other(key) && e.attacker === them.name && e.skill.effect?.kind === "forcepush");
  const kept = acts.filter((a) => {
    if (a.kind !== "attack") return true;
    const kind = me.skills.find((x) => x.name === a.skillName)?.effect?.kind;
    if (kind === "forcepush") return hazard;
    if (kind && HAZARDS.includes(kind)) return !pusher && !(foe.ground ?? []).some((g) => g.kind === kind);
    return true;
  });
  const out = kept.length ? kept : acts;
  const threat = threatened(me, them);
  const cooled = state.round - side.lastSwapRound >= TACTICS.cooldown || threat;
  if (maySwap(state, key, them) && cooled && (threat || (matchupAdvantage(me, them) < TACTICS.swapBelow && me.hp / me.maxHp >= TACTICS.sacrificeBelow))) {
    for (const i of swapTargets(side)) {
      const f = side.team[i], hit = expectedDamage(them, f) + entryCost(state, key, i) * side.team.length * f.maxHp;
      if (f.hp - hit <= 0) continue;
      if (threat || matchupAdvantage({ ...f, hp: f.hp - hit }, them) >= TACTICS.swapTo) out.push({ kind: "swap", to: i });
    }
  }
  if (none) out.push({ kind: "pass" });
  return out;
}

// How good the position is for `key`: a win/loss outweighs any HP lead. The two creatures on the
// field have their race played to its end first (RACE_WEIGHT of it): a tank-against-tank slugfest
// takes 40 rounds, far past the lookahead, and until 2026-12-05 the AI couldn't see it was losing
// one (the user, after a ranked match: "everyone can see I'd win if we both just spam basic moves",
// and the rival never swapped) because 8 rounds of chip damage weighed less than the swap penalty.
export const RACE_WEIGHT = 1;
function evaluate(state: BattleState, key: SideKey, t?: Thinking): number {
  if (state.winner) return state.winner === key ? 2 : state.winner === "draw" ? 0 : -2;
  const race = t?.energy ? paidRaceEnd(state, t.energy) : raceEnd(state);
  const hp = (k: SideKey) => {
    const side = state.sides[k], team = side.team;
    return team.reduce((t, f, i) => t + (i === side.active ? (race ? race[k] : Math.max(0, f.hp - pendingOn(state, k))) : f.hp) / f.maxHp, 0) / team.length;
  };
  return hp(key) - hp(other(key));
}

// Damage still to come to side k's creature in front, which no hit this round shows (the user, 2026-12-23: the AI
// should see it): Bone Boomerangs in the air at it (as hard as they were thrown), and, if it's brittle, what the
// foe's best melee hit gains on it. Taken off its HP before the race is read.
export function pendingOn(state: BattleState, k: SideKey): number {
  const side = state.sides[k], f = activeOf(side);
  if (!f || f.hp <= 0) return 0;
  let dmg = 0;
  for (const b of side.boomerangs ?? []) {
    const sk = b.thrower.skills.find((x) => x.name === b.move);
    if (sk) dmg += calcDamage(sk, b.thrower, f, false).damage;
  }
  const brittle = f.statuses.find((x) => x.id === "brittle")?.gain ?? 0;
  const foe = state.sides[other(k)], them = foe.boss ? undefined : activeOf(foe);
  if (brittle && them && them.hp > 0) dmg += brittle * Math.max(0, ...them.skills.filter((x) => x.type === "melee" && x.damage > 0).map((x) => calcDamage(x, them, f, false).damage));
  return Math.min(f.hp, dmg);
}

// Where the race between the two active creatures ends if both keep hitting (teamBattle's reading
// of a matchup): the loser's HP goes, the winner loses what it takes meanwhile. Not with a boss
// (a script, not a race) or an ambush pair on the field.
function raceEnd(state: BattleState): Record<SideKey, number> | null {
  const A = state.sides.A, B = state.sides.B;
  if (A.boss || B.boss || fieldOf(A).length > 1 || fieldOf(B).length > 1) return null;
  const a = withPending(state, "A"), b = withPending(state, "B");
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

// Side k's creature in front, its HP less what's still to come to it (pendingOn); itself when nothing is.
const withPending = (state: BattleState, k: SideKey): Combatant => {
  const f = activeOf(state.sides[k]), p = pendingOn(state, k);
  return p > 0 ? { ...f, hp: f.hp - p } : f;
};

// The race read with energy paid (Brain.energy): each side hits with the best move it can afford, round by
// round, and gets ENERGY_REGEN back, so a costly move can't be spammed and a creature low on energy hits
// softer. Blended with the free reading by `weight`.
export const PAID_RACE_CAP = 40; // hits worked out; past it, the last ten's average carries on
function paidHits(atk: Fighter, def: Fighter): number[] {
  const moves = atk.skills.filter((s) => !s.self).map((s) => ({ cost: s.energyCost, dmg: calcDamage(s, atk, def, false).damage }));
  const hits: number[] = [];
  let e = atk.energy;
  for (let i = 0; i < PAID_RACE_CAP; i++) {
    let best: { cost: number; dmg: number } | undefined;
    for (const m of moves) if (m.cost <= e && (!best || m.dmg > best.dmg)) best = m;
    hits.push(best?.dmg ?? 0);
    const left = e - (best?.cost ?? 0);
    e = Math.max(left, Math.min(MAX_ENERGY, left + ENERGY_REGEN)); // (battle.ts gainEnergy)
  }
  return hits;
}
// Hits needed to deal `hp`, and the damage of the first `n` hits, from a paidHits list.
function hitsFor(hits: number[], hp: number): number {
  let sum = 0;
  for (let i = 0; i < hits.length; i++) if ((sum += hits[i]) >= hp) return i + 1;
  const tail = hits.slice(-10).reduce((a, b) => a + b, 0) / 10;
  return tail > 0 ? hits.length + Math.ceil((hp - sum) / tail) : Infinity;
}
function damageOf(hits: number[], n: number): number {
  let sum = 0;
  for (let i = 0; i < Math.min(n, hits.length); i++) sum += hits[i];
  const tail = hits.slice(-10).reduce((a, b) => a + b, 0) / 10;
  return n > hits.length ? sum + (n - hits.length) * tail : sum;
}
function paidRaceEnd(state: BattleState, weight: number): Record<SideKey, number> | null {
  const free = raceEnd(state);
  if (!free) return null;
  const a = withPending(state, "A"), b = withPending(state, "B");
  const hA = paidHits(a, b), hB = paidHits(b, a);
  const aNeeds = hitsFor(hA, b.hp), bNeeds = hitsFor(hB, a.hp);
  if (!isFinite(aNeeds) && !isFinite(bNeeds)) return free;
  const aFirst = effectiveAgil(a) >= effectiveAgil(b);
  const aWins = aFirst ? aNeeds <= bNeeds : aNeeds < bNeeds;
  const paid = aWins
    ? { A: Math.max(1, a.hp - damageOf(hB, aNeeds - (aFirst ? 1 : 0))), B: 0 }
    : { A: 0, B: Math.max(1, b.hp - damageOf(hA, bNeeds - (aFirst ? 0 : 1))) };
  const paidW = { A: a.hp + (paid.A - a.hp) * RACE_WEIGHT, B: b.hp + (paid.B - b.hp) * RACE_WEIGHT };
  return { A: free.A + (paidW.A - free.A) * weight, B: free.B + (paidW.B - free.B) * weight };
}

// A cheap copy for imagined futures (no need to copy the log).
const scratch = (state: BattleState) => cloneBattle({ ...state, log: [] });

const greedy = (s: BattleState, k: SideKey) => aiChooseAction(s, k, { canSwap: true });

// How each side plays in the imagined futures: the greedy AI, or (Brain.imagine) imagined.
const playerFor = (t?: Thinking) => (t?.imagine ? imagined : greedy);

function fillReplacements(s: BattleState) {
  // (Until none's needed: one can be knocked out stepping in, onto caltrops or blood.)
  for (let k = s.needsReplacement[0]; k && !s.winner; k = s.needsReplacement[0]) sendInReplacement(s, k, aiChooseReplacement(s, k));
}

// Play `rounds` more rounds, both sides played alike.
function playOn(s: BattleState, rounds: number, t?: Thinking) {
  const play = playerFor(t);
  for (let d = 0; d < rounds && !s.winner; d++) {
    resolveRound(s, { A: play(s, "A"), B: play(s, "B") });
    fillReplacements(s);
  }
}

// Brain.imagine: the greedy AI's choice, then what a person would weigh against it, cheaply (no lookahead of
// its own: it runs inside every imagined future). Worth in damage: a setup move is worth what it adds over the
// next IMAGINE_ROUNDS of the race (no more than the race has left), less the hit it costs now.
export const IMAGINE_ROUNDS = 3;
function imagined(s: BattleState, k: SideKey): BattleAction {
  const base = greedy(s, k);
  if (base.kind !== "attack") return base;
  const side = s.sides[k], me = activeOf(side), foe = s.sides[other(k)], them = activeOf(foe);
  if (fieldOf(side).length > 1 || fieldOf(foe).length > 1) return base; // (an ambush pair: leave it to greedy)
  // Stacked against: step out to clear it, to its best matchup.
  if (stackedAgainst(me, them) && maySwap(s, k, them)) {
    let to = -1, best = matchupAdvantage(me, them);
    for (const i of swapTargets(side)) { const a = matchupAdvantage(side.team[i], them); if (a > best) { to = i; best = a; } }
    if (to >= 0) return { kind: "swap", to };
  }
  const moves = affordableSkills(me);
  const hit = (sk: (typeof moves)[number], a: Fighter, d: Fighter) => calcDamage(sk, a, d, false).damage;
  const baseSkill = moves.find((m) => m.name === base.skillName);
  if (!baseSkill) return base;
  const now = Math.min(hit(baseSkill, me, them), them.hp);
  const myRounds = Math.min(IMAGINE_ROUNDS, hitsToKo(me, them) - 1), theirRounds = Math.min(IMAGINE_ROUNDS, hitsToKo(them, me));
  const ladder = combatRules().ladders;
  let pick = base, bestWorth = 0;
  for (const m of moves) {
    const fx = m.effect;
    let worth = 0;
    if (fx?.kind === "empower" && ladder && myRounds > 0 && matchupAdvantage(me, them) >= 1) {
      const stacks = stacksOf(me, "boost");
      if (stacks >= ladder.buff.length - 1) continue;
      const up = { ...me, boost: { ...me.boost, [fx.style]: ladder.buff[stacks + 1] - 1 } };
      const best = (f: Fighter) => Math.max(0, ...moves.filter((x) => !x.self && x.type === fx.style).map((x) => hit(x, f, them)));
      worth = myRounds * (best(up) - best(me)) - now;
    } else if (fx?.kind === "weaken" && ladder && !fx.forceSwap && theirRounds > 0 && matchupAdvantage(me, them) < 1) {
      const stacks = Math.max(0, ...them.statuses.filter((x) => x.id === "weaken" && x.style === fx.style).map((x) => x.stacks ?? 1));
      if (stacks >= ladder.debuff.length - 1) continue;
      const down = { ...them, statuses: [...them.statuses.filter((x) => !(x.id === "weaken" && x.style === fx.style)), { id: "weaken", rounds: 3, loss: 1 - ladder.debuff[stacks + 1], style: fx.style, stacks: stacks + 1 }] };
      worth = theirRounds * (expectedDamage(them, me) - expectedDamage(down as Combatant, me)) * (fx.chance ?? 1) + Math.min(hit(m, me, them), them.hp) - now;
    }
    if (worth > bestWorth) { bestWorth = worth; pick = { kind: "attack", skillName: m.name }; }
  }
  // Energy: a costly hit that doesn't finish the foe, leaving it short for its next, gives way to a cheap one
  // nearly as good.
  if (pick === base && baseSkill.energyCost > ENERGY_REGEN && now < them.hp) {
    const left = me.energy - baseSkill.energyCost + ENERGY_REGEN;
    if (left < baseSkill.energyCost) {
      const cheap = moves.filter((m) => !m.self && m.energyCost <= ENERGY_REGEN).sort((a, b) => hit(b, me, them) - hit(a, me, them))[0];
      if (cheap && hit(cheap, me, them) >= 0.8 * now) pick = { kind: "attack", skillName: cheap.name };
    }
  }
  return pick;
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

function nudge(state: BattleState, key: SideKey, a: BattleAction, t?: Thinking): number {
  if (a.kind === "swap") return -SWAP_PENALTY - HAZARD_SWAP_WEIGHT * entryCost(state, key, a.to) * jitter();
  if (a.kind !== "attack") return 0;
  let n = 0;
  const me = activeOf(state.sides[key]), run = me.streak;
  if (run?.move === a.skillName) n += RUN_BONUS * Math.min(run.hits, 8);
  const kind = me.skills.find((s) => s.name === a.skillName)?.effect?.kind;
  if (t?.ladders && kind) n += t.ladders * ladderNudge(state, key, kind);
  if (kind && DEBUFFS.includes(kind)) n += DEBUFF_BONUS * foeSwapChance(state, key) * jitter();
  if (t?.discipline && kind && (kind === "weaken" || kind === "seal" || kind === "soak") && threatened(me, activeOf(state.sides[other(key)]))) n += TACTICS.threatBonus;
  if (kind && HAZARDS.includes(kind)) {
    const foe = state.sides[other(key)];
    const benched = foe.team.filter((f, i) => f.hp > 0 && !fieldOf(foe).includes(i)).length;
    if (benched && !foe.ground?.some((g) => g.kind === kind)) n += HAZARD_LAY_BONUS * benched * jitter();
  }
  return n;
}

// Brain.ladders. Stat changes stack (engine.ts STAT_LADDERS) and all go when a creature swaps out, so:
// - a buff is worth stacking while it's winning its race and has a step left to climb (a swap would waste it);
// - a debuff is worth stacking on a foe that outlasts it (a wall), unless the foe looks about to swap;
// - stacked against itself (a weaken of two steps, or the foe's buff of two), it thinks of swapping out to clear it.
export const LADDER_BUFF = 0.03;
export const LADDER_DEBUFF = 0.03;
const stacksOf = (f: Combatant, id: string) => Math.max(0, ...f.statuses.filter((s) => s.id === id).map((s) => s.stacks ?? 1));
export function stackedAgainst(me: Combatant, them: Combatant): boolean {
  return stacksOf(me, "weaken") >= 2 || stacksOf(them, "boost") >= 2;
}
function ladderNudge(state: BattleState, key: SideKey, kind: string): number {
  const me = activeOf(state.sides[key]), them = activeOf(state.sides[other(key)]);
  const adv = matchupAdvantage(me, them);
  if (kind === "empower") return stacksOf(me, "boost") < 3 && adv >= 1.2 ? LADDER_BUFF : 0;
  if (kind === "weaken" || kind === "soak") return stacksOf(them, "weaken") < 3 && adv < 1 ? LADDER_DEBUFF * (1 - foeSwapChance(state, key)) : 0;
  return 0;
}

// Brain.readSwap: how likely the foe looks to swap out now, and to which (its best matchup: the wall).
function swapThreat(state: BattleState, key: SideKey): number {
  const foeKey = other(key), me = activeOf(state.sides[key]), them = activeOf(state.sides[foeKey]);
  if (state.sides[foeKey].boss || !maySwap(state, foeKey, me)) return 0;
  return Math.min(0.8, foeSwapChance(state, key) + (matchupAdvantage(them, me) < 1 ? 0.4 : 0.1));
}
function wallFor(state: BattleState, key: SideKey): number {
  const foe = state.sides[other(key)], me = activeOf(state.sides[key]);
  let best = -1, bestAdv = -Infinity;
  for (const i of swapTargets(foe)) {
    const adv = matchupAdvantage(foe.team[i], me);
    if (adv > bestAdv) { best = i; bestAdv = adv; }
  }
  return best;
}

// mix (Brain.mix): among the options within this of the best, one at random, so a player can't read it every time.
// (mixable: which options may be picked that way; the rest only when they're the best. The AIs mix between hits, so
// a move that does nothing now is never played by chance.)
function pickBest<T>(options: T[], score: (o: T) => number, noise: number, mix = 0, mixable: (o: T) => boolean = () => true): T {
  const scored = options.map((o) => ({ o, v: score(o) + (Math.random() - 0.5) * 2 * noise }));
  const top = Math.max(...scored.map((x) => x.v));
  const best = scored.find((x) => x.v === top)!;
  const near = mix > 0 ? scored.filter((x) => x === best || (x.v >= top - mix && mixable(x.o) && mixable(best.o))) : [best];
  return near[Math.floor(Math.random() * near.length)].o;
}

function think(state: BattleState, key: SideKey, t: Thinking): BattleAction {
  const options = candidates(state, key, t);
  if (options.length === 1) return options[0];
  const depth = Math.min(t.depth, MAX_DEPTH);
  // (readSwap: half its futures have the foe swapping to its wall, weighed by how likely that looks.)
  const threat = t.readSwap ? t.readSwap * swapThreat(state, key) : 0;
  const wall = threat > 0 ? wallFor(state, key) : -1;
  return pickBest(options, (action) => {
    let stay = 0, swapped = 0, nStay = 0, nSwap = 0;
    for (let r = 0; r < t.rollouts; r++) {
      const s = scratch(state);
      const guard = wall >= 0 && r % 2 === 1;
      const theirs: BattleAction = guard ? { kind: "swap", to: wall } : playerFor(t)(s, other(key));
      resolveRound(s, key === "A" ? { A: action, B: theirs } : { A: theirs, B: action });
      fillReplacements(s);
      playOn(s, depth - 1, t);
      const v = evaluate(s, key, t);
      if (guard) { swapped += v; nSwap++; } else { stay += v; nStay++; }
    }
    const value = nSwap ? (1 - threat) * (stay / nStay) + threat * (swapped / nSwap) : stay / nStay;
    return value + nudge(state, key, action, t);
  }, t.noise, t.mix, (a) => a.kind === "attack" && (activeOf(state.sides[key]).skills.find((x) => x.name === a.skillName)?.damage ?? 0) > 0);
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
      playOn(s, Math.min(t.depth, MAX_DEPTH), t);
      total += evaluate(s, key, t);
    }
    return total / t.rollouts;
  }, t.noise);
}
