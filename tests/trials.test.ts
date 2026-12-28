import { describe, it, expect } from "vitest";
import { CHAPTERS } from "../lib/trials/chapters";
import { startTrialStage, stageRaces, fightRooms, TRIALS_WORLD_V, type TrialStage } from "../lib/trials/stage";
import { checkFloorplan, ROCK } from "../lib/dungeon/floorplan";
import { layoutMap } from "../lib/dungeon/layout";
import { migrateWalkRun } from "../lib/world/migrate";
import { foesToPlace, placeFloorLifeOf } from "../lib/world/walkWorld";
import { resolveMoves, CREATURE_BY_ID } from "../lib/creatures/creatureData";
import { enemyFighter } from "../lib/dungeon/run";
import { DECOR_3D, PROPS_3D } from "../lib/render3d/props3d";
import { floorOf, solidTiles, foesIn, guardianSpot, chestOf, walkTo, nearFoe, nearGuard, spotOf } from "./trialStages";

const stages: { stage: TrialStage; race: string; dungeon: string }[] = CHAPTERS.flatMap((c) => c.dungeons.flatMap((d) => d.stages.map((stage) => ({ stage, race: d.race, dungeon: d.id }))));
const run = (s: TrialStage) => startTrialStage(s, "c1", "d", "e", ["a", "b", "c"], {});
// Somewhere a step below a spot (where you'd stand to reach it).
const below = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) + 1 });

describe.each(stages)("the Trials' stage $stage.name", ({ stage, race }) => {
  it("is a sound place, and its placements pass the save checks as made", () => {
    expect(checkFloorplan(floorOf(stage), layoutMap(stage.layout))).toEqual([]);
    const m = migrateWalkRun(run(stage));
    expect(m.problem).toBeUndefined();
    expect(m.outcome).toBe("unchanged");
    expect(run(stage).walk!.v).toBe(TRIALS_WORLD_V);
  });

  it("its furniture is what the walk view builds in 3D, or what the Labyrinth itself scatters (no stray flat pictures)", () => {
    // (A fallen pillar stood in for tombs: it has no 3D model, so it showed as a flat cut-out, the user 2026-12-28.)
    const ok = new Set([...Object.keys(DECOR_3D), ...Object.keys(PROPS_3D), "chair", "skull", "nest", "sconce", "sconce-side", "standing-torch", "floor-candle", "lever", "foe"]);
    expect(stage.placements.filter((i) => !ok.has(i.def)).map((i) => `${i.id}: ${i.def}`)).toEqual([]);
  });

  it("everything stands on floor, nothing solid on a door or the tile inside one", () => {
    const fp = floorOf(stage), off: string[] = [];
    for (const i of stage.placements) {
      const p = spotOf(i), t = fp.tiles[Math.round(p.y) * fp.w + Math.round(p.x)];
      if (t === ROCK) off.push(i.id);
    }
    expect(off).toEqual([]);
    const solid = solidTiles(stage), blocked: string[] = [];
    for (const d of fp.doors) for (const [dx, dy] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
      if (solid.has((d.y + dy) * fp.w + d.x + dx)) blocked.push(`${d.x + dx},${d.y + dy}`);
    }
    expect(blocked).toEqual([]);
  });

  it("you can walk from the start up to the guardian, and to every room", () => {
    expect(walkTo(stage, below(guardianSpot(stage)))).not.toBeNull();
    for (const id of fightRooms(stage)) expect(walkTo(stage, below(foesIn(stage, id)[0])), id).not.toBeNull();
  });

  it("you can't slip past a fight you have to win: every way up passes right by one of its foes", () => {
    const fp = floorOf(stage);
    for (const id of stage.required) {
      const near = foesIn(stage, id).map((f) => nearFoe(fp, f));
      expect(walkTo(stage, below(guardianSpot(stage)), (p) => near.some((n) => n(p))), id).toBeNull();
    }
  });

  it("you can walk past an optional fight without its guards seeing you", () => {
    const fp = floorOf(stage);
    for (const id of stage.optional) {
      const seen = nearGuard(fp, chestOf(stage, id));
      // (Past it to the guardian, fighting the fights you must: only its guards are kept clear of.)
      expect(walkTo(stage, below(guardianSpot(stage)), seen), id).not.toBeNull();
    }
  });

  it("every foe is the dungeon's race, with exactly the moves written for it", () => {
    for (const races of stageRaces(stage)) expect(races).toContain(race);
    for (const id of fightRooms(stage)) for (const e of stage.rooms[id].enemies ?? []) {
      expect(resolveMoves(CREATURE_BY_ID[e.creatureId], e.moves).map((m) => m.name), `${id} ${e.creatureId}`).toEqual(e.moves);
      expect(e.fixed).toBe(true);
    }
  });

  it("each fight room has a foe standing for each of its foes (its guardian one)", () => {
    const r = run(stage);
    for (const id of fightRooms(stage)) expect(foesIn(stage, id).length, id).toBe(foesToPlace(r.walk!.rooms[id], 1));
  });

  it("its cobwebs, puddles and rats are its own", () => {
    const r = run(stage);
    expect(placeFloorLifeOf(r.walk!, floorOf(stage), [], [], [])).toBe(r.walk!.trial!.life);
  });
});

describe("Trials foes (lib/dungeon/run.ts enemyFighter, fixed)", () => {
  it("keep their written moves and level, and carry a guardian's title", () => {
    const g = CHAPTERS[0].dungeons[0].stages[0].rooms[CHAPTERS[0].dungeons[0].stages[0].layout.boss].enemies![0];
    const f = enemyFighter(g);
    expect(f.skills.map((s) => s.name)).toEqual(g.moves);
    expect(f.name).toBe(g.name);
  });
});
