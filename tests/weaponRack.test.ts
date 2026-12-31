// tests/weaponRack.test.ts: weapon racks (world version 29; the user, 2026-12-31: "weapons rack approved", for guard
// posts, encampments, the outpost and the Knight's hall): one beside a guard post's table and one against each encampment
// room's top wall, valid saved placements, none before 29; the Trials' stages have theirs by hand, at their own version.
import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { dungeonOf } from "../lib/dungeon/run";
import { placeWalk, RACK_V } from "../lib/world/place";
import { placedProblem } from "../lib/world/migrate";
import { WALK_V, NEW_RUNS_V } from "../lib/world/version";
import { objectDef } from "../lib/world/objects";
import { DECOR_3D } from "../lib/render3d/props3d";
import { FROM_RECIPE } from "../components/Decor3D";
import { recipeOf } from "../lib/props/recipes/load";
import { OUTPOST } from "../lib/trials/chapter1/outpost";
import { CRYPT_2 as CRYPT } from "../lib/trials/chapter1/crypt";
import { TRIALS_WORLD_V } from "../lib/trials/stage";

function seeded(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const run = (seed: number, dungeon: 0 | 1) => startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(seed), dungeon, false, dungeon !== 0, dungeon !== 0, RACK_V);
const placedAt = (r: ReturnType<typeof run>, v: number) => placeWalk({ ...r.walk!, v }, r.map, dungeonOf(r), (k) => walkRoom(r, k)).placed;

describe("weapon racks", () => {
  it("are new runs' rules, drawn in 3D from their recipe, solid scenery", () => {
    expect([WALK_V, NEW_RUNS_V]).toEqual([RACK_V, RACK_V]);
    expect(DECOR_3D["weapon-rack"]).toBe("weapon-rack");
    expect(recipeOf(FROM_RECIPE["weapon-rack"]!)).toBeTruthy();
    expect(objectDef("weapon-rack").collision).toBe("solid");
  });
  it("stand in the Trials' outpost and Knight's hall, by hand, at the stages' own version", () => {
    const racks = [...OUTPOST.placements, ...CRYPT.placements].filter((i) => i.def === "weapon-rack").map((i) => i.room);
    expect(racks).toEqual(["barracks", "hall", "knight", "knight"]);
    for (const s of [OUTPOST, CRYPT]) {
      expect(placedProblem(s.placements, TRIALS_WORLD_V, true)).toBeNull();
      expect(placedProblem(s.placements, TRIALS_WORLD_V)).toMatch(/weapon rack/);
    }
  });
  // (Placing a dozen runs twice takes seconds: test:all runs it.)
  slowIt("stand by guard posts' tables and against encampment rooms' top walls from version 29, and nowhere before", () => {
    const wrong: string[] = []; let posts = 0, byPosts = 0, camps = 0, inCamps = 0;
    for (const dungeon of [0, 1] as const) for (let seed = 1; seed <= 6; seed++) {
      const r = run(seed, dungeon), now = placedAt(r, RACK_V), before = placedAt(r, RACK_V - 1);
      const problem = placedProblem(now, RACK_V);
      if (problem) wrong.push(`d${dungeon} s${seed}: ${problem}`);
      if (before.some((i) => i.def === "weapon-rack")) wrong.push(`d${dungeon} s${seed}: a rack at version ${RACK_V - 1}`);
      if (now.some((i) => i.def === "weapon-rack") && placedProblem(now, RACK_V - 1) === null) wrong.push(`d${dungeon} s${seed}: a v29 rack passed as v28`);
      // Everything else as version 28 placed it, save the foes a rack took the room of.
      const was = new Map(before.map((i) => [i.id, i]));
      for (const i of now) {
        const b = was.get(i.id);
        if (i.def === "weapon-rack" || i.def === "foe") continue;
        if (!b) wrong.push(`d${dungeon} s${seed}: ${i.id} new`);
        else if (b.sx !== i.sx || b.sy !== i.sy) wrong.push(`d${dungeon} s${seed}: ${i.id} moved`);
      }
      const ids = new Set(now.map((i) => i.id));
      for (const i of now.filter((x) => x.id.startsWith("decor:") && x.id.endsWith(":post:0"))) { posts++; if (ids.has(`rack-post:${i.room}`)) byPosts++; }
      for (const [id, room] of Object.entries(r.walk!.rooms)) if (room?.kind === "encampment" && id !== r.walk!.layout.start && id !== r.walk!.layout.boss) { camps++; if (ids.has(`rack-camp:${id}`)) inCamps++; }
    }
    expect(wrong).toEqual([]);
    expect(posts).toBeGreaterThan(0); expect(byPosts / posts).toBeGreaterThan(0.5);
    expect(camps).toBeGreaterThan(0); expect(inCamps / camps).toBeGreaterThan(0.7);
  });
});
