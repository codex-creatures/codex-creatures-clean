import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { roomDepth } from "../lib/dungeon/walkRooms";
import { dungeonOf, DUNGEONS, MINIBOSS_GOLD, type DungeonRun } from "../lib/dungeon/run";
import { layoutFloorplan } from "../lib/dungeon/layout";
import { ROCK } from "../lib/dungeon/floorplan";
import { shutPlan, rubbleOf, showsRubble } from "../lib/dungeon/torch";
import { reachableFrom, sealedRooms, vaultDrops, LEVER_DEPTH, VAULT_DEPTH, VAULT_DROPS, VAULT_GOLD } from "../lib/dungeon/vault";
import { placeWalk } from "../lib/world/place";
import { WALK_V } from "../lib/world/version";
import { RARITIES } from "../lib/items/gear";

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
// (The sealed room is made by runs from world version 20 to 24; from 25 the barred pocket takes its place: pocket.test.ts.)
const run = (seed: number, dungeon: 0 | 1 | 2 | 4 = 1) => startWalkRun(["a"], ["a"], { a: 1 }, 2, [], false, seeded(seed), dungeon, false, dungeon !== 0, dungeon !== 0 ? "sealed" : false);
const pair = (r: DungeonRun) => {
  const rooms = r.walk!.rooms, lever = Object.keys(rooms).filter((id) => rooms[id].lever), vault = Object.keys(rooms).filter((id) => rooms[id].vault);
  return { lever, vault };
};
const side = (r: DungeonRun, id: string) => { const q = r.walk!.layout.rooms[id]; return q.x + q.w / 2 < r.walk!.layout.w / 2 ? "left" : "right"; };

describe("the lever and its sealed room (world version 20)", () => {
  const check = (seeds: number[]) => {
    const bad: string[] = [];
    for (const dungeon of [1, 2, 4] as const) for (const s of seeds) {
      const r = run(s * 977 + dungeon, dungeon), { lever, vault } = pair(r);
      if (lever.length !== 1 || vault.length !== 1) { bad.push(`${dungeon}/${s}: ${lever.length} levers, ${vault.length} sealed`); continue; }
      const L = lever[0], V = vault[0], rooms = r.walk!.rooms;
      const dl = roomDepth(r.map, L), dv = roomDepth(r.map, V);
      if (rooms[L].lever !== V) bad.push(`${dungeon}/${s}: the lever opens ${rooms[L].lever}, not ${V}`);
      if (dl < LEVER_DEPTH[0] || dl > LEVER_DEPTH[1]) bad.push(`${dungeon}/${s}: lever ${dl} in`);
      if (dv < VAULT_DEPTH[0] || dv > VAULT_DEPTH[1]) bad.push(`${dungeon}/${s}: sealed room ${dv} in`);
      if (side(r, L) === side(r, V)) bad.push(`${dungeon}/${s}: both on the ${side(r, L)}`);
      if (!reachableFrom(r.walk!.layout, L).has(V)) bad.push(`${dungeon}/${s}: can't walk from the lever to the sealed room`);
      // Its mini boss: at the dungeon's strongest non-boss level, never a golden chest, three times the gold.
      const v = rooms[V];
      if (v.kind !== "miniboss" || r.map.nodes[V].kind !== "miniboss" || v.golden) bad.push(`${dungeon}/${s}: sealed room is ${v.kind}${v.golden ? " (golden)" : ""}`);
      if (!v.enemies?.every((e) => e.level === DUNGEONS[dungeon].maxLevel)) bad.push(`${dungeon}/${s}: levels ${v.enemies?.map((e) => e.level)}`);
      if ((v.gold ?? 0) < MINIBOSS_GOLD[0] * VAULT_GOLD) bad.push(`${dungeon}/${s}: gold ${v.gold}`);
    }
    return bad;
  };
  it("every walked Labyrinth run has one lever, 1–5 rooms in, opening one sealed room 10–14 in on the other side", () => {
    expect(check([1])).toEqual([]);
  }, 60_000);
  slowIt("…across a sweep of runs", () => {
    expect(check([2, 3, 4, 5, 6])).toEqual([]);
  }, 300_000);

  it("never in the Encampment", () => {
    for (let s = 1; s <= 4; s++) expect(pair(run(s, 0))).toEqual({ lever: [], vault: [] });
  });

  it("sealed, its doorways are rock with rubble showing; pulled, they're open", () => {
    const r = run(4242), { vault } = pair(r), V = vault[0], layout = r.walk!.layout, fp = layoutFloorplan(layout);
    const p = { room: layout.start, line: Infinity };
    const sealed = sealedRooms(Object.keys(r.walk!.rooms), (id) => walkRoom(r, id));
    expect(sealed).toEqual([V]);
    const shut = shutPlan(fp, layout, p, sealed), open = shutPlan(fp, layout, p, []);
    const into = layout.tunnels.filter((t) => t.a === V || t.b === V);
    expect(into.length).toBeGreaterThan(0);
    for (const t of into) {
      const tiles = fp.tunnels[t.key] ?? [];
      expect(tiles.some((q) => shut.tiles[q.y * fp.w + q.x] === ROCK)).toBe(true);
      expect(tiles.every((q) => open.tiles[q.y * fp.w + q.x] !== ROCK)).toBe(true);
    }
    const rubble = rubbleOf(fp, layout, p, sealed).filter((x) => x.sealed);
    expect(rubble.length).toBe(into.length);
    expect(rubble.every(showsRubble)).toBe(true); // a sealed doorway across shows its rubble too
    expect(rubble.every((x) => x.room !== V)).toBe(true); // seen from the room outside
    const pulled = { ...r, walk: { ...r.walk!, rooms: { ...r.walk!.rooms, [V]: { ...r.walk!.rooms[V], unsealed: true as const } } } };
    expect(sealedRooms(Object.keys(pulled.walk.rooms), (id) => walkRoom(pulled, id))).toEqual([]);
  });

  it("its chest's extra gear: VAULT_DROPS pieces, a rarity above the mini boss's gear, Legendary only from the Hydra", () => {
    const rng = seeded(9);
    for (const dungeon of [1, 2, 4] as const) {
      const band = DUNGEONS[dungeon].foes.at(-1)!.miniboss[1], at = RARITIES.indexOf(band);
      for (let i = 0; i < 40; i++) {
        const drops = vaultDrops(dungeon, 12, rng);
        expect(drops).toHaveLength(VAULT_DROPS[dungeon]!);
        for (const d of drops) {
          const rarity = "rarity" in d ? d.rarity : undefined, k = RARITIES.indexOf(rarity!);
          expect(k).toBeGreaterThanOrEqual(Math.min(at + 1, dungeon === 1 ? 3 : 4));
          if (dungeon === 1) expect(rarity).not.toBe("legendary");
        }
      }
    }
  });

  slowIt("the lever always finds a spot on its room's wall", () => {
    const bad: string[] = [];
    for (const dungeon of [1, 2] as const) for (let s = 1; s <= 4; s++) {
      const r = run(s * 31 + dungeon, dungeon), { lever } = pair(r);
      const { placed, report } = placeWalk({ ...r.walk!, v: WALK_V }, r.map, dungeonOf(r), (k) => walkRoom(r, k));
      if (!placed.some((i) => i.id === `lever:${lever[0]}`)) bad.push(`${dungeon}/${s}: ${report.problems.map((p) => p.what).join("; ")}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);
});
