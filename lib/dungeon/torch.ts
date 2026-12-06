// lib/dungeon/torch.ts
// What your torch shows in the walkable Labyrinth (floorplan.ts), and the
// tunnels that fall in behind you. Pure rules, no drawing (the game draws:
// components/WalkView3D.tsx).
//
// - The torch lights what it can reach in a straight line within
//   TORCH_RADIUS: rock blocks it, so you walk round a corner to see past it.
//   A wall is lit where the light hits it. Lit tiles are remembered (the fog
//   of war clears for good); foes show only while they're in the light.
// - The light is brightest at you and fades to the remembered dimness at
//   the edge (torchGlow), with a little flicker in the lab.
// - A tunnel closed off from where you are (layout.ts isOpen: up tunnels cut
//   off what's behind) is solid rock (shutPlan): the corridor's no longer
//   there. If you'd seen it, rubble blocks its mouth in the open room
//   (rubbleOf); if you hadn't, it's just rock.

import { ROCK, type Floorplan, type Pt } from "./floorplan";
import { isOpen, blockOf, type Layout, type Progress, type Tunnel } from "./layout";

export const TORCH_RADIUS = 5.5; // tiles (🧪: foes see 7, so one can spot you from the dark)
// A flare, lit (the user, 2026-11-06): the scroll on top as ever, and your
// light reaches FLARE_REACH times as far for the next FLARE_WALK tiles you
// walk (about half the walkable Encampment, bottom to top, 🧪).
export const FLARE_REACH = 2;
export const FLARE_WALK = 90;
export const torchReach = (flareLeft = 0, dim = 1) => TORCH_RADIUS * (flareLeft > 0 ? FLARE_REACH : 1) * dim; // (dim: the vending machine's Enchanted Sunglasses, lib/dungeon/vend.ts torchDim)
export const FACE_ROWS = 3;      // rock rows above a floor its wall's face stands in (it's lit with the floor below it)
export const REMEMBERED = 0.8;   // darkness over what you've seen but isn't lit now (1: black)

const solid = (fp: Floorplan, x: number, y: number) => x < 0 || y < 0 || x >= fp.w || y >= fp.h || fp.tiles[y * fp.w + x] === ROCK;

// Can the light get from `a` to tile `b`? Along the straight line between
// them, nothing solid before b (b itself may be rock: a lit wall).
function reaches(fp: Floorplan, a: Pt, b: Pt): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d * 4);
  for (let i = 0; i < n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / n), y = Math.round(a.y + ((b.y - a.y) * i) / n);
    if (x === b.x && y === b.y) return true;
    if (solid(fp, x, y)) return false;
  }
  return true;
}

// The tiles your torch lights from where you stand (1 = lit), row by row.
// Rock is lit where the light hits it, and next to lit floor (the wall round
// a lit floor shows, even where a ray glances off a corner first), and up a
// lit floor's wall face (FACE_ROWS).
export function torchLit(fp: Floorplan, you: Pt, radius = TORCH_RADIUS): Uint8Array {
  const out = new Uint8Array(fp.w * fp.h);
  const r = Math.ceil(radius), cx = Math.round(you.x), cy = Math.round(you.y);
  for (let y = Math.max(0, cy - r); y <= Math.min(fp.h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(fp.w - 1, cx + r); x++) {
    if (Math.hypot(x - you.x, y - you.y) > radius) continue;
    if (reaches(fp, you, { x, y })) out[y * fp.w + x] = 1;
  }
  const lit = out.slice();
  for (let y = Math.max(0, cy - r - 1); y <= Math.min(fp.h - 1, cy + r + 1); y++) for (let x = Math.max(0, cx - r - 1); x <= Math.min(fp.w - 1, cx + r + 1); x++) {
    if (!solid(fp, x, y) || out[y * fp.w + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (!solid(fp, nx, ny) && lit[ny * fp.w + nx]) out[y * fp.w + x] = 1;
    }
  }
  // A lit floor's wall face, standing in the rock above it, is lit to its top.
  for (let i = 0; i < lit.length; i++) {
    if (!lit[i] || fp.tiles[i] === ROCK) continue;
    const x = i % fp.w, y = (i / fp.w) | 0;
    for (let k = 1; k <= FACE_ROWS && solid(fp, x, y - k) && y - k >= 0; k++) out[(y - k) * fp.w + x] = 1;
  }
  return out;
}

// How dark a tile is, from 0 (full torchlight) to 1 (black): lit ones by
// their distance from you (flicker: the radius's wobble, about 1), the
// remembered ones REMEMBERED, the rest black.
export function torchGlow(d: number, lit: boolean, known: boolean, radius = TORCH_RADIUS, flicker = 1): number {
  if (lit) return Math.min(REMEMBERED, REMEMBERED * Math.pow(Math.max(0, d) / (radius * flicker), 1.6));
  return known ? REMEMBERED : 1;
}

// Is this tunnel closed off from where you are? (sealed: rooms a lever hasn't opened yet, vault.ts: their
// tunnels are shut too, whichever side of the cut-off they're on.)
export const tunnelShut = (layout: Layout, p: Progress, t: Tunnel, sealed: readonly string[] = []) =>
  !isOpen(layout, p, t.a) || !isOpen(layout, p, t.b) || sealed.includes(t.a) || sealed.includes(t.b);

// The floorplan as it stands: every closed tunnel solid rock, its doors
// too (the open room's wall runs straight across). Tiles an open tunnel
// shares are left alone.
export function shutPlan(fp: Floorplan, layout: Layout, p: Progress, sealed: readonly string[] = []): Floorplan {
  const shut = layout.tunnels.filter((t) => tunnelShut(layout, p, t, sealed));
  if (shut.length === 0) return fp;
  const tiles = fp.tiles.slice();
  const keep = new Set<number>();
  for (const t of layout.tunnels) if (!shut.includes(t)) for (const q of fp.tunnels[t.key] ?? []) keep.add(q.y * fp.w + q.x);
  for (const t of shut) for (const q of fp.tunnels[t.key] ?? []) if (!keep.has(q.y * fp.w + q.x)) tiles[q.y * fp.w + q.x] = ROCK;
  return { ...fp, tiles };
}

// The rubble at closed tunnels' mouths: for each closed tunnel with one end
// in a room still open, its door tiles in that room's wall, and which wall
// ("top": the room's top wall, so you came up it…). sealed: a doorway into a room a lever hasn't opened
// (vault.ts), which always shows its rubble, a tunnel across too: it's a door you're meant to see.
export type Rubble = { key: string; room: string; tiles: Pt[]; wall: "top" | "bottom" | "left" | "right"; sealed?: true };
export function rubbleOf(fp: Floorplan, layout: Layout, p: Progress, sealed: readonly string[] = []): Rubble[] {
  const out: Rubble[] = [];
  for (const t of layout.tunnels) {
    if (!tunnelShut(layout, p, t, sealed)) continue;
    const aOpen = isOpen(layout, p, t.a) && !sealed.includes(t.a), bOpen = isOpen(layout, p, t.b) && !sealed.includes(t.b);
    if (aOpen === bOpen) continue; // both closed: nothing you can see
    const room = aOpen ? t.a : t.b;
    const tiles = fp.doors.filter((d) => d.link === t.key && d.room === room).map(({ x, y }) => ({ x, y }));
    // Up tunnels: a (below) is entered by the tunnel's bottom row, in its top wall; b by its top row, in its bottom wall.
    const wall = t.up ? (room === t.a ? "top" : "bottom") : room === t.a ? "right" : "left";
    out.push({ key: t.key, room, tiles, wall, ...(sealed.includes(t.a) || sealed.includes(t.b) ? { sealed: true as const } : {}) });
  }
  return out;
}

// Rubble is only shown in a tunnel up's mouth: a tunnel across that's closed is just wall, as if
// there'd never been one (the user, 2026-11-09).
export const showsRubble = (r: Rubble) => r.wall === "top" || r.wall === "bottom" || !!r.sealed;

// The tunnels that fell in behind you: closed, their mouth still in an open
// room, and you'd seen it (known: the tiles you've seen). The ones you can't
// go back down.
export const fallenIn = (fp: Floorplan, layout: Layout, p: Progress, known: ArrayLike<number>): Rubble[] =>
  rubbleOf(fp, layout, p).filter((r) => r.tiles.some((q) => known[q.y * fp.w + q.x]));
// A tunnel falling in, on screen (seconds): its rocks drop, its dust settles, the view shakes.
export const FALL_TIME = 0.6, DUST_TIME = 1.2, SHAKE_TIME = 0.4;
// Every tunnel that's fallen in behind you this run, at each cut-off you've
// crossed (cuts: cutOffY's, tiles down) and now. The scroll crosses each out,
// and keeps them (the user, 2026-11-07: only these, not every closed tunnel
// behind you, and kept once you're further up).
export function fallenSoFar(fp: Floorplan, layout: Layout, p: Progress, cuts: number[], known: ArrayLike<number>): string[] {
  const keys = new Set<string>();
  for (const line of [...cuts.map((y) => y / blockOf(layout)), p.line]) for (const r of fallenIn(fp, layout, { ...p, line }, known)) keys.add(r.key);
  return [...keys];
}

// Torches on the walls (the user, 2026-11-06): sconces along rooms' top
// walls, most of them unlit. Walk within half your torch's reach of an unlit
// one (in sight of it) and you light it; a lit one lights its part of the
// room for good, a little dimmer than your own torch. The entrance's are lit.
// Some tunnels have them too (the user, 2026-11-06), always unlit to start:
// on an up tunnel's side walls, a sideways tunnel's top wall.
export const SCONCE_EVERY = 8;        // tiles of top wall per sconce (at least one a room) 🧪
export const TUNNEL_SCONCE_CHANCE = 0.4; // a tunnel has torches (one every SCONCE_EVERY tiles of it, at least one) 🧪
export const SCONCE_LIT_SHARE = 0.2;  // of the rest are already burning 🧪
export const SCONCE_RADIUS = 4;       // tiles a sconce lights 🧪
// Things that give off light of their own (world version 24): a vending machine till it's sold out (its own coloured light,
// lib/dungeon/vend.ts) and a lever's glowing knob (lib/dungeon/vault.ts). The tiles each lights, or 0. 🧪
export const VENDOR_RADIUS = 3.5, LEVER_RADIUS = 1.5;
export const thingLight = (t: { def: string; open: boolean }) => (t.def === "vendor" ? (t.open ? 0 : VENDOR_RADIUS) : t.def === "lever" ? LEVER_RADIUS : 0);
export const IGNITE_REACH = TORCH_RADIUS / 2;
export const SCONCE_SEEN = 12;        // tiles: a burning sconce in sight this close shows you what it lights

// A sconce: on the wall above floor tile (x, y), the top row of a room's floor
// (or a tunnel's: room is then the tunnel's key, and wall which side it's on;
// none: the top).
export type Sconce = { id: string; room: string; x: number; y: number; lit: boolean; wall?: "top" | "left" | "right" };

// Where wall torches go: lib/world/place.ts (new runs) and lib/world/compat/v0Placers.ts (runs from before phase 2b).

// Close enough, and in sight, to light it?
export function canIgnite(fp: Floorplan, s: Sconce, you: Pt): boolean {
  return !s.lit && Math.hypot(s.x - you.x, s.y - you.y) <= IGNITE_REACH && reaches(fp, you, { x: s.x, y: s.y });
}

// A burning sconce in your sight (so you see the room it lights)?
export function sconceInSight(fp: Floorplan, s: Sconce, you: Pt): boolean {
  return s.lit && fireInSight(fp, s, you);
}
// …or any fire (a campfire too: campfire.ts).
export const fireInSight = (fp: Floorplan, at: Pt, you: Pt) => Math.hypot(at.x - you.x, at.y - you.y) <= SCONCE_SEEN && reaches(fp, you, { x: at.x, y: at.y });

// Candles (the user, 2026-11-06: "the odd candle in the middle-ish of the
// rooms, unlit"): now and then a room has one standing on its floor near the
// middle (CANDLE_CHANCE; never the entrance or the boss's room), unlit. Walk
// near it (in sight, IGNITE_REACH) and it lights, and keeps a little pool of
// light (CANDLE_RADIUS) round it for good. Where they stand comes from the
// run's seed (like the wall torches), and which are lit is kept with the
// wall torches' (ids "candle:<room>"), so a run needs nothing new saved.
export const CANDLE_CHANCE = 0.35;  // of rooms have one 🧪
export const CANDLE_RADIUS = 2.5;   // tiles a lit candle lights 🧪
export const CANDLE_NEAR = [2, 5];  // tiles from the room's middle (its chest, pool or stash): middle-ish, not on it 🧪
export const CANDLE_CLEAR = 3;      // tiles from its doors, at least
// (no wall: it stands on the floor, or, from world version 5, it's fixed to a wall or pillar and
// stands at the floor by it). Walk near any unlit one and it lights.
export type Candle = Sconce & { high?: number; turned?: true; chain?: number }; // chain: a boss's standing torch, its pair (v16: they light in turn)
// (Where candles go: lib/world/place.ts, and compat/v0Placers.ts for older runs.)

// World version 5's candles (docs/world-spec.md §8 2b-2 stage B; placed by
// lib/world/place.ts, nothing older changes). Mounted candles, on walls and
// pillars' faces, light the room where its torches and campfires leave it
// dark; floor candles are small placed objects, unlit. Each room's budget:
// D, its floor panels no fixed light reaches (every torch counted lit), times
// W, its kind's weight, over DARK_PER, gives how many it expects (the whole
// part, and one more by a chance of what's left), capped.
export const DARK_PER = 350;        // dark panels a mounted candle (W 1): the density dial (gate 4; 350 gives about 0.5 a room) 🧪
export const FLOOR_PER = 900;       // floor panels a floor candle (W 1) 🧪
// (World version 7, 2026-11-09) the same density on the smaller rooms the guided layouts and the
// Cyclops's 2-tile blocks make: less dark a room, so fewer dark panels a candle (about 0.5 mounted
// and 0.28 floor candles a room again, as the user approved).
export const DARK_PER_V7 = 120;     // 🧪 set by the sim (tests/placeV5.test.ts)
export const FLOOR_PER_V7 = 300;    // 🧪
export const MOUNTED_CAP = [2, 3];  // mounted candles a room at most (a large room's second) 🧪
export const FLOOR_CANDLE_CAP = [1, 2]; // floor candles a room at most (…a large room's) 🧪
export const CANDLE_MIN_DARK = 3;   // dark panels a mounted candle must light, or its slot isn't worth it 🧪
export const DARK_KEPT = 0.4;       // no candle that would leave less of the room than this dark 🧪
export const LIGHT_GAP = 3;         // panels a mounted candle keeps from any other light 🧪
export const FLOOR_KEEP_OFF = [3, 2]; // panels a floor candle keeps from what you use: wanted, then at least 🧪
export const FLOOR_BY_STONE = 0.5;  // floor candles picked at a pillar's foot or along a wall 🧪
// Room kinds by group: how much they want candles (W), and how often a mounted one starts lit.
export type CandleGroup = "none" | "fight" | "quiet" | "lived";
export const CANDLE_GROUP: Record<string, CandleGroup> = {
  entrance: "none", boss: "none", encampment: "none",
  easy: "fight", hard: "fight", miniboss: "fight",
  chest: "quiet", stash: "quiet", pool: "quiet", campfire: "quiet", cards: "quiet", treasure: "quiet",
  merchant: "lived", librarian: "lived", library: "lived", witch: "lived", storehouse: "lived", stockroom: "lived",
};
export const CANDLE_WEIGHT: Record<CandleGroup, number> = { none: 0, fight: 0.75, quiet: 1, lived: 1.25 }; // 🧪
export const MOUNTED_LIT: Record<CandleGroup, number> = { none: 0, fight: 0.1, quiet: 0.25, lived: 0.6 }; // starts lit (the user, 2026-11-08) 🧪
export const PILLAR_LIT = MOUNTED_LIT; // a pillar's candles: the same, till decided otherwise
