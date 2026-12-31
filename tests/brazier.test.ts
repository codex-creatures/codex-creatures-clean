// tests/brazier.test.ts: iron braziers (world version 28; the user, 2026-12-30: "brazier in guard posts and
// encampments"): one beside a guard post's table and one in each encampment room, valid saved placements, none before 28.
import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { dungeonOf } from "../lib/dungeon/run";
import { placeWalk, BRAZIER_V } from "../lib/world/place";
import { placedProblem } from "../lib/world/migrate";
import { WALK_V, NEW_RUNS_V } from "../lib/world/version";
import { objectDef } from "../lib/world/objects";
import { DECOR_3D } from "../lib/render3d/props3d";

function seeded(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const run = (seed: number, dungeon: 0 | 1) => startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(seed), dungeon, false, dungeon !== 0, dungeon !== 0, BRAZIER_V);
const placedAt = (r: ReturnType<typeof run>, v: number) => placeWalk({ ...r.walk!, v }, r.map, dungeonOf(r), (k) => walkRoom(r, k)).placed;

describe("iron braziers", () => {
  it("are new runs' rules, drawn in 3D, solid scenery", () => {
    expect(Math.min(WALK_V, NEW_RUNS_V)).toBeGreaterThanOrEqual(BRAZIER_V);
    expect(DECOR_3D["iron-brazier"]).toBe("brazier");
    expect(objectDef("iron-brazier").collision).toBe("solid");
  });
  // (Placing a dozen runs twice takes seconds: test:all runs it.)
  slowIt("stand by guard posts' tables and in encampment rooms from version 28, and nowhere before", () => {
    const wrong: string[] = []; let posts = 0, byPosts = 0, camps = 0, inCamps = 0;
    for (const dungeon of [0, 1] as const) for (let seed = 1; seed <= 6; seed++) {
      const r = run(seed, dungeon), now = placedAt(r, BRAZIER_V), before = placedAt(r, BRAZIER_V - 1);
      const problem = placedProblem(now, BRAZIER_V);
      if (problem) wrong.push(`d${dungeon} s${seed}: ${problem}`);
      if (before.some((i) => i.def === "iron-brazier")) wrong.push(`d${dungeon} s${seed}: a brazier at version ${BRAZIER_V - 1}`);
      if (now.some((i) => i.def === "iron-brazier") && placedProblem(now, BRAZIER_V - 1) === null) wrong.push(`d${dungeon} s${seed}: a v28 brazier passed as v27`);
      // Everything else as version 27 placed it, save what a brazier took the room of.
      const ids = new Set(now.map((i) => i.id));
      for (const i of before) if (!ids.has(i.id) && !/^(decor|chair|floor-candle|table)/.test(i.id)) wrong.push(`d${dungeon} s${seed}: ${i.id} gone`);
      for (const i of now.filter((x) => x.id.startsWith("decor:") && x.id.endsWith(":post:0"))) { posts++; if (ids.has(`brazier-post:${i.room}`)) byPosts++; }
      for (const [id, room] of Object.entries(r.walk!.rooms)) if (room?.kind === "encampment" && id !== r.walk!.layout.start && id !== r.walk!.layout.boss) { camps++; if (ids.has(`brazier-camp:${id}`)) inCamps++; }
    }
    expect(wrong).toEqual([]);
    expect(posts).toBeGreaterThan(0); expect(byPosts / posts).toBeGreaterThan(0.6);
    expect(camps).toBeGreaterThan(0); expect(inCamps / camps).toBeGreaterThan(0.8);
  });
});
