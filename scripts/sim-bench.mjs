// scripts/sim-bench.mjs — how fast this machine runs the game's battle sims (npm run sim:bench). It runs the same standard
// battles (tests/simBench.test.ts: 5v5 Epics at Lv 20, the hard AI both sides) once on one core, then side by side on every
// spare core, and prints battles per second with the machine's cores and memory, to compare machines before a big sim run
// (docs/ai-sim-plan.md). Options: SIM_BENCH_N battles a worker (default 40), SIM_BENCH_WORKERS (default: cores − 1).
import { spawn } from "node:child_process";
import os from "node:os";

const N = Number(process.env.SIM_BENCH_N ?? 40);
const cores = os.cpus().length;
const workers = Number(process.env.SIM_BENCH_WORKERS ?? Math.max(1, cores - 1));
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

function worker() {
  return new Promise((resolve) => {
    const p = spawn(`${npx} vitest run tests/simBench.test.ts`, { env: { ...process.env, SIM_BENCH: "1", SIM_BENCH_N: String(N) }, shell: true });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", () => {
      const m = out.match(/BENCH (\d+) (\d+) (\d+)/);
      resolve(m ? { battles: +m[1], ms: +m[2], rounds: +m[3] } : { battles: 0, ms: 0, rounds: 0, error: out.slice(-400) });
    });
  });
}

const gb = (b) => (b / 1e9).toFixed(1) + " GB";
console.log(`Machine: ${os.cpus()[0].model}, ${cores} cores, ${gb(os.totalmem())} RAM (${gb(os.freemem())} free), Node ${process.version}`);
console.log(`Battles: 5v5, Epics Lv 20 in Epic gear, hard AI both sides; ${N} per worker.`);

const one = await worker();
if (!one.battles) { console.log("The single run failed:\n" + one.error); process.exit(1); }
const solo = one.battles / (one.ms / 1000);
console.log(`One core:   ${solo.toFixed(2)} battles/s (${one.battles} in ${(one.ms / 1000).toFixed(1)} s, ${(one.rounds / one.battles).toFixed(1)} rounds each)`);

const t0 = Date.now();
const many = await Promise.all(Array.from({ length: workers }, worker));
const wall = (Date.now() - t0) / 1000, done = many.reduce((t, r) => t + r.battles, 0), failed = many.filter((r) => !r.battles).length;
console.log(`${workers} side by side: ${(done / wall).toFixed(2)} battles/s (${done} in ${wall.toFixed(1)} s${failed ? `, ${failed} workers failed` : ""}), free memory after: ${gb(os.freemem())}`);
console.log(`So 10,000 battles would take about ${Math.round(10000 / (done / wall) / 60)} minutes here.`);
