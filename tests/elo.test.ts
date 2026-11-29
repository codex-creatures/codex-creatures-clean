// tests/elo.test.ts: the ranked ladder's rating (lib/pvp/elo.ts).
import { describe, expect, it } from "vitest";
import { DAILY_GAMES, ELO_K, ELO_START, MATCH_SPREAD, RANKS, inRange, matchWeight, rankOf, dailyPairs, dayKey, eloUpdate, expectedScore, pickRival, ratingChange } from "../lib/pvp/elo";
import { pickSidePair } from "../lib/pvp/sideMatch";
import { RANKED_FORMATS } from "../lib/pvp/ranked";

describe("Elo", () => {
  it("equals are even, and the better side is favoured", () => {
    expect(expectedScore(1000, 1000)).toBe(0.5);
    expect(expectedScore(1200, 1000)).toBeCloseTo(0.76, 2);
    expect(expectedScore(1000, 1200) + expectedScore(1200, 1000)).toBeCloseTo(1);
  });

  it("a win over an equal is worth half of K, and what one gains the other loses", () => {
    const r = eloUpdate(ELO_START, ELO_START, "win");
    expect(r).toEqual({ a: ELO_START + ELO_K / 2, b: ELO_START - ELO_K / 2 });
    const d = eloUpdate(ELO_START, ELO_START, "draw");
    expect(d).toEqual({ a: ELO_START, b: ELO_START });
    for (const [a, b] of [[900, 1300], [1300, 900], [1000, 1010]]) {
      for (const res of ["win", "loss", "draw"] as const) {
        const u = eloUpdate(a, b, res);
        expect(u.a - a + (u.b - b)).toBe(0);
      }
    }
  });

  it("an upset pays more than an expected win", () => {
    expect(ratingChange(900, 1300, "win")).toBeGreaterThan(ratingChange(1300, 900, "win"));
    expect(ratingChange(1300, 900, "loss")).toBeLessThan(ratingChange(900, 1300, "loss"));
    expect(ratingChange(1000, 1000, "loss")).toBe(-ELO_K / 2);
  });
});

describe("matchmaking", () => {
  const rivals = [900, 950, 1000, 1050, 1100, 1300, 1500].map((rating, i) => ({ id: `r${i}`, rating }));

  it("draws near your rating, nearer likelier, but not only the nearest", () => {
    const seen = new Map<string, number>();
    for (let i = 0; i < 2000; i++) { const id = pickRival(rivals, 1000, undefined, Math.random)!.id; seen.set(id, (seen.get(id) ?? 0) + 1); }
    expect(seen.get("r2")!).toBeGreaterThan(seen.get("r4")!); // 1000 itself over 1100
    expect(seen.get("r4")!).toBeGreaterThan(0);               // a Gold one for a Silver
    expect(seen.has("r5")).toBe(false);                        // 1300 is Platinum: two ranks up
    expect(matchWeight(0)).toBe(1);
    expect(matchWeight(MATCH_SPREAD)).toBe(0.5);
  });

  it("never the same rival twice running, when there's anyone else", () => {
    for (let i = 0; i < 100; i++) expect(pickRival(rivals, 1000, "r2")!.id).not.toBe("r2");
    expect(pickRival([rivals[0]], 1000, "r0")!.id).toBe("r0"); // (alone: it has to be them)
    expect(pickRival([], 1000)).toBeUndefined();
  });

  it("is deterministic given the dice", () => {
    expect(pickRival(rivals, 1000, undefined, () => 0)!.id).toBe(pickRival(rivals, 1000, undefined, () => 0)!.id);
  });
});

describe("the daily round", () => {
  const ids = ["blaze", "cinder", "dusk", "ember", "frost", "gale", "hollow"];

  it(`puts every rival in exactly ${DAILY_GAMES} battles against different rivals, and the same ones for the same day`, () => {
    const pairs = dailyPairs(ids, "2026-11-24");
    expect(pairs).toHaveLength((ids.length * DAILY_GAMES) / 2);
    const count: Record<string, number> = {};
    for (const [a, b] of pairs) { expect(a).not.toBe(b); count[a] = (count[a] ?? 0) + 1; count[b] = (count[b] ?? 0) + 1; }
    for (const id of ids) expect(count[id]).toBe(DAILY_GAMES);
    expect(new Set(pairs.map((p) => [...p].sort().join())).size).toBe(pairs.length);
    expect(dailyPairs(ids, "2026-11-24", 2)).toHaveLength(ids.length); // (two each: the ring alone)
    expect(dailyPairs([...ids].reverse(), "2026-11-24")).toEqual(pairs);
  });

  it("changes from day to day", () => {
    const days = ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"].map((d) => JSON.stringify(dailyPairs(ids, d)));
    expect(new Set(days).size).toBeGreaterThan(1);
  });

  it("copes with one or two rivals", () => {
    expect(dailyPairs(["a"], "2026-11-24")).toEqual([]);
    expect(dailyPairs(["a", "b"], "2026-11-24")).toHaveLength(1);
  });

  it("keys the day in UTC", () => {
    expect(dayKey(new Date("2026-11-24T23:30:00Z"))).toBe("2026-11-24");
    expect(dayKey(new Date("2026-11-25T00:30:00Z"))).toBe("2026-11-25");
  });
});

describe("ranks", () => {
  it("run Bronze to Diamond by rating, everyone starting in Silver", () => {
    expect(RANKS.map((r) => r.name)).toEqual(["Bronze", "Silver", "Gold", "Platinum", "Diamond"]);
    expect(rankOf(ELO_START).name).toBe("Silver");
    expect(rankOf(899).name).toBe("Bronze");
    expect(rankOf(900).name).toBe("Silver");
    expect(rankOf(1100).name).toBe("Gold");
    expect(rankOf(1299).name).toBe("Gold");
    expect(rankOf(1300).name).toBe("Platinum");
    expect(rankOf(2400).name).toBe("Diamond");
    expect(rankOf(-50).name).toBe("Bronze");
  });
});

describe("matchmaking by rank", () => {
  const r = (id: string, rating: number) => ({ id, rating });
  const at = (x: number) => RANKS.indexOf(rankOf(x));
  it("reaches one rank either way, never two", () => {
    const pool = [r("bronze", 895), r("silver", 1000), r("gold", 1200), r("plat", 1350)];
    expect(inRange(pool, 1150).map((x) => x.id)).toEqual(["silver", "gold", "plat"]); // Gold: no Bronze
    expect(inRange(pool, 950).map((x) => x.id)).toEqual(["bronze", "silver", "gold"]); // Silver: either way
  });
  it("with nobody that near, the nearest rank that has someone (the higher on a tie)", () => {
    expect(inRange([r("a", 850), r("b", 1600)], 1400).map((x) => x.id)).toEqual(["b"]);
    expect(inRange([r("a", 850), r("b", 1600)], 1200).map((x) => x.id)).toEqual(["b"]);
    expect(inRange([r("a", 850), r("b", 1600)], 1000).map((x) => x.id)).toEqual(["a"]);
    expect(inRange([], 1000)).toEqual([]);
  });
  it("side matches keep their two within a rank of each other", () => {
    const ratings = { a: 850, b: 870, c: 1000, d: 1200, e: 1210 };
    for (let i = 0; i < 100; i++) {
      const p = pickSidePair(RANKED_FORMATS["3v3"], Object.keys(ratings), Math.random, ratings)!;
      expect(p.a).not.toBe(p.b);
      expect(Math.abs(at(ratings[p.a as keyof typeof ratings]) - at(ratings[p.b as keyof typeof ratings]))).toBeLessThanOrEqual(1);
    }
  });
});
