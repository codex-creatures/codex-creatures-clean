// The codex level lock (lib/creatures/codexLevel.ts), the Greater XP Scroll, and Smite's finisher (the user, 2026-12-16).
import { describe, it, expect } from "vitest";
import { codexLevelOf, codexTooLow, CODEX_LEVEL } from "@/lib/creatures/codexLevel";
import { codexRarityOf, scrollDrop } from "@/lib/drops";
import { MOVE_BY_NAME } from "@/lib/creatures/creatureData";
import { scrollXp, SCROLL_XP, GREATER_SCROLL_XP } from "@/lib/creatures/levels";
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

describe("Greater XP Scroll", () => {
  it("is an Epic scroll worth more than a Tattered one", () => {
    const g = scrollDrop("", "greater") as { scroll?: string; rarity?: string; name?: string };
    expect(g).toMatchObject({ scroll: "greater", rarity: "epic", name: "Greater XP Scroll" });
    expect(scrollXp(g)).toBe(GREATER_SCROLL_XP);
    expect(scrollXp(scrollDrop() as { scroll?: string })).toBe(SCROLL_XP);
    expect(GREATER_SCROLL_XP).toBeGreaterThan(SCROLL_XP);
    expect(rewardText({ greaterScrolls: 2 })).toBe("2 Greater XP Scrolls");
  });
});

describe("Smite", () => {
  it("hits for less, and twice as hard below 30% HP", () => {
    const s = MOVE_BY_NAME.Smite;
    expect(s.damage).toBe(55);
    expect(s.effect).toEqual({ kind: "execute", below: 0.3, bonus: 1 });
  });
});
