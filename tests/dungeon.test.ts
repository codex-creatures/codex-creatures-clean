import { describe, it, expect } from "vitest";
import { slowIt } from "./slow";
import { HEAL_AT_HOME, SCROLL_LOOKS, scrollLooksLeft, teamSize, ABYSS_SQUADS } from "../lib/dungeon/run";
import { lightenGear, makeEnemy, type Enemy, type DungeonId } from "../lib/dungeon/run";
import type { ArmorSlot } from "../lib/items/armor";
import {
  ROOM_MIX, MYSTERY_MIX, rollRoomKind, isFight, makeRoom, startRun, enterRoom, leaveRoom, setTeam, healInPool,
  fightingTeam, endRun, enemyFighter, nextRooms, runPosition, type DungeonSave, type DungeonRun, stepInside, canMoveOn, moveOn,
} from "../lib/dungeon/run";
import {
  rollMap, routeLength, LAIR_DOORS, waysOn, isAhead, inSight, knownRooms, KNOWN_AT_START, KNOWN_CORRIDORS, KNOWN_CORRIDOR_DEPTH, depths, MIN_ROUTE, MAX_ROUTE, MYSTERY_CHANCE, ROOM_COUNT,
} from "../lib/dungeon/map";
import { CREATURE_BY_ID } from "../lib/creatures/creatureData";
import { createBattle } from "../lib/combat/battle";

const party = ["a", "b", "c", "d", "e"];

// Walks a run along the shortest route to the lair, finishing every room.
function walkToLair(run: DungeonRun): DungeonRun {
  for (let steps = 0; run.status === "exploring" && steps < 200; steps++) {
    if (run.current) { run = leaveRoom({ ...run, current: { ...run.current, done: true } }); continue; }
    const options = nextRooms(run);
    // Step to the neighbour closest (in rooms) to the lair.
    const dist = (id: string) => routeLength({ ...run.map, start: id });
    run = enterRoom(run, options.reduce((a, b) => (dist(b.id) < dist(a.id) ? b : a)).id);
  }
  return run;
}

describe("dungeon rooms", () => {
  it("room mix adds up to 100% and rolls roughly to it", () => {
    expect(ROOM_MIX.reduce((s, [, p]) => s + p, 0)).toBe(100);
    const counts: Record<string, number> = {};
    const N = 20000;
    for (let i = 0; i < N; i++) { const k = rollRoomKind(); counts[k] = (counts[k] ?? 0) + 1; }
    for (const [kind, pct] of ROOM_MIX) expect(Math.abs((counts[kind] ?? 0) / N * 100 - pct)).toBeLessThan(1.5);
  });

  it("easy fights: 1 creature in the first 2 rooms, 1–2 up to depth 4, then 2–3", () => {
    const sizes = (depth: number) => new Set(Array.from({ length: 300 }, () => makeRoom("easy", Math.random, depth).enemies!.length));
    expect([...sizes(1)].sort()).toEqual([1]);
    expect([...sizes(3)].sort()).toEqual([1, 2]);
    expect([...sizes(4)].sort()).toEqual([1, 2]);
    expect([...sizes(5)].sort()).toEqual([2, 3]);
    expect(makeRoom("easy", Math.random, 1).enemies!.length).toBeLessThanOrEqual(2);
  });

  it("easy fights: Commons in Common gear; past room 3, 20% step up to Uncommon (creature and gear together)", () => {
    let foes = 0, up = 0;
    for (let i = 0; i < 400; i++) {
      const depth = i % 2 ? 2 : 9;
      const room = makeRoom("easy", Math.random, depth);
      for (const e of room.enemies!) expect(e.gear.filter((p) => p.drops).length).toBeLessThanOrEqual(1);
      for (const e of room.enemies!) {
        const r = CREATURE_BY_ID[e.creatureId].rarity;
        expect(depth <= 3 ? ["common"] : ["common", "uncommon"]).toContain(r);
        for (const p of e.gear) if (!p.drops) expect(p.rarity).toBe(r); // (a dropping piece is a tier up)
        if (depth > 3) { foes++; if (r === "uncommon") up++; }
      }
      expect(room.level).toBe("easy");
      expect(room.gold).toBeGreaterThan(0);
      room.enemies!.forEach((e) => expect(enemyFighter(e).maxHp).toBeGreaterThan(0));
    }
    expect(up / foes).toBeCloseTo(0.2, 1);
  });

  it("the mystery mix adds up to 100%: mostly mini bosses, 15% good finds, and the witch", () => {
    expect(MYSTERY_MIX.reduce((s, [, p]) => s + p, 0)).toBe(100);
    const pct = Object.fromEntries(MYSTERY_MIX);
    expect(pct.miniboss).toBe(45);
    expect(pct.witch).toBe(8);
    expect(pct.librarian + pct.cards + pct.merchant).toBe(15);
    expect(ROOM_MIX.map(([k]) => k)).not.toContain("librarian"); // librarians only in mysteries
    expect(ROOM_MIX.map(([k]) => k)).toContain("merchant");      // merchants anywhere
  });

  it("mini bosses: one Rare in Rare gear, played by the Hard AI (the Deep Labyrinth: 30% Epic)", () => {
    const room = makeRoom("miniboss");
    expect(room.enemies).toHaveLength(1);
    expect(CREATURE_BY_ID[room.enemies![0].creatureId].rarity).toBe("rare");
    expect(room.enemies![0].gear.every((p) => p.rarity === "rare")).toBe(true);
    expect(room.level).toBe("hard");
    const deep = Array.from({ length: 1000 }, () => CREATURE_BY_ID[makeRoom("miniboss", Math.random, 9, 2).enemies![0].creatureId].rarity);
    expect(new Set(deep)).toEqual(new Set(["rare", "epic"]));
    expect(deep.filter((r) => r === "epic").length / 1000).toBeCloseTo(0.3, 1);
    expect(isFight("miniboss")).toBe(true);
  });

  it("librarians sell 3 different codexes", () => {
    for (let i = 0; i < 100; i++) {
      const room = makeRoom("librarian");
      expect(room.offers).toHaveLength(3);
      expect(new Set(room.offers).size).toBe(3);
      expect(room.bought).toEqual([]);
    }
  });

  it("hard fights: a single brute, Uncommon to room 6 then Rare, in matching gear (20% a step up)", () => {
    for (const [depth, base, up] of [[5, "uncommon", "rare"], [9, "rare", "epic"]] as const) {
      const rs = Array.from({ length: 500 }, () => {
        const room = makeRoom("hard", Math.random, depth);
        expect(room.enemies).toHaveLength(1);
        const e = room.enemies![0], r = CREATURE_BY_ID[e.creatureId].rarity;
        for (const p of e.gear) if (!p.drops) expect(p.rarity).toBe(r);
        return r;
      });
      expect(new Set(rs)).toEqual(new Set([base, up]));
      expect(rs.filter((r) => r === up).length / 500).toBeCloseTo(0.2, 1);
    }
  });

  it("each enemy has a 20% chance to drop an item, then 1 in 4 for each: weapon, helmet, chest, legs", () => {
    let foes = 0, dropping = 0;
    const which: Record<string, number> = { weapon: 0, helmet: 0, chest: 0, legs: 0 };
    for (let i = 0; i < 3000; i++) {
      const room = makeRoom((["easy", "hard", "miniboss", "encampment"] as const)[i % 4], Math.random, 9);
      for (const e of room.enemies!) {
        const d = e.gear.filter((p) => p.drops);
        expect(d.length).toBeLessThanOrEqual(1);
        foes++;
        if (!d.length) continue;
        dropping++;
        const item = d[0].slot === "weapon" ? "weapon" : d[0].dropSlot!;
        expect(item).toBeDefined();
        which[item]++;
      }
    }
    // A touch over 20%: an easy fight's upgraded piece (5% of rooms) drops too.
    expect(dropping / foes).toBeGreaterThan(0.18);
    expect(dropping / foes).toBeLessThan(0.24);
    for (const n of Object.values(which)) expect(n / dropping).toBeCloseTo(0.25, 1);
  });
});

describe("the labyrinth map", () => {
  slowIt("about ${ROOM_COUNT} rooms, all joined up, with the lair ${MIN_ROUTE}–${MAX_ROUTE} rooms away", () => {
    for (let i = 0; i < 300; i++) {
      const map = rollMap(i % 4 === 0);
      const ids = Object.keys(map.nodes);
      expect(ids.length).toBeGreaterThanOrEqual(ROOM_COUNT - 2);
      for (const id of ids) expect(routeLength(map, id)).toBeLessThan(Infinity); // every room reachable
      const r = routeLength(map);
      expect(r).toBeGreaterThanOrEqual(MIN_ROUTE);
      expect(r).toBeLessThanOrEqual(MAX_ROUTE);
      // Corridors are drawn both ways round.
      for (const n of Object.values(map.nodes)) for (const l of n.links) expect(map.nodes[l].links).toContain(n.id);
      expect(map.nodes[map.boss].links.length).toBe(LAIR_DOORS);       // always two ways into the lair
      expect(waysOn(map, map.start).length).toBeGreaterThanOrEqual(2); // and 2–3 ways out of the entrance
      expect(waysOn(map, map.start).length).toBeLessThanOrEqual(3);
      expect(map.nodes[map.boss].kind).toBe("boss");
    }
  });

  slowIt("never a dead end: every room has a way on, and corridors only lead onward", () => {
    let choices = 0, rooms = 0;
    for (let i = 0; i < 300; i++) {
      const map = rollMap(false);
      for (const n of Object.values(map.nodes)) {
        if (n.id === map.boss) continue;
        const on = waysOn(map, n.id);
        expect(on.length).toBeGreaterThanOrEqual(1);
        for (const m of on) expect(isAhead(n, m)).toBe(true);
        rooms++;
        if (on.length > 1) choices++;
      }
      expect(waysOn(map, map.start).length).toBeGreaterThanOrEqual(2); // a choice from the off
    }
    expect(choices / rooms).toBeGreaterThan(0.3); // plenty of branches
  });

  slowIt("the scroll marks real corridors from the start, both rooms past the 2nd, never two touching one room", () => {
    for (let i = 0; i < 200; i++) {
      const map = rollMap(false);
      const depth = depths(map);
      expect(map.knownLinks).toHaveLength(KNOWN_CORRIDORS);
      const ends = map.knownLinks!.flatMap((k) => k.split("|"));
      expect(new Set(ends).size).toBe(ends.length); // no room touches two (no clusters)
      for (const key of map.knownLinks!) {
        const [a, b] = key.split("|");
        expect(map.nodes[a].links).toContain(b);
        expect(depth.get(a)!).toBeGreaterThanOrEqual(KNOWN_CORRIDOR_DEPTH);
        expect(depth.get(b)!).toBeGreaterThanOrEqual(KNOWN_CORRIDOR_DEPTH);
      }
    }
  });

  slowIt(`about ${MYSTERY_CHANCE * 100}% of rooms are mysteries — never the entrance or the lair`, () => {
    let rooms = 0, mysteries = 0;
    for (let i = 0; i < 300; i++) {
      const map = rollMap(i % 5 === 0);
      for (const n of Object.values(map.nodes)) {
        if (n.id === map.boss || n.id === map.start) { expect(n.mystery).toBeFalsy(); continue; }
        rooms++;
        if (n.mystery) mysteries++;
      }
    }
    expect(Math.abs(mysteries / rooms - MYSTERY_CHANCE)).toBeLessThan(0.03);
  });

  slowIt("librarians, mini bosses and decks of cards only ever hide behind a '?'", () => {
    for (let i = 0; i < 150; i++) {
      for (const n of Object.values(rollMap(false).nodes)) {
        if (["librarian", "miniboss", "cards"].includes(n.kind)) expect(n.mystery).toBe(true);
      }
    }
  });

  slowIt("the scroll: a few rooms marked from the start; nearby rooms revealed, but never a mystery until you walk in", () => {
    for (let i = 0; i < 100; i++) {
      const map = rollMap(false);
      const nodes = Object.values(map.nodes);
      const marked = nodes.filter((n) => n.known && !n.large); // (a large room can be marked too: see below)
      expect(marked.length).toBe(KNOWN_AT_START);
      for (const n of marked) expect(n.mystery).toBeFalsy();
      const known = knownRooms(map, [map.start]);
      expect(known.has(map.boss)).toBe(true);
      const sight = inSight(map, map.start);
      const first = new Set(waysOn(map, map.start).map((n) => n.id)); // the first step is blind
      for (const n of nodes) {
        if (n.id === map.start || n.id === map.boss) continue;
        expect(known.has(n.id)).toBe(!first.has(n.id) && (!!n.known || (sight.has(n.id) && !n.mystery)));
      }
      // Walking somewhere keeps what you knew, and adds what's near it (and the room itself).
      const next = waysOn(map, map.start)[0].id;
      const later = knownRooms(map, [map.start, next]);
      for (const id of known) expect(later.has(id)).toBe(true);
      expect(later.has(next)).toBe(true);
      for (const id of inSight(map, next)) if (!map.nodes[id].mystery) expect(later.has(id)).toBe(true);
    }
  });
});

describe("a labyrinth run", () => {
  it("your first ever run opens in the 50-gold treasure room; later runs at an empty entrance", () => {
    const first = startRun(party, party.slice(0, 3), {}, 1);
    expect(first.current?.kind).toBe("treasure");
    expect(first.current?.gold).toBe(50);
    expect(runPosition(first)).toBe(first.map.start);
    const later = startRun(party, party.slice(0, 3), {}, 2);
    expect(later.current).toBeNull();
    expect(later.cleared).toEqual([later.map.start]);
  });

  slowIt("walks corridor by corridor to the lair, and beating the boss clears it", () => {
    for (let i = 0; i < 100; i++) {
      const run = walkToLair(startRun(party, party.slice(0, 3), {}, 1 + (i % 2)));
      expect(run.status).toBe("cleared");
      expect(runPosition(run)).toBe(run.map.boss);
      run.path.slice(1).forEach((id, j) => expect(run.map.nodes[run.path[j]].links).toContain(id));
    }
  });

  it("you can only walk down a corridor from where you stand, and only once the room is finished", () => {
    const run = startRun(party, party.slice(0, 3), {}, 2);
    const far = Object.values(run.map.nodes).find((n) => !run.map.nodes[run.map.start].links.includes(n.id) && n.id !== run.map.start)!;
    expect(enterRoom(run, far.id)).toBe(run);
    const next = run.map.nodes[run.map.start].links[0];
    const inside = enterRoom(run, next);
    expect(runPosition(inside)).toBe(next);
    expect(inside.current).not.toBeNull();
    expect(inside.room).toBe(1);
    expect(nextRooms(inside)).toEqual([]);
  });

  slowIt("no going back, and no dead ends: any wander ends at the lair", () => {
    const lengths = new Set<number>();
    for (let i = 0; i < 300; i++) {
      let run = startRun(party, party.slice(0, 3), {}, 2);
      for (let steps = 0; steps < 100 && run.status === "exploring"; steps++) {
        if (run.current) { run = leaveRoom({ ...run, current: { ...run.current, done: true } }); continue; }
        const options = nextRooms(run);
        expect(options.length).toBeGreaterThan(0);
        for (const id of run.path) expect(enterRoom(run, id)).toBe(run);
        run = enterRoom(run, options[Math.floor(Math.random() * options.length)].id);
      }
      expect(run.status).toBe("cleared");
      expect(new Set(run.path).size).toBe(run.path.length); // never the same room twice
      lengths.add(run.path.length);
    }
    expect(lengths.size).toBeGreaterThan(3); // short and long ways through
  });

  it("knocked-out creatures can't be put in the team, and the team can't change mid-fight", () => {
    let run = startRun(party, party.slice(0, 3), { b: 0 }, 2);
    expect(fightingTeam(run)).toEqual(["a", "c"]);
    run = setTeam(run, ["b", "d", "e", "a"]);
    expect(run.team).toEqual(["d", "e", "a"]);
    const inRoom = enterRoom(run, run.map.nodes[run.map.start].links[0]);
    expect(setTeam(inRoom, ["a", "d"]).team).toEqual(["a", "d"]); // fine before the fight starts
    expect(setTeam({ ...inRoom, battle: {} }, ["e"]).team).toEqual(["d", "e", "a"]); // not mid-fight
  });

  it("a knocked-out creature keeps its place when the team is reordered, and a healing pool brings it back", () => {
    let run = stepInside(startRun(party, party.slice(0, 3), {}, 2));
    run = { ...run, hp: { ...run.hp, b: 0 } };
    run = setTeam(run, ["c", "a"]); // reordered while b is down
    expect(fightingTeam(run)).toEqual(["c", "a"]);
    run = healInPool(run, "b");
    expect(fightingTeam(run)).toEqual(["c", "a", "b"]);
    // An older save where it had already dropped out: the pool puts it back.
    const lost = healInPool({ ...run, team: ["c", "a"], hp: { ...run.hp, b: 0 } }, "b");
    expect(fightingTeam(lost)).toEqual(["c", "a", "b"]);
  });

  it("only the team steps inside: the rest of the party waits in the Den, so nobody can be swapped in", () => {
    let run = startRun(party, party.slice(0, 3), { b: 0.4 }, 2);
    run = setTeam(run, ["d", "b", "e"]);
    run = stepInside(run);
    expect(run.party).toEqual(["d", "b", "e"]);
    expect(run.hp).toEqual({ d: 1, b: 0.4, e: 1 });
    expect(setTeam(run, ["a", "d"]).team).toEqual(["d"]);    // a stayed home
    expect(setTeam(run, ["e", "d", "b"]).team).toEqual(["e", "d", "b"]); // who leads can still change
  });

  it("the Abyss is fought 5 against 5: the whole party goes in, and foes come in bigger numbers", () => {
    expect(teamSize({ dungeon: 3 })).toBe(5);
    expect(teamSize({ dungeon: 2 })).toBe(3);
    expect(teamSize({})).toBe(3);
    const run = setTeam(startRun(party, party, {}, 2, Math.random, 3), party);
    expect(run.team).toEqual(party);
    expect(setTeam(startRun(party, party.slice(0, 3), {}, 2, Math.random, 2), party).team).toEqual(["a", "b", "c"]);

    const sizes = (kind: Parameters<typeof makeRoom>[0], depth: number, dungeon: DungeonId) => {
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        const enemies = makeRoom(kind, Math.random, depth, dungeon).enemies!;
        seen.add(enemies.length);
        expect(new Set(enemies.map((e) => e.creatureId)).size).toBe(enemies.length); // never two the same
      }
      return [...seen].sort();
    };
    expect(sizes("easy", 1, 3)).toEqual(ABYSS_SQUADS.first.filter((n, i, a) => a.indexOf(n) === i));
    expect(sizes("easy", 10, 3)).toEqual([3, 4, 5]);
    expect(sizes("easy", 10, 2)).toEqual([2, 3]); // the Deep Labyrinth as before
    expect(sizes("hard", 10, 3)).toEqual([ABYSS_SQUADS.hard]);
    expect(sizes("miniboss", 10, 3)).toEqual([ABYSS_SQUADS.miniboss]);
    expect(sizes("hard", 10, 2)).toEqual([1]);
    // (The Abyss's boss is the Brood Mother since 2026-12-09, the Warden's pack retired: no enemies, a boss.)
    expect(makeRoom("boss", Math.random, 15, 3).boss).toBe("broodmother");
    expect(makeRoom("boss", Math.random, 15, 2).boss).toBe("hydra"); // (the Deep Labyrinth's boss)
  });

  it("the Minotaur: open after the Hydra, fought 5 against 5, the Minotaur at the top; it opens the Abyss", async () => {
    const { minotaurOpen, abyssOpen, squadsOf, DUNGEON_ORDER, bossLevel, MINOTAUR_LEVEL } = await import("../lib/dungeon/run");
    const meta = { runs: 9, clears: 3, injuries: {}, bag: [] };
    expect(minotaurOpen(meta)).toBe(false);
    expect(minotaurOpen({ ...meta, deepClears: 1 })).toBe(true);
    // The Abyss now waits on the Minotaur; anyone who's been in keeps the way in.
    expect(abyssOpen({ ...meta, deepClears: 1 })).toBe(false);
    expect(abyssOpen({ ...meta, deepClears: 1, minoClears: 1 })).toBe(true);
    expect(abyssOpen({ ...meta, deepClears: 1, abyssRuns: 2 })).toBe(true);
    expect(DUNGEON_ORDER).toEqual([0, 1, 2, 4, 3]);
    expect(squadsOf(4)).toBe(ABYSS_SQUADS);
    expect(teamSize({ dungeon: 4 })).toBe(5);
    expect(bossLevel(4)).toBe(MINOTAUR_LEVEL);
    expect(makeRoom("boss", Math.random, 15, 4).boss).toBe("minotaur");
    // Its clears are its own.
    const won = { ...startRun(party, party, {}, 1, Math.random, 4), status: "cleared" as const };
    const after = endRun({ meta, run: won }).meta;
    expect([after.minoClears, after.deepClears ?? 0, after.abyssClears ?? 0, after.clears]).toEqual([1, 0, 0, 3]);
  });

  it("Speed Scroll opens for a dungeon once it's been beaten crawling (those that can't be crawled are always open)", async () => {
    const { scrollOpen, CRAWLABLE } = await import("../lib/dungeon/run");
    const meta = { runs: 4, clears: 0, injuries: {}, bag: [] };
    const won = { ...startRun(party, party.slice(0, 3), {}, 4), status: "cleared" as const };
    // (Every dungeon can be crawled since the Abyss was walkable, 2026-12-09: none is open on the scroll till beaten walking.)
    expect(CRAWLABLE.map((d) => scrollOpen(d, meta))).toEqual(CRAWLABLE.map(() => false));
    expect(CRAWLABLE).toContain(3);
    // Beaten on the scroll: still shut. Beaten walking: open, and counted once.
    expect(scrollOpen(1, endRun({ meta, run: won }).meta)).toBe(false);
    const walked = { ...won, walk: {} as DungeonRun["walk"] };
    const after = endRun({ meta: endRun({ meta, run: walked }).meta, run: walked }).meta;
    expect(after.walkClears).toEqual([1]);
    expect(scrollOpen(1, after) && !scrollOpen(0, after)).toBe(true);
    // Lost walking: still shut.
    expect(endRun({ meta, run: { ...walked, status: "dead" as const } }).meta.walkClears).toBeUndefined();
  });

  it("every run that ends leaves a line in the run history: where, how it went, how far, and its gold", async () => {
    const { RUN_HISTORY } = await import("../lib/dungeon/run");
    const { goldDrop } = await import("../lib/drops");
    const meta = { runs: 4, clears: 1, injuries: {}, bag: [] };
    const start = startRun(party, party.slice(0, 3), {}, 4, Math.random, 2);
    const run: DungeonRun = {
      ...start, startedAt: new Date(0).toISOString(), status: "dead", path: [start.map.start, "x", "y", "x"], cleared: [start.map.start, "x"],
      got: [{ drop: goldDrop(40) }, { potion: "lesser" }, { drop: goldDrop(15) }], spent: 250, sold: 60, current: { kind: "hard", done: false },
    };
    const [line] = endRun({ meta, run }, 30 * 60000).meta.history!;
    expect(line).toEqual({ d: 2, end: new Date(30 * 60000).toISOString(), mins: 30, out: "dead", rooms: 3, cleared: 2, route: line.route, gold: 55, at: "hard", spent: 250, sold: 60 });
    expect(line.route).toBeGreaterThan(0);
    // Won walking; only the last RUN_HISTORY are kept.
    const won = { ...start, status: "cleared" as const, walk: {} as DungeonRun["walk"] };
    expect(endRun({ meta, run: won }).meta.history![0]).toMatchObject({ walk: true, out: "won", gold: 0 });
    const full = { ...meta, history: Array.from({ length: RUN_HISTORY }, () => line) };
    const after = endRun({ meta: full, run: won }).meta.history!;
    expect([after.length, after[RUN_HISTORY - 1].out]).toEqual([RUN_HISTORY, "won"]);
  });

  it("keeps each dungeon's record clear time, from going in to the boss falling (the haul and the walk home don't count)", async () => {
    const { stampWon } = await import("../lib/dungeon/run");
    const meta = { runs: 4, clears: 1, injuries: {}, bag: [] };
    const start = { ...startRun(party, party.slice(0, 3), {}, 4, Math.random, 2), startedAt: new Date(0).toISOString() };
    // Still going: no stamp. The boss down: stamped once, at that moment.
    expect(stampWon(start, 60_000)?.wonAt).toBeUndefined();
    const won = stampWon({ ...start, status: "cleared" as const }, 600_000)!;
    expect(won.wonAt).toBe(new Date(600_000).toISOString());
    expect(stampWon(won, 900_000)?.wonAt).toBe(won.wonAt);
    // Home ten minutes later: the record is the 600 seconds to the boss.
    const one = endRun({ meta, run: won }, 1_200_000).meta;
    expect(one.best).toEqual({ 2: 600 });
    // A slower clear leaves it; a faster one beats it; another dungeon keeps its own; a loss counts for nothing.
    expect(endRun({ meta: one, run: { ...won, wonAt: new Date(900_000).toISOString() } }).meta.best).toEqual({ 2: 600 });
    expect(endRun({ meta: one, run: { ...won, wonAt: new Date(300_000).toISOString() } }).meta.best).toEqual({ 2: 300 });
    expect(endRun({ meta: one, run: { ...won, dungeon: 4 as DungeonId } }).meta.best).toEqual({ 2: 600, 4: 600 });
    expect(endRun({ meta: one, run: { ...start, status: "dead" as const } }, 60_000).meta.best).toEqual({ 2: 600 });
  });

  it.runIf(HEAL_AT_HOME)("with the testing shortcut on, every run ends with everyone healed", () => {
    const run = { ...startRun(party, party.slice(0, 3), {}, 4), hp: { a: 0.5, b: 0, c: 1, d: 1, e: 1 }, status: "dead" as const };
    expect(endRun({ meta: { runs: 4, clears: 1, injuries: {}, bag: [] }, run }).meta.injuries).toEqual({});
  });

  // The slow-healing rules, skipped while HEAL_AT_HOME (the testing shortcut) is on.
  it.skipIf(HEAL_AT_HOME)("until the first Cyclops kill, a run ends with everyone healed; after it, wounds come home", () => {
    const run = { ...startRun(party, party.slice(0, 3), {}, 4), hp: { a: 0.5, b: 0, c: 1, d: 1, e: 1 }, status: "dead" as const };
    expect(endRun({ meta: { runs: 4, clears: 0, injuries: { a: 0.3, z: 0.4 }, bag: [] }, run }).meta.injuries).toEqual({ z: 0.4 });
    expect(endRun({ meta: { runs: 4, clears: 1, injuries: {}, bag: [] }, run }).meta.injuries).toEqual({ a: 0.5, b: 0 });
  });

  it.skipIf(HEAL_AT_HOME)("ending a run brings the wounds home and records the first clear", () => {
    const run = { ...startRun(party, party.slice(0, 3), {}, 4), hp: { a: 0.5, b: 0, c: 1, d: 1, e: 1 }, status: "cleared" as const };
    const save: DungeonSave = { meta: { runs: 4, clears: 0, injuries: { c: 0.2 }, bag: [] }, run };
    const after = endRun(save);
    expect(after.run).toBeNull();
    expect(after.meta.injuries).toEqual({}); // (healed: the first clear still counts as before it)
    expect(after.meta.clears).toBe(1);
    const later = endRun({ meta: after.meta, run: { ...run, runNumber: 5 } });
    expect(later.meta.injuries).toEqual({ a: 0.5, b: 0 });
    expect(after.meta.firstClearRun).toBe(4);
    expect(endRun({ ...after, run: { ...run, runNumber: 6 } }).meta.firstClearRun).toBe(4);
  });

  it("battles can start with hurt creatures", () => {
    const f = enemyFighter(makeRoom("hard").enemies![0]);
    const s = createBattle([f, f], [f], { A: [10, 0] });
    expect(s.sides.A.team[0].hp).toBe(10);
    expect(s.sides.A.team[1].hp).toBe(1); // never starts a fight on 0
    expect(s.sides.B.team[0].hp).toBe(f.maxHp);
  });

  slowIt("the map comes first; then you move room to room through the tunnels", () => {
    for (let i = 0; i < 50; i++) {
      let run = startRun(["a"], ["a"], {}, 2);
      expect(run.inside).toBe(false);
      run = stepInside(run);
      expect(run.inside).toBe(true);
      // At the entrance, any way on.
      expect(canMoveOn(run)).toBe(true);
      const ways = waysOn(run.map, run.map.start);
      const to = ways[ways.length - 1].id;
      // Nowhere that isn't a way on.
      expect(moveOn(run, run.map.boss).path).toEqual(run.path);
      run = moveOn(run, to);
      expect(run.path).toEqual([run.map.start, to]);
      expect(run.cleared).toContain(run.map.start);
      expect(run.current?.kind).toBe(run.map.nodes[to].kind);
      // A fight (or loot) has to be dealt with first; pools and shops can be walked past.
      const skippable = ["pool", "stash", "merchant", "librarian", "witch"].includes(run.current!.kind);
      expect(canMoveOn(run)).toBe(skippable);
      run = { ...run, current: { ...run.current!, done: true } };
      expect(canMoveOn(run)).toBe(true);
      const next = waysOn(run.map, to)[0];
      const after = moveOn(run, next.id);
      expect(after.path).toEqual([run.map.start, to, next.id]);
      expect(after.cleared).toContain(to);
      expect(after.room).toBe(run.room + 1);
    }
  });
});

// The user's gentle start for the Cyclops' Labyrinth (2026-10-19).
import { MINIBOSS_FROM, FIRST_ROOMS, FIRST_ROOM_DENS, enemyLevel as levelAt, makeRoom as roomOf, minibossAllowed } from "../lib/dungeon/run";
import { rollMap as mapOf, depths as depthsOf } from "../lib/dungeon/map";

describe("the Labyrinth's gentle start", () => {
  slowIt(`no mini boss before room ${MINIBOSS_FROM}; the first ${FIRST_ROOMS} rooms are ~${FIRST_ROOM_DENS * 100}% creature dens and never a fight that isn't one`, () => {
    let first = 0, dens = 0;
    for (let i = 0; i < 200; i++) {
      const map = mapOf(false);
      const d = depthsOf(map);
      for (const n of Object.values(map.nodes)) {
        const at = d.get(n.id) ?? Infinity;
        if (at < MINIBOSS_FROM) expect(n.kind, `room ${at}`).not.toBe("miniboss");
        if (at >= 1 && at <= FIRST_ROOMS) {
          first++;
          if (n.kind === "easy") dens++;
          expect(["hard", "miniboss", "boss"]).not.toContain(n.kind);
        }
      }
    }
    expect(dens / first).toBeGreaterThan(FIRST_ROOM_DENS - 0.05);
  });

  it("the first rooms' creatures are Lv 1–3: about 60% Lv 1, 25% Lv 2, 15% Lv 3", () => {
    const n = 20000, count = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) count[levelAt(1, "easy", 1 + (i % FIRST_ROOMS))]++;
    expect(count[0]).toBe(0);
    expect(count.reduce((a, b) => a + b, 0)).toBe(n); // nothing above Lv 3
    expect(count[1] / n).toBeCloseTo(0.6, 1);
    expect(count[2] / n).toBeCloseTo(0.25, 1);
    expect(count[3] / n).toBeCloseTo(0.15, 1);
  });

  it("a storehouse before then is never a mini boss's lair; the Deep Labyrinth keeps its mini bosses anywhere", () => {
    for (let i = 0; i < 300; i++) expect(roomOf("storehouse", Math.random, MINIBOSS_FROM - 1, 1).guarded).toBeFalsy();
    expect(Array.from({ length: 300 }, () => roomOf("storehouse", Math.random, MINIBOSS_FROM, 1).guarded).some(Boolean)).toBe(true);
    expect(minibossAllowed(2, 1)).toBe(true);
  });
});

import { nextToTake, sackRank, floorRank, type SackItem as Sack } from "../lib/dungeon/run";
import type { Drop as AnyDrop } from "../lib/types";

describe("Take all", () => {
  const gear = (rarity: string): Sack => ({ gear: { id: rarity, dropType: "item", rarity } as unknown as AnyDrop });
  const free = (x: Sack) => "gold" in x;
  it("takes what needs no room first, then the rarest", () => {
    const chest: Sack[] = [{ potion: "lesser" }, gear("common"), gear("epic"), { gold: 5 }, gear("rare")];
    expect(nextToTake(chest, free, sackRank, false)).toBe(3);
    const noGold = chest.filter((x) => !free(x));
    expect(nextToTake(noGold, free, sackRank, false)).toBe(2); // the epic
    expect(nextToTake([{ potion: "lesser" }, gear("common")], free, sackRank, false)).toBe(1); // potions after Commons
    // A Healing Potion before a Lesser one (the user, 2026-11-20), from a sack or off the floor.
    expect(nextToTake([{ potion: "lesser" }, { potion: "potion" }], free, sackRank, false)).toBe(1);
    expect(nextToTake([{ room: "a", potion: "lesser" }, { room: "a", potion: "potion" }], () => false, floorRank, false)).toBe(1);
  });
  it("ties go to the first, and a full bag only takes what needs no room", () => {
    expect(nextToTake([gear("rare"), gear("rare")], free, sackRank, false)).toBe(0);
    expect(nextToTake([gear("epic"), { gold: 1 }], free, sackRank, true)).toBe(1);
    expect(nextToTake([gear("epic")], free, sackRank, true)).toBe(-1);
    expect(nextToTake([], free, sackRank, false)).toBe(-1);
  });
});

import { priceUp, type Ware } from "../lib/dungeon/run";

describe("the merchant's cart", () => {
  const wares: Ware[] = [
    { key: "potion", potion: "potion", price: 100 },
    { key: "lesser", potion: "lesser", price: 50 },
    { key: "planks", material: "planks", qty: 5, price: 40 },
  ];
  it("adds up what's picked, and the slots it needs", () => {
    expect(priceUp(wares, ["potion", "planks"], 500, 3, [])).toMatchObject({ total: 140, slots: 2, short: null });
    expect(priceUp(wares, [], 0, 0, [])).toMatchObject({ total: 0, slots: 0, short: null });
  });
  it("a material you already carry joins its stack: no slot", () => {
    expect(priceUp(wares, ["planks"], 500, 0, ["planks"])).toMatchObject({ slots: 0, short: null });
  });
  it("says what's stopping you: gold first, then room", () => {
    expect(priceUp(wares, ["potion", "lesser"], 120, 0, []).short).toBe("gold");
    expect(priceUp(wares, ["potion", "lesser"], 500, 1, []).short).toBe("room");
  });
});

import { usedUp, type GotItem } from "../lib/dungeon/run";

describe("the haul (Loot at the end of a run)", () => {
  it("a found potion that's drunk, or a found tool that's used, doesn't come home", () => {
    const flare = { drop: { id: "f1" } } as unknown as GotItem;
    const got: GotItem[] = [{ potion: "lesser" }, flare, { potion: "lesser" }];
    expect(usedUp(got, { potion: "lesser" })).toEqual([flare, { potion: "lesser" }]);
    expect(usedUp(got, { dropId: "f1" })).toEqual([{ potion: "lesser" }, { potion: "lesser" }]);
    expect(usedUp(got, { potion: "potion" })).toBe(got); // one brought from home: nothing to take off
  });
});

import { merchantOffer, buysHere, type RoomKind } from "../lib/dungeon/run";
import { materialDrop, toolDrop } from "../lib/items/materials";
import { scrollDrop } from "../lib/drops";

describe("selling to the merchant", () => {
  const gearValue = () => 321;
  const item = (x: object) => ({ dropType: "item", ...x }) as unknown as AnyDrop;
  it("buys back what he sells at half his price", () => {
    expect(merchantOffer("potion", undefined, gearValue)).toBe(50);
    expect(merchantOffer("lesser", undefined, gearValue)).toBe(25);
    expect(merchantOffer("loot:x", materialDrop("planks", 5), gearValue)).toBe(20);
    expect(merchantOffer("loot:x", materialDrop("planks", 2), gearValue)).toBe(8);
    expect(merchantOffer("loot:x", toolDrop("flare"), gearValue)).toBe(37);
    expect(merchantOffer("loot:x", scrollDrop(), gearValue)).toBe(100);
  });
  it("pays what the crate pays for weapons and armour", () => {
    expect(merchantOffer("gear:x", item({ itemCategory: "weapon", itemKey: "sword" }), gearValue)).toBe(321);
    expect(merchantOffer("loot:x", item({ itemCategory: "armor" }), gearValue)).toBe(321);
  });
  it("won't take Klutz's club, or something that's gone", () => {
    expect(merchantOffer("gear:x", item({ itemCategory: "weapon", itemKey: "klutz_club" }), gearValue)).toBe(0);
    expect(merchantOffer("gear:x", undefined, gearValue)).toBe(0);
  });
  it("you can sell from your bag to the merchant or a librarian, nowhere else", () => {
    const room = (kind: RoomKind, librarian?: boolean) => ({ ...makeRoom(kind), librarian });
    expect(buysHere(room("merchant"))).toBe(true);
    expect(buysHere(room("librarian"))).toBe(true);
    expect(buysHere(room("library", true))).toBe(true);
    expect(buysHere(room("library", false))).toBe(false);
    expect(buysHere(room("pool"))).toBe(false);
    expect(buysHere(null)).toBe(false);
  });
});

describe("the Scroll button", () => {
  it("works SCROLL_LOOKS times a run", () => {
    expect(SCROLL_LOOKS).toBe(2);
    expect(scrollLooksLeft({})).toBe(2); // old saves and new runs
    expect(scrollLooksLeft({ scrollLooks: 1 })).toBe(1);
    expect(scrollLooksLeft({ scrollLooks: 2 })).toBe(0);
    expect(scrollLooksLeft({ scrollLooks: 5 })).toBe(0);
  });
});

describe("lighter-armed creatures early in the Labyrinth (LIGHT_GEAR)", () => {
  const armour = (e: Enemy) => e.gear.find((p) => p.slot === "armor");
  const weapon = (e: Enemy) => e.gear.find((p) => p.slot === "weapon");
  const fights = (depth: number, dungeon: DungeonId = 1) =>
    Array.from({ length: 60 }, () => makeRoom(Math.random() < 0.5 ? "easy" : "hard", Math.random, depth, dungeon)).flatMap((r) => r.enemies ?? []);

  it("rooms 1–3: no weapon but all their armour, summed right", () => {
    for (const e of fights(3)) {
      expect(weapon(e)).toBeUndefined();
      const a = armour(e)!, slots = Object.keys(a.pieces!);
      expect(slots).toHaveLength(3);
      for (const [k, v] of Object.entries(a.stats)) expect(v).toBe(slots.reduce((s, sl) => s + (a.pieces![sl as ArmorSlot]![k] ?? 0), 0));
      if (a.drops && a.dropSlot) expect(slots).toContain(a.dropSlot);
    }
  });

  it("rooms 4–7: a weapon and 1–2 armour pieces; deeper and the Deep Labyrinth: everything", () => {
    for (const e of fights(7)) {
      expect(weapon(e)).toBeDefined();
      expect(Object.keys(armour(e)!.pieces!).length).toBeLessThanOrEqual(2);
    }
    for (const e of [...fights(8), ...fights(2, 2)]) {
      expect(weapon(e)).toBeDefined();
      expect(Object.keys(armour(e)!.pieces!)).toHaveLength(3);
    }
  });

  it("mini bosses are armed as ever", () => {
    const deep = makeEnemy("rare", "rare", []);
    expect(lightenGear(deep, 8)).toBe(deep);
    for (let i = 0; i < 20; i++) {
      const e = makeRoom("miniboss", Math.random, 7).enemies![0];
      expect(weapon(e)).toBeDefined();
      expect(Object.keys(armour(e)!.pieces!)).toHaveLength(3);
    }
  });
});

import { entryFee, freeRunsLeft, FREE_RUNS, ENTRY_FEES } from "../lib/dungeon/run";

describe("entry fees", () => {
  const meta = (campRuns?: number) => ({ runs: 0, clears: 0, injuries: {}, bag: [], campRuns });
  it("gives the Encampment's first runs free, then charges it", () => {
    expect(entryFee(0, meta())).toBe(0);
    expect(entryFee(0, meta(FREE_RUNS - 1))).toBe(0);
    expect(freeRunsLeft(meta(FREE_RUNS - 1))).toBe(1);
    expect(entryFee(0, meta(FREE_RUNS))).toBe(ENTRY_FEES[0]);
    expect(freeRunsLeft(meta(FREE_RUNS + 3))).toBe(0);
  });
  it("charges every other dungeon from the first run, except Klutz's quest run", () => {
    for (const d of [1, 2, 3] as const) expect(entryFee(d, meta())).toBe(ENTRY_FEES[d]);
    expect(entryFee(1, meta(), true)).toBe(0);
    expect(ENTRY_FEES).toEqual({ 0: 50, 1: 100, 2: 200, 3: 750, 4: 300 }); // (the Abyss 750 since 2026-12-09: "it should cost more")
  });
});

describe("a deck of cards (the user, 2026-11-11: its glow on the table shows the rarest card)", () => {
  it("is rolled with its room: DECK_CARDS real creatures", async () => {
    const { DECK_CARDS } = await import("../lib/dungeon/run");
    const { CREATURE_BY_ID } = await import("../lib/creatures/creatureData");
    for (let i = 0; i < 20; i++) {
      const r = makeRoom("cards");
      expect(r.deck).toHaveLength(DECK_CARDS);
      expect(r.deck!.every((id) => !!CREATURE_BY_ID[id])).toBe(true);
    }
  });
  it("its glow is its rarest card's rarity; a room from before (no deck) has none", async () => {
    const { deckRarity } = await import("../lib/dungeon/run");
    const { CREATURES_BY_RARITY } = await import("../lib/creatures/creatureData");
    const one = (r: keyof typeof CREATURES_BY_RARITY) => CREATURES_BY_RARITY[r][0].id;
    expect(deckRarity([one("common"), one("epic"), one("uncommon")])).toBe("epic");
    expect(deckRarity([one("common"), one("common")])).toBe("common");
    expect(deckRarity([one("rare"), one("legendary")])).toBe("legendary");
    expect(deckRarity(undefined)).toBeUndefined();
    expect(deckRarity([])).toBeUndefined();
  });
});

import { GOLDEN_FROM, goldenChestRoom } from "../lib/dungeon/run";
describe("golden chest rooms", () => {
  it("never before room 7 or in the Encampment; then 5% in the Cyclops, 10% the Hydra, 15% the Minotaur", () => {
    const share = (dungeon: DungeonId, depth: number) => {
      let g = 0; for (let i = 0; i < 1000; i++) if (goldenChestRoom(dungeon, depth, i / 1000)) g++;
      return g / 1000;
    };
    expect(GOLDEN_FROM).toBe(7);
    expect(share(1, GOLDEN_FROM - 1)).toBe(0);
    expect(share(0, 20)).toBe(0);
    expect([share(1, GOLDEN_FROM), share(2, 9), share(4, 12)]).toEqual([0.05, 0.1, 0.15]);
  });
});
