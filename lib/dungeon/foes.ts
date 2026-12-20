// lib/dungeon/foes.ts
// Foes in the walkable Labyrinth, and being seen (the user, 2026-11-05: a
// fight starts when a room's foes see you). Pure rules, no drawing (the game's
// walked runs: components/WalkView3D.tsx, lib/world/walkWorld.ts).
//
// - A fight room's foes (walkRooms.ts: the live room roll) stand in it as
//   markers, one each, spread out and away from its doors, so none is on top
//   of you as you walk in.
// - Some stand still, facing one way and turning now and then; the rest
//   (WANDER_SHARE) walk about their room, pausing at each spot.
// - Each sees along a line of sight (rock blocks it: walls, a dog-leg's
//   corner), within SIGHT_RANGE and a cone SIGHT_CONE wide the way it faces,
//   or SIGHT_NEAR whichever way it faces. A chest's guards (a mini boss's, a
//   storehouse's) see all round (allRound: the user, 2026-11-21), so you can't creep up on the chest. Floors, doors and tunnels don't
//   block it, so a foe may see you coming down a tunnel.
// - If ANY of a room's foes sees you, ALL of that room's foes fight you
//   together (spottedBy says which room).
// - Bosses wait for you (the user, 2026-11-06: the Encampment's chief, the
//   Cyclops): one stands at the top of its room facing the way in, never
//   wandering, and its fight starts only once you've walked up to it
//   (WAIT_REACH, in sight), not as you step in.
// - Seen, the fight doesn't start at once (the user, 2026-11-06): each of
//   the room's foes lights up (ALARM_LIGHT) with a "!" over it, and after a
//   moment (ALARM_PAUSE) they all come at you (chargePath, CHARGE_SPEED).
//   It fades into the fight (FADE_TIME) once they've all reached you, or
//   LATE_GRACE after the first has, or ALARM_MAX after they saw you, whichever
//   is first (fightReady).
// - 🧪 Slipping past unseen: the room's foes stay where they are, its loot
//   stays with them, and it isn't cleared. Mostly it's then behind you (up
//   tunnels are one way); a room you can still reach sideways can still see
//   you, if you go back.
// - 🧪 Some that stand still are busy (moods: the user, 2026-11-28, to make the dungeon feel alive):
//   asleep (SLEEP_SHARE), noticing you only right beside them (SLEEP_HEAR) and never turning; or
//   rummaging (RUMMAGE_SHARE), which is only how they look. Given each visit from the run's seed
//   (foeMoods), not saved; never a boss, a chest's guard or one that walks about.
// The numbers are 🧪 (Claude's, for the user to judge in the lab).

import { ROCK, type Floorplan, type Pt, type Rect } from "./floorplan";
import { findPath, type CanStep } from "./walk";

type Rng = () => number;

export const SIGHT_RANGE = 7;        // tiles
export const SIGHT_CONE = 90;        // degrees across
export const SIGHT_NEAR = 1.5;       // tiles: this close, they notice you whichever way they face
export const LOOK_TIME: [number, number] = [2, 5];  // seconds a still foe looks one way before turning
export const WANDER_SHARE = 0.5;     // of a room's foes walk about (the first always stands still)
export const FOE_SPEED = 1.5;        // tiles a second
export const PAUSE_TIME: [number, number] = [1, 3]; // seconds a walker stops at each spot
export const FOE_GAP = 3;            // tiles apart, at least, where they start
export const DOOR_CLEAR = 4;         // tiles from any of the room's doors, where they start
export const WAIT_REACH = 3.5;       // tiles: walk this close to a waiting boss (in sight of it) and it fights you 🧪
export const WAIT_FROM_TOP = 4;      // tiles below its room's top wall a waiting boss stands
export const SLEEP_SHARE = 0.3;     // 🧪 of the foes that stand still, asleep
export const RUMMAGE_SHARE = 0.3;   // 🧪 …and rummaging (after the sleepers)
export const SLEEP_HEAR = 1.5;      // 🧪 tiles: a sleeper notices you only this close (in sight of it)
export const GUARD_REACH = 2;        // tiles: a chest's guards patrol this close round it (the user, 2026-11-09) 🧪
export const PACK_HUDDLE = 1.5;      // 🧪 tiles: a creature pack's members keep this close to its leader (packs.ts)
export const PACK_START = 2;         // 🧪 tiles: …and start within this of it (lib/world/place.ts, world version 22)
export const PACK_PAUSE: [number, number] = [4, 10]; // 🧪 seconds a pack stands huddled before it shuffles somewhere else together
// Room to move (the user, 2026-12-20: "they all stack and just keep on walking when near you"): a walking foe never
// steps closer than FOE_ROOM to another (middle to middle), nor YOU_ROOM to you; it waits for its way to clear, and
// after BLOCKED_GIVE_UP stays where it is and picks somewhere else (after its pause). Coming at you, each makes for
// its own tile round you (chargePath's `taken`), the nearest ring first, so they stand round you, not on one spot.
export const FOE_ROOM = 1;            // 🧪 tiles
export const YOU_ROOM = 1;            // 🧪 tiles
export const BLOCKED_GIVE_UP = 1.5;   // 🧪 seconds
export const CHARGE_RINGS = 2;        // 🧪 tiles out from you the tiles they make for go

// facing: radians, 0 = east, π/2 = south (screen y runs down).
// home: the room's floor, where a walker may go. path: tiles still to walk to.
// waits: a boss waiting for you (see the top). end: the end of a big room it
// keeps to, when the room holds two dens (0 or 1: endOf). guard: the chest it
// patrols round, close (GUARD_REACH), instead of wandering its room.
// mood: what a still one is busy with (foeMoods), if anything.
// pack: a creature pack's member (lib/dungeon/packs.ts): moves with its room-mates (stepPack), not by itself.
// blocked: seconds it's been waiting for its way to clear (keepRoom).
export type Foe = { room: string; index: number; x: number; y: number; facing: number; walks: boolean; path: Pt[]; wait: number; waits?: boolean; end?: 0 | 1; guard?: Pt; allRound?: true; mood?: Mood; pack?: true; blocked?: number };
export type Mood = "sleep" | "rummage";

// A big room's second den (the user, 2026-11-06: big and long rooms can hold
// two, one down each end): a room of its own in the run ("<room>~2"),
// standing in its parent's floor. Its foes keep to the far end (1), the
// parent's to the near one (0).
export const spawnOf = (room: string) => `${room}~2`;
export const parentOf = (room: string) => room.split("~")[0];
export const isSpawn = (room: string) => room.includes("~");
// Which end of a room a tile is at: split across the middle of its longer
// side (a dog-leg's box: so its two arms' tips are its ends).
export function endOf(floors: Rect[], x: number, y: number): 0 | 1 {
  const x0 = Math.min(...floors.map((r) => r.x)), x1 = Math.max(...floors.map((r) => r.x + r.w));
  const y0 = Math.min(...floors.map((r) => r.y)), y1 = Math.max(...floors.map((r) => r.y + r.h));
  return x1 - x0 >= y1 - y0 ? (x < (x0 + x1) / 2 ? 0 : 1) : (y >= (y0 + y1) / 2 ? 0 : 1);
}

const between = (rng: Rng, [lo, hi]: [number, number]) => lo + rng() * (hi - lo);
// The four ways a still foe looks (east, south, west, north).
const WAYS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const inRects = (rs: Rect[], x: number, y: number) => rs.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

// What each still foe is busy with this visit: a share asleep, a share rummaging, from the run's seed
// and the foe's room and place in it (so the same each time you open the screen, and nothing else
// the run rolls moves). Bosses, guards, see-all-round foes and walkers are never busy.
export function foeMoods(foes: Foe[], seed: number): Foe[] {
  return foes.map((f) => {
    if (f.walks || f.waits || f.guard || f.allRound) return f;
    let h = seed >>> 0;
    for (const c of `${f.room}#${f.index}`) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0;
    const roll = (h % 10000) / 10000;
    return roll < SLEEP_SHARE ? { ...f, mood: "sleep" as const } : roll < SLEEP_SHARE + RUMMAGE_SHARE ? { ...f, mood: "rummage" as const } : f;
  });
}

// Where foes start: lib/world/place.ts (new runs) and lib/world/compat/v0Placers.ts
// (runs from before phase 2b). The numbers above are the new placer's.

// Can you see from one spot to another? Along the straight line between
// their middles, every tile it passes over walkable. (Steps of a quarter
// tile, which can't jump a wall: walls are a tile thick at least.)
export function lineOfSight(fp: Floorplan, a: Pt, b: Pt): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d * 4);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / Math.max(n, 1)), y = Math.round(a.y + ((b.y - a.y) * i) / Math.max(n, 1));
    if (x < 0 || y < 0 || x >= fp.w || y >= fp.h || fp.tiles[y * fp.w + x] === ROCK) return false;
  }
  return true;
}

// The gap between two angles, 0 to π.
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Does this foe see you? (A sleeper only hears you, right beside it.)
export function sees(fp: Floorplan, foe: Foe, you: Pt): boolean {
  const d = Math.hypot(you.x - foe.x, you.y - foe.y);
  if (foe.waits) return d <= WAIT_REACH && lineOfSight(fp, foe, you);
  if (foe.mood === "sleep") return d <= SLEEP_HEAR && lineOfSight(fp, foe, you);
  if (d > SIGHT_RANGE) return false;
  if (d > SIGHT_NEAR && !foe.allRound && turn(Math.atan2(you.y - foe.y, you.x - foe.x), foe.facing) > (SIGHT_CONE * Math.PI) / 360) return false;
  return lineOfSight(fp, foe, you);
}

// The room whose foes have seen you (the first that has), or null. Only the
// rooms in `awake` (open, not yet beaten) look.
export function spottedBy(fp: Floorplan, foes: Foe[], you: Pt, awake: (room: string) => boolean): string | null {
  for (const f of foes) if (awake(f.room) && sees(fp, f, you)) return f.room;
  return null;
}

export const ALARM_PAUSE = 0.5;   // seconds of "!" before they come
export const CHARGE_SPEED = 4;    // tiles a second, coming at you
export const ARRIVE = 1.5;        // tiles from you: it's reached you
export const LATE_GRACE = 1;      // seconds after the first reaches you, the fight starts anyway
export const ALARM_MAX = 4;       // …and, whatever else, this long after they saw you
export const FADE_TIME = 0.9;     // seconds fading into the fight: a pixel dissolve (components/pixelDissolve.ts; the user, 2026-12-02: 0.6 till then, a plain fade)
export const ALARM_LIGHT = 2.5;   // tiles a foe that's seen you lights round it

// The way a foe comes at you: round anything solid (`clear`: walkSim's foeClear) to a tile of its own round you
// (`taken`: those the room's others are making for; the one it picks is added), the nearest ring first and the
// nearest of a ring to it; with none free, the shortest way to you stopping a tile short, straight over anything
// solid if that's the only way (so the fight still starts). [] if it's there already, or can't get to you.
export function chargePath(fp: Floorplan, from: Pt, you: Pt, clear?: CanStep, taken?: Pt[]): Pt[] {
  const start = { x: Math.round(from.x), y: Math.round(from.y) }, end = { x: Math.round(you.x), y: Math.round(you.y) };
  if (taken) {
    for (let ring = 1; ring <= CHARGE_RINGS; ring++) {
      const spots: Pt[] = [];
      for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const q = { x: end.x + dx, y: end.y + dy };
        if (!taken.some((t) => t.x === q.x && t.y === q.y) && (!clear || clear(q, q))) spots.push(q);
      }
      spots.sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y));
      for (const q of spots) {
        const way = findPath(fp, start, q, clear);
        if (way && lineOfSight(fp, q, end)) { taken.push(q); return way; }
      }
    }
  }
  const way = (clear && findPath(fp, start, end, clear)) || findPath(fp, start, end);
  return way ? way.slice(0, -1) : [];
}

// A foe after a step (`was` before it, `now` after): kept off the others (`others`, where they stand now) and you
// unless the step takes it further from them. Crowding, it waits where it was with its way kept, and gives up on it
// after BLOCKED_GIVE_UP (an empty path: it pauses, then picks somewhere else, as at the end of a walk).
export function keepRoom(was: Foe, now: Foe, others: Pt[], you: Pt | undefined, seconds: number): Foe {
  const moved = now.x !== was.x || now.y !== was.y;
  const crowds = (p: Pt, room: number) => {
    const d = Math.hypot(p.x - now.x, p.y - now.y);
    return d < room && d < Math.hypot(p.x - was.x, p.y - was.y);
  };
  if (!moved || !(others.some((o) => crowds(o, FOE_ROOM)) || (you && crowds(you, YOU_ROOM)))) return now.blocked ? { ...now, blocked: undefined } : now;
  const blocked = (was.blocked ?? 0) + seconds;
  return blocked < BLOCKED_GIVE_UP ? { ...was, facing: now.facing, blocked } : { ...was, path: [], blocked: undefined };
}

// Time to fade into the fight? `arrived`: when each foe that's reached you
// did (seconds after they saw you); `count`: how many are coming; `t`: seconds since.
export function fightReady(arrived: number[], count: number, t: number): boolean {
  if (t >= ALARM_MAX || arrived.length >= count) return true;
  return arrived.length > 0 && t - Math.min(...arrived) >= LATE_GRACE;
}

// The order a room's foes line up in for the fight: the order they reached you (the user,
// 2026-11-20: the one right next to you comes out first, not wherever the room's roll put it).
// Same moment: the nearer first. Any still on their way when it started: after, nearest first.
// Gives the foes' indices (their place in the room's enemies: run.ts fightEnemies lines them up).
export function arrivalOrder(foes: Foe[], arrived: Map<number, number>, you: Pt): number[] {
  const far = (f: Foe) => Math.hypot(f.x - you.x, f.y - you.y);
  return [...foes].sort((a, b) => (arrived.get(a.index) ?? Infinity) - (arrived.get(b.index) ?? Infinity) || far(a) - far(b))
    .map((f) => f.index);
}


// A foe coming at you, `seconds` later: along its path at CHARGE_SPEED, facing the way it goes.
export function chargeFoe(foe: Foe, seconds: number): Foe {
  let { x, y } = foe;
  let left = CHARGE_SPEED * seconds, facing = foe.facing, i = 0;
  while (i < foe.path.length && left > 0) {
    const p = foe.path[i], d = Math.hypot(p.x - x, p.y - y);
    if (d > 0) facing = Math.atan2(p.y - y, p.x - x);
    if (d <= left) { x = p.x; y = p.y; left -= d; i++; continue; }
    x += ((p.x - x) / d) * left;
    y += ((p.y - y) / d) * left;
    left = 0;
  }
  return { ...foe, x, y, facing, path: foe.path.slice(i) };
}

// A spot round a chest for its guard to walk to: on the room's floor, within
// GUARD_REACH of it, not on it (else where the guard is).
function guardSpot(fp: Floorplan, floors: Rect[], chest: Pt, at: Pt, rng: Rng): Pt {
  const c = { x: Math.round(chest.x), y: Math.round(chest.y) };
  for (let tries = 0; tries < 8; tries++) {
    const q = { x: c.x + Math.round((rng() * 2 - 1) * GUARD_REACH), y: c.y + Math.round((rng() * 2 - 1) * GUARD_REACH) };
    if ((q.x !== c.x || q.y !== c.y) && inRects(floors, q.x, q.y) && fp.tiles[q.y * fp.w + q.x] !== ROCK) return q;
  }
  return { x: Math.round(at.x), y: Math.round(at.y) };
}

// A foe `seconds` later: a still one turns when it's looked long enough; a
// walker walks to a spot in its room, faces the way it's going, pauses there,
// then picks another.
// `clear`: where it may step (round anything solid: walkSim's foeClear).
export function stepFoe(fp: Floorplan, foe: Foe, seconds: number, rng: Rng = Math.random, clear?: CanStep): Foe {
  if (foe.waits) return foe;
  if (!foe.walks || foe.path.length === 0) {
    const wait = foe.wait - seconds;
    if (wait > 0) return { ...foe, wait };
    if (!foe.walks) {
      const others = WAYS.filter((w) => turn(w, foe.facing) > 0.1);
      // (A sleeper rolls the same as a lookout, so the rest of the room's dice don't shift, but doesn't turn.)
      const facing = others[Math.floor(rng() * others.length)];
      return { ...foe, facing: foe.mood === "sleep" ? foe.facing : facing, wait: between(rng, LOOK_TIME) };
    }
    // Somewhere else in its room (its end of it; a guard, round its chest) to walk to.
    const floors = fp.rooms[parentOf(foe.room)];
    const to = foe.guard ? guardSpot(fp, floors, foe.guard, foe, rng) : wanderSpot(floors, foe, rng);
    return { ...foe, path: pathTo(fp, floors, foe, to, clear), wait: between(rng, PAUSE_TIME) };
  }
  return walkOn(foe, seconds);
}

// A spot in its room for a walker to go to (its end of it, if it keeps to one).
function wanderSpot(floors: Rect[], foe: Foe, rng: Rng): Pt {
  let to: Pt = { x: foe.x, y: foe.y };
  for (let tries = 0; tries < 6; tries++) {
    const r = floors[Math.floor(rng() * floors.length)];
    to = { x: r.x + Math.floor(rng() * r.w), y: r.y + 1 + Math.floor(rng() * Math.max(1, r.h - 1)) };
    if (foe.end === undefined || endOf(floors, to.x, to.y) === foe.end) break;
    to = { x: Math.round(foe.x), y: Math.round(foe.y) };
  }
  return to;
}
// The way from where a foe stands to a spot, over its room's floor (none: an empty path, it stays).
function pathTo(fp: Floorplan, floors: Rect[], foe: Pt, to: Pt, clear?: CanStep): Pt[] {
  const from = { x: Math.round(foe.x), y: Math.round(foe.y) };
  return findPath(fp, from, to, (p, q) => inRects(floors, q.x, q.y) && (!clear || clear(p, q))) ?? [];
}
// A foe `seconds` further along its path, facing the way it goes.
function walkOn(foe: Foe, seconds: number): Foe {
  let { x, y } = foe;
  let left = FOE_SPEED * seconds, facing = foe.facing, i = 0;
  while (i < foe.path.length && left > 0) {
    const p = foe.path[i], d = Math.hypot(p.x - x, p.y - y);
    if (d > 0) facing = Math.atan2(p.y - y, p.x - x);
    if (d <= left) { x = p.x; y = p.y; left -= d; i++; continue; }
    x += ((p.x - x) / d) * left;
    y += ((p.y - y) / d) * left;
    left = 0;
  }
  return { ...foe, x, y, facing, path: foe.path.slice(i) };
}

// A creature pack `seconds` later (the user, 2026-11-29: a pack huddles, and now and then the whole
// group shuffles to another spot together). Its first member leads. While any of them is still
// walking, they walk; huddled, the others look about as still foes do, and once the leader has stood
// PACK_PAUSE it picks a spot in the room as a walker would, each of the others a spot within
// PACK_HUDDLE of it (or stays put if there's none), and they all set off.
export function stepPack(fp: Floorplan, pack: Foe[], seconds: number, rng: Rng = Math.random, clear?: CanStep): Foe[] {
  if (pack.length === 0) return pack;
  if (pack.some((f) => f.path.length > 0)) return pack.map((f) => (f.path.length > 0 ? walkOn(f, seconds) : f));
  const [lead, ...rest] = pack;
  const wait = lead.wait - seconds;
  if (wait > 0) {
    return [{ ...lead, wait }, ...rest.map((f) => {
      const w = f.wait - seconds;
      if (w > 0) return { ...f, wait: w };
      const others = WAYS.filter((way) => turn(way, f.facing) > 0.1);
      return { ...f, facing: others[Math.floor(rng() * others.length)], wait: between(rng, LOOK_TIME) };
    })];
  }
  const floors = fp.rooms[parentOf(lead.room)];
  const to = wanderSpot(floors, lead, rng);
  const taken: Pt[] = [to];
  const beside = (f: Foe): Pt => {
    for (let tries = 0; tries < 8; tries++) {
      const q = { x: to.x + Math.round((rng() * 2 - 1) * PACK_HUDDLE), y: to.y + Math.round((rng() * 2 - 1) * PACK_HUDDLE) };
      if (taken.some((t) => t.x === q.x && t.y === q.y) || !inRects(floors, q.x, q.y) || fp.tiles[q.y * fp.w + q.x] === ROCK) continue;
      taken.push(q);
      return q;
    }
    return { x: Math.round(f.x), y: Math.round(f.y) };
  };
  return pack.map((f, i) => ({ ...f, path: pathTo(fp, floors, f, i === 0 ? to : beside(f), clear), wait: i === 0 ? between(rng, PACK_PAUSE) : f.wait }));
}

// Every foe `seconds` later: each pack as one (stepPack, its members in the order they come), the
// rest each by itself (stepFoe); then, one by one in order, each kept off the others and `you` (keepRoom).
export function stepFoes(fp: Floorplan, foes: Foe[], seconds: number, rng: Rng = Math.random, clear?: CanStep, you?: Pt): Foe[] {
  const packs = new Map<string, Foe[]>();
  for (const f of foes) if (f.pack) packs.set(f.room, [...(packs.get(f.room) ?? []), f]);
  const stepped = new Map<Foe, Foe>();
  for (const members of packs.values()) stepPack(fp, members, seconds, rng, clear).forEach((g, i) => stepped.set(members[i], g));
  const now: Foe[] = [...foes];
  foes.forEach((f, i) => { now[i] = keepRoom(f, stepped.get(f) ?? stepFoe(fp, f, seconds, rng, clear), now.filter((_, j) => j !== i), you, seconds); });
  return now;
}

