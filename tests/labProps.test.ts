// tests/labProps.test.ts: the props brief's drafts in /lab/props (2026-12-30: improved versions of the Labyrinth's props,
// crypt nests and new props, none drawn by the game yet) kept to the game's 3D rules (world/rendering.md §4.8): each reads,
// in the dungeon palette, standing on the floor inside its footprint, and cheap to draw.
import { describe, expect, it } from "vitest";
import { partFaces, type Recipe } from "@/lib/props/recipe";
import { batchFaces } from "@/lib/props/batch";
import { recipeOf } from "@/lib/props/recipes/load";
import { FROM_RECIPE } from "@/components/Decor3D";
import { PROPS, REACH } from "@/app/lab/props/props";
import palette from "@/art/palettes/dungeon.json";

const VIEW = { pitch: Math.PI / 3, stretch: 2 };
const PX = 1 / 48;
// Every colour from the dungeon's palette; the wood picture's warm tint is the one the game's recipes already use.
const COLOURS = new Set([...palette.stone, ...palette.wax, ...palette.iron, ...palette.rust, ...palette.wood, ...palette.flame, "#d9b48a", "#ffffff"].map((c) => c.toLowerCase()));
const drafts = PROPS.filter((p) => p.recipe);
const recipes = drafts.flatMap((p) => [p.recipe!, `${p.recipe}-open`]).map((id) => [id, recipeOf(id)] as const).filter(([id, r]) => r || !id.endsWith("-open"));
const pointsOf = (r: Recipe) => r.parts.flatMap((p) => partFaces(p, VIEW)).filter((f) => !f.hull).flatMap((f) => f.points);

describe("the props lab's drafts", () => {
  it("reads every recipe the game draws, and every draft's", () => {
    for (const id of Object.values(FROM_RECIPE)) expect(recipeOf(id!), id).not.toBeNull();
    for (const [id, r] of recipes) expect(r, id).not.toBeNull();
    expect(drafts.length).toBeGreaterThanOrEqual(15);
  });
  it("paints every draft in the dungeon's palette", () => {
    const off: string[] = [];
    for (const [id, r] of recipes) for (const p of r!.parts) for (const [face, f] of Object.entries(p.faces)) {
      const c = f.kind === "colour" ? f.colour : null;
      for (const v of [c, f.tint]) if (v && !COLOURS.has(v.toLowerCase())) off.push(`${id} ${p.id}.${face} ${v}`);
    }
    expect(off).toEqual([]);
  });
  it("stands each floor draft on the floor, inside its footprint", () => {
    const wrong: string[] = [];
    for (const p of drafts) {
      if (p.mount !== undefined) continue; // (on a wall)
      for (const id of [p.recipe!, `${p.recipe}-open`]) {
        const r = recipeOf(id); if (!r) continue;
        const pts = pointsOf(r), [rx, rz] = REACH[p.id];
        const low = Math.min(...pts.map((q) => q[1]));
        const x = Math.max(...pts.map((q) => Math.abs(q[0]))), z = Math.max(...pts.map((q) => Math.abs(q[2])));
        if (Math.abs(low) > PX) wrong.push(`${id}: lowest ${low.toFixed(3)}`);
        if (x > rx + 0.1 || z > rz + 0.1) wrong.push(`${id}: reaches ${x.toFixed(2)} × ${z.toFixed(2)}, footprint ${rx} × ${rz}`);
      }
    }
    expect(wrong).toEqual([]);
  });
  it("keeps each draft cheap: 20 parts or so, gathered into a handful of drawings", () => {
    const heavy: string[] = [];
    for (const [id, r] of recipes) {
      const { batches, alone } = batchFaces(r!.parts.flatMap((p) => partFaces(p, VIEW)), { lit: true, colourOf: () => [1, 1, 1] });
      if (r!.parts.length > 20 || batches.length + alone.length > 5) heavy.push(`${id}: ${r!.parts.length} parts, ${batches.length + alone.length} drawings`);
    }
    expect(heavy).toEqual([]);
  });
});
