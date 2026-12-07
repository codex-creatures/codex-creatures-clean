// lib/dungeon/pocket.ts — the barred pocket (the user, 2026-12-06; world version 25), in place of the far sealed room.
// The user's sketch: a room within a room, its front a row of iron bars with a locked gate, that the lever opens.
// - Where: a room VAULT_DEPTH in (10–14), on the other side of the dungeon from the lever (as the sealed room was:
//   vault.ts pickVault), made a quiet room ("empty") holding the pocket. Against the room's north wall, in its left
//   or right corner, so the camera looks in through the bars.
// - Its shape (the user: "1x1 on either side of the chest, then 4x3 in front of the chest, so roughly 4x4"): POCKET_W
//   by POCKET_D tiles of floor inside, the chest at the back in the middle; a wall of rock (a tile thick) down its
//   inner side, from the north wall to the bars; and a row of bars across its front, one of them the gate.
// - Locked till the lever's pulled: the bars and the gate are solid things (they block walking, not sight or light:
//   you see the chest through them from the moment you walk in). Pulled, the gate swings open (Room.pocketOpen).
// - The chest: twice a mini boss's loot (pocketLoot: two mini bosses rolled at the room's depth, their gold, a piece
//   of each one's gear, their potions and scrolls), rolled when it's opened.
// Rolled once as the run starts (walkRun.ts startWalkRun), from the run's seed (`pocket:<seed>`), so nothing else the
// run rolls moves. The wall goes into the layout (LayoutRoom.inner), so every rule that reads rock sees it; the
// pocket's floor is kept free of anything else (place.ts pass 0). Drawn in components/WalkView3D.tsx (POCKET_ART).

import type { Drop } from "../types";
import type { Layout } from "./layout";
import type { DungeonMap } from "./map";
import type { Rect, Pt, Floorplan } from "./floorplan";
import { ROCK } from "./floorplan";
import { layoutFloorplan, roomCentre } from "./layout";
import { roomDepth } from "./walkRooms";
import { makeRoom, minibossExtras, droppedPieceStats, type DungeonId, type Room, type SackItem } from "./run";
import { reachableFrom, LEVER_DEPTH, VAULT_DEPTH } from "./vault";
import { weaponDrop, armorDrop, randomArmorSlot } from "../drops";
import type { ItemKey } from "../items/ceilings";
import type { ArmorKey } from "../items/armor";
import { seeded } from "../creatures/soulStones";

export const POCKET_W = 4, POCKET_D = 4;   // tiles of floor inside (the user)
export const POCKET_DOOR_GAP = 3;          // tiles from any door the pocket keeps (interior.ts DOOR_KEEP)
export const POCKET_MIDDLE_GAP = 3;        // …and from the room's middle
export const POCKET_LOOT = 2;              // mini bosses' loot in its chest (the user)

// A pocket, as saved in its room (Room.pocket). Tiles: `inside` its floor, `wall` the rock down its inner side,
// `bars` the row across its front (left to right), `gate` which of them opens; `chest` where the chest stands.
export type Pocket = { inside: Rect; wall: Rect; bars: Pt[]; gate: Pt; chest: Pt };

const LEVER_KINDS = new Set(["easy", "hard", "treasure", "stash", "chest", "pool", "campfire"]);
const HOST_KINDS = new Set(["easy", "hard", "treasure", "stash", "chest", "pool", "campfire", "miniboss", "witch", "cards", "merchant", "empty"]);
type Rng = () => number;
const centreX = (layout: Layout, id: string) => { const r = layout.rooms[id]; return r.x + r.w / 2; };
const tilesOf = (r: Rect): Pt[] => { const out: Pt[] = []; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push({ x, y }); return out; };

// The pocket in one corner of a room's top floor ("left" or "right"), or null if it won't fit: it must lie on the
// floor, keep off the doors and the room's middle and any rock already inside, and leave the rest of the room's
// floor all reachable from its doors. `alcove` (an open alcove, alcove.ts): no bars, its wall only as deep as its floor, kept
// `alcove.door` tiles off the doors and `alcove.middle` off the room's middle instead.
export function pocketIn(fp: Floorplan, layout: Layout, id: string, side: "left" | "right", alcove?: { door: number; middle: number }): Pocket | null {
  const floors = fp.rooms[id];
  if (!floors?.length) return null;
  const f = floors.reduce((a, b) => (b.y < a.y ? b : a));
  if (f.w < POCKET_W + 1 + 4 || f.h < POCKET_D + 1 + 3) return null; // (room to walk round it)
  const ix = side === "left" ? f.x : f.x + f.w - POCKET_W;
  const inside = { x: ix, y: f.y, w: POCKET_W, h: POCKET_D };
  const wall = { x: side === "left" ? ix + POCKET_W : ix - 1, y: f.y, w: 1, h: POCKET_D + (alcove ? 0 : 1) };
  const bars = Array.from({ length: POCKET_W }, (_, i) => ({ x: ix + i, y: f.y + POCKET_D }));
  const gate = bars[side === "left" ? POCKET_W - 2 : 1];
  const chest = { x: ix + (POCKET_W - 1) / 2, y: f.y + 0.2 };
  const used = [...tilesOf(inside), ...tilesOf(wall), ...(alcove ? [] : bars)];
  const onFloor = (p: Pt) => floors.some((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h);
  if (!used.every((p) => onFloor(p) && fp.tiles[p.y * fp.w + p.x] !== ROCK)) return null;
  const doors = fp.doors.filter((d) => d.room === id);
  if (used.some((p) => doors.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < (alcove?.door ?? POCKET_DOOR_GAP)))) return null;
  const mid = roomCentre(layout.rooms[id]);
  if (used.some((p) => Math.hypot(mid.x - p.x, mid.y - p.y) < (alcove?.middle ?? POCKET_MIDDLE_GAP))) return null;
  // Everything else on the room's floor, every door included, still reachable from its first door (one piece, not split).
  const blocked = new Set(used.map((p) => p.y * fp.w + p.x));
  const open = (p: Pt) => onFloor(p) && fp.tiles[p.y * fp.w + p.x] !== ROCK && !blocked.has(p.y * fp.w + p.x);
  const seen = new Set<number>(), todo: Pt[] = [];
  for (const d of doors.slice(0, 1)) for (const s of [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]) {
    const p = { x: d.x + s.x, y: d.y + s.y };
    if (open(p) && !seen.has(p.y * fp.w + p.x)) { seen.add(p.y * fp.w + p.x); todo.push(p); }
  }
  while (todo.length) {
    const p = todo.pop()!;
    for (const s of [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]) {
      const q = { x: p.x + s.x, y: p.y + s.y }, k = q.y * fp.w + q.x;
      if (open(q) && !seen.has(k)) { seen.add(k); todo.push(q); }
    }
  }
  for (const r of floors) for (const p of tilesOf(r)) if (open(p) && !seen.has(p.y * fp.w + p.x)) return null;
  const nextTo = (d: Pt) => [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }].some((s) => seen.has((d.y + s.y) * fp.w + d.x + s.x));
  if (!doors.every(nextTo)) return null;
  return { inside, wall, bars, gate, chest };
}

// Where the lever and the pocket go (as the sealed room's: pickVault), or null if this layout has no pair that fits.
export function pickPocket(map: DungeonMap, layout: Layout, rooms: Record<string, Room>, rng: Rng): { lever: string; host: string; pocket: Pocket } | null {
  const fp = layoutFloorplan(layout), mid = layout.w / 2, depth = (id: string) => roomDepth(map, id);
  const ids = Object.keys(layout.rooms).filter((id) => id !== map.start && id !== map.boss && rooms[id] && !map.nodes[id]?.large).sort();
  const levers = ids.filter((id) => LEVER_KINDS.has(rooms[id].kind) && depth(id) >= LEVER_DEPTH[0] && depth(id) <= LEVER_DEPTH[1]);
  for (const lever of shuffled(levers, rng)) {
    const left = centreX(layout, lever) < mid, reach = reachableFrom(layout, lever);
    const far = (id: string) => Math.abs(centreX(layout, id) - centreX(layout, lever));
    const hosts = ids.filter((id) => id !== lever && HOST_KINDS.has(rooms[id].kind) && reach.has(id) && (centreX(layout, id) < mid) !== left
      && depth(id) >= VAULT_DEPTH[0] && depth(id) <= VAULT_DEPTH[1]).sort((a, b) => far(b) - far(a) || (a < b ? -1 : 1));
    for (const host of hosts) {
      const sides: ("left" | "right")[] = rng() < 0.5 ? ["left", "right"] : ["right", "left"];
      for (const side of sides) {
        const pocket = pocketIn(fp, layout, host, side);
        if (pocket) return { lever, host, pocket };
      }
    }
  }
  return null;
}
function shuffled<T>(list: T[], rng: Rng): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// A run's lever and pocket, added to its rooms and its layout (from the run's seed: nothing else it rolls moves). The
// lever's room keeps what it was, with `lever` naming the pocket's room; the pocket's room becomes a quiet one holding it.
export function addPocket(map: DungeonMap, layout: Layout, rooms: Record<string, Room>, seed: number): { rooms: Record<string, Room>; layout: Layout } {
  const pick = pickPocket(map, layout, rooms, seeded(`pocket:${seed}`));
  if (!pick) return { rooms, layout };
  const { lever, host, pocket } = pick;
  map.nodes[host] = { ...map.nodes[host], kind: "empty" };
  const lr = layout.rooms[host];
  return {
    rooms: { ...rooms, [lever]: { ...rooms[lever], lever: host }, [host]: { kind: "empty", done: true, pocket } },
    layout: { ...layout, rooms: { ...layout.rooms, [host]: { ...lr, inner: [...(lr.inner ?? []), pocket.wall] } } },
  };
}

// The tiles the pocket keeps to itself: its floor and its bars (place.ts marks them taken, so nothing else stands there).
export const pocketTiles = (p: Pocket): Pt[] => [...tilesOf(p.inside), ...p.bars];

// Its chest: POCKET_LOOT mini bosses' loot, as each would drop it (their gold, one piece of each foe's gear that drops,
// their potions and scrolls: page.tsx finishFight's), rolled at the room's depth.
export function pocketLoot(dungeon: DungeonId, depth: number, rng: Rng = Math.random): SackItem[] {
  const out: SackItem[] = [];
  for (let n = 0; n < POCKET_LOOT; n++) {
    const boss = makeRoom("miniboss", rng, depth, dungeon);
    out.push({ gold: boss.gold ?? 0 });
    for (const e of boss.enemies ?? []) for (const p of e.gear) {
      if (!p.drops) continue;
      const slot = p.dropSlot ?? randomArmorSlot();
      const d: Drop = p.slot === "weapon" ? weaponDrop(p.key as ItemKey, p.rarity, "", p.stats) : armorDrop(p.key as ArmorKey, p.rarity, "", droppedPieceStats(p, slot), slot);
      out.push({ gear: d });
    }
    out.push(...minibossExtras(rng));
  }
  // (The gold in one heap.)
  const gold = out.reduce((s, x) => s + ("gold" in x ? x.gold : 0), 0);
  return [{ gold }, ...out.filter((x) => !("gold" in x))];
}
