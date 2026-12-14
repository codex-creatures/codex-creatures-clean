// The big ⛺ rooms pay more the deeper they are (the user, 2026-12-14): lib/dungeon/run.ts ENCAMP_BY_DUNGEON.
import { describe, expect, it } from "vitest";
import { ENCAMP_BY_DUNGEON, ENCAMP_CAGE_CHANCE, encampCageRarity, type DungeonId } from "../lib/dungeon/run";
import { RARITIES } from "../lib/items/gear";

const share = (d: DungeonId, n = 4000) => {
  const c: Record<string, number> = {};
  for (let i = 0; i < n; i++) { const r = encampCageRarity(d); c[r] = (c[r] ?? 0) + 1 / n; }
  return c;
};
describe("an encampment's cages", () => {
  it("a cage holds something half the time, and never a Common", () => {
    expect(ENCAMP_CAGE_CHANCE).toBe(0.5);
    for (const d of [1, 2, 4, 3] as DungeonId[]) expect(share(d, 2000).common ?? 0).toBe(0);
    for (const d of [4, 3] as DungeonId[]) expect(share(d, 2000).uncommon ?? 0).toBe(0);
  });
  it("the Cyclops's top out at Rare; from the Hydra down, at Epic (never Legendary)", () => {
    for (const d of [1, 2, 4, 3] as DungeonId[]) {
      const cap = RARITIES.indexOf(ENCAMP_BY_DUNGEON[d].cap);
      for (const r of Object.keys(share(d, 2000))) expect(RARITIES.indexOf(r as never)).toBeLessThanOrEqual(cap);
    }
    expect(ENCAMP_BY_DUNGEON[1].cap).toBe("rare");
    for (const d of [2, 4, 3] as DungeonId[]) expect(ENCAMP_BY_DUNGEON[d].cap).toBe("epic");
  });
  it("Rares and Epics get commoner, and the gold and cages grow, the deeper you go", () => {
    const order: DungeonId[] = [1, 2, 4, 3];
    const good = order.map((d) => { const s = share(d); return (s.rare ?? 0) + 2 * (s.epic ?? 0); });
    for (let i = 1; i < good.length; i++) expect(good[i]).toBeGreaterThan(good[i - 1]);
    for (let i = 1; i < order.length; i++) {
      const [a, b] = [ENCAMP_BY_DUNGEON[order[i - 1]], ENCAMP_BY_DUNGEON[order[i]]];
      expect(b.gold[0]).toBeGreaterThan(a.gold[0]);
      expect(b.cages[1]).toBeGreaterThanOrEqual(a.cages[1]);
    }
  });
});
