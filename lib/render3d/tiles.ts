// lib/render3d/tiles.ts
// Tile variants (the user, 2026-11-15: "additional texture added to the current art"): instead of a
// picture laid over the floor or a wall, some of the dungeon's own tiles are drawn as a variant of
// themselves, PixelLab's edits of kit F's: the floor with moss in its cracks, the wall with a mouse hole
// at its foot, and the wall with a cobweb in a room's top corner. Each variant differs from the plain
// tile only where it adds something, so it meets its neighbours with no seam.
//
// The game's Stone shader (components/WalkView3D.tsx) lays the art in repeats across the world, not
// tile by tile: a floor or wall picture repeats every 1 u across, starting at whole x (so its middle
// sits on the line between two tiles), and the floor's every 36 / FLOOR_UP u down. So a variant is
// picked by the repeat ("cell") the pixel is in, from two grids worked out here:
// - face: a north wall face's cell (floor(x)) in front of floor row y: FACE codes;
// - moss: a floor cell (floor(x), the n-th repeat down from the top), 1 for moss.
// Pure, from the floor life (decor.ts placeFloorLife) and the seed, so nothing is saved.

import { FLOOR, ROCK, type Floorplan, type Pt } from "../dungeon/floorplan";
import type { RatHole, CobWeb } from "../dungeon/decor";

type Rng = () => number;

// What a wall face's cell shows (the face grid's values).
export const FACE = { plain: 0, hole: 1, webA: 2, webB: 3, webC: 4, webD: 5 } as const;
// The variants' pictures (kit F's: the game's walls).
export const TILE_ART = {
  moss: "/sprites/walk/kit-f-floor-moss.png", hole: "/sprites/walk/kit-f-north-hole.png",
  webA: "/sprites/walk/kit-f-north-web-a.png", webB: "/sprites/walk/kit-f-north-web-b.png",
  webC: "/sprites/walk/kit-f-north-web-c.png", webD: "/sprites/walk/kit-f-north-web-d.png",
};
// Floor repeats: the floor picture's 36 rows at FLOOR_UP texels a unit (stone.ts texelsPerU "up" at the
// game's 48 a unit and 60° pitch: 48 × sin 60°).
export const FLOOR_ROWS = 36;
export const FLOOR_UP = 48 * Math.sin(Math.PI / 3);
// Moss: this share of the floor cells round a puddle (their middles within MOSS_NEAR tiles of it), and
// this share of the rest. 🧪
export const MOSS_BY_PUDDLE = 0.5, MOSS_NEAR = 1.6, MOSS_ANY = 0.03;

// The floor cell (column, row down) a point (x, y in tiles) lies in, and a cell's middle.
export const floorCell = (x: number, y: number): Pt => ({ x: Math.floor(x), y: Math.ceil((y * FLOOR_UP) / FLOOR_ROWS) });
const cellMiddle = (c: Pt): Pt => ({ x: c.x + 0.5, y: ((c.y - 0.5) * FLOOR_ROWS) / FLOOR_UP });
// How many floor rows of cells a plan needs.
export const mossRows = (plan: Floorplan) => Math.ceil((plan.h * FLOOR_UP) / FLOOR_ROWS) + 2;

export function tileVariants(plan: Floorplan, life: { puddles: Pt[]; holes: RatHole[]; webs: CobWeb[] }, rng: Rng): { face: Uint8Array; moss: Uint8Array; mossRows: number } {
  const face = new Uint8Array(plan.w * plan.h), rows = mossRows(plan), moss = new Uint8Array(plan.w * rows);
  const setFace = (x: number, y: number, v: number) => { if (x >= 0 && x < plan.w && y >= 0 && y < plan.h) face[y * plan.w + x] = v; };
  // A hole's picture sits in the middle of its cell: the hole at x + ½ (the rat runs to there).
  for (const h of life.holes) setFace(h.x, h.y, FACE.hole);
  // A web hangs from a room's corner: the line half a tile left (or right) of its corner tile, which is
  // the middle of the cell left of it (or its own): the web's first 24 px there, its last 8 in the next.
  for (const w of life.webs) {
    if (w.side === "left") { setFace(w.x - 1, w.y, FACE.webA); setFace(w.x, w.y, FACE.webB); }
    else { setFace(w.x, w.y, FACE.webC); setFace(w.x - 1, w.y, FACE.webD); }
  }
  for (let r = 0; r < rows; r++) for (let x = 0; x < plan.w; x++) {
    const m = cellMiddle({ x, y: r });
    const near = life.puddles.some((p) => Math.hypot(p.x - m.x, p.y - m.y) < MOSS_NEAR);
    if (rng() < (near ? MOSS_BY_PUDDLE : MOSS_ANY)) moss[r * plan.w + x] = 1;
  }
  return { face, moss, mossRows: rows };
}

// 🧪 Lab-only wall tiles (the props brief, 2026-12-30, the user: "'wall tiles' … current walls adapted to make something
// unique", as the mouse hole was): more of kit F's north wall, each a PixelLab inpaint of the plain tile that changes
// only its middle (public/sprites/PIXELLAB.md), side by side in one picture, a 48-px column each. Drawn only where a lab
// asks (WalkView3D's `labWalls`: /lab/walls); the game never does, and tileVariants above is untouched by them.
export const LAB_WALLS = ["crack", "crumble", "arch", "niche", "drain", "scorch", "roots", "stain", "tally", "slit", "chains", "face"] as const;
export type LabWall = (typeof LAB_WALLS)[number];
export const LAB_WALL_ART = "/sprites/walk/lab-walls.png";
export const LAB_FACE0 = 16;            // a lab wall's face code: this + its place in LAB_WALLS
export const LAB_WALL_SHARE = 0.15;     // the share of plain top-wall cells that show one 🧪

// The lab's walls laid over a face grid (tileVariants' face): on cells of a room's top wall (floor under rock), every
// other one at most, on their own random stream (so nothing of the game's moves); never on or beside a hole or a web.
// The draws don't hang on the face grid, so a lab can find where they go from the floorplan alone (labWallSpots).
export function labWallVariants(plan: Floorplan, face: Uint8Array, rng: Rng, kinds: number[] = LAB_WALLS.map((_, i) => i), share = LAB_WALL_SHARE): Uint8Array {
  const out = face.slice(), game = (i: number) => face[i] !== 0;
  for (const { x, y, code } of labWallSpots(plan, rng, kinds, share)) {
    const i = y * plan.w + x;
    if (!game(i) && !(x > 0 && game(i - 1)) && !(x + 1 < plan.w && game(i + 1))) out[i] = code;
  }
  return out;
}
export function labWallSpots(plan: Floorplan, rng: Rng, kinds: number[] = LAB_WALLS.map((_, i) => i), share = LAB_WALL_SHARE): { x: number; y: number; code: number }[] {
  const at = (x: number, y: number) => (x >= 0 && x < plan.w && y >= 0 && y < plan.h ? plan.tiles[y * plan.w + x] : ROCK), out: { x: number; y: number; code: number }[] = [];
  for (let y = 1; y < plan.h; y++) for (let x = 0; x < plan.w; x++) {
    if (at(x, y) !== FLOOR || at(x, y - 1) !== ROCK) continue;
    const pick = rng() < share, kind = kinds[Math.floor(rng() * kinds.length)];
    const last = out[out.length - 1];
    if (pick && !(last && last.y === y && last.x === x - 1)) out.push({ x, y, code: LAB_FACE0 + kind });
  }
  return out;
}

// In the game since 2026-12-30 (the user: "approve all walls except arrow slits as they dont fit … ensure that the walls
// and their changes are random enough to not feel too repetitive"): the same pictures (LAB_WALLS' codes and picture; the
// arrow slit left out) on rooms' top walls, room by room. A room has none (WALL_BARE of them), one, or two in a wide one;
// never two the same in a room; the kinds dealt from a shuffled deck, so every kind comes round before any comes again;
// never on or beside a hole or a web, nor where a wall torch hangs, and never next to each other. From the seed (+ 931,
// their own stream, after the rest), so nothing's saved and nothing of the game's moves.
export const WALL_TILES = LAB_WALLS.filter((w) => w !== "slit");
export const WALL_BARE = 0.3;           // the share of rooms whose top wall is left plain 🧪
export const WALL_PER = 5;              // a second one in a room once its top wall has this many open cells 🧪
export function wallTiles(plan: Floorplan, face: Uint8Array, rng: Rng, torches: Pt[] = []): Uint8Array {
  const out = face.slice(), at = (x: number, y: number) => (x >= 0 && x < plan.w && y >= 0 && y < plan.h ? plan.tiles[y * plan.w + x] : ROCK);
  let deck: number[] = [];
  const deal = (not: number[]) => {
    if (deck.length === 0) { deck = WALL_TILES.map((w) => LAB_WALLS.indexOf(w)); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } }
    const k = deck.findIndex((d) => !not.includes(d));
    return deck.splice(k < 0 ? 0 : k, 1)[0];
  };
  for (const id of Object.keys(plan.rooms).sort()) {
    const top = plan.rooms[id].reduce((a, b) => (b.y < a.y ? b : a)), y = top.y;
    const open: number[] = [];
    for (let x = top.x; x < top.x + top.w; x++) {
      const i = y * plan.w + x;
      if (at(x, y) !== FLOOR || at(x, y - 1) !== ROCK || face[i] !== 0 || face[i - 1] !== 0 || face[i + 1] !== 0) continue;
      if (torches.some((t) => Math.abs(t.x - x) < 1.5 && Math.abs(t.y - y) < 1.5)) continue;
      open.push(x);
    }
    if (open.length === 0 || rng() < WALL_BARE) continue;
    const want = open.length >= WALL_PER && rng() < 0.5 ? 2 : 1, used: number[] = [], put: number[] = [];
    for (let n = 0; n < want; n++) {
      const free = open.filter((x) => put.every((p) => Math.abs(p - x) > 2));
      if (free.length === 0) break;
      const x = free[Math.floor(rng() * free.length)], kind = deal(used);
      used.push(kind); put.push(x); out[y * plan.w + x] = LAB_FACE0 + kind;
    }
  }
  return out;
}
