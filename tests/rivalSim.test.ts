// tests/rivalSim.test.ts: the ranked ladder's simulated rivals (lib/pvp/rivalSim.ts, lib/pvp/rivals.ts).
// - Quick: one seeded rival plays a little, and what it ends with hangs together.
// - The rosters in lib/pvp/rivals.json still load and each rival fields a team in both ranked formats.
// - With WRITE_RIVALS=1 (`npm run pvp:rivals`), the seven rivals are played through and the file is written.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isCreatureDrop, isItemDrop } from "../lib/types";
import { findCreatureTemplate } from "../lib/creatures/creatureData";
import { RIVALS, loadRival, rivalCandidates, rivalFits, rivalTeam, rivalName, AI_SUFFIX, type Rival } from "../lib/pvp/rivals";
import { GOLD_NAMES, RIVAL_COUNT, RIVAL_NAMES, TAUGHT_NAMES, TARGET, goHome, newSim, simRun, simScan, placeRivals, placementPairs, simulateGold, simulateRivals } from "../lib/pvp/rivalSim";


import { RANKED_FORMATS } from "../lib/pvp/ranked";
import { playRivalMatch } from "../lib/pvp/rivalMatch";
import { teamFits } from "../lib/pvp/duel";

// What every rival must satisfy, written or loaded.
function checkRival(r: Rival) {
  const problems: string[] = [];
  const creatures = r.inventory.filter(isCreatureDrop), items = r.inventory.filter(isItemDrop);
  if (creatures.length < 3) problems.push(`${r.name}: only ${creatures.length} creatures`);
  for (const c of creatures) {
    if (!findCreatureTemplate(c.creatureId, c.name)) problems.push(`${r.name}: unknown species ${c.creatureId}`);
    if (!((c.level ?? 1) >= 1)) problems.push(`${r.name}: ${c.name} at level ${c.level}`);
    const l = r.equipment[c.id] ?? {};
    for (const id of [l.weaponId, l.helmetId, l.chestId, l.legsId]) if (id && !items.some((g) => g.id === id)) problems.push(`${r.name}: ${c.name} wears ${id}, which it hasn't got`);
  }
  for (const f of Object.values(RANKED_FORMATS)) {
    if (!rivalFits(r, f)) { problems.push(`${r.name}: can't field a team for ${f.name}`); continue; }
    const team = rivalTeam(r, f);
    if (!teamFits(team, f)) problems.push(`${r.name}: its ${f.name} team doesn't fit the format`);
    for (const x of team.fighters) if (x.level !== f.level) problems.push(`${r.name}: ${x.name} fights ${f.name} at level ${x.level}`);
  }
  if (!(r.player.level >= 1)) problems.push(`${r.name}: explorer level ${r.player.level}`);
  return problems;
}

describe("a rival plays", () => {
  it("scans, runs the Encampment and gears up, and what it has hangs together", () => {
    const real = Math.random;
    const s = newSim(7, "Test");
    Math.random = s.rng;
    try {
      for (let i = 0; i < 10; i++) simScan(s);
      expect(s.scans).toBe(10);
      expect(s.inventory.filter(isCreatureDrop).length).toBeGreaterThanOrEqual(2); // the starter and the calibration gift
      goHome(s);
      const outs = Array.from({ length: 3 }, () => simRun(s, 0));
      expect(outs.every((o) => ["cleared", "dead", "retreated"].includes(o))).toBe(true);
      goHome(s);
      expect(s.stats.fights).toBeGreaterThan(0);
      expect(s.stats.runs[0]).toBe(3);
      expect(s.player.level).toBeGreaterThanOrEqual(1);
      // Its path is kept, a line a run; Klutz is about (sent out once the camp's beaten and the fee's there).
      expect(s.path).toHaveLength(3);
      expect(s.path[0]).toMatch(/^E:(cleared|dead|retreated):\d+:L\d+$/);
      expect(s.klutz.level ?? 1).toBeGreaterThanOrEqual(1);
      // Everything worn is owned; every creature's moves are its own.
      const items = s.inventory.filter(isItemDrop);
      for (const [id, l] of Object.entries(s.equipment)) {
        expect(id === "klutz-companion" || s.inventory.some((d) => d.id === id)).toBe(true); // (Klutz wears gear too, from outside the inventory)
        for (const g of [l.weaponId, l.helmetId, l.chestId, l.legsId]) if (g) expect(items.some((x) => x.id === g)).toBe(true);
        expect((l.moves ?? []).length).toBeGreaterThan(0);
      }
      // The same seed plays the same game.
      const names = (seed: number) => { const x = newSim(seed, "Test"); Math.random = x.rng; for (let i = 0; i < 10; i++) simScan(x); return x.inventory.map((d) => d.name); };
      expect(names(11)).toEqual(names(11));
      expect(names(11)).not.toEqual(names(12));
    } finally {
      Math.random = real;
    }
  });
});

describe("the rivals in the repo", () => {
  it(`are ${RIVAL_COUNT}, each fielding a team in both ranked formats`, () => {
    expect(RIVALS.length).toBe(RIVAL_COUNT);
    expect(new Set(RIVALS.map((r) => r.id)).size).toBe(RIVAL_COUNT);
    expect(RIVALS.flatMap(checkRival)).toEqual([]);
    for (const r of RIVALS) expect(rivalName(r).endsWith(AI_SUFFIX)).toBe(true);
  });
});

// The writers: `npm run pvp:rivals` (the Silver band) and `npm run pvp:rivals -- gold` (the Gold band:
// scripts/pvp-rivals.mjs plays each Gold rival in its own process, WRITE_RIVALS=gold-part, into
// GOLD_PARTS, then WRITE_RIVALS=gold places all fifteen, placeRivals, and writes both files).
const GOLD_PARTS = "lib/pvp/.gold-parts";
const mode = process.env.WRITE_RIVALS;
it.skipIf(mode !== "gold-part")("plays one Gold rival", () => {
  const only = (process.env.RIVAL_ONLY ?? "").split(",").filter(Boolean);
  mkdirSync(GOLD_PARTS, { recursive: true });
  for (const r of simulateGold((line) => console.log(line), only)) writeFileSync(`${GOLD_PARTS}/${r.id}.json`, JSON.stringify(r));
}, 4 * 60 * 60 * 1000);
const band = mode === "gold" ? "gold" : "silver";
it.skipIf(!mode || mode === "gold-part")(`writes the ${band} band's rivals`, () => {
  const names = band === "gold" ? GOLD_NAMES : RIVAL_NAMES;
  // (The Gold band: the parts, then everyone placed afresh; the Silver band's file gets its new ratings.)
  const silverFile = JSON.parse(readFileSync("lib/pvp/rivals.json", "utf8")) as Rival[];
  const goldFile = GOLD_NAMES.map((n) => JSON.parse(readFileSync(`${GOLD_PARTS}/${n.toLowerCase()}.json`, "utf8")) as Rival);
  const placed = band === "gold" ? placeRivals([...silverFile, ...goldFile].map(loadRival), undefined, undefined, (line) => console.log(line)) : [];
  const rated = (rs: Rival[]) => rs.map((r) => ({ ...r, rating: placed.find((p) => p.id === r.id)!.rating }));
  if (band === "gold") writeFileSync("lib/pvp/rivals.json", JSON.stringify(rated(silverFile), null, 1) + "\n");
  const rivals = band === "gold" ? rated(goldFile) : simulateRivals((line) => console.log(line), RIVAL_NAMES);
  if (band === "gold") console.log(`placed: ${[...placed].sort((a, b) => b.rating - a.rating).map((r) => `${r.name}${r.band ? (r.taught ? " (G, taught)" : " (G)") : " (S)"} ${r.rating}`).join(", ")}`);
  for (const r of rivals) {
    const cs = r.inventory.filter(isCreatureDrop);
    const top = [...cs].sort((a, b) => (b.level ?? 1) - (a.level ?? 1)).slice(0, 5);
    console.log(`${r.name}: explorer ${r.player.level}, ${r.stats.scans} scans, runs ${JSON.stringify(r.stats.runs)}, clears ${JSON.stringify(r.stats.clears)}, ${Math.round(r.stats.playTime / 60)} min, ${r.stats.gold}g; Klutz Lv${r.stats.klutz?.level} after ${r.stats.klutz?.trips} trips; ${cs.length} creatures: ${top.map((c) => `${c.name} Lv${c.level} ${c.rarity[0]}`).join(", ")}`);
  }
  console.log(`ratings after the warm-up: ${rivals.map((r) => `${r.name} ${r.rating}`).join(", ")}`);
  const problems = rivals.flatMap(checkRival);
  expect(problems).toEqual([]);
  writeFileSync(band === "gold" ? "lib/pvp/rivals-gold.json" : "lib/pvp/rivals.json", JSON.stringify(rivals, null, 1) + "\n");
  expect(rivals.length).toBe(names.length);
  expect(TARGET.totalRuns).toBeGreaterThan(0);
}, 60 * 60 * 1000);

describe("the bands", () => {
  it("the placement pairs everyone with PLACEMENT_GAMES different rivals", () => {
    const ids = Array.from({ length: 15 }, (_, i) => `r${i}`);
    const pairs = placementPairs(ids, 10);
    expect(pairs).toHaveLength(75);
    for (const id of ids) {
      const mine = pairs.filter((p) => p.includes(id));
      expect(mine).toHaveLength(10);
      expect(new Set(mine.map((p) => (p[0] === id ? p[1] : p[0]))).size).toBe(10);
    }
    expect(placementPairs(ids, 10)).toEqual(pairs);
  });
  it("the Gold band is eight, three of them taught, each taught one carrying its ranked picks", () => {
    const gold = RIVALS.filter((r) => r.band === "gold");
    expect(gold.map((r) => r.name)).toEqual(GOLD_NAMES);
    expect(gold.filter((r) => r.taught).map((r) => r.name)).toEqual(TAUGHT_NAMES);
    for (const r of gold.filter((x) => x.taught)) for (const f of Object.values(RANKED_FORMATS)) expect(r.teams?.[f.id]?.length).toBeGreaterThanOrEqual(f.size);
    expect(RIVALS.filter((r) => !r.band).map((r) => r.name)).toEqual(RIVAL_NAMES);
  });
  it("a taught rival's own order for a queue decides who it brings and who leads", () => {
    const r = RIVALS[0], f = RANKED_FORMATS["3v3"];
    const usual = rivalCandidates(r, f).map((c) => c.drop.id);
    const flipped = [...usual].reverse();
    expect(rivalCandidates({ ...r, teams: { [f.id]: flipped } }, f).map((c) => c.drop.id)).toEqual(flipped);
    // (Only some named: those first, in that order, the rest as usual.)
    expect(rivalCandidates({ ...r, teams: { [f.id]: [usual[2]] } }, f).map((c) => c.drop.id)).toEqual([usual[2], ...usual.filter((id) => id !== usual[2])]);
  });
});

// The bands compared (BANDS_SIM=1, minutes): every Gold rival against every Silver rival in both queues,
// two games each, and the taught three against the other five. A report, not a rule.
it.skipIf(!process.env.BANDS_SIM)("the Gold band against the Silver band, taught and not", () => {
  const silver = RIVALS.filter((r) => !r.band), gold = RIVALS.filter((r) => r.band === "gold");
  const lines: string[] = [];
  const score = (a: Rival, b: Rival) => {
    let w = 0, n = 0;
    for (const f of Object.values(RANKED_FORMATS)) for (let g = 0; g < 2; g++) {
      const m = g ? playRivalMatch(b, a, f) : playRivalMatch(a, b, f);
      if (!m) continue;
      n++; w += m.winner === "draw" ? 0.5 : (m.winner === "a") === !g ? 1 : 0;
    }
    return { w, n };
  };
  const tally = (who: Rival[], vs: Rival[]) => who.map((a) => { const t = vs.filter((b) => b.id !== a.id).map((b) => score(a, b)).reduce((x, y) => ({ w: x.w + y.w, n: x.n + y.n }), { w: 0, n: 0 }); lines.push(`${a.name}${a.taught ? " (taught)" : ""}: ${t.w}/${t.n} v ${vs === silver ? "Silver" : "Gold"}`); return t; })
    .reduce((x, y) => ({ w: x.w + y.w, n: x.n + y.n }), { w: 0, n: 0 });
  const pct = (t: { w: number; n: number }) => `${Math.round((100 * t.w) / Math.max(1, t.n))}%`;
  const taught = gold.filter((r) => r.taught), plain = gold.filter((r) => !r.taught);
  const tv = tally(taught, silver), pv = tally(plain, silver);
  let tp = { w: 0, n: 0 };
  for (const a of taught) for (const b of plain) { const s = score(a, b); tp = { w: tp.w + s.w, n: tp.n + s.n }; }
  lines.push(`taught v Silver ${pct(tv)}, untaught Gold v Silver ${pct(pv)}, taught v untaught Gold ${pct(tp)} (${tp.n} games)`);
  console.log(lines.join("\n"));
  expect(tv.n + pv.n).toBeGreaterThan(0);
}, 2 * 60 * 60 * 1000);
