// tests/aiSim.test.ts — the AI sims' harness (lib/sim), and their worker: scripts/ai-sim.mjs (npm run sim:ai) runs
// this file on every core with AI_SIM set to a job (JSON). Each job writes one compact JSON file; no battle is logged.
import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import {
  BANDS, BOX_ARMOUR, BOX_WEAPONS, TEAM_SIZE, buildCreature, buildTeam, dice, itemsOf, movePool, pickMoves, play, rollBox, shuffled, speciesOf, toFighter,
  type Band, type Box, type Build, type Rng, type Uses,
} from "../lib/sim/teamSim";
import { RECIPES } from "../lib/sim/recipes";
import { CREATURE_BY_ID, hasSteadyMove, canLearnFromCodex, type Skill } from "../lib/creatures/creatureData";
import { THINKING, type AiLevel, type Brain } from "../lib/combat/thinkingAi";

type Job = { stage: "screen" | "evolve" | "recipes" | "finals" | "brains"; band: number; seed: number; n: number; out: string; teams?: string; shard?: number; shards?: number };
const job: Job | null = process.env.AI_SIM ? JSON.parse(process.env.AI_SIM) : null;

describe.skipIf(!!job)("the AI sims' harness", () => {
  it("the box is 50 weapons and 200 armour pieces of each of the band's rarities", () => {
    for (const b of BANDS) {
      const box = rollBox(b, dice(1));
      for (const r of b.rarities) {
        expect(box.weapons.filter((x) => x.rarity === r)).toHaveLength(BOX_WEAPONS);
        expect(box.armour.filter((x) => x.rarity === r)).toHaveLength(BOX_ARMOUR);
      }
    }
  });
  it("teams are five different creatures of the band, kitted from the box, nothing worn twice, with legal moves", () => {
    const bad: string[] = [];
    for (const b of BANDS) for (let seed = 1; seed <= 5; seed++) {
      const rng = dice(seed), box = rollBox(b, rng), team = buildTeam(b, box, rng);
      if (new Set(team.map((x) => x.id)).size !== TEAM_SIZE) bad.push(`band ${b.id}: a species twice`);
      if (itemsOf(team).size !== team.reduce((t, x) => t + 1 + x.armour.length, 0)) bad.push(`band ${b.id}: an item worn twice`);
      for (const x of team) {
        const t = CREATURE_BY_ID[x.id], f = toFighter(x);
        if (!b.rarities.includes(t.rarity as never) || f.level !== b.level) bad.push(`band ${b.id}: ${x.id} isn't in it`);
        if (x.armour.length !== 3) bad.push(`band ${b.id}: ${x.id} wears ${x.armour.length}`);
        if (x.moves.length !== 4 || new Set(x.moves).size !== 4 || f.skills.length !== 4) bad.push(`band ${b.id}: ${x.id} has ${x.moves}`);
        if (!hasSteadyMove(f.skills)) bad.push(`band ${b.id}: ${x.id} has no steady move`);
        for (const m of x.moves) if (!t.skills.some((s) => s.name === m) && !canLearnFromCodex(t, m)) bad.push(`${x.id} can't know ${m}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("a move that must be carried is, and a banned one isn't; the rest of the kit stays", () => {
    const b = BANDS[5], rng = dice(4), x = buildCreature(CREATURE_BY_ID.thunderhead, b, rollBox(b, rng), new Set(), rng), t = CREATURE_BY_ID[x.id], f = toFighter(x);
    expect(pickMoves(t, b, f, x.role, x.style, 7, ["Smoke Bomb"])).toContain("Smoke Bomb");
    expect(pickMoves(t, b, f, x.role, x.style, 7, [], (n) => n === "Zap")).not.toContain("Zap");
  });
});

// ── The worker ────────────────────────────────────────────────────
const AI: AiLevel = "hard";          // what the battles are judged on
const EVOLVE_AI: AiLevel = "normal"; // the team search, about four times quicker
const ALLY_RESTS = 4; // (evolve) the best teams of a generation that carry on

const fighters = (t: Build[]) => t.map(toFighter);

// Random teams against random teams: one row a battle, for the script to fit what wins.
function screen(b: Band, rng: Rng, n: number) {
  const rows: { a: [string, string, string[]][]; b: [string, string, string[]][]; s: number; r: number }[] = [];
  const used: Record<string, [number, number]> = {}; // move -> [turns picked, turns its carrier acted]
  let box = rollBox(b, rng);
  const brief = (t: Build[]) => t.map((x): [string, string, string[]] => [x.id, x.role, x.moves]);
  for (let i = 0; i < n; i++) {
    if (i % 20 === 0) box = rollBox(b, rng);
    const A = buildTeam(b, box, rng), B = buildTeam(b, box, rng), uses: Uses = {};
    const { score, rounds } = play(fighters(A), fighters(B), AI, uses);
    rows.push({ a: brief(A), b: brief(B), s: score, r: rounds });
    for (const [k, team] of [["A", A], ["B", B]] as const) team.forEach((x, j) => {
      const acted = Object.entries(uses).filter(([key]) => key.startsWith(`${k}-${j}-`)).reduce((t, [, v]) => t + v, 0);
      for (const m of x.moves) { const u = (used[m] ??= [0, 0]); u[0] += uses[`${k}-${j}-${m}`] ?? 0; u[1] += acted; }
    });
  }
  return { rows, used };
}

// A search of its own per worker: teams play fresh random ones and each other; the best carry on, changed a little.
function evolve(b: Band, rng: Rng, n: number) {
  const POP = 10, GAMES = 10, box = rollBox(b, rng);
  const change = (t: Build[]): Build[] => {
    const i = Math.floor(rng() * t.length), keep = t.filter((_, j) => j !== i), roll = rng();
    if (roll < 0.15) return shuffled(t, rng);             // a new order (who leads)
    const taken = itemsOf(keep);
    if (roll < 0.5) { const x = buildCreature(CREATURE_BY_ID[t[i].id], b, box, taken, rng); return t.map((y, j) => (j === i ? x : y)); } // the same creature, kitted afresh
    const grown = buildTeam(b, box, rng, keep), x = grown[grown.length - 1];
    return t.map((y, j) => (j === i ? x : y));            // another creature in its place
  };
  type Entry = { team: Build[]; w: number; g: number };
  let pop: Entry[] = Array.from({ length: POP }, () => ({ team: buildTeam(b, box, rng), w: 0, g: 0 }));
  for (let gen = 0; gen < n; gen++) {
    const tops = pop.slice(0, ALLY_RESTS).filter((e) => e.g > 0);
    for (const e of pop) for (let g = 0; g < GAMES; g++) {
      const rival = tops.length && g % 2 ? tops[Math.floor(rng() * tops.length)] : null;
      const foe = rival && rival !== e ? rival.team : buildTeam(b, box, rng);
      e.w += play(fighters(e.team), fighters(foe), EVOLVE_AI).score; e.g++;
    }
    // (A team that's carried on is judged on every game it has played, shrunk towards even.)
    pop.sort((x, y) => (y.w + 5) / (y.g + 10) - (x.w + 5) / (x.g + 10));
    if (gen < n - 1) pop = [...pop.slice(0, ALLY_RESTS), ...Array.from({ length: POP - ALLY_RESTS }, () => ({ team: change(pop[Math.floor(rng() * ALLY_RESTS)].team), w: 0, g: 0 }))];
  }
  return pop.filter((e) => e.g >= GAMES * 2).slice(0, 2).map((e) => ({ team: e.team, w: e.w, g: e.g }));
}

// Each combo, four ways on the same creatures, gear and foes.
function recipes(b: Band, rng: Rng, n: number) {
  const out: Record<string, { n: number; arms: [number, number, number, number]; gain: number; gain2: number; inter: number; inter2: number }> = {};
  const all = speciesOf(b);
  for (const r of RECIPES) {
    const options: { i: string; j: string; x: Skill; y: Skill }[] = [];
    for (const p of all) for (const q of all) if (r.solo ? p === q : p !== q)
      for (const x of movePool(p, b).filter(r.a)) for (const y of movePool(q, b).filter(r.b))
        if (x.name !== y.name && !(r.solo && x.effect?.kind === "empower" && x.effect.style !== y.type)) options.push({ i: p.id, j: q.id, x, y });
    if (!options.length) continue;
    const o = (out[r.id] = { n: 0, arms: [0, 0, 0, 0], gain: 0, gain2: 0, inter: 0, inter2: 0 });
    for (let k = 0; k < n; k++) {
      const c = options[Math.floor(rng() * options.length)], box: Box = rollBox(b, rng), taken = new Set<string>();
      const X = buildCreature(CREATURE_BY_ID[c.i], b, box, taken, rng), Y = r.solo ? X : buildCreature(CREATURE_BY_ID[c.j], b, box, taken, rng);
      const team = buildTeam(b, box, rng, r.solo ? [X] : [X, Y]), foe = fighters(buildTeam(b, box, rng));
      const ban = (f: (m: Skill) => boolean, id: string) => { const names = new Set(movePool(CREATURE_BY_ID[id], b).filter(f).map((m) => m.name)); return (m: string) => names.has(m); };
      const seed = Math.floor(rng() * 2 ** 31), f = team.map(toFighter);
      const kit = (with_: [boolean, boolean]) => team.map((z, at) => {
        const isX = z.id === c.i, isY = z.id === c.j;
        if (!isX && !isY) return f[at];
        const must = [...(isX && with_[0] ? [c.x.name] : []), ...(isY && with_[1] ? [c.y.name] : [])];
        const bx = ban(r.a, z.id), by = ban(r.b, z.id);
        return toFighter({ ...z, moves: pickMoves(CREATURE_BY_ID[z.id], b, f[at], z.role, z.style, seed, must, (m) => (isX && bx(m)) || (isY && by(m))) });
      });
      const s = ([[true, true], [true, false], [false, true], [false, false]] as [boolean, boolean][]).map((w) => play(kit(w), foe, AI).score);
      s.forEach((v, q) => (o.arms[q] += v));
      const gain = s[0] - s[3], inter = s[0] - s[1] - s[2] + s[3];
      o.n++; o.gain += gain; o.gain2 += gain * gain; o.inter += inter; o.inter2 += inter * inter;
    }
  }
  return out;
}

// The best teams found: against fresh random teams, each other, and with each member swapped for a random one.
function finals(b: Band, rng: Rng, n: number) {
  const teams: Build[][] = JSON.parse(readFileSync(job!.teams!, "utf8")), f = teams.map(fighters);
  const field = teams.map(() => [0, 0]), duels = teams.map(() => teams.map(() => [0, 0])), without = teams.map((t) => t.map(() => [0, 0])), used: Record<string, [number, number]>[] = teams.map(() => ({}));
  for (let k = 0; k < n; k++) {
    const box = rollBox(b, rng);
    teams.forEach((t, i) => {
      const uses: Uses = {}, foe = fighters(buildTeam(b, box, rng));
      field[i][0] += play(f[i], foe, AI, uses).score; field[i][1]++;
      t.forEach((x, j) => {
        const acted = Object.entries(uses).filter(([key]) => key.startsWith(`A-${j}-`)).reduce((s, [, v]) => s + v, 0);
        for (const m of x.moves) { const u = (used[i][`${x.id}/${m}`] ??= [0, 0]); u[0] += uses[`A-${j}-${m}`] ?? 0; u[1] += acted; }
      });
      // One member (in turn) swapped for a random creature, against the same foe.
      const j = k % TEAM_SIZE, keep = t.filter((_, q) => q !== j);
      let sub = t[j];
      while (sub.id === t[j].id) sub = buildTeam(b, box, rng, keep).at(-1)!;
      const r = play(t.map((x, q) => toFighter(q === j ? sub : x)), foe, AI).score;
      without[i][j][0] += r; without[i][j][1]++;
    });
    // (Every pair in turn, a battle in three rounds of the field.)
    for (let i = 0; i < teams.length; i++) for (let j = i + 1; j < teams.length; j++) if ((i + j + k) % 3 === 0) {
      const s = play(f[i], f[j], AI).score;
      duels[i][j][0] += s; duels[i][j][1]++; duels[j][i][0] += 1 - s; duels[j][i][1]++;
    }
  }
  return { field, duels, without, used };
}

// Phase (b): each brain setting against today's hard AI, on the same two random teams with sides swapped (so the
// teams' luck cancels). Points are the brain's: 1 a win, 0.5 a draw.
// (The first trial, 2026-12-11: reads swaps, pays energy, plays ladders one at a time, all three, and Master.
// sims/brains-full. Now the imagined futures played like people, BRAINS_RUN 2.)
export const BRAIN_TRIALS: Brain[] = [
  { ...THINKING.hard, name: "all three", readSwap: 1, energy: 1, ladders: 1 },
  { ...THINKING.hard, name: "imagines", imagine: true },
  { ...THINKING.hard, name: "imagines + all three", imagine: true, readSwap: 1, energy: 1, ladders: 1 },
  { ...THINKING.master, name: "master imagines + all three", imagine: true, readSwap: 1, energy: 1, ladders: 1 },
];
function brains(b: Band, rng: Rng, n: number) {
  const out: Record<string, { games: number; points: number; rounds: number }> = {};
  let box = rollBox(b, rng);
  for (let i = 0; i < n; i++) {
    if (i % 5 === 0) box = rollBox(b, rng);
    const A = fighters(buildTeam(b, box, rng)), B = fighters(buildTeam(b, box, rng));
    for (const br of BRAIN_TRIALS) {
      const o = (out[br.name] ??= { games: 0, points: 0, rounds: 0 });
      const g1 = play(A, B, br, undefined, AI), g2 = play(A, B, AI, undefined, br);
      o.games += 2; o.points += g1.score + (1 - g2.score); o.rounds += g1.rounds + g2.rounds;
    }
  }
  return out;
}

it.skipIf(!job)("sim job", () => {
  const b = BANDS.find((x) => x.id === job!.band)!, rng = dice(job!.seed);
  Math.random = dice(job!.seed + 1);
  const t0 = Date.now();
  const result = { screen, evolve, recipes, finals, brains }[job!.stage](b, rng, job!.n);
  writeFileSync(job!.out + ".part", JSON.stringify({ job, ms: Date.now() - t0, result }));
  renameSync(job!.out + ".part", job!.out);
}, 36_000_000);
