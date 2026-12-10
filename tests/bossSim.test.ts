// tests/bossSim.test.ts: boss win rates, to tune the bosses' HP % (BOSS_HP_PCT, lib/creatures/creatureData.ts)
// and how much tougher each fights (BOSS_TOUGHER, lib/creatures/bosses.ts). Slow (about 1 s a fight) and
// only run when asked:
//   SIM_BOSS=minotaur SIM_N=60 SIM_T=1x1,1.5x1.5 npx vitest run tests/bossSim.test.ts
// SIM_T: the toughness settings to try, each HPxDAMAGE (1x1 is the bosses' parts as they are, before
// BOSS_TOUGHER). "before" takes the creatures' HP % back off. SIM_L: the party's level (missing: the boss's);
// SIM_R: the party's rarities, comma separated (missing: the case's); SIM_G: their gear's rarity. SIM_BIG=1: both sides under the
// PvP lab's Big moves (app/lab/pvp/rules.ts toBigMoves: powers 5–150, HP ×1.5, races ×2 / ×0.5 not stacking), for the bosses' retune.
// One boss at a time: three at once ran the laptop out of memory (2026-11-25).
import { it } from "vitest";
import { createBattle, resolveRound, sendInReplacement } from "../lib/combat/battle";
import { chooseAiAction, chooseAiReplacement } from "../lib/combat/thinkingAi";
import { bossTeam, BOSS_TOUGHER } from "../lib/creatures/bosses";
type BossKind = Parameters<typeof bossTeam>[0];
import { makeEnemy, enemyFighter, bossLevel } from "../lib/dungeon/run";
import type { Rarity } from "../lib/types";
import { toBigMoves } from "../app/lab/pvp/rules";
import type { Fighter } from "../lib/combat/engine";
const BIG = process.env.SIM_BIG === "1";
const big = (f: Fighter): Fighter => (BIG ? toBigMoves(f) : f);

const N = Number(process.env.SIM_N ?? 120);
const CASES: { kind: BossKind; dungeon: 1 | 2 | 3 | 4; size: number; rarity: Rarity[]; gear: Rarity }[] = [
  { kind: "cyclops", dungeon: 1, size: 3, rarity: ["rare"], gear: "rare" },
  { kind: "hydra", dungeon: 2, size: 3, rarity: ["epic", "rare"], gear: "epic" },
  { kind: "minotaur", dungeon: 4, size: 5, rarity: ["epic"], gear: "epic" },
  { kind: "broodmother", dungeon: 3, size: 5, rarity: ["epic"], gear: "epic" },
];
const LEVEL = process.env.SIM_L ? Number(process.env.SIM_L) : undefined;
const RARITY = process.env.SIM_R?.split(",") as Rarity[] | undefined;
const GEAR = process.env.SIM_G as Rarity | undefined;

function rate(c: (typeof CASES)[number], hpPct: boolean, tougher: { hp: number; damage: number }) {
  let wins = 0, rounds = 0;
  const L = bossLevel(c.dungeon), rarity = RARITY ?? c.rarity;
  for (let i = 0; i < N; i++) {
    const A = Array.from({ length: c.size }, (_, j) => {
      const f = enemyFighter(makeEnemy(rarity[j % rarity.length], GEAR ?? c.gear, [], Math.random, LEVEL ?? L));
      if (!hpPct) { const hp = Math.round(f.maxHp / (1 + (f.proficiency.hp ?? 0) / 100)); f.hp = hp; f.maxHp = hp; }
      return f;
    });
    const s = createBattle(A.map(big), bossTeam(c.kind, L, tougher).map(big), {}, c.kind);
    let r = 0;
    while (!s.winner && r++ < 400) {
      resolveRound(s, { A: chooseAiAction(s, "A", "hard"), B: { kind: "pass" } });
      for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "hard"));
    }
    if (s.winner === "A") wins++;
    rounds += s.round;
  }
  return `${Math.round((100 * wins) / N)}% (${Math.round(rounds / N)} rounds)`;
}

const ONLY = process.env.SIM_BOSS;
it.skipIf(!!ONLY)("boss sims run only when asked (SIM_BOSS)", () => {});
const TRY = (process.env.SIM_T ?? "1x1").split(",").map((t) => { const [hp, damage] = t.split("x").map(Number); return { hp, damage }; });
for (const c of CASES) if (ONLY === c.kind || ONLY === "all") it("boss sim " + c.kind, () => {
  const t0 = Date.now();
  const row = TRY.map((t) => `${t.hp}x${t.damage}: ${rate(c, true, t)}`);
  const now = BOSS_TOUGHER[c.kind];
  console.log(`SIM${BIG ? " BIG" : ""} ${c.kind} L${bossLevel(c.dungeon)} party L${LEVEL ?? bossLevel(c.dungeon)} ${(RARITY ?? c.rarity).join("/")} in ${GEAR ?? c.gear} n=${N}: ${row.join("  |  ")}  (now ${now.hp}x${now.damage}; ${Math.round((Date.now() - t0) / 1000)}s)`);
}, 3600000);
