import { describe, expect, it } from "vitest";
import { slowIt } from "./slow";
import { startWalkRun, walkRoom } from "../lib/dungeon/walkRun";
import { dungeonOf, endRun, merchantOffer, type DungeonRun, type DungeonMeta, type Room } from "../lib/dungeon/run";
import { placeWalk } from "../lib/world/place";
import { WALK_V } from "../lib/world/version";
import { raceVs } from "../lib/combat/raceChart";
import { calcDamage, type Fighter } from "../lib/combat/engine";
import { buildFighter } from "../lib/combat/loadout";
import { CREATURE_BY_ID, MOVE_BY_NAME } from "../lib/creatures/creatureData";
import { xpToNext } from "../lib/creatures/levels";
import { seeded as seededText } from "../lib/creatures/soulStones";
import {
  VEND_CHANCE, VEND_START, VEND_PRICES, VEND_POTION_KEYS, TRINKET_KEYS, RITUAL_COST, RITUAL_WEAKER, FRENZY, VEND_RACE, HORSESHOE_GOLD, GLASSES_PRECISE, SUNGLASSES_REACH, HATS_SHARE, NUGGET_PRICE,
  rollPrice, rollVend, addVendors, vendLit, vendSell, ritual, ritualFallen, ritualDonors, drinkVend, vendMods, trinketDrop, trinketsIn, hasTrinket, dropTrinkets, sackGold, torchDim, partyHats, nuggetDistance, nuggetLine, canLeave,
} from "../lib/dungeon/vend";

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const run = (seed: number, dungeon: 0 | 1 | 2 | 4 = 1) => startWalkRun(["a", "b", "c"], ["a", "b", "c"], { a: 1, b: 1, c: 1 }, 2, [], false, seeded(seed), dungeon);
let shared: DungeonRun | null = null;
const aRun = () => (shared ??= run(3)); // (one Cyclops run for the tests that only need a run)
const machines = (r: DungeonRun) => Object.entries(r.walk!.rooms).filter(([, room]) => room.vend).map(([id]) => id);
const inRange = (n: number, p: { from: number; to: number; step: number }) => n >= p.from && n <= p.to && (n - p.from) % p.step === 0;
const meta = (bag: DungeonMeta["bag"] = [], loot: DungeonMeta["loot"] = {}): DungeonMeta => ({ runs: 1, clears: 0, injuries: {}, bag, loot });
const withTrinket = (key: Parameters<typeof trinketDrop>[0]) => { const d = trinketDrop(key); return meta([`loot:${d.id}`], { [d.id]: d }); };

describe("the vending machine (world version 24)", () => {
  it("is rolled with the user's prices, a potion and a prize, at the user's odds", () => {
    const rng = seeded(7);
    let rooms = 0, starts = 0;
    for (let i = 0; i < 20000; i++) {
      const v = rollVend(false, rng);
      if (v) { rooms++; expect(inRange(v.ritual, VEND_PRICES.ritual)).toBe(true); expect(inRange(v.box, VEND_PRICES.box)).toBe(true); expect(inRange(v.potion, VEND_PRICES.potion)).toBe(true); expect(VEND_POTION_KEYS).toContain(v.kind); expect(TRINKET_KEYS).toContain(v.prize); }
      if (rollVend(true, rng)) starts++;
    }
    expect(rooms / 20000).toBeGreaterThan(VEND_CHANCE - 0.01); expect(rooms / 20000).toBeLessThan(VEND_CHANCE + 0.01);
    expect(starts / 20000).toBeGreaterThan(VEND_START - 0.01); expect(starts / 20000).toBeLessThan(VEND_START + 0.01);
    // Every step of a price range as likely as another.
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(rollPrice(VEND_PRICES.box, rng));
    expect([...seen].sort((a, b) => a - b)).toEqual([100, 150, 200, 250, 300, 350, 400, 450, 500]);
  });

  it("the potion and the prize differ from machine to machine, run to run (the user, 2026-12-06: five machines, all the one potion)", () => {
    // Through the game's own seeded stream (seeded from the run's seed and the room's id), as walkRun.ts rolls them.
    const kinds: Record<string, number> = {}, prizes: Record<string, number> = {};
    let n = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const map = { start: "s", boss: "z", nodes: {} };
      const rooms: Record<string, Room> = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`r${i}`, { kind: "easy" as const, done: false }]));
      const out = addVendors(map as never, rooms, null, seed * 2654435761 % 1e9, seededText);
      for (const r of Object.values(out.rooms)) if (r.vend) { kinds[r.vend.kind] = (kinds[r.vend.kind] ?? 0) + 1; prizes[r.vend.prize] = (prizes[r.vend.prize] ?? 0) + 1; n++; }
    }
    expect(n).toBeGreaterThan(500);
    for (const k of VEND_POTION_KEYS) expect((kinds[k] ?? 0) / n).toBeGreaterThan(0.25);
    for (const k of TRINKET_KEYS) expect((prizes[k] ?? 0) / n).toBeGreaterThan(0.08);
  });

  it("never stands in the boss's lair, and the entrance gets a room of its own to hold one", () => {
    const map = { start: "s", boss: "z", nodes: { s: { id: "s", x: 0, y: 0, kind: "entrance" as const, links: ["a"] }, a: { id: "a", x: 0, y: 1, kind: "easy" as const, links: ["s", "z"] }, z: { id: "z", x: 0, y: 2, kind: "boss" as const, links: ["a"] } } };
    const rooms: Record<string, Room> = { a: { kind: "easy", done: false }, z: { kind: "boss", done: false } };
    const always = () => { let n = 0; return () => (n++ === 0 ? 0 : 0.5); }; // (first roll: a machine; the rest: middling prices)
    const out = addVendors(map, rooms, null, 1, always);
    expect(out.rooms.a.vend).toBeTruthy();
    expect(out.rooms.z.vend).toBeUndefined();
    expect(out.start).toEqual(expect.objectContaining({ kind: "entrance", done: true, vend: expect.anything() }));
    // A treasure entrance keeps what it was.
    const kept = addVendors(map, rooms, { kind: "treasure", gold: 50, done: false }, 1, always);
    expect(kept.start).toEqual(expect.objectContaining({ kind: "treasure", gold: 50, vend: expect.anything() }));
  });

  const placedIn = (seeds: number[], dungeon: 0 | 1) => {
    const found: string[] = [];
    for (const s of seeds) {
      const r = run(s, dungeon);
      expect(r.walk!.v ?? WALK_V).toBe(WALK_V);
      const ids = machines(r);
      expect(ids).not.toContain(r.map.boss);
      const { placed, report } = placeWalk({ ...r.walk!, v: WALK_V }, r.map, dungeonOf(r), (k) => walkRoom(r, k));
      expect(report.problems.filter((p) => p.id.startsWith("vendor:"))).toEqual([]);
      for (const id of ids) if (placed.some((p) => p.id === `vendor:${id}` && p.def === "vendor")) found.push(`${s}:${id}`);
      if (r.current?.vend) expect(r.current.kind).toBeDefined();
    }
    return found;
  };
  it("is in a run's rooms from its seed, and placed against a wall where it fits", () => {
    expect(placedIn([3, 5, 8], 0).length).toBeGreaterThan(0); // (some seeds' machines may have no room to stand: then there's none to use)
  });
  slowIt("…in the Cyclops's Labyrinth too", () => {
    expect(placedIn([3, 5, 8, 13, 21], 1).length).toBeGreaterThan(0);
  });

  slowIt("turns up in about a tenth of rooms across many runs", () => {
    let rooms = 0, with_ = 0;
    for (let s = 1; s <= 25; s++) { const r = run(s * 31 + 1, 0); /* (the Encampment's runs: quicker to make, and the odds are per room) */ const all = Object.keys(r.walk!.rooms).filter((id) => id !== r.map.boss); rooms += all.length; with_ += machines(r).length; }
    expect(with_ / rooms).toBeGreaterThan(VEND_CHANCE - 0.03);
    expect(with_ / rooms).toBeLessThan(VEND_CHANCE + 0.03);
  });

  it("lights up once paid for, sells one thing, then goes dark", () => {
    const v = { ritual: 100, box: 200, potion: 150, kind: "heal" as const, prize: "rock" as const };
    expect(vendLit(v)).toBe(false);
    expect(vendLit({ ...v, on: true })).toBe(true);
    const sold = vendSell({ ...v, on: true }, "box");
    expect(sold.sold).toBe("box");
    expect(vendLit(sold)).toBe(false);
  });

  it("the Reanimate Ritual: back at full, the donor pays a fifth (never below 1 HP), and the revived hits softer", () => {
    const r = { ...aRun(), hp: { a: 0, b: 0.3, c: 0.1 } };
    expect(ritualFallen(r)).toEqual(["a"]);
    expect(ritualDonors(r)).toEqual(["b", "c"]);
    const done = ritual(r, "a", "b", 100);
    expect(done.hp.a).toBe(1);
    expect(done.hp.b).toBeCloseTo(0.3 - RITUAL_COST);
    expect(done.vend?.weakened).toEqual(["a"]);
    const scraped = ritual(r, "a", "c", 100); // (10% left: 20% would kill it; it keeps 1 HP)
    expect(scraped.hp.c).toBeCloseTo(0.01);
    expect(vendMods(done, meta(), "a").dealt).toBeCloseTo(1 - RITUAL_WEAKER);
    expect(vendMods(done, meta(), "b")).toEqual({});
  });

  it("the potions: a full heal for the standing, Frenzy and Prejuice for the run (Prejuice for the foes too)", () => {
    const r = { ...aRun(), hp: { a: 0, b: 0.3, c: 1 } };
    expect(drinkVend(r, "heal").hp).toEqual({ a: 0, b: 1, c: 1 });
    const frenzied = drinkVend(r, "frenzy");
    expect(vendMods(frenzied, meta(), "b")).toEqual({ dealt: 1 + FRENZY, taken: 1 + FRENZY });
    expect(vendMods(frenzied, meta(), undefined)).toEqual({}); // (the foes don't frenzy)
    const juiced = drinkVend(r, "prejuice");
    expect(vendMods(juiced, meta(), "b")).toEqual({ raceEffect: VEND_RACE });
    expect(vendMods(juiced, meta(), undefined)).toEqual({ raceEffect: VEND_RACE });
    // Both at once stack as they say.
    const both = drinkVend(ritual(frenzied, "a", "c", 100), "prejuice");
    expect(vendMods(both, meta(), "a").dealt).toBeCloseTo((1 - RITUAL_WEAKER) * (1 + FRENZY));
  });

  it("Reverse Predijuice flips the race chart: effective ×½, resisted ×2 (the user, 2026-12-12; it doubled it before)", () => {
    // (Whichever way round beast and humanoid go: one of the pair is strong, the other resisted.)
    const pair = [raceVs("toxic", "humanoid"), raceVs("humanoid", "toxic")].sort();
    const juiced = [raceVs("toxic", "humanoid", VEND_RACE), raceVs("humanoid", "toxic", VEND_RACE)].sort();
    expect(pair).toEqual([0.5, 2]);
    expect(juiced).toEqual([0.5, 2]); // (each one the other way round: the strong one now ×½)
    expect(raceVs("toxic", "humanoid", VEND_RACE)).toBe(1 / raceVs("toxic", "humanoid"));
  });

  it("Fighter.dealt and .taken multiply a hit's damage", () => {
    const fighter = buildFighter(CREATURE_BY_ID.void_serpent, { melee: 30, ranged: 30 }, {});
    const f = (extra: Partial<Fighter> = {}): Fighter => ({ ...fighter, ...extra });
    const skill = MOVE_BY_NAME.Slash;
    const base = calcDamage(skill, f(), f(), false, 0.25, 1).damage;
    expect(base).toBeGreaterThan(5);
    // (Within a point and a half: the base is rounded already.)
    expect(Math.abs(calcDamage(skill, f({ dealt: 1.3 }), f(), false, 0.25, 1).damage - base * 1.3)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(calcDamage(skill, f(), f({ taken: 1.3 }), false, 0.25, 1).damage - base * 1.3)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(calcDamage(skill, f({ dealt: 0.8 }), f(), false, 0.25, 1).damage - base * 0.8)).toBeLessThanOrEqual(1.5);
  });

  it("the trinkets: in the bag they work, at the run's end they go, and only the nugget sells", () => {
    const m = withTrinket("horseshoe");
    expect(trinketsIn(m)).toEqual(["horseshoe"]);
    expect(hasTrinket(m, "horseshoe")).toBe(true);
    expect(sackGold(m, 100)).toBe(Math.round(100 * HORSESHOE_GOLD));
    expect(sackGold(meta(), 100)).toBe(100);
    expect(torchDim(withTrinket("sunglasses"))).toBe(SUNGLASSES_REACH);
    expect(torchDim(m)).toBe(1);
    expect(vendMods(aRun(), withTrinket("glasses"), "a")).toEqual({ preciseMult: GLASSES_PRECISE });
    // Gone at the end of the run; what else is in the bag stays.
    const mixed: DungeonMeta = { ...m, bag: ["potion", ...m.bag, "gear:g1"] };
    expect(dropTrinkets(mixed).bag).toEqual(["potion", "gear:g1"]);
    expect(dropTrinkets(mixed).loot).toEqual({});
    const ended = endRun({ meta: mixed, run: { ...aRun(), status: "retreated" } });
    expect(ended.meta.bag).toEqual(["potion", "gear:g1"]);
    // A merchant: the nugget for its price, nothing for the rest; the rock can't even be put down.
    const nugget = trinketDrop("nugget"), rock = trinketDrop("rock");
    expect(merchantOffer(`loot:${nugget.id}`, nugget, () => 0)).toBe(NUGGET_PRICE);
    expect(merchantOffer(`loot:${rock.id}`, rock, () => 0)).toBe(0);
    expect(canLeave("rock")).toBe(false);
    expect(canLeave("nugget")).toBe(true);
    expect(canLeave(undefined)).toBe(true);
  });

  it("the Party Hats: a level-up gives the others a share of their next level, and a celebration can set off another", () => {
    const progress = { a: { level: 5, xp: xpToNext(5) - 10 }, b: { level: 5, xp: xpToNext(5) - 1 }, c: { level: 5, xp: 0 } };
    // Nobody up: no celebration, the gains as they were.
    expect(partyHats(progress, { a: 5, b: 0, c: 5 })).toEqual({ gains: { a: 5, b: 0, c: 5 }, celebrations: 0 });
    // a goes up: b and c celebrate; b was 1 XP short, so it goes up too: a and c celebrate again (round two), and that's all.
    const out = partyHats(progress, { a: 20, c: 5 });
    expect(out.celebrations).toBe(2);
    const share = Math.round(HATS_SHARE * xpToNext(5)), shareUp = Math.round(HATS_SHARE * xpToNext(6));
    expect(out.gains.b).toBe(share);                 // round one only (it went up in round two)
    expect(out.gains.c).toBe(5 + share + share);     // both rounds, still level 5
    expect(out.gains.a).toBe(20 + shareUp);          // round two, at level 6 by then
  });

  it("the Golden Nugget: rooms to the nearest shut golden chest, and what it says", () => {
    const map = { start: "s", boss: "z", nodes: {
      s: { id: "s", x: 0, y: 0, kind: "entrance" as const, links: ["a"] }, a: { id: "a", x: 0, y: 1, kind: "easy" as const, links: ["s", "b", "c"] },
      b: { id: "b", x: 1, y: 2, kind: "chest" as const, links: ["a"] }, c: { id: "c", x: -1, y: 2, kind: "chest" as const, links: ["a", "z"] }, z: { id: "z", x: 0, y: 3, kind: "boss" as const, links: ["c"] },
    } };
    const rooms: Record<string, Room> = { a: { kind: "easy", done: false }, b: { kind: "chest", golden: true, done: false }, c: { kind: "chest", golden: true, opened: true, done: true }, z: { kind: "boss", done: false } };
    const room = (id: string) => rooms[id];
    expect(nuggetDistance(map, "s", room)).toBe(2);
    expect(nuggetDistance(map, "a", room)).toBe(1);
    expect(nuggetDistance(map, "b", room)).toBe(0);
    expect(nuggetDistance(map, "z", room)).toBe(3); // (c's is open: on to b)
    rooms.b = { ...rooms.b, opened: true };
    expect(nuggetDistance(map, "s", room)).toBeNull();
    expect(nuggetLine(1, 2)).toMatch(/Hotter/);
    expect(nuggetLine(3, 2)).toMatch(/Colder/);
    expect(nuggetLine(2, 2)).toMatch(/No warmer/);
    expect(nuggetLine(0, 1)).toMatch(/in this room/);
    expect(nuggetLine(null, 1)).toMatch(/cold and still/);
    expect(nuggetLine(2, undefined)).toMatch(/warm/);
  });
});
