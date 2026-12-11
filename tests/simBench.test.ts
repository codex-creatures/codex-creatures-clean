// tests/simBench.test.ts — the sim benchmark's worker (scripts/sim-bench.mjs runs it, once alone and then on every spare core
// side by side): SIM_BENCH_N full 5v5 battles, Epics at Lv 20 in Epic gear, the hard AI on both sides, timed. Only when asked
// (SIM_BENCH=1): it prints one line, "BENCH <battles> <ms> <rounds>", for the script to add up.
import { it } from "vitest";
import { createBattle, resolveRound, sendInReplacement } from "../lib/combat/battle";
import { chooseAiAction, chooseAiReplacement } from "../lib/combat/thinkingAi";
import { makeEnemy, enemyFighter } from "../lib/dungeon/run";

const N = Number(process.env.SIM_BENCH_N ?? 40);
it.skipIf(process.env.SIM_BENCH !== "1")("sim benchmark", () => {
  const team = () => Array.from({ length: 5 }, () => enemyFighter(makeEnemy("epic", "epic", [], Math.random, 20)));
  const t0 = Date.now();
  let rounds = 0;
  for (let i = 0; i < N; i++) {
    const s = createBattle(team(), team());
    while (!s.winner && s.round < 200) {
      resolveRound(s, { A: chooseAiAction(s, "A", "hard"), B: chooseAiAction(s, "B", "hard") });
      for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "hard"));
    }
    rounds += s.round;
  }
  console.log(`BENCH ${N} ${Date.now() - t0} ${rounds}`);
}, 3_600_000);
