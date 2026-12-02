import { describe, expect, it } from "vitest";
import { PACKS, PACK_SHARE, packMembers, packsAt } from "../lib/dungeon/packs";
import { CREATURE_BY_ID } from "../lib/creatures/creatureData";
import { makeRoom, withPack, dungeonOf, type Room, type DungeonRun } from "../lib/dungeon/run";
import { stepPack, PACK_HUDDLE, PACK_START, type Foe } from "../lib/dungeon/foes";
import { seeded } from "../lib/world/walkWorld";
import { seeded as fromText } from "../lib/creatures/soulStones"; // (the run builder's: a stream from text, well mixed from the first draw)
import { placeWalk } from "../lib/world/place";
import { walkRoom } from "../lib/dungeon/walkRun";
import { layoutFloorplan } from "../lib/dungeon/layout";
import { SUBCELLS } from "../lib/world/grid";
import { RARITIES } from "../lib/items/gear";
import type { Rarity } from "../lib/types";
import { pinnedRun } from "./pinnedRuns";

// Creature packs (lib/dungeon/packs.ts; the user, 2026-11-29 and 2026-12-02): rooms of creatures that
// belong together, huddled, moving about as one.

describe("the pack table", () => {
  it("names real creatures, each pack two or more, ids unique", () => {
    const ids = PACKS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PACKS) {
      expect(p.name.length, p.id).toBeGreaterThan(0);
      expect(p.members.length, p.id).toBeGreaterThanOrEqual(2);
      expect(new Set(p.members).size, `${p.id}: a member twice`).toBe(p.members.length);
      for (const m of p.members) expect(CREATURE_BY_ID[m], `${p.id}: ${m}`).toBeDefined();
    }
  });

  it("the Labyrinth's dens (Commons) can meet a pack", () => {
    expect(packsAt("common").length).toBeGreaterThanOrEqual(3);
  });
});

describe("a pack's room", () => {
  // Dens as the run rolls them, then the pack pass over each from its own stream (walkRun.ts does this
  // from the run's seed and the room's id).
  const SEEDS = 1500;
  const dens: Room[] = [];
  for (let s = 1; s <= SEEDS; s++) {
    const r = withPack(makeRoom("easy", seeded(s), 9, 1), 1, 9, fromText(`pack:test:${s}`));
    if ((r.enemies?.length ?? 0) >= 2) dens.push(r);
  }

  it("leaves a room alone unless it's a den or brute's room with two or more foes", () => {
    const rng = seeded(3);
    const one = makeRoom("easy", seeded(5), 1, 1);
    expect(withPack(one, 1, 1, rng)).toBe(one);
    const chest = makeRoom("chest", seeded(5), 9, 1);
    expect(withPack(chest, 1, 9, rng)).toBe(chest);
  });

  it("a pack's foes keep the rarities, levels and gear rarities the room rolled", () => {
    const wrong: string[] = [];
    for (let s = 1; s <= 400; s++) {
      const rolled = makeRoom("easy", seeded(s), 9, 1);
      const packed = withPack(rolled, 1, 9, fromText(`pack:kept:${s}`));
      if (!packed.pack) continue;
      // (Gear: the lowest piece's rarity is the room's roll; one piece may be upgraded a rarity, as loot.)
      const base = (g: { rarity: string }[]) => g.map((p) => p.rarity).sort((a, b) => RARITIES.indexOf(a as Rarity) - RARITIES.indexOf(b as Rarity))[0];
      rolled.enemies!.forEach((e, i) => {
        const p = packed.enemies![i];
        if (CREATURE_BY_ID[p.creatureId].rarity !== CREATURE_BY_ID[e.creatureId].rarity) wrong.push(`${s}: rarity`);
        if (p.level !== e.level) wrong.push(`${s}: level`);
        if (base(p.gear) !== base(e.gear)) wrong.push(`${s}: gear ${base(e.gear)} → ${base(p.gear)}`);
      });
      // A den's one upgraded piece (a rarity above the roll, dropped when the room's won) stays with the room, whoever wears it.
      const upgraded = (es: typeof rolled.enemies) => es!.some((e) => e.gear.some((g) => g.drops && RARITIES.indexOf(g.rarity) > RARITIES.indexOf(base(e.gear) as Rarity)));
      if (upgraded(rolled.enemies) && !upgraded(packed.enemies)) wrong.push(`${s}: the upgraded piece is gone`);
    }
    expect(wrong).toEqual([]);
  });

  it(`about ${Math.round(PACK_SHARE[1] * 100)}% of the Cyclops's dens with two or more foes hold a pack`, () => {
    const share = dens.filter((r) => r.pack).length / dens.length;
    expect(dens.length).toBeGreaterThan(300);
    expect(share).toBeGreaterThan(PACK_SHARE[1] - 0.06);
    expect(share).toBeLessThan(PACK_SHARE[1] + 0.06);
  });

  it("more packs the harder the dungeon: Encampment, Cyclops, Hydra, Minotaur", () => {
    expect(PACK_SHARE[0]).toBeLessThan(PACK_SHARE[1]);
    expect(PACK_SHARE[1]).toBeLessThan(PACK_SHARE[2]);
    expect(PACK_SHARE[2]).toBeLessThan(PACK_SHARE[4]);
    // …and the pass rolls each dungeon's own share (the same den, many streams).
    const den = dens[0];
    for (const d of [0, 1, 2, 4] as const) {
      let n = 0;
      for (let s = 0; s < 2000; s++) if (withPack({ ...den, pack: undefined }, d, 9, fromText(`share:${d}:${s}`)).pack) n++;
      expect(Math.abs(n / 2000 - PACK_SHARE[d]), `dungeon ${d}`).toBeLessThan(0.04);
    }
  });

  it("every foe in a pack's room is one of its members at its own rarity (the same species twice allowed)", () => {
    const wrong: string[] = [];
    for (const r of dens.filter((d) => d.pack)) {
      const pack = PACKS.find((p) => p.id === r.pack);
      if (!pack) { wrong.push(`unknown pack ${r.pack}`); continue; }
      for (const e of r.enemies ?? []) {
        const rarity = CREATURE_BY_ID[e.creatureId].rarity, members = packMembers(pack, rarity);
        if (members.length > 0 && !members.includes(e.creatureId)) wrong.push(`${pack.id}: ${e.creatureId} (${rarity})`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("an ordinary den still has no two of the same species", () => {
    const twice = dens.filter((r) => !r.pack && new Set(r.enemies!.map((e) => e.creatureId)).size < r.enemies!.length);
    expect(twice).toEqual([]);
  });
});

// A pinned run with a den of two or more foes, that den made a pack's room (the pins hold no packs).
const packedRun = (): { run: DungeonRun; id: string } => {
  for (const seed of [31, 32] as const) {
    const run = pinnedRun(0, seed);
    const id = Object.keys(run.walk!.rooms).find((k) => run.walk!.rooms[k].kind === "easy" && (run.walk!.rooms[k].enemies?.length ?? 0) >= 2);
    if (id) {
      const rooms = { ...run.walk!.rooms, [id]: { ...run.walk!.rooms[id], pack: "forest" } };
      return { run: { ...run, walk: { ...run.walk!, rooms } }, id };
    }
  }
  throw new Error("no pinned Encampment run has a den of two");
};
const foeStartsOf = (run: DungeonRun, id: string) => {
  const { placed } = placeWalk(run.walk!, run.map, dungeonOf(run), (k) => walkRoom(run, k));
  return placed.filter((i) => i.id.startsWith(`${id}:foe:`)).map((i) => ({ x: i.sx / SUBCELLS, y: i.sy / SUBCELLS }));
};

describe("where a pack starts", () => {
  it("world version 22: within PACK_START of the first, a tile apart at least", () => {
    const { run, id } = packedRun();
    const starts = foeStartsOf({ ...run, walk: { ...run.walk!, v: 22 } }, id);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    const [first, ...rest] = starts;
    for (const s of rest) {
      expect(Math.hypot(s.x - first.x, s.y - first.y)).toBeLessThanOrEqual(PACK_START);
      expect(Math.hypot(s.x - first.x, s.y - first.y)).toBeGreaterThanOrEqual(1);
    }
  });

  it("world version 21: spread out as before, pack or no pack", () => {
    const { run, id } = packedRun();
    const plain = { ...run, walk: { ...run.walk!, v: 21, rooms: { ...run.walk!.rooms, [id]: { ...run.walk!.rooms[id], pack: undefined } } } };
    expect(foeStartsOf({ ...run, walk: { ...run.walk!, v: 21 } }, id)).toEqual(foeStartsOf(plain, id));
  });
});

describe("a pack on the move", () => {
  it("shuffles to a new spot together: after each move every member stands within reach of the leader", () => {
    const run = pinnedRun(0, 31);
    const fp = layoutFloorplan(run.walk!.layout);
    const [id, floors] = Object.entries(fp.rooms).find(([, rs]) => rs.some((r) => r.w >= 6 && r.h >= 6))!;
    const r = floors.find((f) => f.w >= 6 && f.h >= 6)!;
    const at = { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
    let pack: Foe[] = [0, 1, 2].map((i) => ({ room: id, index: i, x: at.x + (i === 1 ? 1 : 0), y: at.y + (i === 2 ? 1 : 0), facing: 0, walks: true, path: [], wait: 0, pack: true }));
    const rng = seeded(7);
    let moves = 0, walkedAll = false;
    const start = pack.map((f) => ({ x: f.x, y: f.y }));
    for (let step = 0; step < 4000 && moves < 3; step++) {
      const before = pack;
      pack = stepPack(fp, pack, 0.25, rng);
      if (before.every((f) => f.path.length === 0) && pack.some((f) => f.path.length > 0)) {
        // A shuffle just began: every member has somewhere to go, each within PACK_HUDDLE (rounded) of the leader's goal.
        const goal = pack[0].path[pack[0].path.length - 1] ?? { x: pack[0].x, y: pack[0].y };
        for (const f of pack.slice(1)) {
          const end = f.path[f.path.length - 1] ?? { x: f.x, y: f.y };
          expect(Math.abs(end.x - goal.x)).toBeLessThanOrEqual(Math.ceil(PACK_HUDDLE));
          expect(Math.abs(end.y - goal.y)).toBeLessThanOrEqual(Math.ceil(PACK_HUDDLE));
        }
        walkedAll = pack.every((f) => f.path.length > 0);
      }
      if (before.some((f) => f.path.length > 0) && pack.every((f) => f.path.length === 0)) {
        moves++;
        for (const f of pack.slice(1)) expect(Math.hypot(f.x - pack[0].x, f.y - pack[0].y)).toBeLessThanOrEqual(PACK_HUDDLE * 2);
      }
    }
    expect(moves).toBe(3);
    expect(walkedAll).toBe(true);
    expect(pack.some((f, i) => f.x !== start[i].x || f.y !== start[i].y)).toBe(true);
  });
});
