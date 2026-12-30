// tests/labWalls.test.ts: the lab-only wall tiles (lib/render3d/tiles.ts LAB_WALLS; /lab/walls; the props brief, 2026-12-30).
// The game's own variants (mouse holes, cobwebs, moss) don't move for them, they never land on or beside one, and each
// picture is kit F's north wall changed only in its middle, so it meets its neighbours with no seam.
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { tileVariants, labWallVariants, labWallSpots, wallTiles, WALL_TILES, LAB_WALLS, LAB_WALL_ART, LAB_FACE0, FACE } from "@/lib/render3d/tiles";
import { FLOOR, ROCK, type Floorplan } from "@/lib/dungeon/floorplan";

const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
// A plan of two rooms under rock, a corridor between them.
function plan(): Floorplan {
  const w = 24, h = 12, tiles = new Uint8Array(w * h).fill(ROCK);
  for (let y = 2; y < 8; y++) for (let x = 1; x < 10; x++) tiles[y * w + x] = FLOOR;
  for (let y = 3; y < 10; y++) for (let x = 13; x < 23; x++) tiles[y * w + x] = FLOOR;
  for (let x = 10; x < 13; x++) tiles[5 * w + x] = FLOOR;
  return { w, h, tiles, rooms: { a: [{ x: 1, y: 2, w: 9, h: 6 }], b: [{ x: 13, y: 3, w: 10, h: 7 }] }, doors: [], tunnels: {} };
}
const LIFE = { puddles: [{ x: 4, y: 5 }, { x: 18, y: 7 }], holes: [{ x: 5, y: 2, from: 2 }], webs: [{ x: 1, y: 2, side: "left" as const }, { x: 22, y: 3, side: "right" as const }] };
const sum = (a: Uint8Array) => a.reduce((n, v, i) => (n * 31 + v * (i + 1)) % 1000000007, 7);

describe("the lab's wall tiles", () => {
  it("leaves the game's own tile variants as they were (a fixed seed's, pinned 2026-12-30)", () => {
    const v = tileVariants(plan(), LIFE, seeded(910));
    expect([sum(v.face), sum(v.moss), v.mossRows]).toEqual([GAME_FACE, GAME_MOSS, 16]);
  });
  it("puts them on rooms' top walls only, never on or beside a hole or a web, and touches nothing else", () => {
    const p = plan(), v = tileVariants(p, LIFE, seeded(910)), before = v.face.slice();
    const out = labWallVariants(p, v.face, seeded(931), undefined, 1);
    expect(v.face).toEqual(before);
    let lab = 0;
    for (let i = 0; i < out.length; i++) {
      if (out[i] === before[i]) continue;
      expect(before[i]).toBe(FACE.plain);
      expect([p.tiles[i], p.tiles[i - p.w]]).toEqual([FLOOR, ROCK]);
      expect([before[i - 1], before[i + 1]]).toEqual([0, 0]);
      expect(out[i]).toBeGreaterThanOrEqual(LAB_FACE0); expect(out[i]).toBeLessThan(LAB_FACE0 + LAB_WALLS.length);
      lab++;
    }
    expect(lab).toBeGreaterThan(3);
    expect(labWallVariants(p, v.face, seeded(931), undefined, 0)).toEqual(before);
  });
  it("finds the same spots from the floorplan alone (as /lab/walls does), whatever the game's variants", () => {
    const p = plan(), spots = labWallSpots(p, seeded(931), [3], 1), out = labWallVariants(p, new Uint8Array(p.w * p.h), seeded(931), [3], 1);
    expect(spots.map((s) => `${s.x},${s.y},${s.code}`)).toEqual([...out].flatMap((c, i) => (c ? [`${i % p.w},${Math.floor(i / p.w)},${c}`] : [])));
  });
  it("puts the game's on top walls a few to a room, never the same twice in a room, never the arrow slit, every kind before any again", () => {
    // Many rooms side by side, each a strip of floor under rock.
    const w = 200, h = 6, tiles = new Uint8Array(w * h).fill(ROCK), rooms: Floorplan["rooms"] = {};
    for (let k = 0; k < 20; k++) { const x0 = k * 10 + 1; rooms[`r${String(k).padStart(2, "0")}`] = [{ x: x0, y: 2, w: 8, h: 3 }]; for (let y = 2; y < 5; y++) for (let x = x0; x < x0 + 8; x++) tiles[y * w + x] = FLOOR; }
    const p: Floorplan = { w, h, tiles, rooms, doors: [], tunnels: {} }, face = new Uint8Array(w * h);
    face[2 * w + 5] = FACE.hole;
    const out = wallTiles(p, face, seeded(931), [{ x: 13, y: 2 }]);
    expect(wallTiles(p, face, seeded(931), [{ x: 13, y: 2 }])).toEqual(out);
    const kinds: number[] = [];
    for (const id of Object.keys(rooms)) {
      const r = rooms[id][0], here = [...out.slice(2 * w + r.x, 2 * w + r.x + r.w)].map((c, i) => ({ c, x: r.x + i })).filter((q) => q.c >= LAB_FACE0);
      expect(here.length).toBeLessThanOrEqual(2);
      expect(new Set(here.map((q) => q.c)).size).toBe(here.length);
      for (const q of here) { expect(LAB_WALLS[q.c - LAB_FACE0]).not.toBe("slit"); expect(Math.abs(q.x - 5)).toBeGreaterThan(1); expect(Math.abs(q.x - 13)).toBeGreaterThan(1); }
      if (here.length === 2) expect(Math.abs(here[0].x - here[1].x)).toBeGreaterThan(2);
      kinds.push(...here.map((q) => q.c));
    }
    expect(kinds.length).toBeGreaterThan(8);
    expect(new Set(kinds.slice(0, WALL_TILES.length)).size).toBe(Math.min(kinds.length, WALL_TILES.length));
    expect([...out].filter((c, i) => c !== face[i] && c < LAB_FACE0)).toEqual([]);
  });
  it("draws each from kit F's north wall, changed only in its middle, side by side in one picture", async () => {
    const plain = await sharp("public/sprites/walk/kit-f-north.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const atlas = await sharp(`public${LAB_WALL_ART}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([atlas.info.width, atlas.info.height]).toEqual([48 * LAB_WALLS.length, 87]);
    const seams: string[] = [];
    for (const [k, name] of LAB_WALLS.entries()) {
      const t = await sharp(`public/sprites/walk/kit-f-north-${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([t.info.width, t.info.height], name).toEqual([48, 87]);
      for (let y = 0; y < 87; y++) for (let x = 0; x < 48; x++) {
        const i = (y * 48 + x) * 4, a = (y * 48 * LAB_WALLS.length + k * 48 + x) * 4;
        if (t.data.readUInt32BE(i) !== atlas.data.readUInt32BE(a)) seams.push(`${name} differs from the atlas at ${x},${y}`);
        if ((x < 3 || x > 44 || y < 3) && t.data.readUInt32BE(i) !== plain.data.readUInt32BE(i)) seams.push(`${name} changed at its edge ${x},${y}`);
      }
    }
    expect(seams.slice(0, 5)).toEqual([]);
  });
});
const GAME_FACE = 403824271, GAME_MOSS = 370978627;
