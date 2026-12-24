// lib/dungeon/alcove.ts — open alcoves (the user, 2026-12-08; world version 26): the barred pocket's shape (pocket.ts),
// with no bars, in ordinary rooms, so the Labyrinth feels lived in.
// - Where: ALCOVE_CHANCE of the rooms of ALCOVE_KINDS it fits in (never the entrance, the boss's, a large room, the lever's or the
//   barred pocket's), in the room's top left or right corner, wherever pocketIn says the 4 × 4 nook fits (off the doors
//   and the room's middle, the rest of the room left in one piece). Its wall of rock goes into the layout, as the pocket's.
// - What it holds (the user's "even mix"), ALCOVE_FILL: crates and barrels (the crates searched as a corner's are), the
//   room's vending machine (it has one rolled for it if it hadn't), or a small chest holding a chest room's finds
//   (rolled as it's opened: app/dungeon/page.tsx walkAlcove; its own finds in the room's sack, SackItem.find "alcove").
// Rolled once as the run starts (walkRun.ts startWalkRun), each room from the run's seed and its id (`alcove:<seed>:<room>`),
// so nothing else the run rolls moves. Placed by lib/world/place.ts (pass 0: its crates or machine, then its floor kept
// to itself); its chest stands where `Room.alcove` says (walkWorld.ts thingsOf), not placed.

import type { Layout } from "./layout";
import type { DungeonMap } from "./map";
import { ROCK, type Floorplan, type Rect, type Pt } from "./floorplan";
import { layoutFloorplan, roomCentre } from "./layout";
import { pocketIn } from "./pocket";
import { rollVend } from "./vend";
import { SCONCE_EVERY } from "./torch";
import type { Room } from "./run";

export const ALCOVES_V = 26;       // the world version they come in (walkRun.ts startWalkRun rolls them only for runs made at it)
export const ALCOVE_CHANCE = 0.5;  // 🧪 of the rooms a 4 × 4 nook fits in (most rooms are too small, or have a doorway by a top corner)
export const ALCOVE_KINDS = new Set(["easy", "hard", "miniboss", "chest", "stash", "pool", "treasure", "merchant", "witch", "empty"]);
export type AlcoveFill = "boxes" | "vendor" | "chest";
export const ALCOVE_FILL: AlcoveFill[] = ["boxes", "vendor", "chest"]; // each as likely (the user: "even mix")
export const ALCOVE_BOXES: [number, number] = [3, 4];                    // 🧪 crates and barrels in one
export const ALCOVE_GAPS = { door: 2, middle: 2 };                     // 🧪 tiles it keeps off the doors and the room's middle (the barred pocket keeps 3)
export const ALCOVE_CRATE = 0.6;                                         // 🧪 of them a crate to search (else a barrel)

// An alcove, as saved in its room (Room.alcove): `inside` its floor, `wall` the rock down its inner side, `side` which
// corner it's in, `fill` what it holds, and (holding a chest) where the chest stands.
export type Alcove = { inside: Rect; wall: Rect; side: "left" | "right"; fill: AlcoveFill; chest?: Pt };
type Rng = () => number;

const tilesOf = (r: Rect): Pt[] => { const out: Pt[] = []; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push({ x, y }); return out; };
// The tiles it keeps to itself: its floor (place.ts marks them taken once its own things are in).
export const alcoveTiles = (a: Alcove): Pt[] => tilesOf(a.inside);

// Where the wall torches go along a room's top walls (lib/world/place.ts pass 5's spots, worked out the same way): an
// alcove's wall never stands under one, or the torch would lose its place.
function torchSpots(fp: Floorplan, id: string): Set<number> {
  const out = new Set<number>(), rock = (x: number, y: number) => x < 0 || y < 0 || x >= fp.w || y >= fp.h || fp.tiles[y * fp.w + x] === ROCK;
  for (const r of fp.rooms[id] ?? []) {
    const spots: number[] = [];
    for (let x = r.x + 1; x < r.x + r.w - 1; x++) if ([-1, 0, 1].every((dx) => rock(x + dx, r.y - 1))) spots.push(x);
    const n = Math.max(1, Math.round(r.w / SCONCE_EVERY));
    for (let i = 0; spots.length && i < n; i++) out.add(spots[Math.min(spots.length - 1, Math.floor(((i + 0.5) / n) * spots.length))]);
  }
  return out;
}

// A run's alcoves, added to its rooms and its layout. `seeded` rolls each room's from its own text.
export function addAlcoves(map: DungeonMap, layout: Layout, rooms: Record<string, Room>, seed: number, seeded: (text: string) => Rng): { rooms: Record<string, Room>; layout: Layout } {
  const fp = layoutFloorplan(layout), out = { ...rooms }, laid = { ...layout.rooms };
  for (const id of Object.keys(layout.rooms).sort()) {
    const r = rooms[id];
    if (!r || id === map.start || id === map.boss || map.nodes[id]?.large || r.pocket || r.vault || r.lever || !ALCOVE_KINDS.has(r.kind)) continue;
    const torches = torchSpots(fp, id);
    const fits = (["left", "right"] as const).flatMap((side) => { const p = pocketIn(fp, layout, id, side, ALCOVE_GAPS); return p && !torches.has(p.wall.x) ? [{ side, p }] : []; });
    if (fits.length === 0) continue;
    const rng = seeded(`alcove:${seed}:${id}`);
    if (rng() >= ALCOVE_CHANCE) continue;
    const fill = ALCOVE_FILL[Math.floor(rng() * ALCOVE_FILL.length)];
    const { side, p } = fits[Math.floor(rng() * fits.length)];
    const alcove: Alcove = { inside: p.inside, wall: p.wall, side, fill, ...(fill === "chest" ? { chest: p.chest } : {}) };
    // (Holding the machine: the room's own, else one rolled for it, its prices from the same stream.)
    const vend = fill === "vendor" ? r.vend ?? rollVend(false, rng, true) ?? undefined : r.vend;
    out[id] = { ...r, alcove, ...(vend ? { vend } : {}) };
    laid[id] = { ...laid[id], inner: [...(laid[id].inner ?? []), p.wall] };
  }
  return { rooms: out, layout: { ...layout, rooms: laid } };
}

// Dug alcoves (the user, 2026-12-25: "what if an alcove could have a corridor behind it?"; world version 27, DUG_V, in
// place of the open ones above, which runs made at 26 keep): the nook dug back into the rock behind a room's top wall instead of taken out of its floor, so small rooms can hold one and
// keep all their floor. DUG_W by DUG_D tiles of floor (LayoutRoom.dug), opening onto the room's top row, with DUG_ROCK
// tiles of rock left behind it and at its sides (any less and the room or tunnel beyond has a full-height wall standing in
// it, and you see down into the nook over that room's low south rim: the user, 2026-12-25); never by a door. (The wall torches are placed after it, so they move
// along the wall to wherever there's rock to hang on; the nook gets one of its own, as any floor does: place.ts pass 5.)
export const DUG_V = 27;          // the world version they come in (walkRun.ts startWalkRun)
export const DUG_W = 4, DUG_D = 3;
export const DUG_CHANCE = 0.3;   // 🧪 of the rooms one fits behind (about 8 a run)
export const DUG_ROCK = { back: 3, side: 2 }; // 🧪 tiles of solid rock it keeps behind it and at its sides

// Where a nook dug behind a room's top wall fits, or null: each spot along the wall that's rock all round, in a random order.
// `dug`: the nooks already dug this run (the floorplan doesn't have them yet), kept as far off as any floor.
function dugIn(fp: Floorplan, id: string, rng: Rng, dug: Rect[]): Rect | null {
  const floors = fp.rooms[id];
  if (!floors?.length) return null;
  const f = floors.reduce((a, b) => (b.y < a.y ? b : a));
  const inDug = (x: number, y: number) => dug.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
  const rock = (x: number, y: number) => x >= 0 && y >= 0 && x < fp.w && y < fp.h && fp.tiles[y * fp.w + x] === ROCK && !inDug(x, y);
  const doors = fp.doors.filter((d) => d.room === id);
  const spots: Rect[] = [];
  for (let x0 = f.x; x0 + DUG_W <= f.x + f.w; x0++) {
    let ok = true;
    for (let y = f.y - DUG_D - DUG_ROCK.back; y <= f.y - 1 && ok; y++) for (let x = x0 - DUG_ROCK.side; x < x0 + DUG_W + DUG_ROCK.side && ok; x++) if (!rock(x, y)) ok = false;
    if (!ok || doors.some((d) => d.x >= x0 - 1 && d.x <= x0 + DUG_W && d.y >= f.y - 2 && d.y <= f.y)) continue;
    spots.push({ x: x0, y: f.y - DUG_D, w: DUG_W, h: DUG_D });
  }
  return spots.length ? spots[Math.floor(rng() * spots.length)] : null;
}

// A run's dug alcoves, in place of addAlcoves: the same rooms and fills, the floor added to the layout.
export function addDugAlcoves(map: DungeonMap, layout: Layout, rooms: Record<string, Room>, seed: number, seeded: (text: string) => Rng, chance = DUG_CHANCE): { rooms: Record<string, Room>; layout: Layout } {
  const fp = layoutFloorplan(layout), out = { ...rooms }, laid = { ...layout.rooms }, dug: Rect[] = [];
  for (const id of Object.keys(layout.rooms).sort()) {
    const r = rooms[id];
    if (!r || id === map.start || id === map.boss || map.nodes[id]?.large || r.pocket || r.vault || r.lever || !ALCOVE_KINDS.has(r.kind)) continue;
    const rng = seeded(`alcove:${seed}:${id}`);
    if (rng() >= chance) continue;
    const inside = dugIn(fp, id, rng, dug);
    if (!inside) continue;
    dug.push(inside);
    const fill = ALCOVE_FILL[Math.floor(rng() * ALCOVE_FILL.length)];
    // (Its crates line its back and the side nearer the room's middle wall; no wall of its own: the rock is its wall.)
    const side = inside.x + inside.w / 2 < roomCentre(layout.rooms[id]).x ? "left" : "right";
    const alcove: Alcove = { inside, wall: { x: inside.x, y: inside.y, w: 0, h: 0 }, side, fill,
      ...(fill === "chest" ? { chest: { x: inside.x + (inside.w - 1) / 2, y: inside.y + 0.2 } } : {}) };
    const vend = fill === "vendor" ? r.vend ?? rollVend(false, rng, true) ?? undefined : r.vend;
    out[id] = { ...r, alcove, ...(vend ? { vend } : {}) };
    laid[id] = { ...laid[id], dug: [...(laid[id].dug ?? []), inside] };
  }
  return { rooms: out, layout: { ...layout, rooms: laid } };
}
