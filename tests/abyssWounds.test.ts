import { describe, it, expect } from "vitest";
import { endRun, startRun, drinkInPool, freeHealing, POTIONS, WOUNDS_HOME, type DungeonMeta, type DungeonRun } from "../lib/dungeon/run";

// The Abyss's wounds come home (the user, 2026-12-09; decision 15's plan): its team comes home hurt, to heal in the pool,
// where a potion from the bag can be given; every other dungeon still brings its creatures home at full health.
const meta = (over: Partial<DungeonMeta> = {}): DungeonMeta => ({ runs: 9, clears: 3, injuries: {}, bag: [], ...over });
const ended = (dungeon: 1 | 2 | 3 | 4, hp: Record<string, number>, m = meta()) => {
  const run: DungeonRun = { ...startRun(["a", "b", "c"], ["a", "b", "c"], {}, 1, Math.random, dungeon), hp, status: "retreated" };
  return endRun({ meta: m, run }).meta;
};

describe("wounds that come home from the Abyss", () => {
  it("the Abyss's team comes home hurt; every other dungeon's at full health", () => {
    expect(WOUNDS_HOME).toEqual([3]);
    expect(ended(3, { a: 0.4, b: 1, c: 0 }).injuries).toEqual({ a: 0.4, c: 0 });
    for (const d of [1, 2, 4] as const) expect(ended(d, { a: 0.4, b: 1, c: 0 }).injuries).toEqual({});
    expect(freeHealing(meta(), 3)).toBe(false);
    expect(freeHealing(meta(), 4)).toBe(true);
    expect(freeHealing(meta({ clears: 0 }), 3)).toBe(true); // (before the first clear, Klutz patches everyone up, as ever)
  });

  it("another dungeon's run heals the ones that went; those left at home keep their Abyss wounds", () => {
    const hurt = meta({ injuries: { a: 0.3, z: 0.5 } });
    expect(ended(1, { a: 0.2, b: 1, c: 1 }, hurt).injuries).toEqual({ z: 0.5 });
  });

  it("a potion given in the pool heals by its HP as a share of max HP, and is used up; mended to full, it leaves the pool", () => {
    const m = meta({ injuries: { a: 0.2 }, bag: ["lesser", "potion", "lesser"] });
    const once = drinkInPool(m, "a", "lesser", 150);
    expect(once.injuries.a).toBeCloseTo(0.2 + POTIONS.lesser.heal / 150);
    expect(once.bag).toEqual(["potion", "lesser"]);
    const full = drinkInPool(once, "a", "potion", 150); // (0.53 + 100/150: past full)
    expect(full.injuries.a).toBeUndefined();
    expect(full.bag).toEqual(["lesser"]);
    // Nothing for one that isn't hurt, or a potion the bag hasn't got.
    expect(drinkInPool(m, "b", "lesser", 200)).toBe(m);
    expect(drinkInPool(meta({ injuries: { a: 0.2 } }), "a", "lesser", 200).injuries.a).toBe(0.2);
  });
});
