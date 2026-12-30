// tests/decor3d.test.ts: everything that stands in the Labyrinth is built in 3D (the user, 2026-12-28: "create 3D
// assets of everything that goes into the dungeon"), not a flat picture standing up like a cut-out.
import { describe, expect, it } from "vitest";
import { OBJECTS } from "@/lib/world/objects";
import { DECOR_3D, PROPS_3D } from "@/lib/render3d/props3d";
import { recipeOf } from "@/lib/props/recipes/load";
import { CANDLE_GROUPS, candleGroup } from "@/components/Decor3D";

// Drawn in 3D by WalkView3D itself (its own case for each), or not a thing on the floor at all.
const OWN_CASE = ["lever", "bars", "gate", "gate-open", "vendor", "chair", "pool", "campfire", "candle", "floor-candle", "candle-wall", "candle-wall-side", "candle-wall-south",
  "sconce", "sconce-side", "standing-torch"];
const NOT_FURNITURE = new Set(["npc", "creature", "structure"]); // people and creatures (their art), and the rock's own shapes
const UNDRAWN = ["banner"]; // (in the data, never drawn in the 3D view)

describe("the dungeon's things in 3D", () => {
  it("has a 3D drawing for every thing that stands on the floor", () => {
    const flat = Object.values(OBJECTS).filter((d) => !NOT_FURNITURE.has(d.kind) && !OWN_CASE.includes(d.id) && !UNDRAWN.includes(d.id) && !DECOR_3D[d.id] && !PROPS_3D[d.id]);
    expect(flat.map((d) => d.id)).toEqual([]);
  });
  it("reads every recipe the last flat things became, with a wick for each flame the lights burn", () => {
    for (const id of ["dungeon-skull", "dungeon-nest", "dungeon-backpack", "dungeon-club"]) expect(recipeOf(id), id).not.toBeNull();
    const wicks = (id: string) => recipeOf(id)?.parts.filter((p) => p.id.startsWith("wick")).length;
    expect([wicks("dungeon-candles"), wicks("dungeon-standing-torch-v2"), wicks("dungeon-sconce")]).toEqual([3, 1, 1]);
  });
  it("draws candles as one of their groups, the same one every time for a spot, and every group burning", () => {
    for (const id of CANDLE_GROUPS) expect(recipeOf(id)?.parts.filter((p) => p.id.startsWith("wick")).length, id).toBeGreaterThan(0);
    expect(candleGroup("c:3,4")).toBe(candleGroup("c:3,4"));
    const seen = new Set(Array.from({ length: 60 }, (_, i) => candleGroup(`candle:${i}`)));
    expect(seen.size).toBe(CANDLE_GROUPS.length);
  });
});
