// lib/render3d/battleView.ts
// 🧪 Where the camera stands for a fight's backdrop (/lab/battleroom; the user, 2026-12-02: "pick a local and
// non obstructed corner to view the battle from": the room's middle let a table between the camera and the
// fight blow up out of all proportion). Pure: the floorplan, the solid tiles and where the fight is.
//
// The camera stands a few tiles from the fight, on the room's floor, looking at it from the south side
// (south, or up to SPREAD either way: the rock south of a room is drawn as a low rim, so looking south
// shows over it into nothing). From each spot tried, the line to the fight and on past it (BEYOND), and
// the strip across the fight where the two sides stand (FIGHT_HALF either way), must be clear of rock and
// of anything solid, by CLEAR either side. Of the clear spots, the best is nearest the wanted distance and
// looking most nearly north, with a wall a fair way behind the fight (WALL_BEHIND) to frame it. With no
// clear spot, the least blocked one.
import { ROCK, type Floorplan, type Pt, type Rect } from "../dungeon/floorplan";

export const VIEW_DIST = 4.5;           // 🧪 tiles from the fight, wanted
export const DISTS = [-1, 0, 1, 2];     // …tried this much nearer or further
export const SPREAD = 60;               // 🧪 degrees either side of looking north, tried in STEP steps
export const STEP = 15;
export const BEYOND = 4;                // 🧪 tiles past the fight that must be clear too (behind the foes: 2.5 left a table just behind them)
export const CLEAR = 0.7;               // 🧪 tiles either side of the line kept clear
export const FIGHT_HALF = 1.5;          // 🧪 tiles either side of the fight, across the view, where the two sides stand
export const WALL_BEHIND: [number, number] = [3, 10]; // tiles behind the fight a wall frames it from

export type Viewpoint = { from: Pt; to: Pt; blocked: number };

const inRects = (rs: Rect[], x: number, y: number) => rs.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

// What the camera looks at needn't be exactly where you stand: the battle draws the fighters over the picture,
// so it may be any floor within NUDGE tiles of you (the user's room 1: you were by a table, so every view of
// you had the table in it). Each tile further costs NUDGE_COST, so a clear view of you still wins.
export const NUDGE = 2.5;               // 🧪 tiles
export const NUDGE_COST = 4;

export function battleViewpoint(fp: Floorplan, floors: Rect[], solid: Set<string>, at: Pt, dist = VIEW_DIST): Viewpoint {
  let best: { v: Viewpoint; score: number } | null = null;
  for (let dy = -Math.floor(NUDGE); dy <= Math.floor(NUDGE); dy++) for (let dx = -Math.floor(NUDGE); dx <= Math.floor(NUDGE); dx++) {
    const near = Math.hypot(dx, dy), to = { x: at.x + dx, y: at.y + dy };
    if (near > NUDGE || !inRects(floors, to.x, to.y) || fp.tiles[to.y * fp.w + to.x] === ROCK || solid.has(`${to.x},${to.y}`)) continue;
    const got = viewOf(fp, floors, solid, to, dist);
    if (got && (!best || got.score - near * NUDGE_COST > best.score)) best = { v: got.v, score: got.score - near * NUDGE_COST };
  }
  // (Nowhere on the floor to stand or look: straight south, as far as asked.)
  return best?.v ?? { from: { x: at.x, y: at.y + dist }, to: { ...at }, blocked: -1 };
}

// The best spot to see the fight at `at` from, and how good it is (null: nowhere on the floor to stand).
function viewOf(fp: Floorplan, floors: Rect[], solid: Set<string>, at: Pt, dist: number): { v: Viewpoint; score: number } | null {
  const blockedAt = (x: number, y: number) => {
    const tx = Math.round(x), ty = Math.round(y);
    return tx < 0 || ty < 0 || tx >= fp.w || ty >= fp.h || fp.tiles[ty * fp.w + tx] === ROCK || solid.has(`${tx},${ty}`);
  };
  // How many samples are blocked: on (and CLEAR either side of) the lines from `from` through the fight's middle
  // and through where each side stands (FIGHT_HALF across it: the battle draws yours left, theirs right), each
  // on BEYOND past it (the user's room 1: a table behind and right of the middle sat right behind the foe).
  const blockage = (from: Pt) => {
    const dx = at.x - from.x, dy = at.y - from.y, len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
    let n = 0;
    for (const side of [-FIGHT_HALF, 0, FIGHT_HALF]) {
      const tx = at.x + px * side, ty = at.y + py * side, lx = tx - from.x, ly = ty - from.y, l = Math.hypot(lx, ly) || 1, ux = lx / l, uy = ly / l;
      for (let s = 0.75; s <= l + BEYOND; s += 0.25) for (const o of [-CLEAR, 0, CLEAR]) if (blockedAt(from.x + ux * s - uy * o, from.y + uy * s + ux * o)) n++;
    }
    return n;
  };
  // How far behind the fight, along the view, the first rock is (a wall to frame it), or Infinity.
  const wallBehind = (from: Pt) => {
    const dx = at.x - from.x, dy = at.y - from.y, len = Math.hypot(dx, dy) || 1;
    for (let s = 0.5; s <= WALL_BEHIND[1] + 2; s += 0.5) {
      const x = Math.round(at.x + (dx / len) * s), y = Math.round(at.y + (dy / len) * s);
      if (x < 0 || y < 0 || x >= fp.w || y >= fp.h || fp.tiles[y * fp.w + x] === ROCK) return s;
    }
    return Infinity;
  };
  let best: { v: Viewpoint; score: number } | null = null;
  for (const dd of DISTS) for (let a = -SPREAD; a <= SPREAD; a += STEP) {
    const d = dist + dd, rad = (a * Math.PI) / 180;
    const from = { x: at.x + Math.sin(rad) * d, y: at.y + Math.cos(rad) * d }; // (a = 0: due south of the fight, looking north)
    if (!inRects(floors, Math.round(from.x), Math.round(from.y)) || blockedAt(from.x, from.y)) continue;
    const blocked = blockage(from), wall = wallBehind(from);
    const framed = wall >= WALL_BEHIND[0] && wall <= WALL_BEHIND[1];
    const score = -blocked * 100 - Math.abs(dd) * 2 - Math.abs(a) / STEP + (framed ? 3 : 0);
    if (!best || score > best.score) best = { v: { from, to: { ...at }, blocked }, score };
  }
  return best;
}
