import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { roomDepth } from "../lib/dungeon/walkRooms";
import { dungeonOf, MINIBOSS_GOLD, type DungeonRun } from "../lib/dungeon/run";
import { layoutFloorplan } from "../lib/dungeon/layout";
import { ROCK } from "../lib/dungeon/floorplan";
import { reachableFrom, LEVER_DEPTH, VAULT_DEPTH } from "../lib/dungeon/vault";
import { pocketLoot, pocketTiles, POCKET_W, POCKET_D, POCKET_LOOT } from "../lib/dungeon/pocket";
import { placeWalk } from "../lib/world/place";
import { thingsOf, roomIds, tapsThing } from "../lib/world/walkWorld";
import { placementsOfWalk } from "../lib/world/migrate";
import { panelOfSubcell } from "../lib/world/grid";
import { WALK_V } from "../lib/world/version";

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const run = (seed: number, dungeon: 0 | 1 | 2 | 4 = 1) => startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(seed), dungeon);
const side = (r: DungeonRun, id: string) => { const q = r.walk!.layout.rooms[id]; return q.x + q.w / 2 < r.walk!.layout.w / 2 ? "left" : "right"; };

describe("the barred pocket (world version 25)", () => {
  const check = (seeds: number[]) => {
    const bad: string[] = [];
    let made = 0;
    for (const dungeon of [1, 2, 4] as const) for (const s of seeds) {
      const r = run(s * 977 + dungeon, dungeon), rooms = r.walk!.rooms;
      const levers = Object.keys(rooms).filter((id) => rooms[id].lever), hosts = Object.keys(rooms).filter((id) => rooms[id].pocket);
      if (Object.keys(rooms).some((id) => rooms[id].vault)) bad.push(`${dungeon}/${s}: a sealed room in a new run`);
      if (levers.length === 0 && hosts.length === 0) continue; // (no pair fitted: no lever either)
      made++;
      if (levers.length !== 1 || hosts.length !== 1) { bad.push(`${dungeon}/${s}: ${levers.length} levers, ${hosts.length} pockets`); continue; }
      const L = levers[0], H = hosts[0], P = rooms[H].pocket!;
      if (rooms[L].lever !== H) bad.push(`${dungeon}/${s}: the lever opens ${rooms[L].lever}`);
      const dl = roomDepth(r.map, L), dh = roomDepth(r.map, H);
      if (dl < LEVER_DEPTH[0] || dl > LEVER_DEPTH[1]) bad.push(`${dungeon}/${s}: lever ${dl} in`);
      if (dh < VAULT_DEPTH[0] || dh > VAULT_DEPTH[1]) bad.push(`${dungeon}/${s}: pocket ${dh} in`);
      if (side(r, L) === side(r, H)) bad.push(`${dungeon}/${s}: both on the ${side(r, L)}`);
      if (!reachableFrom(r.walk!.layout, L).has(H)) bad.push(`${dungeon}/${s}: can't walk from the lever to the pocket`);
      if (rooms[H].kind !== "empty" || r.map.nodes[H].kind !== "empty") bad.push(`${dungeon}/${s}: its room is ${rooms[H].kind}`);
      if (P.inside.w !== POCKET_W || P.inside.h !== POCKET_D || P.bars.length !== POCKET_W) bad.push(`${dungeon}/${s}: its size`);
      // Its wall is rock; its floor and bars are floor; nothing else stands on them (a torch on the wall above may light it).
      const fp = layoutFloorplan(r.walk!.layout);
      for (let y = P.wall.y; y < P.wall.y + P.wall.h; y++) if (fp.tiles[y * fp.w + P.wall.x] !== ROCK) bad.push(`${dungeon}/${s}: its wall isn't rock at ${P.wall.x},${y}`);
      if (pocketTiles(P).some((t) => fp.tiles[t.y * fp.w + t.x] === ROCK)) bad.push(`${dungeon}/${s}: rock in its floor`);
      const { placed, report } = placeWalk({ ...r.walk!, v: WALK_V }, r.map, dungeonOf(r), (k) => walkRoom(r, k));
      // (Its own room only: a few Hydra seeds have an old "no way between its doors" in another room, pocket or not.)
      const mine = report.problems.filter((p) => p.room === H || p.room === L);
      if (mine.length) bad.push(`${dungeon}/${s}: placer: ${mine.map((p) => `${p.id} ${p.what}`).join("; ")}`);
      const inPocket = (x: number, y: number) => pocketTiles(P).some((t) => t.x === Math.round(x) && t.y === Math.round(y));
      for (const i of placed) if (i.room === H && !i.def.startsWith("sconce") && inPocket(panelOfSubcell(i.sx), panelOfSubcell(i.sy))) bad.push(`${dungeon}/${s}: ${i.id} in the pocket`);
    }
    return { bad, made };
  };
  it("a walked Labyrinth run's lever opens a pocket 10–14 in on the other side, which fits its room", () => {
    const { bad, made } = check([1, 2]);
    expect(bad).toEqual([]);
    expect(made).toBeGreaterThanOrEqual(4); // (most runs have one)
  }, 120_000);
  slowIt("…across a sweep of runs, nearly all of them", () => {
    const seeds = [3, 4, 5, 6, 7, 8];
    const { bad, made } = check(seeds);
    expect(bad).toEqual([]);
    expect(made).toBeGreaterThanOrEqual(Math.floor(seeds.length * 3 * 0.8));
  }, 600_000);

  it("never in the Encampment", () => {
    for (let s = 1; s <= 3; s++) expect(Object.values(run(s, 0).walk!.rooms).some((q) => q.pocket || q.lever)).toBe(false);
  });

  it("locked: bars and gate solid, the chest not to be used; pulled: the gate open, the chest usable", () => {
    let r: DungeonRun | null = null;
    for (let s = 1; s < 20 && !r; s++) { const x = run(s * 31 + 1); if (Object.values(x.walk!.rooms).some((q) => q.pocket)) r = x; }
    expect(r).not.toBeNull();
    const R = r!, H = Object.keys(R.walk!.rooms).find((id) => R.walk!.rooms[id].pocket)!;
    const things = (rooms: DungeonRun["walk"]) => thingsOf(R.walk!.layout, placementsOfWalk(rooms!, R.map, dungeonOf(R), (k) => rooms!.rooms[k]), roomIds(R.walk!.layout, R.map), (k) => rooms!.rooms[k], [], {}, dungeonOf(R)).filter((t) => t.room === H);
    const shut = things(R.walk);
    expect(shut.filter((t) => t.def === "bars")).toHaveLength(POCKET_W - 1);
    expect(shut.filter((t) => t.def === "gate").every((t) => t.solid)).toBe(true);
    // (Shut bars and gate can be tapped or walked up to, for the line a lever might open them: the user, 2026-12-07.)
    expect(shut.filter((t) => t.def === "bars" || t.def === "gate").every((t) => t.solid && t.bars && !t.inert)).toBe(true);
    const bar = shut.find((t) => t.def === "bars")!;
    expect(tapsThing(bar, { x: bar.x, y: bar.y })).toBe(true);
    expect(shut.find((t) => t.pocket)?.inert).toBe(true);
    const opened = { ...R.walk!, rooms: { ...R.walk!.rooms, [H]: { ...R.walk!.rooms[H], pocketOpen: true as const } } };
    const open = things(opened);
    expect(open.find((t) => t.def === "gate-open")?.solid).toBe(false);
    expect(open.filter((t) => t.def === "bars" || t.def === "gate-open").every((t) => t.inert && !t.bars)).toBe(true);
    expect(open.find((t) => t.pocket)?.inert).toBeUndefined();
  }, 60_000);

  it("its chest holds twice a mini boss's loot", () => {
    const rng = seeded(5);
    let gear = 0;
    for (const dungeon of [1, 2, 4] as const) for (let i = 0; i < 20; i++) {
      const sack = pocketLoot(dungeon, 12, rng);
      const gold = sack.filter((x) => "gold" in x);
      expect(gold).toHaveLength(1);
      expect((gold[0] as { gold: number }).gold).toBeGreaterThanOrEqual(MINIBOSS_GOLD[0] * POCKET_LOOT);
      gear += sack.filter((x) => "gear" in x).length;
    }
    expect(gear).toBeGreaterThan(60); // (not every foe's gear drops, so a chest may hold none: across 60, plenty)
  });
});
