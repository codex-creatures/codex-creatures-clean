// scripts/pvp-rivals.mjs (npm run pvp:rivals; npm run pvp:rivals -- gold)
// Plays the ranked ladder's simulated rivals through the game and writes
// their rosters (lib/pvp/rivalSim.ts): the Silver band's seven to
// lib/pvp/rivals.json, or with "gold" the Gold band's eight to
// lib/pvp/rivals-gold.json, each Gold rival in its own process side by side
// (they play with the Hard AI, so they take a while), then places all fifteen
// afresh (rivalSim.ts placeRivals), writing both files' ratings. Run it after a balance
// change that should reach them.
// (The playing is done by tests/rivalSim.test.ts, which can read the game's TypeScript.)

import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

const vitest = (env, filter) => ["vitest", "run", "tests/rivalSim.test.ts", "-t", filter];
const gold = process.argv.includes("gold");

if (!gold) {
  const r = spawnSync("npx", vitest({}, "writes"), { stdio: "inherit", shell: true, env: { ...process.env, WRITE_RIVALS: "silver" } });
  process.exit(r.status ?? 1);
}

const NAMES = ["Ash", "Bramble", "Crag", "Drift", "Flint", "Grim", "Haze", "Onyx"]; // (lib/pvp/rivalSim.ts GOLD_NAMES)
rmSync("lib/pvp/.gold-parts", { recursive: true, force: true });
const play = (name) => new Promise((done) => {
  const p = spawn("npx", vitest({}, "\"plays one Gold rival\""), { stdio: "inherit", shell: true, env: { ...process.env, WRITE_RIVALS: "gold-part", RIVAL_ONLY: name } });
  p.on("exit", (code) => done(code ?? 1));
});
await Promise.all(NAMES.map(play));
// (Judged by the parts written: a long run can end with Vitest timing out on its own reporting, harmlessly.)
const missing = NAMES.filter((n) => !existsSync(`lib/pvp/.gold-parts/${n.toLowerCase()}.json`));
if (missing.length) { console.error(`not played: ${missing.join(", ")}`); process.exit(1); }
const r = spawnSync("npx", vitest({}, "writes"), { stdio: "inherit", shell: true, env: { ...process.env, WRITE_RIVALS: "gold" } });
process.exit(r.status ?? 1);
