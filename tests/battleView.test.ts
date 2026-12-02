import { describe, expect, it } from "vitest";
import { battleViewpoint, VIEW_DIST } from "../lib/render3d/battleView";
import { ROCK, FLOOR, type Floorplan, type Rect } from "../lib/dungeon/floorplan";

// A plain room: rock round a w × h floor at (2, 2).
function room(w: number, h: number): { fp: Floorplan; floors: Rect[] } {
  const W = w + 4, H = h + 4, tiles = new Uint8Array(W * H).fill(ROCK);
  for (let y = 2; y < 2 + h; y++) for (let x = 2; x < 2 + w; x++) tiles[y * W + x] = FLOOR;
  const floors = [{ x: 2, y: 2, w, h }];
  return { fp: { w: W, h: H, tiles, rooms: { r: floors }, doors: [], tunnels: {} }, floors };
}

describe("where a fight's backdrop is seen from", () => {
  it("an empty room: due south of the fight, at the wanted distance, looking north", () => {
    const { fp, floors } = room(14, 14);
    const v = battleViewpoint(fp, floors, new Set(), { x: 9, y: 6 });
    expect(v.blocked).toBe(0);
    expect(v.from.x).toBeCloseTo(9);
    expect(v.from.y).toBeCloseTo(6 + VIEW_DIST);
  });

  it("steps round a table between it and the fight, to a clear line", () => {
    const { fp, floors } = room(14, 14);
    const solid = new Set(["9,10", "9,11"]); // a table on the straight-on line, south of the fight
    const v = battleViewpoint(fp, floors, solid, { x: 9, y: 6 });
    expect(v.blocked).toBe(0);
    expect(v.from.x).not.toBeCloseTo(9); // (off to one side)
    expect(v.from.y).toBeGreaterThan(6); // (still from the south side)
  });

  it("stays on the room's floor, never in the rock", () => {
    const { fp, floors } = room(8, 6);
    const v = battleViewpoint(fp, floors, new Set(), { x: 5, y: 4 });
    const tx = Math.round(v.from.x), ty = Math.round(v.from.y);
    expect(fp.tiles[ty * fp.w + tx]).not.toBe(ROCK);
  });

  it("with nothing clear, still somewhere: the least blocked", () => {
    const { fp, floors } = room(14, 14);
    const solid = new Set<string>();
    for (let x = 2; x < 16; x++) solid.add(`${x},7`); // a row of crates right across, just behind the fight
    const v = battleViewpoint(fp, floors, solid, { x: 9, y: 6 });
    expect(v.blocked).toBeGreaterThan(0);
    expect(Number.isFinite(v.from.x)).toBe(true);
  });
});

describe("what it looks at", () => {
  it("shifts off you to clear floor nearby when you're up against something", () => {
    const { fp, floors } = room(14, 14);
    const solid = new Set<string>();
    solid.add("9,5"); solid.add("10,5"); // a table right beside you, to the north
    const v = battleViewpoint(fp, floors, solid, { x: 9, y: 6 });
    expect(v.blocked).toBe(0);
    expect(Math.hypot(v.to.x - 9, v.to.y - 6)).toBeGreaterThan(0);
    expect(Math.hypot(v.to.x - 9, v.to.y - 6)).toBeLessThanOrEqual(2.5);
  });

  it("stays on you when the view of you is clear", () => {
    const { fp, floors } = room(14, 14);
    expect(battleViewpoint(fp, floors, new Set(), { x: 9, y: 8 }).to).toEqual({ x: 9, y: 8 });
  });
});
