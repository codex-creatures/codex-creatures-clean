// tests/rivalSim.test.ts: the ranked ladder's simulated rivals (lib/pvp/rivalSim.ts, lib/pvp/rivals.ts).
// - Quick: one seeded rival plays a little, and what it ends with hangs together.
// - The rosters in lib/pvp/rivals.json still load and each rival fields a team in both ranked formats.
// - With `npm run pvp:rivals`, the fifteen rivals are played through, placed, and their files written.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isCreatureDrop, isItemDrop } from "../lib/types";
import { CREATURE_BY_ID, MOVE_BY_NAME, findCreatureTemplate, isSteadyMove } from "../lib/creatures/creatureData";
import { makeCreatureDrop } from "../lib/creatures/summon";
import type { CreatureOrItemDrop } from "../lib/types";
import { RIVALS, loadRival, rivalCandidates, rivalFits, rivalTeam, rivalName, AI_SUFFIX, type Rival } from "../lib/pvp/rivals";
import { CHAMPION_NAMES, GOLD_NAMES, RIVAL_COUNT, RIVAL_NAMES, SKILLS, SKILL_AI, goHome, newSim, simRun, simScan, placementPairs, placeRivals, simulateNamed, boostRival, repickTeams, codexBoostRival, pvpKit, regearRival, rekitRival } from "../lib/pvp/rivalSim";
import { ELO_START } from "../lib/pvp/elo";
import { existsSync } from "node:fs";


import { RANKED_FORMATS } from "../lib/pvp/ranked";
import { playRivalMatch, rivalBrain } from "../lib/pvp/rivalMatch";
import { teamFits } from "../lib/pvp/duel";
// The rivals played through the game (Underdog, 2026-12-15, is hand-made: tests/ranked.test.ts).
const SIMMED = RIVALS.filter((r) => r.id !== "underdog");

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
    expect(SIMMED.length).toBe(RIVAL_COUNT);
    expect(new Set(SIMMED.map((r) => r.id)).size).toBe(RIVAL_COUNT);
    expect(SIMMED.flatMap(checkRival)).toEqual([]);
    for (const r of SIMMED) expect(rivalName(r).endsWith(AI_SUFFIX)).toBe(true);
  });
});

// The writer: `npm run pvp:rivals` (scripts/pvp-rivals.mjs) plays the rivals named (all fifteen, or
// RIVALS_TO_PLAY) each in its own process, side by side (WRITE_RIVALS=part, RIVAL_ONLY=<name>, into
// PARTS), then WRITE_RIVALS=all writes both bands' files: a rival played comes from its part, one not
// played stays as the repo has it (its skill and AI set from SKILLS). Everyone starts at ELO_START (the
// user, 2026-12-02: "when we start everyone is on the same rank"; the placement, placeRivals, is no
// longer run).
// (RIVAL_REBUILD=1: played afresh WITHOUT the boosts, BOOST and CODEX_BOOST, then regeared from their own bags, into
// their own parts and then lib/pvp/rivals-rebuilt.json, kept off the live ladder till the user approves (2026-12-19).)
const REBUILD = !!process.env.RIVAL_REBUILD;
const PARTS = REBUILD ? "lib/pvp/.rival-parts-rebuilt" : "lib/pvp/.rival-parts";
const silverFile = () => JSON.parse(readFileSync("lib/pvp/rivals.json", "utf8")) as Rival[];
const goldFile = () => JSON.parse(readFileSync("lib/pvp/rivals-gold.json", "utf8")) as Rival[];
const mode = process.env.WRITE_RIVALS;
it.skipIf(mode !== "part")("plays one rival", () => {
  mkdirSync(PARTS, { recursive: true });
  for (const name of (process.env.RIVAL_ONLY ?? "").split(",").filter(Boolean)) {
    // (RIVAL_BOOST: the rival as the repo has it, boosted: rivalSim.ts boostRival.)
    // (RIVAL_CODEX: the same, given codexes and kitted for PvP: rivalSim.ts codexBoostRival.)
    // (RIVAL_REPICK: the same, its ranked teams picked again for the queues as they are now.)
    const now = () => [...silverFile(), ...goldFile()].find((x) => x.name === name)!;
    const r = REBUILD ? regearRival(simulateNamed(name, (line) => console.log(line))) : process.env.RIVAL_REGEAR ? regearRival(now()) : process.env.RIVAL_REKIT ? rekitRival(now()) : process.env.RIVAL_CODEX ? codexBoostRival(now()) : process.env.RIVAL_BOOST ? boostRival(now()) : process.env.RIVAL_REPICK ? repickTeams(now()) : simulateNamed(name, (line) => console.log(line));
    writeFileSync(`${PARTS}/${r.id}.json`, JSON.stringify(r));
  }
}, 4 * 60 * 60 * 1000);
it.skipIf(mode !== "all")("writes the rivals", () => {
  const kept = (n: string): Rival => {
    const r = JSON.parse(JSON.stringify([...silverFile(), ...goldFile()].find((x) => x.name === n)!)) as Rival;
    const skill = SKILLS[n];
    const { ai: _ai, ...rest } = r;
    // (A champion not played further yet keeps its Gold band roster: band and AI as a champion's.)
    return { ...rest, skill, ...(CHAMPION_NAMES.includes(n) ? { band: "champion" as const } : {}), ...(SKILL_AI[skill] !== "hard" ? { ai: SKILL_AI[skill] } : {}) };
  };
  const part = (n: string) => {
    const f = `${PARTS}/${n.toLowerCase()}.json`;
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Rival) : kept(n);
  };
  const rated = (rs: Rival[]) => rs.map((r) => ({ ...r, rating: ELO_START }));
  if (REBUILD && [...RIVAL_NAMES, ...GOLD_NAMES].some((n) => !existsSync(`${PARTS}/${n.toLowerCase()}.json`))) throw new Error("a rebuilt rival is missing");
  const silver = rated(RIVAL_NAMES.map(part)), gold = rated(GOLD_NAMES.map(part));
  const rivals = [...silver, ...gold].map(loadRival);
  for (const r of rivals) {
    const cs = r.inventory.filter(isCreatureDrop);
    const top = [...cs].sort((a, b) => (b.level ?? 1) - (a.level ?? 1)).slice(0, 5);
    console.log(`${r.name} (${r.band ?? "silver"}, ${r.skill}): explorer ${r.player.level}, ${r.stats.scans} scans, runs ${JSON.stringify(r.stats.runs)}, clears ${JSON.stringify(r.stats.clears)}, ${cs.length} creatures: ${top.map((c) => `${c.name} Lv${c.level} ${c.rarity[0]}`).join(", ")}`);
  }
  console.log(`placed: ${[...rivals].sort((a, b) => b.rating - a.rating).map((r) => `${r.name} (${r.band ?? "silver"}, ${r.skill}) ${r.rating}`).join(", ")}`);
  expect(rivals.flatMap(checkRival)).toEqual([]);
  if (REBUILD) { writeFileSync("lib/pvp/rivals-rebuilt.json", JSON.stringify([...silver, ...gold], null, 1) + "\n"); return; }
  writeFileSync("lib/pvp/rivals.json", JSON.stringify(silver, null, 1) + "\n");
  writeFileSync("lib/pvp/rivals-gold.json", JSON.stringify(gold, null, 1) + "\n");
}, 60 * 60 * 1000);

// WRITE_RIVALS=place3: the rivals placed on the 3v3 Legendary ladder (each PLACEMENT_GAMES matches there), their
// ratings written to lib/pvp/.rival-parts/place-3v3.json for the migration that seeds that ladder.
it.skipIf(mode !== "place3")("places the rivals on the 3v3 Legendary ladder", () => {
  mkdirSync(PARTS, { recursive: true });
  const placed = placeRivals(RIVALS, undefined, 5, (line) => console.log(line), [RANKED_FORMATS["3v3L"]]);
  writeFileSync(`${PARTS}/place-3v3.json`, JSON.stringify(Object.fromEntries(placed.map((r) => [r.id, r.rating]))));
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
  it("the Gold band is eight, two of them champions; skills as the user set them, the taught carrying their ranked picks", () => {
    expect(SIMMED.filter((r) => r.band === "gold" || r.band === "champion").map((r) => r.name)).toEqual(GOLD_NAMES);
    expect(SIMMED.filter((r) => r.band === "champion").map((r) => r.name)).toEqual(CHAMPION_NAMES);
    expect(SIMMED.filter((r) => !r.band).map((r) => r.name)).toEqual(RIVAL_NAMES);
    for (const r of SIMMED) expect(r.skill).toBe(SKILLS[r.name]);
    const count = (k: string) => SIMMED.filter((r) => r.skill === k).length;
    expect([count("champion"), count("clever"), count("average"), count("steady"), count("poor")]).toEqual([2, 3, 5, 3, 2]);
    for (const r of SIMMED) {
      // (A steady rival's is a brain on the Normal level with discipline: "normal+".)
      const ai = r.ai ?? "hard";
      expect(typeof ai === "string" ? ai : ai.name.replace(/\+$/, "")).toBe(SKILL_AI[r.skill!]);
      const taught = r.skill === "clever" || r.skill === "champion";
      for (const f of Object.values(RANKED_FORMATS)) expect(taught ? r.teams?.[f.id]?.length ?? 0 : f.size).toBeGreaterThanOrEqual(f.size);
    }
  });
  it("a clever rival's own order for a queue decides who it brings and who leads", () => {
    const r = RIVALS[0], f = RANKED_FORMATS["3v3"];
    const usual = rivalCandidates(r, f).map((c) => c.drop.id);
    const flipped = [...usual].reverse();
    expect(rivalCandidates({ ...r, teams: { [f.id]: flipped } }, f).map((c) => c.drop.id)).toEqual(flipped);
    // (Only some named: those first, in that order, the rest as usual.)
    expect(rivalCandidates({ ...r, teams: { [f.id]: [usual[2]] } }, f).map((c) => c.drop.id)).toEqual([usual[2], ...usual.filter((id) => id !== usual[2])]);
  });
});

// The skills compared (BANDS_SIM=1, many minutes): every rival against every other in both queues, two
// games each way; each skill's share of its games against the other skills. A report, not a rule.
it.skipIf(!process.env.BANDS_SIM)("the skills against each other", () => {
  const score = (a: Rival, b: Rival) => {
    let w = 0, n = 0;
    for (const f of Object.values(RANKED_FORMATS)) for (let g = 0; g < 2; g++) {
      const m = g ? playRivalMatch(b, a, f) : playRivalMatch(a, b, f);
      if (!m) continue;
      n++; w += m.winner === "draw" ? 0.5 : (m.winner === "a") === !g ? 1 : 0;
    }
    return { w, n };
  };
  const lines: string[] = [];
  const by: Record<string, { w: number; n: number }> = {};
  for (let i = 0; i < RIVALS.length; i++) for (let j = i + 1; j < RIVALS.length; j++) {
    const a = RIVALS[i], b = RIVALS[j], t = score(a, b);
    const key = (x: Rival, y: Rival) => `${x.skill} v ${y.skill}`;
    by[key(a, b)] = { w: (by[key(a, b)]?.w ?? 0) + t.w, n: (by[key(a, b)]?.n ?? 0) + t.n };
    by[key(b, a)] = { w: (by[key(b, a)]?.w ?? 0) + t.n - t.w, n: (by[key(b, a)]?.n ?? 0) + t.n };
  }
  for (const [k, t] of Object.entries(by).sort()) lines.push(`${k}: ${Math.round((100 * t.w) / t.n)}% of ${t.n}`);
  console.log(lines.join("\n"));
  expect(lines.length).toBeGreaterThan(0);
}, 3 * 60 * 60 * 1000);

// The codex boost and PvP kits (the user, 2026-12-14).
describe("the rivals' PvP kits", () => {
  // (Its species' own %s, not a roll: a roll can leave a Glob short of a tank's defences.)
  const glob = (learned: string[]) => ({ ...makeCreatureDrop(CREATURE_BY_ID.glob, "creature", ""), proficiency: CREATURE_BY_ID.glob.proficiency, learned }) as CreatureOrItemDrop;
  it("a kit is four moves: a steady hit, a big one, another race's, and a role move (a tank heals)", () => {
    const kit = pvpKit(glob(["Rabid Bite", "Lick Wounds", "Claw", "Roar"]));
    expect(kit).toHaveLength(4);
    expect(kit.map((n) => MOVE_BY_NAME[n] ?? CREATURE_BY_ID.glob.skills.find((m) => m.name === n)).some((m) => m && isSteadyMove(m))).toBe(true);
    expect(kit).toContain("Lick Wounds");
  });
  it("a rival given codexes learns some and keeps its creatures and gear", () => {
    const r = RIVALS.find((x) => x.skill === "average")!;
    const out = codexBoostRival(r, 20);
    const learned = (x: Rival) => x.inventory.filter(isCreatureDrop).reduce((t, c) => t + (c.learned?.length ?? 0), 0);
    expect(learned(out)).toBeGreaterThan(learned(r));
    expect(out.inventory.filter(isCreatureDrop).length).toBeGreaterThanOrEqual(r.inventory.filter(isCreatureDrop).length - 3);
  }, 120_000);
  it("a kit's hits are in the styles the creature fights in (no ranged hit for a melee-and-magic Deep Angler)", () => {
    const angler = { ...makeCreatureDrop(CREATURE_BY_ID.deep_angler, "creature", ""), learned: ["Rock Toss", "Stalactite", "Vampiric Bite", "Ambush"] } as CreatureOrItemDrop;
    const kit = pvpKit(angler);
    expect(kit).not.toContain("Rock Toss");
    expect(kit).not.toContain("Stalactite");
  });
  it("Hard and Master rivals fight with discipline; Normal ones as before", () => {
    expect((rivalBrain("hard") as { discipline?: boolean }).discipline).toBe(true);
    expect((rivalBrain("master") as { discipline?: boolean }).discipline).toBe(true);
    expect(rivalBrain("normal")).toBe("normal");
    // The steady rivals fight with discipline on the Normal AI; the poor ones as before.
    for (const r of RIVALS.filter((x) => x.skill === "steady")) expect((r.ai as { discipline?: boolean }).discipline).toBe(true);
    for (const r of RIVALS.filter((x) => x.skill === "poor")) expect(r.ai).toBe("normal");
  });
  it("regearing (2026-12-15) dresses the ranked picks from the rival's own bag, nothing worn twice, moves and teams kept", () => {
    const bad: string[] = [];
    for (const r of SIMMED) {
      const n = regearRival(r), own = new Set(r.inventory.map((d) => d.id));
      const worn = Object.values(n.equipment).flatMap((l) => [l.weaponId, l.helmetId, l.chestId, l.legsId].filter((x): x is string => !!x));
      if (worn.some((id) => !own.has(id))) bad.push(`${r.name}: wears something it doesn't own`);
      if (new Set(worn).size !== worn.length) bad.push(`${r.name}: a piece worn twice`);
      if (JSON.stringify(n.teams) !== JSON.stringify(r.teams)) bad.push(`${r.name}: teams changed`);
      for (const [id, l] of Object.entries(r.equipment)) if (JSON.stringify(n.equipment[id]?.moves) !== JSON.stringify(l.moves)) bad.push(`${r.name}: moves changed`);
      for (const c of rivalCandidates(n, RANKED_FORMATS["5v5"]).slice(0, 5)) if (!c.weapon || c.pieces.some((p) => !p)) bad.push(`${r.name}: ${c.drop.name} not fully dressed`);
    }
    expect(bad).toEqual([]);
  });
});
