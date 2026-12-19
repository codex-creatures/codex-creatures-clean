// scripts/pvp-rivals.mjs (npm run pvp:rivals)
// Plays the ranked ladder's simulated rivals (all fifteen, or RIVALS_TO_PLAY) through the game
// (lib/pvp/rivalSim.ts), each in its own process side by side (the Gold
// band plays with the Hard AI, so it takes a while: about 20 minutes; the champions longer), then
// writes the Silver band to
// lib/pvp/rivals.json and the Gold band to lib/pvp/rivals-gold.json. Run it
// after a balance change that should reach them.
// (The playing is done by tests/rivalSim.test.ts, which can read the game's TypeScript.)

import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

// RIVAL_REBUILD=1: each played afresh without the boosts and regeared, written to lib/pvp/rivals-rebuilt.json only
// (the live files untouched; tests/rivalSim.test.ts).
const REBUILD = !!process.env.RIVAL_REBUILD;
const PARTS = REBUILD ? "lib/pvp/.rival-parts-rebuilt" : "lib/pvp/.rival-parts";
const OUT = REBUILD ? "lib/pvp/rivals-rebuilt.json" : "lib/pvp/rivals-gold.json";
// (lib/pvp/rivalSim.ts RIVAL_NAMES and GOLD_NAMES)
const ALL = ["Blaze", "Cinder", "Dusk", "Ember", "Frost", "Gale", "Hollow", "Ash", "Bramble", "Crag", "Drift", "Flint", "Grim", "Haze", "Onyx"];
// RIVALS_TO_PLAY=Crag,Drift plays only those; the rest stay as the repo has them. RIVAL_BOOST=1: instead of
// playing them again, gives each as it is the boost (lib/pvp/rivalSim.ts boostRival: Hydra-chest gear and creatures).
// RIVAL_CODEX=1: each as it is gets 50 random codexes and kits itself for PvP (codexBoostRival).
// RIVAL_REGEAR=1: each as it is picks its gear again from what it owns, by role and style (regearRival).
const NAMES = process.env.RIVALS_TO_PLAY ? process.env.RIVALS_TO_PLAY.split(",") : ALL;
const vitest = (filter) => ["vitest", "run", "tests/rivalSim.test.ts", "-t", `"${filter}"`];

if (REBUILD) rmSync(OUT, { force: true });
rmSync(PARTS, { recursive: true, force: true });
const play = (name) => new Promise((done) => {
  const p = spawn("npx", vitest("plays one rival"), { stdio: "inherit", shell: true, env: { ...process.env, WRITE_RIVALS: "part", RIVAL_ONLY: name } });
  p.on("exit", () => done());
});
await Promise.all(NAMES.map(play));
// (Judged by the parts written: a long run can end with Vitest timing out on its own reporting, harmlessly.)
const missing = NAMES.filter((n) => !existsSync(`${PARTS}/${n.toLowerCase()}.json`));
if (missing.length) { console.error(`not played: ${missing.join(", ")}`); process.exit(1); }
const r = spawnSync("npx", vitest("writes the rivals"), { stdio: "inherit", shell: true, env: { ...process.env, WRITE_RIVALS: "all" } });
process.exit(existsSync(OUT) ? 0 : r.status ?? 1);
