import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun } from "../lib/dungeon/run";
import { layoutFloorplan, floorsOf } from "../lib/dungeon/layout";
import { ROCK, type Rect } from "../lib/dungeon/floorplan";
import { DUG_V, DUG_W, DUG_D, DUG_ROCK } from "../lib/dungeon/alcove";
import { placeWalk } from "../lib/world/place";
import { placedProblem } from "../lib/world/migrate";
import { WALK_V, NEW_RUNS_V } from "../lib/world/version";

// Dug alcoves (world version 27; lib/dungeon/alcove.ts addDugAlcoves): the nook dug back into the rock behind a room's
// top wall, with DUG_ROCK of solid rock kept behind it and at its sides, so the room or tunnel beyond never has a stray
// wall standing in it (the user's find in /lab/alcoves, 2026-12-25).

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const run = (seed: number, dungeon: 0 | 1 | 2 | 4 = 1, world = DUG_V) =>
  startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(seed), dungeon, false, dungeon !== 0, dungeon !== 0, world);

// What's wrong with a run's dug alcoves, and how many it had.
function check(r: DungeonRun, name: string) {
  const bad: string[] = [], L = r.walk!.layout, fp = layoutFloorplan(L), rooms = r.walk!.rooms;
  const { placed, report } = placeWalk({ ...r.walk!, v: WALK_V }, r.map, dungeonOf(r), (k) => walkRoom(r, k));
  const problem = placedProblem(placed, WALK_V);
  if (problem) bad.push(`${name}: saved placements refused: ${problem}`);
  const near = (n: Rect, f: Rect, back: number, side: number) => n.x - side < f.x + f.w && f.x < n.x + n.w + side && n.y - back < f.y + f.h && f.y < n.y + n.h;
  let nooks = 0;
  for (const [id, lr] of Object.entries(L.rooms)) {
    const dug = lr.dug ?? [], a = rooms[id]?.alcove;
    if (dug.length > 1) bad.push(`${name}: ${id} has ${dug.length} nooks`);
    const n = dug[0];
    if (!n) continue;
    nooks++;
    if (!a || a.inside.x !== n.x || a.inside.y !== n.y) bad.push(`${name}: ${id}'s nook isn't its alcove`);
    if (n.w !== DUG_W || n.h !== DUG_D) bad.push(`${name}: ${id}'s nook is ${n.w} × ${n.h}`);
    // It opens onto the room's top row of floor, and is floor all through.
    const top = floorsOf(lr).reduce((p, q) => (q.y < p.y ? q : p));
    if (n.y + n.h !== top.y || n.x < top.x || n.x + n.w > top.x + top.w) bad.push(`${name}: ${id}'s nook doesn't open onto its top wall`);
    for (let y = n.y; y < n.y + n.h; y++) for (let x = n.x; x < n.x + n.w; x++) if (fp.tiles[y * fp.w + x] === ROCK) bad.push(`${name}: rock in ${id}'s nook`);
    // Solid rock behind and beside it: no other room's floor, no tunnel, no other nook within DUG_ROCK.
    for (const [oid, o] of Object.entries(L.rooms)) {
      if (oid === id) continue;
      for (const f of [...floorsOf(o), ...(o.dug ?? [])]) if (near(n, f, DUG_ROCK.back, DUG_ROCK.side)) bad.push(`${name}: ${id}'s nook is up against ${oid}`);
    }
    for (const [k, pts] of Object.entries(fp.tunnels)) if (pts.some((p) => near(n, { x: p.x, y: p.y, w: 1, h: 1 }, DUG_ROCK.back, DUG_ROCK.side))) bad.push(`${name}: ${id}'s nook is up against tunnel ${k}`);
    // What it holds is placed in it (a chest stands where Room.alcove says).
    if (a?.fill === "boxes" && !placed.some((i) => i.room === id && i.id.startsWith(`decor:${id}:alcove:`))) bad.push(`${name}: ${id}'s nook holds no crates`);
    if (a?.fill === "vendor" && !placed.some((i) => i.id === `vendor:${id}`)) bad.push(`${name}: ${id}'s nook has no machine`);
  }
  for (const p of report.problems.filter((q) => L.rooms[q.room]?.dug)) bad.push(`${name}: ${p.id} ${p.what}`);
  return { bad, nooks };
}

describe("dug alcoves (world version 27)", () => {
  it("is the version new runs are made at, and runs made at 26 keep their open alcoves", () => {
    expect(WALK_V).toBeGreaterThanOrEqual(DUG_V);
    expect(NEW_RUNS_V).toBeGreaterThanOrEqual(DUG_V);
    const old = run(3, 0, 26);
    expect(Object.values(old.walk!.layout.rooms).some((r) => r.dug)).toBe(false);
  });

  it("an Encampment run's nooks are sound", () => {
    const bad: string[] = [];
    for (const s of [1, 2, 3, 4, 5, 6]) bad.push(...check(run(s, 0), `camp ${s}`).bad);
    expect(bad).toEqual([]);
  });

  // (A Cyclops run takes seconds to make and place: test:all runs these.)
  slowIt("the Labyrinth's nooks are sound, about 8 a run", () => {
    const bad: string[] = [];
    let nooks = 0;
    const seeds = [1, 2, 3, 4, 5, 6];
    for (const s of seeds) { const c = check(run(s, 1), `cyclops ${s}`); bad.push(...c.bad); nooks += c.nooks; }
    expect(bad).toEqual([]);
    expect(nooks / seeds.length).toBeGreaterThan(5);
    expect(nooks / seeds.length).toBeLessThan(11);
  }, 300_000);
});
