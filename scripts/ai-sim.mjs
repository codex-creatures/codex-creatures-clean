// scripts/ai-sim.mjs — the AI sims (docs/ai-sim-plan.md, phase a): npm run sim:ai, in the background. For each of the
// six bands it plays random teams, searches for strong ones, tests combos and checks the best, on every spare core
// (tests/aiSim.test.ts is the worker), then writes sims/<run>/report.md, the one file to read. Stopped half-way, it
// carries on where it was. Options: --run=name, --tiny (a quick check), --bands=1,2, --workers=N.
// --brains (phase b): instead, each of the brain's settings plays today's hard AI (sims/<run>/report.md).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d;
const tiny = process.argv.includes("--tiny");
const brainsOnly = process.argv.includes("--brains");
const RUN = arg("run", (brainsOnly ? "brains-" : "") + (tiny ? "tiny" : "full")), DIR = path.resolve("sims", RUN);
const WORKERS = Number(arg("workers", Math.max(1, os.cpus().length - 1)));
const BANDS = arg("bands", "1,2,3,4,5,6").split(",").map(Number);
const SHARDS = tiny ? 3 : 15;
// Battles a shard (evolve: generations; recipes: trials of each combo, four battles each; finals: rounds).
const SIZE = tiny ? { screen: 8, evolve: 2, recipes: 1, finals: 2, brains: 1 } : { screen: 300, evolve: 6, recipes: 5, finals: 16, brains: 12 };
const BAND_NAME = { 1: "Lv 5, up to Uncommon", 2: "Lv 10, Rare", 3: "Lv 15, Rare and Epic", 4: "Lv 20, Epic", 5: "Lv 30, Epic and Legendary", 6: "Lv 50, Legendary" };
mkdirSync(DIR, { recursive: true });
try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* it only keeps the machine usable */ }

// While it runs (and only then), Windows mustn't go to sleep. No setting is changed: it ends with this script.
if (process.platform === "win32") {
  const ps = "$t = Add-Type -PassThru -Name K -Namespace W -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id " + process.pid + " -ErrorAction SilentlyContinue) { [void]$t::SetThreadExecutionState([uint32]2147483649); Start-Sleep 30 }";
  const p = spawn("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { windowsHide: true, stdio: ["ignore", "ignore", "inherit"] });
  p.on("error", () => {});
  p.unref();
}

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const T0 = Date.now();
const status = (text) => { const line = `${new Date().toISOString().slice(11, 19)} (${Math.round((Date.now() - T0) / 60000)} min) ${text}`; writeFileSync(path.join(DIR, "status.txt"), line + "\n"); console.log(line); };

function worker(job) {
  return new Promise((resolve) => {
    if (existsSync(job.out)) return resolve(true);
    const p = spawn(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "tests/aiSim.test.ts", "--pool=forks", "--poolOptions.forks.singleFork"], { env: { ...process.env, AI_SIM: JSON.stringify(job) }, windowsHide: true });
    let tail = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (tail = (tail + d).slice(-1500)));
    p.on("close", () => { const ok = existsSync(job.out); if (!ok) writeFileSync(job.out + ".error.txt", tail); resolve(ok); });
  });
}
async function stage(name, band, extra = {}) {
  const jobs = Array.from({ length: SHARDS }, (_, i) => ({ stage: name, band, seed: 20261211 + band * 100000 + { screen: 1, evolve: 2, recipes: 3, finals: 4, brains: 5 }[name] * 10000 + i * 17, n: SIZE[name], out: path.join(DIR, `b${band}-${name}-${i}.json`), ...extra }));
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(WORKERS, SHARDS) }, async () => { for (let j = queue.shift(); j; j = queue.shift()) if (!(await worker(j))) await worker(j); }));
  const done = jobs.filter((j) => existsSync(j.out)).map((j) => read(j.out).result);
  if (done.length < SHARDS) status(`band ${band} ${name}: ${SHARDS - done.length} of ${SHARDS} workers failed`);
  if (!done.length) throw new Error(`band ${band} ${name}: every worker failed (see ${DIR}/*.error.txt)`);
  return done;
}

// ── Reading the results ───────────────────────────────────────────
const pct = (x) => `${Math.round(x * 100)}%`;
const pts = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(1)}`;
const nice = (id) => id.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

// What each creature, role and move adds to a team's chance to win, all weighed together (a ridge regression on
// team A's parts less team B's), so a strong creature's moves don't take its credit.
function fit(rows) {
  const keys = new Map(), count = new Map(), idx = (k) => { if (!keys.has(k)) keys.set(k, keys.size); return keys.get(k); };
  const X = rows.map((r) => {
    const f = new Map(), put = (t, s) => t.forEach(([id, role, moves]) => [id, "role:" + role, ...moves.map((m) => "move:" + m)].forEach((k) => { f.set(idx(k), (f.get(idx(k)) ?? 0) + s); count.set(k, (count.get(k) ?? 0) + 1); }));
    put(r.a, 1); put(r.b, -1);
    return [...f].filter(([, v]) => v);
  });
  const w = new Float64Array(keys.size), e = Float64Array.from(rows, (r) => r.s - 0.5), cols = Array.from({ length: keys.size }, () => []);
  X.forEach((f, i) => f.forEach(([k, v]) => cols[k].push([i, v])));
  const RIDGE = 8;
  for (let it = 0; it < 60; it++) cols.forEach((c, k) => {
    let g = 0, h = RIDGE;
    for (const [i, v] of c) { g += v * (e[i] + w[k] * v); h += v * v; }
    const nw = g / h, d = nw - w[k];
    if (d) { for (const [i, v] of c) e[i] -= d * v; w[k] = nw; }
  });
  return { adds: [...keys].map(([k, i]) => ({ k, add: w[i], n: count.get(k) })), left: e };
}
// Pairs on one team that win more than their parts say. Half the battles find them, the other half check them.
function pairs(rows, left, partsOf, minN) {
  const acc = new Map();
  rows.forEach((r, i) => [[r.a, 1], [r.b, -1]].forEach(([t, s]) => {
    const seen = new Set();
    for (let p = 0; p < t.length; p++) for (let q = p + 1; q < t.length; q++) for (const x of partsOf(t[p])) for (const y of partsOf(t[q])) if (x !== y) seen.add([x, y].sort().join(" + "));
    for (const k of seen) { const a = acc.get(k) ?? [0, 0, 0, 0, 0, 0]; const h = (i % 2) * 3, v = left[i] * s; a[h]++; a[h + 1] += v; a[h + 2] += v * v; acc.set(k, a); }
  }));
  const z = (n, s, s2) => { const m = s / n, sd = Math.sqrt(Math.max(1e-9, s2 / n - m * m)); return [m, m / (sd / Math.sqrt(n))]; };
  return [...acc].filter(([, a]) => a[0] >= minN && a[3] >= minN).map(([k, a]) => { const [m, z1] = z(a[0], a[1], a[2]), [c, z2] = z(a[3], a[4], a[5]); return { k, found: m, z1, check: c, z2, n: a[0] + a[3] }; });
}
const topPairs = (list) => {
  const found = list.filter((p) => p.z1 >= 1.5).sort((a, b) => b.z1 - a.z1).slice(0, 12);
  return { tried: list.length, found: found.length, held: found.filter((p) => p.z2 >= 1.64).sort((a, b) => b.check - a.check).slice(0, 6) };
};

const allRecipes = {};
function report(band, scr, evo, rec, teams, fin) {
  const rows = scr.flatMap((r) => r.rows), { adds, left } = fit(rows), out = [`## Band ${band}: ${BAND_NAME[band]}`, ""];
  const by = (f) => adds.filter((a) => f(a.k)).sort((a, b) => b.add - a.add), min = rows.length / 100;
  const list = (xs) => xs.map((a) => `${nice(a.k.replace(/^(move|role):/, "").replace(/ /g, "_"))} ${pts(a.add)}`).join(", ");
  const cr = by((k) => !k.includes(":")), mv = by((k) => k.startsWith("move:")).filter((a) => a.n >= min), used = {};
  for (const s of scr) for (const [m, [u, t]] of Object.entries(s.used)) { const a = (used[m] ??= [0, 0]); a[0] += u; a[1] += t; }
  const rate = (m) => (used[m]?.[1] ? used[m][0] / used[m][1] : 0);
  out.push(`${rows.length} random battles, ${(rows.reduce((t, r) => t + r.r, 0) / rows.length).toFixed(0)} rounds each, ${pct(rows.filter((r) => r.s === 0.5).length / rows.length)} drawn.`);
  out.push(`Creatures (points of win chance each adds): ${list(cr.slice(0, 6))}; worst ${list(cr.slice(-3))}`);
  out.push(`Roles: ${list(by((k) => k.startsWith("role:")))}`);
  out.push(`Moves: ${list(mv.slice(0, 8))}; worst ${list(mv.slice(-5))}`);
  out.push(`Carried but hardly used (share of turns): ${mv.filter((a) => rate(a.k.slice(5)) < 0.04).sort((a, b) => b.n - a.n).slice(0, 8).map((a) => `${a.k.slice(5)} ${(rate(a.k.slice(5)) * 100).toFixed(1)}%`).join(", ") || "none"}`);
  for (const [title, parts, n] of [["Creature pairs", (c) => [c[0]], rows.length / 60], ["Move pairs", (c) => c[2], rows.length / 40]]) {
    const p = topPairs(pairs(rows, left, parts, n));
    out.push(`${title} beyond their parts (${p.found} promising of ${p.tried}; held up on the other half): ${p.held.map((x) => `${title[0] === "C" ? x.k.split(" + ").map(nice).join(" + ") : x.k} ${pts((x.found + x.check) / 2)} (check ${pts(x.check)}, n ${x.n})`).join("; ") || "none"}`);
  }
  // The best teams.
  const sum = (f) => fin.reduce((a, r) => { const v = f(r); return [a[0] + v[0], a[1] + v[1]]; }, [0, 0]), win = ([w, n]) => (n ? w / n : 0);
  const scored = teams.map((t, i) => ({ t, i, field: sum((r) => r.field[i]), duel: [0, 0].map((_, q) => teams.reduce((a, _x, j) => a + sum((r) => r.duels[i][j])[q], 0)) }))
    .sort((a, b) => win(b.field) + win(b.duel) - win(a.field) - win(a.duel));
  out.push("", "Best teams (against fresh random teams / against the other best teams):");
  for (const { t, i, field, duel } of scored.slice(0, 3)) {
    out.push(`- **${pct(win(field))} / ${pct(win(duel))}** (${field[1]} and ${duel[1]} battles)`);
    t.forEach((x, j) => {
      const wo = sum((r) => r.without[i][j]);
      const uses = x.moves.map((m) => { const u = sum((r) => r.used[i][`${x.id}/${m}`] ?? [0, 0]); return `${m} ${pct(win(u))}`; }).join(", ");
      const keys = x.armour.map((a) => a.armorKey), set = keys.every((k) => k === keys[0]) ? nice(keys[0]) + " set" : "mixed armour";
      out.push(`  - ${j === 0 ? "(leads) " : ""}${nice(x.id)}, ${x.role}${x.stone ? `, ${nice(x.stone)}` : ""}, ${nice(x.weapon.itemKey)}, ${set}: ${uses}; without it ${pct(win(wo))}`);
    });
  }
  const freq = {}, mvf = {}; teams.flat().forEach((x) => { freq[x.id] = (freq[x.id] ?? 0) + 1; x.moves.forEach((m) => (mvf[m] = (mvf[m] ?? 0) + 1)); });
  const often = (f, n) => Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k.includes("_") ? nice(k) : k} ${v}`).join(", ");
  out.push(`In the ${teams.length} best teams: ${often(freq, 8)}. Moves: ${often(mvf, 10)}`, "");
  for (const r of rec) for (const [id, o] of Object.entries(r)) { const a = (allRecipes[id] ??= { n: 0, arms: [0, 0, 0, 0], gain: 0, gain2: 0, inter: 0, inter2: 0 }); for (const k of ["n", "gain", "gain2", "inter", "inter2"]) a[k] += o[k]; o.arms.forEach((v, q) => (a.arms[q] += v)); }
  return out.join("\n");
}
function recipeReport() {
  const out = ["## Combos tested head on (every band together; same team, gear and foes)", "", "| Combo | Trials | Neither | Both | Whole gain | Beyond its parts (± 2 errors) |", "|---|---|---|---|---|---|"];
  for (const [id, o] of Object.entries(allRecipes).sort((a, b) => b[1].inter / b[1].n - a[1].inter / a[1].n)) {
    const m = o.inter / o.n, se = Math.sqrt(Math.max(0, o.inter2 / o.n - m * m) / o.n), g = o.gain / o.n, gs = Math.sqrt(Math.max(0, o.gain2 / o.n - g * g) / o.n);
    out.push(`| ${id} | ${o.n} | ${pct(o.arms[3] / o.n)} | ${pct(o.arms[0] / o.n)} | ${pts(g)} ± ${(gs * 200).toFixed(1)} | ${pts(m)} ± ${(se * 200).toFixed(1)} |`);
  }
  return out.join("\n");
}

// ── Phase (b): the brain's settings against the hard AI ──────────
if (brainsOnly) {
  const total = {}, rows = [];
  for (const b of BANDS) {
    status(`band ${b}: brains`);
    const res = await stage("brains", b), sum = {};
    for (const r of res) for (const [k, o] of Object.entries(r)) for (const t of [sum, total]) { const a = (t[k] ??= { games: 0, points: 0, rounds: 0 }); a.games += o.games; a.points += o.points; a.rounds += o.rounds; }
    rows.push([b, sum]);
    const line = (o) => { const p = o.points / o.games, se = Math.sqrt(p * (1 - p) / o.games); return `${pct(p)} ± ${Math.round(se * 200)} (${o.games})`; };
    const names = Object.keys(total);
    const out = [`# The brain's settings against today's hard AI (${RUN})`, "", "Win rate of the setting against hard, same teams both ways round (± 2 errors; games in brackets). 50% = no better.", "",
      `| Band | ${names.join(" | ")} |`, `|---|${names.map(() => "---").join("|")}|`,
      ...rows.map(([bb, s]) => `| ${BAND_NAME[bb]} | ${names.map((k) => (s[k] ? line(s[k]) : "")).join(" | ")} |`),
      `| **All** | ${names.map((k) => line(total[k])).join(" | ")} |`, "",
      `Average rounds a battle: ${names.map((k) => `${k} ${Math.round(total[k].rounds / total[k].games)}`).join(", ")}`, ""];
    writeFileSync(path.join(DIR, "report.md"), out.join("\n"));
  }
  status("done");
  process.exit(0);
}

// ── The run ───────────────────────────────────────────────────────
const parts = [];
for (const b of BANDS) {
  status(`band ${b}: random teams`);
  const scr = await stage("screen", b);
  status(`band ${b}: searching for teams`);
  const evo = await stage("evolve", b);
  status(`band ${b}: combos`);
  const rec = await stage("recipes", b);
  // The eight best found, no two of the same five creatures.
  const teamsFile = path.join(DIR, `b${b}-teams.json`), seen = new Set();
  if (!existsSync(teamsFile)) writeFileSync(teamsFile, JSON.stringify(evo.flat().sort((x, y) => (y.w + 5) / (y.g + 10) - (x.w + 5) / (x.g + 10)).filter((e) => { const k = e.team.map((x) => x.id).sort().join(); return !seen.has(k) && seen.add(k); }).slice(0, tiny ? 3 : 8).map((e) => e.team)));
  status(`band ${b}: the best teams`);
  const fin = await stage("finals", b, { teams: teamsFile });
  parts.push(report(b, scr, evo, rec, read(teamsFile), fin));
  writeFileSync(path.join(DIR, "report.md"), [`# The AI sims (${RUN})`, "", ...parts, recipeReport(), ""].join("\n"));
}
status("done");
