// tests/trialStages.ts
// Helpers for the Trials' stage checks (tests/trials.test.ts): a stage's floorplan, what's solid in it, where its foes
// stand, and walking it under the game's own rules (walk.ts findPath, layout.ts stepRule) with some tiles kept off.

import { layoutFloorplan, stepRule, startProgress } from "../lib/dungeon/layout";
import { ROCK, DOOR, TUNNEL, type Floorplan, type Pt } from "../lib/dungeon/floorplan";
import { findPath } from "../lib/dungeon/walk";
import { lineOfSight, SIGHT_NEAR, SIGHT_RANGE, GUARD_REACH } from "../lib/dungeon/foes";
import { objectDef } from "../lib/world/objects";
import { guardedChestSpot } from "../lib/world/walkWorld";
import type { TrialStage } from "../lib/trials/stage";

const S = 3;
export const spotOf = (i: { sx: number; sy: number }): Pt => ({ x: i.sx / S, y: i.sy / S });
export const floorOf = (stage: TrialStage) => layoutFloorplan(stage.layout);

// The tiles a solid thing stands on (by its spot), and the campfire.
export function solidTiles(stage: TrialStage): Set<number> {
  const fp = floorOf(stage), out = new Set<number>();
  for (const i of stage.placements) {
    if (i.def === "foe") continue;
    const d = objectDef(i.def);
    if (d.collision !== "solid" || d.attach !== "floor") continue;
    const p = spotOf(i);
    out.add(Math.round(p.y) * fp.w + Math.round(p.x));
  }
  if (stage.fire) out.add(stage.fire.y * fp.w + stage.fire.x);
  return out;
}

export const foesIn = (stage: TrialStage, room: string): Pt[] => stage.placements.filter((i) => i.def === "foe" && i.room === room).map(spotOf);
export const guardianSpot = (stage: TrialStage): Pt => foesIn(stage, stage.layout.boss)[0];
// An optional room's guards patrol round its chest (walkWorld.ts guarding): where that chest stands.
export const chestOf = (stage: TrialStage, room: string): Pt => guardedChestSpot(stage.layout, room, stage.rooms[room], 1);

// Walk from the start to a spot, keeping off solid things and any tile `avoid` says, under the game's step rule.
export function walkTo(stage: TrialStage, to: Pt, avoid: (p: Pt) => boolean = () => false, from: Pt = stage.startAt): Pt[] | null {
  const fp = floorOf(stage), solid = solidTiles(stage), rule = stepRule(stage.layout, fp, startProgress(stage.layout));
  return findPath(fp, from, to, (a, b) => rule(a, b) && !solid.has(b.y * fp.w + b.x) && !avoid(b));
}

// Seen by a foe standing still at `f`, whichever way it faces (SIGHT_NEAR): what you can't walk past.
export const nearFoe = (fp: Floorplan, f: Pt) => (p: Pt) => Math.hypot(p.x - f.x, p.y - f.y) <= SIGHT_NEAR && lineOfSight(fp, f, p);
// Seen by a chest's guard, patrolling round it and seeing all round (foes.ts GUARD_REACH, SIGHT_RANGE).
export const nearGuard = (fp: Floorplan, chest: Pt) => (p: Pt) => Math.hypot(p.x - chest.x, p.y - chest.y) <= SIGHT_RANGE + GUARD_REACH && lineOfSight(fp, chest, p);

// The stage as text, for reading: # rock, . floor, = tunnel, D door, F foe, G the guardian, C a guarded chest, s the
// start, t a torch, b a bookcase, x something solid, o something walked over, ~ the campfire.
export function drawStage(stage: TrialStage): string {
  const fp = floorOf(stage), rows: string[][] = [];
  for (let y = 0; y < fp.h; y++) {
    rows.push([]);
    for (let x = 0; x < fp.w; x++) { const t = fp.tiles[y * fp.w + x]; rows[y].push(t === ROCK ? "#" : t === DOOR ? "D" : t === TUNNEL ? "=" : "."); }
  }
  const put = (p: Pt, c: string) => { const x = Math.round(p.x), y = Math.round(p.y); if (rows[y]?.[x] !== undefined) rows[y][x] = c; };
  for (const i of stage.placements) {
    const d = objectDef(i.def), p = spotOf(i);
    put(p, i.def === "foe" ? (i.room === stage.layout.boss ? "G" : "F") : i.def.includes("sconce") || i.def.includes("torch") ? "t" : i.def === "bookcase" ? "b" : d.collision === "solid" ? "x" : "o");
  }
  for (const id of stage.optional) put(chestOf(stage, id), "C");
  put(stage.startAt, "s");
  if (stage.fire) put(stage.fire, "~");
  const used = rows.map((r) => r.join("")).filter((r) => r.replace(/#/g, "").length > 0);
  return used.join("\n");
}

export { ROCK, DOOR, TUNNEL };
