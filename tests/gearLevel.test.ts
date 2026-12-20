// Gear waits for a creature's level (lib/items/gearLevel.ts; the user, 2026-12-20), as codexes do.
import { describe, it, expect } from "vitest";
import { GEAR_LEVEL, gearLevelOf, gearTooLow } from "@/lib/items/gearLevel";
import { CODEX_LEVEL } from "@/lib/creatures/codexLevel";
import { newSim, simScan, goHome } from "@/lib/pvp/rivalSim";
import { isItemDrop, type CreatureOrItemDrop } from "@/lib/types";

describe("the gear level lock", () => {
  it("is 10 / 20 / 30 for Rare / Epic / Legendary, Common and Uncommon at any level, as codexes", () => {
    expect(GEAR_LEVEL).toEqual({ common: 1, uncommon: 1, rare: 10, epic: 20, legendary: 30 });
    expect(GEAR_LEVEL).toEqual(CODEX_LEVEL);
    expect(gearLevelOf({ rarity: "epic" })).toBe(20);
    expect(gearTooLow(29, { rarity: "legendary" })).toBe(true);
    expect(gearTooLow(30, { rarity: "legendary" })).toBe(false);
    expect(gearTooLow(undefined, { rarity: "uncommon" })).toBe(false);
    expect(gearTooLow(undefined, { rarity: "rare" })).toBe(true);
  });
  it("a simulated player only puts on what its creatures are old enough for", () => {
    const real = Math.random, s = newSim(21, "Lock");
    Math.random = s.rng;
    try {
      for (let i = 0; i < 40; i++) simScan(s);
      goHome(s);
    } finally { Math.random = real; }
    const byId = new Map(s.inventory.map((d) => [d.id, d as CreatureOrItemDrop]));
    const bad: string[] = [];
    for (const [cid, l] of Object.entries(s.equipment)) {
      const level = cid === "klutz-companion" ? s.klutz.level : byId.get(cid)?.level;
      for (const id of [l.weaponId, l.helmetId, l.chestId, l.legsId]) { const g = id ? byId.get(id) : undefined; if (g && isItemDrop(g) && gearTooLow(level, g)) bad.push(`${cid} wears ${g.rarity} at Lv ${level}`); }
    }
    expect(bad).toEqual([]);
    // (And it found something it has to wait for, so the rule was tested.)
    expect(s.inventory.some((d) => isItemDrop(d) && gearLevelOf(d as CreatureOrItemDrop) > 1)).toBe(true);
  }, 60_000);
});
