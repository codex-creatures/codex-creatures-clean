import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun } from "../lib/dungeon/run";
import { layoutFloorplan } from "../lib/dungeon/layout";
import { ROCK } from "../lib/dungeon/floorplan";
import { alcoveTiles, ALCOVE_FILL } from "../lib/dungeon/alcove";
import { rollVend } from "../lib/dungeon/vend";
import { placeWalk, THEMES_V, PLACED_V } from "../lib/world/place";
import { thingsOf, roomIds } from "../lib/world/walkWorld";
import { placementsOfWalk, placedProblem } from "../lib/world/migrate";
import { panelOfSubcell } from "../lib/world/grid";
import { WALK_V, NEW_RUNS_V } from "../lib/world/version";

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
// (Made at world version 26 whatever new runs are made at: version.ts NEW_RUNS_V.)
const run = (seed: number, dungeon: 0 | 1 | 2 | 4 = 1) => startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(seed), dungeon, false, dungeon !== 0, dungeon !== 0, THEMES_V);
const panelOf = (i: { sx: number; sy: number }) => ({ x: panelOfSubcell(i.sx), y: panelOfSubcell(i.sy) });

// What's wrong with a run's themed spots and alcoves, and how many of each it had.
function check(r: DungeonRun, name: string) {
  const bad: string[] = [];
  const { placed, report } = placeWalk({ ...r.walk!, v: WALK_V }, r.map, dungeonOf(r), (k) => walkRoom(r, k));
  const fp = layoutFloorplan(r.walk!.layout), rooms = r.walk!.rooms;
  const problem = placedProblem(placed, WALK_V);
  if (problem) bad.push(`${name}: saved placements refused: ${problem}`);
  const tables = placed.filter((i) => i.def === "table"), chairs = placed.filter((i) => i.def === "chair");
  // Every chair stands beside its room's table (on a panel next to it, or, a study's, between its bookcase and its table)
  // and faces it.
  for (const c of chairs) {
    const t = tables.find((i) => i.room === c.room);
    if (!t) { bad.push(`${name}: ${c.id} with no table`); continue; }
    const cp = panelOf(c), tp = panelOf(t), dx = tp.x - cp.x, dy = tp.y - cp.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1 && !(dx === 0 && dy === 1)) bad.push(`${name}: ${c.id} not beside its table`);
    const face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : dy > 0 ? 0 : 2;
    if ((c.rot ?? 0) !== face) bad.push(`${name}: ${c.id} faces ${c.rot ?? 0}, its table is ${face}`);
  }
  // One deck of cards a room at most.
  const decked = tables.filter((i) => i.deck).map((i) => i.room);
  if (new Set(decked).size !== decked.length) bad.push(`${name}: two decks in a room`);
  // Alcoves: their wall is rock, their floor floor, and nothing but their own things stands in them.
  let alcoves = 0;
  for (const [id, room] of Object.entries(rooms)) {
    const a = room.alcove;
    if (!a) continue;
    alcoves++;
    for (let y = a.wall.y; y < a.wall.y + a.wall.h; y++) if (fp.tiles[y * fp.w + a.wall.x] !== ROCK) bad.push(`${name}: ${id}'s alcove wall isn't rock`);
    const tiles = alcoveTiles(a);
    if (tiles.some((t) => fp.tiles[t.y * fp.w + t.x] === ROCK)) bad.push(`${name}: rock in ${id}'s alcove`);
    const inside = (i: { sx: number; sy: number }) => { const p = panelOf(i); return tiles.some((t) => t.x === p.x && t.y === p.y); };
    for (const i of placed) {
      if (i.room !== id || i.def.startsWith("sconce") || !inside(i)) continue;
      const own = i.id.startsWith(`decor:${id}:alcove:`) || (i.id === `vendor:${id}` && a.fill === "vendor");
      if (!own) bad.push(`${name}: ${i.id} in ${id}'s alcove`);
    }
    if (a.fill === "vendor" && !room.vend) bad.push(`${name}: ${id}'s alcove has no machine`);
    if (a.fill === "chest" && !a.chest) bad.push(`${name}: ${id}'s alcove has no chest`);
    if (room.pocket || room.lever || id === r.map.start || id === r.map.boss) bad.push(`${name}: an alcove in ${id}, which can't have one`);
  }
  const mine = report.problems.filter((p) => rooms[p.room]?.alcove || p.id.startsWith("chair:") || p.id.startsWith("table:"));
  if (mine.length) bad.push(`${name}: placer: ${mine.map((p) => `${p.id} ${p.what}`).join("; ")}`);
  return { bad, alcoves, chairs: chairs.length, tables: tables.length, decks: tables.filter((t) => t.deck).length };
}

describe("themed spots and open alcoves (world version 26)", () => {
  it("is a world version the game reads; new runs are made at it only once it's signed off", () => {
    expect(WALK_V).toBeGreaterThanOrEqual(THEMES_V);
    expect(PLACED_V).toBe(NEW_RUNS_V);
    expect(PLACED_V).toBeLessThanOrEqual(WALK_V);
    // (Held back: a new game run gets no alcoves.)
    expect(Object.values(startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(5), 1).walk!.rooms).some((r) => r.alcove)).toBe(NEW_RUNS_V >= THEMES_V);
  });

  const sweep = (seeds: number[]) => {
    const bad: string[] = [];
    let alcoves = 0, chairs = 0, tables = 0;
    for (const dungeon of [0, 1, 2] as const) for (const s of seeds) {
      const c = check(run(s * 389 + dungeon, dungeon), `${dungeon}/${s}`);
      bad.push(...c.bad); alcoves += c.alcoves; chairs += c.chairs; tables += c.tables;
    }
    return { bad, alcoves, chairs, tables };
  };
  it("chairs face their tables, alcoves hold only their own things, and nothing's refused", () => {
    const { bad, alcoves, chairs, tables } = sweep([1, 2]);
    expect(bad).toEqual([]);
    expect(alcoves).toBeGreaterThan(0);
    expect(chairs).toBeGreaterThan(tables); // (most tables have more than one)
  }, 300_000);
  slowIt("…across a sweep of runs", () => {
    const { bad } = sweep([3, 4, 5, 6, 7, 8]);
    expect(bad).toEqual([]);
  }, 900_000);

  it("an alcove's chest is there to open, on its own, apart from the room's own things", () => {
    let r: DungeonRun | null = null, id = "";
    for (let s = 1; s < 60 && !r; s++) {
      const x = run(s * 53 + 7);
      const k = Object.keys(x.walk!.rooms).find((q) => x.walk!.rooms[q].alcove?.fill === "chest");
      if (k) { r = x; id = k; }
    }
    expect(r).not.toBeNull();
    const R = r!, walk = R.walk!;
    const things = (rooms: typeof walk.rooms) => thingsOf(walk.layout, placementsOfWalk({ ...walk, v: THEMES_V, rooms }, R.map, dungeonOf(R), (k) => rooms[k]), roomIds(walk.layout, R.map), (k) => rooms[k], [], {}, dungeonOf(R)).filter((t) => t.room === id);
    const shut = things(walk.rooms).find((t) => t.alcove);
    expect(shut).toMatchObject({ key: `alcove:${id}`, def: "chest", open: false, solid: true });
    expect(shut?.inert).toBeUndefined();
    const opened = { ...walk.rooms, [id]: { ...walk.rooms[id], alcoveOpened: true as const } };
    expect(things(opened).find((t) => t.alcove)).toMatchObject({ open: true, empty: true });
  }, 120_000);

  it("fills are an even mix, and a machine is always rolled for one holding it", () => {
    expect(ALCOVE_FILL).toEqual(["boxes", "vendor", "chest"]);
    const rng = seeded(3);
    for (let i = 0; i < 50; i++) expect(rollVend(false, rng, true)).not.toBeNull();
  });

  it("older runs keep their rules: no chairs or alcove things below version 26", () => {
    const r = run(11, 1);
    const { placed } = placeWalk({ ...r.walk!, v: 25 }, r.map, dungeonOf(r), (k) => walkRoom(r, k));
    expect(placed.some((i) => i.def === "chair" || i.id.includes(":alcove:"))).toBe(false);
    expect(placedProblem([{ id: "chair:x:0", def: "chair", room: "x", sx: 1, sy: 1 }], 25)).toMatch(/chair in a world version 25/);
  }, 60_000);
});
