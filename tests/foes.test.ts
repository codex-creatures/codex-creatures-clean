import { describe, expect, it } from "vitest";
import { ROCK, FLOOR, type Floorplan } from "../lib/dungeon/floorplan";
import { rollLayout, layoutFloorplan, campMap, WALK_SPEC } from "../lib/dungeon/layout";
import { stepFoes, FOE_ROOM, YOU_ROOM, lineOfSight, sees, spottedBy, stepFoe, chargePath, chargeFoe, fightReady, arrivalOrder, GUARD_REACH, DOOR_CLEAR, SIGHT_RANGE, SIGHT_NEAR, foeMoods, SLEEP_HEAR, SLEEP_SHARE, RUMMAGE_SHARE, ALARM_MAX, LATE_GRACE, CHARGE_SPEED, type Foe } from "../lib/dungeon/foes";
import { rollWalkRooms, roomDepth } from "../lib/dungeon/walkRooms";
import { routeLength } from "../lib/dungeon/map";
import { fightEnemies, type Room } from "../lib/dungeon/run";
import { placeFoes } from "../lib/world/compat/v0Placers";

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// A floorplan from rows of text (# rock, anything else floor), one room "r" over all its floor.
function plan(rows: string[]): Floorplan {
  const w = rows[0].length, h = rows.length;
  const tiles = new Uint8Array(w * h);
  rows.forEach((r, y) => [...r].forEach((c, x) => { tiles[y * w + x] = c === "#" ? ROCK : FLOOR; }));
  return { w, h, tiles, rooms: { r: [{ x: 1, y: 1, w: w - 2, h: h - 2 }] }, doors: [], tunnels: {} };
}
const foe = (x: number, y: number, facing: number, extra: Partial<Foe> = {}): Foe => ({ room: "r", index: 0, x, y, facing, walks: false, path: [], wait: 3, ...extra });

// An L: open along the top and down the right, rock in the corner's crook.
const dogLeg = plan([
  "############",
  "#..........#",
  "#..........#",
  "#######....#",
  "#######....#",
  "#######....#",
  "############",
]);

describe("being seen", () => {
  const open = plan(["############", "#..........#", "#..........#", "#..........#", "############"]);

  it("sees what's ahead in range, not what's behind or too far", () => {
    const f = foe(1, 2, 0); // facing east
    expect(sees(open, f, { x: 6, y: 2 })).toBe(true);
    expect(sees(open, f, { x: 6, y: 3 })).toBe(true);        // a little off to the side
    expect(sees(open, foe(10, 2, 0), { x: 5, y: 2 })).toBe(false); // behind it
    expect(sees(open, foe(1, 2, Math.PI / 2), { x: 10, y: 2 })).toBe(false); // facing south, you're east
  });

  it("a chest's guard sees all round, as far as any foe sees", () => {
    expect(sees(open, foe(10, 2, 0, { allRound: true }), { x: 5, y: 2 })).toBe(true); // behind it
    expect(sees(open, foe(1, 2, Math.PI / 2, { allRound: true }), { x: 7, y: 2 })).toBe(true);
    expect(sees(open, foe(1, 2, 0, { allRound: true }), { x: 1 + SIGHT_RANGE + 1, y: 2 })).toBe(false); // too far
  });

  it("notices you right beside it whichever way it faces", () => {
    expect(sees(open, foe(5, 2, 0), { x: 4, y: 2 })).toBe(true);
    expect(SIGHT_NEAR).toBeLessThan(2);
    expect(sees(open, foe(5, 2, 0), { x: 3, y: 2 })).toBe(false);
  });

  it("can't see past its range", () => {
    const long = plan(["#".repeat(30), "#" + ".".repeat(28) + "#", "#".repeat(30)]);
    expect(sees(long, foe(1, 1, 0), { x: 1 + SIGHT_RANGE, y: 1 })).toBe(true);
    expect(sees(long, foe(1, 1, 0), { x: 2 + SIGHT_RANGE, y: 1 })).toBe(false);
  });

  it("can't see round a dog-leg's corner", () => {
    // At the top left, looking east and down: the foot of the L is hidden by rock.
    expect(lineOfSight(dogLeg, { x: 2, y: 2 }, { x: 8, y: 5 })).toBe(false);
    expect(lineOfSight(dogLeg, { x: 2, y: 1 }, { x: 9, y: 1 })).toBe(true);
    expect(sees(dogLeg, foe(8, 5, -Math.PI / 2), { x: 8, y: 1 })).toBe(true);
  });

  it("names the room whose foes saw you, if it's still awake", () => {
    const foes = [foe(1, 2, 0), { ...foe(10, 2, Math.PI), room: "s" }];
    expect(spottedBy(open, foes, { x: 5, y: 2 }, () => true)).toBe("r");
    expect(spottedBy(open, foes, { x: 5, y: 2 }, (r) => r === "s")).toBe("s");
    expect(spottedBy(open, foes, { x: 5, y: 2 }, () => false)).toBe(null);
  });
});

describe("foes in a room", () => {
  const layout = rollLayout(WALK_SPEC, seeded(5));
  const fp = layoutFloorplan(layout);

  it("start on its floor, clear of its doors, spread out", () => {
    const problems: string[] = [];
    for (const id of Object.keys(layout.rooms)) {
      const foes = placeFoes(fp, id, 3, seeded(9));
      if (foes.length !== 3) problems.push(`${id}: ${foes.length} foes`);
      for (const f of foes) {
        if (!fp.rooms[id].some((r) => f.x >= r.x && f.x < r.x + r.w && f.y > r.y && f.y < r.y + r.h)) problems.push(`${id}: off its floor`);
        if (fp.doors.some((d) => d.room === id && Math.hypot(d.x - f.x, d.y - f.y) < DOOR_CLEAR)) problems.push(`${id}: by a door`);
        if (foes.some((g) => g !== f && g.x === f.x && g.y === f.y)) problems.push(`${id}: two on one spot`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("stand still and turn, or walk about inside their room", () => {
    const id = Object.keys(layout.rooms).find((r) => r !== layout.start)!;
    let still = { ...placeFoes(fp, id, 1, seeded(3))[0], walks: false, wait: 0.5 };
    const was = still.facing;
    still = stepFoe(fp, still, 1, seeded(4));
    expect(still.facing).not.toBe(was);
    let walker: Foe = { ...placeFoes(fp, id, 1, seeded(3))[0], walks: true, wait: 0 };
    const start = { x: walker.x, y: walker.y };
    let moved = false;
    const rng = seeded(11);
    for (let i = 0; i < 200; i++) {
      walker = stepFoe(fp, walker, 0.1, rng);
      if (walker.x !== start.x || walker.y !== start.y) moved = true;
      expect(fp.rooms[id].some((r) => Math.round(walker.x) >= r.x && Math.round(walker.x) < r.x + r.w && Math.round(walker.y) >= r.y && Math.round(walker.y) < r.y + r.h)).toBe(true);
    }
    expect(moved).toBe(true);
  });

  it("a chest's guard walks to it, then keeps close round it (GUARD_REACH)", () => {
    const bad: string[] = [];
    for (const id of Object.keys(layout.rooms).filter((r) => r !== layout.start)) {
      const r = fp.rooms[id][0], chest = { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
      let g: Foe = { ...placeFoes(fp, id, 1, seeded(3))[0], walks: true, wait: 0, guard: chest };
      const rng = seeded(21);
      for (let i = 0; i < 600; i++) {
        g = stepFoe(fp, g, 0.1, rng);
        // (Once it's had time to get there, walking from spot to spot round the chest.)
        if (i > 300 && Math.max(Math.abs(g.x - chest.x), Math.abs(g.y - chest.y)) > GUARD_REACH + 0.01) { bad.push(`${id}: strayed`); break; }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("the walkable Encampment's rooms", () => {
  const layout = rollLayout(WALK_SPEC, seeded(2));
  const map = campMap(layout, false, seeded(3));
  const rooms = rollWalkRooms(map, seeded(4));

  it("rolls every room but the entrance, by the live game's room roll", () => {
    for (const n of Object.values(map.nodes)) {
      if (n.kind === "entrance") { expect(rooms[n.id]).toBeUndefined(); continue; }
      expect(rooms[n.id].kind).toBe(n.kind);
      if (n.kind === "easy") expect(rooms[n.id].enemies!.length).toBeGreaterThan(0);
    }
    const camp = rooms[map.boss];
    expect(camp.kind).toBe("encampment");
    expect(camp.enemies).toHaveLength(1);
    expect(camp.cages!.length).toBeGreaterThan(0);
  });

  it("counts depth forward like the live game, sideways-only rooms by any route", () => {
    for (const id of Object.keys(map.nodes)) {
      const d = roomDepth(map, id), fwd = routeLength(map, id);
      expect(d).toBe(fwd === Infinity ? d : fwd);
      expect(d).toBeLessThan(Infinity);
    }
    expect(roomDepth(map, map.start)).toBe(0);
  });
});

describe("seen: they come at you", () => {
  const room: Floorplan = (() => {
    const rows = ["##########", "#........#", "#........#", "##########"];
    const w = rows[0].length, h = rows.length, tiles = new Uint8Array(w * h);
    rows.forEach((r, y) => [...r].forEach((c, x) => { tiles[y * w + x] = c === "#" ? ROCK : FLOOR; }));
    return { w, h, tiles, rooms: {}, doors: [], tunnels: {} };
  })();
  it("walks up to you and stops a tile short", () => {
    const way = chargePath(room, { x: 8, y: 1 }, { x: 1, y: 1 });
    expect(way[way.length - 1]).toEqual({ x: 2, y: 1 });
    expect(chargePath(room, { x: 2, y: 1 }, { x: 1, y: 1 })).toEqual([]);
  });
  it("goes round anything solid in the way (a table: foeClear), or over it if there's no other way", () => {
    const table = new Set(["4,1", "5,1"]), clear = (_: unknown, q: { x: number; y: number }) => !table.has(`${q.x},${q.y}`);
    const way = chargePath(room, { x: 8, y: 1 }, { x: 1, y: 1 }, clear);
    expect(way.some((p) => table.has(`${p.x},${p.y}`))).toBe(false);
    expect(way[way.length - 1]).toEqual({ x: 2, y: 1 });
    const wall = (_: unknown, q: { x: number; y: number }) => q.x !== 5;
    expect(chargePath(room, { x: 8, y: 1 }, { x: 1, y: 1 }, wall)).toEqual(chargePath(room, { x: 8, y: 1 }, { x: 1, y: 1 }));
  });
  it("comes at CHARGE_SPEED, facing you", () => {
    const foe: Foe = { room: "a", index: 0, x: 8, y: 1, facing: 0, walks: false, path: chargePath(room, { x: 8, y: 1 }, { x: 1, y: 1 }), wait: 0 };
    const later = chargeFoe(foe, 1);
    expect(later.x).toBeCloseTo(8 - CHARGE_SPEED);
    expect(Math.cos(later.facing)).toBeCloseTo(-1);
    expect(chargeFoe(later, 10).x).toBe(2);
  });
  it("fades into the fight when they're all there, a moment after the first, or after a while regardless", () => {
    expect(fightReady([], 2, 0.5)).toBe(false);
    expect(fightReady([1, 1.2], 2, 1.2)).toBe(true);
    expect(fightReady([1], 2, 1 + LATE_GRACE - 0.1)).toBe(false);
    expect(fightReady([1], 2, 1 + LATE_GRACE)).toBe(true);
    expect(fightReady([], 3, ALARM_MAX)).toBe(true);
  });
  it("they line up for the fight in the order they reached you, the room's own order left alone", () => {
    const foe = (index: number, x: number): Foe => ({ room: "r", index, x, y: 1, facing: 0, walks: true, path: [], wait: 0 });
    const you = { x: 1, y: 1 };
    // Foe 2 got there first, then 0; 1 and 3 reached you together (the nearer first); 4 was still coming.
    const order = arrivalOrder([foe(0, 2), foe(1, 2.4), foe(2, 2), foe(3, 2.2), foe(4, 6)], new Map([[2, 0.6], [0, 0.9], [1, 1.1], [3, 1.1]]), you);
    expect(order).toEqual([2, 0, 3, 1, 4]);
    const enemies = ["a", "b", "c", "d", "e"].map((creatureId) => ({ creatureId })) as unknown as Room["enemies"];
    const room = { kind: "hard", enemies, foeOrder: order } as Room;
    expect(fightEnemies(room).map((e) => e.creatureId)).toEqual(["c", "a", "d", "b", "e"]);
    expect(room.enemies!.map((e) => e.creatureId)).toEqual(["a", "b", "c", "d", "e"]);
    // No order kept (old saves, the scroll map): as rolled; one that names too few: the rest after.
    expect(fightEnemies({ ...room, foeOrder: undefined }).map((e) => e.creatureId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(fightEnemies({ ...room, foeOrder: [3, 9] }).map((e) => e.creatureId)).toEqual(["d", "a", "b", "c", "e"]);
  });
});

describe("no ambushes in walked runs, for now (the user, 2026-11-09)", () => {
  it("a camp that rolls as an ambush is a plain camp, its foes there to guard the cages", () => {
    const nodes: Record<string, { id: string; kind: string; links: string[] }> = { e: { id: "e", kind: "entrance", links: [] } };
    for (let i = 0; i < 60; i++) nodes[`c${i}`] = { id: `c${i}`, kind: "encampment", links: [] };
    const rooms = rollWalkRooms({ nodes, start: "e", boss: "none" } as unknown as Parameters<typeof rollWalkRooms>[0], seeded(9), true, [], 1);
    const camps = Object.values(rooms);
    expect(camps.some((r) => r.variant === "ambush")).toBe(false);
    expect(camps.filter((r) => r.variant === "plain").length).toBeGreaterThan(20); // (plain and the old ambushes: about two in three)
    expect(camps.every((r) => (r.enemies?.length ?? 0) > 0 && (r.cages?.length ?? 0) > 0)).toBe(true);
  });
});

describe("busy foes (moods)", () => {
  const open = plan(["############", "#..........#", "#..........#", "#..........#", "############"]);
  const still = (i: number, extra: Partial<Foe> = {}) => foe(2, 2, 0, { room: `room${i % 7}`, index: i, ...extra });

  it("a sleeper notices you only right beside it, whichever way it faces", () => {
    const f = foe(2, 2, 0, { mood: "sleep" });
    expect(sees(open, foe(2, 2, 0), { x: 6, y: 2 })).toBe(true);   // awake: in its cone
    expect(sees(open, f, { x: 6, y: 2 })).toBe(false);              // asleep: too far to hear
    expect(sees(open, f, { x: 2 - SLEEP_HEAR, y: 2 })).toBe(true);  // right behind it: heard
  });

  it("a sleeper never turns, but rolls the same dice as a lookout, so nothing else in the room shifts", () => {
    const a = seeded(5), b = seeded(5);
    const awake = stepFoe(open, foe(2, 2, 0, { wait: 0 }), 0.1, a), asleep = stepFoe(open, foe(2, 2, 0, { wait: 0, mood: "sleep" }), 0.1, b);
    expect(asleep.facing).toBe(0);
    expect(awake.facing).not.toBe(0);
    expect(a()).toBe(b());
  });

  it("about the set shares are busy, the same each time; walkers, guards and bosses never", () => {
    const foes = Array.from({ length: 2000 }, (_, i) => still(i));
    const moods = foeMoods(foes, 1234), again = foeMoods(foes, 1234);
    expect(again).toEqual(moods);
    const share = (m: string) => moods.filter((f) => f.mood === m).length / foes.length;
    expect(Math.abs(share("sleep") - SLEEP_SHARE)).toBeLessThan(0.05);
    expect(Math.abs(share("rummage") - RUMMAGE_SHARE)).toBeLessThan(0.05);
    const special = [still(1, { walks: true }), still(2, { waits: true }), still(3, { guard: { x: 1, y: 1 } }), still(4, { allRound: true })];
    expect(foeMoods(Array.from({ length: 50 }, () => special).flat(), 99).some((f) => f.mood)).toBe(false);
    expect(foeMoods(foes, 1235)).not.toEqual(moods); // another run, other sleepers
  });
});

describe("room to move (the user, 2026-12-20: \"they all stack and just keep on walking when near you\")", () => {
  const hall = plan(["##############", "#............#", "#............#", "#............#", "#............#", "##############"]);
  const walker = (index: number, x: number, y: number, to: { x: number; y: number }): Foe =>
    foe(x, y, 0, { index, walks: true, wait: 99, path: [{ x: Math.sign(to.x - x) + x, y }, ...Array.from({ length: Math.abs(to.x - x) - 1 }, (_, i) => ({ x: x + Math.sign(to.x - x) * (i + 2), y }))] });

  it("two walking straight at each other never come closer than FOE_ROOM, and give up and go elsewhere", () => {
    let foes = [walker(0, 2, 2, { x: 11, y: 2 }), walker(1, 11, 2, { x: 2, y: 2 })];
    let closest = Infinity, gaveUp = false;
    for (let i = 0; i < 200; i++) {
      foes = stepFoes(hall, foes, 0.05, seeded(1));
      closest = Math.min(closest, Math.hypot(foes[0].x - foes[1].x, foes[0].y - foes[1].y));
      if (foes.some((f) => f.path.length === 0 && Math.abs(f.x - 6.5) < 2.5)) gaveUp = true;
    }
    expect(closest).toBeGreaterThanOrEqual(FOE_ROOM - 1e-9);
    expect(gaveUp).toBe(true);
  });

  it("a walker stops short of you rather than walking through you", () => {
    let foes = [walker(0, 2, 2, { x: 11, y: 2 })];
    const you = { x: 7, y: 2 };
    let closest = Infinity;
    for (let i = 0; i < 200; i++) { foes = stepFoes(hall, foes, 0.05, seeded(2), undefined, you); closest = Math.min(closest, Math.hypot(foes[0].x - you.x, foes[0].y - you.y)); }
    expect(closest).toBeGreaterThanOrEqual(YOU_ROOM - 1e-9);
  });

  it("one already too close may still step away (only a step closer is stopped)", () => {
    const a = foe(5, 2, 0, { walks: true, path: [{ x: 4, y: 2 }] }), b = foe(5.5, 2, 0, { index: 1 });
    const [moved] = stepFoes(hall, [a, b], 0.2, seeded(3));
    expect(moved.x).toBeLessThan(5);
  });

  it("coming at you, each makes for a tile of its own round you, the nearest ring first", () => {
    const you = { x: 6, y: 2 }, taken: { x: number; y: number }[] = [];
    const ends = [[1, 1], [1, 4], [12, 1], [12, 4], [2, 2], [11, 3]].map(([x, y]) => {
      const way = chargePath(hall, { x, y }, you, undefined, taken);
      return way[way.length - 1];
    });
    const keys = ends.map((e) => `${e.x},${e.y}`);
    expect(new Set(keys).size).toBe(ends.length);
    expect(ends.every((e) => Math.max(Math.abs(e.x - you.x), Math.abs(e.y - you.y)) === 1)).toBe(true);
    expect(keys).not.toContain("6,2");
    // Without the list, as before: the shortest way to you, a tile short.
    expect(chargePath(hall, { x: 1, y: 2 }, you).at(-1)).toEqual({ x: 5, y: 2 });
  });
});
