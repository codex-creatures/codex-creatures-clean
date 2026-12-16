// The codex level lock (lib/creatures/codexLevel.ts), the Greater XP Scroll, and Smite's finisher (the user, 2026-12-16).
import { describe, it, expect } from "vitest";
import { codexLevelOf, codexTooLow, CODEX_LEVEL } from "@/lib/creatures/codexLevel";
import { codexRarityOf, scrollDrop } from "@/lib/drops";
import { MOVE_BY_NAME } from "@/lib/creatures/creatureData";
import { scrollXp, SCROLL_XP, GREATER_SCROLL_XP, SCROLLS } from "@/lib/creatures/levels";
import { rollWares, cornerCrateFind, MERCHANT_SLOTS } from "@/lib/dungeon/run";
import { dice } from "@/lib/sim/teamSim";
import { rewardText } from "@/lib/campaign";

describe("codex level lock", () => {
  it("opens Rare codexes at Lv 10, Epic at 20, Legendary at 30, the rest at any level", () => {
    expect(CODEX_LEVEL).toEqual({ common: 1, uncommon: 1, rare: 10, epic: 20, legendary: 30 });
    expect(codexRarityOf("Smite")).toBe("epic");
    expect(codexLevelOf("Smite")).toBe(20);
    expect(codexTooLow(19, "Smite")).toBe(true);
    expect(codexTooLow(20, "Smite")).toBe(false);
    expect(codexTooLow(1, "Reckless Swing")).toBe(false); // an Uncommon codex: any level
    expect(codexTooLow(9, "Sun Blaze")).toBe(true); // Rare: Lv 10
  });
});

describe("XP scrolls", () => {
  it("comes in three kinds: Tattered (Uncommon, 150), Experience (Rare, 400), Greater (Epic, 1,000)", () => {
    expect(SCROLLS.tattered).toMatchObject({ name: "Tattered XP Scroll", xp: 150, rarity: "uncommon" });
    expect(SCROLLS.xp).toMatchObject({ name: "Experience Scroll", xp: 400, rarity: "rare" });
    expect(SCROLLS.greater).toMatchObject({ name: "Greater XP Scroll", xp: 1000, rarity: "epic" });
    const g = scrollDrop("", "greater") as { scroll?: string; rarity?: string; name?: string };
    expect(g).toMatchObject({ scroll: "greater", rarity: "epic", name: "Greater XP Scroll" });
    expect(scrollXp(g)).toBe(GREATER_SCROLL_XP);
    expect(scrollXp(scrollDrop() as { scroll?: string })).toBe(SCROLL_XP);
    expect(scrollXp({})).toBe(SCROLL_XP); // an old scroll with no kind: the 400 XP one
    expect(rewardText({ scrolls: 3, greaterScrolls: 1 })).toBe("3 Experience Scrolls and a Greater XP Scroll");
    expect(rewardText({ scrolls: 0, greaterScrolls: 2 })).toBe("2 Greater XP Scrolls");
    expect(rewardText({ scrolls: 0, greaterScrolls: 1 })).toBe("A Greater XP Scroll");
  });
  it("are all on a merchant's cart sometimes, with a third row, a codex and a second lot of materials", () => {
    let kinds = new Set<string>(), codex = 0, twice = 0, most = 0;
    for (let i = 0; i < 400; i++) {
      const w = rollWares(dice(i), false, dice(i + 9999));
      most = Math.max(most, w.length);
      for (const x of w) if ("scroll" in x) kinds.add(String(x.scroll));
      if (w.some((x) => "codex" in x)) codex++;
      if (w.some((x) => x.key.endsWith("_2"))) twice++;
    }
    expect([...kinds].sort()).toEqual(["greater", "tattered", "xp"]);
    expect(MERCHANT_SLOTS).toBe(15);
    expect(most).toBeGreaterThan(10);
    expect(codex).toBeGreaterThan(60);
    expect(twice).toBeGreaterThan(40);
  });
  it("drop from a corner crate sometimes (a Tattered one)", () => {
    let found = 0;
    for (let i = 0; i < 2000; i++) for (const s of cornerCrateFind(dice(i))) if ("gear" in s && (s.gear as { scroll?: string }).scroll === "tattered") found++;
    expect(found).toBeGreaterThan(20);
  });
});

describe("Smite", () => {
  it("hits for less, and twice as hard below 30% HP", () => {
    const s = MOVE_BY_NAME.Smite;
    expect(s.damage).toBe(55);
    expect(s.effect).toEqual({ kind: "execute", below: 0.3, bonus: 1 });
  });
});
