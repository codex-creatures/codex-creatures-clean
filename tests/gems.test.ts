// Enchantment gems (lib/items/gems.ts) and the better scans of 2026-12-23 (SCAN_RARITY, gems in gold's place).
import { describe, expect, it } from "vitest";
import { CHEST_ODDS, OLD_SCAN_ODDS, REGISTRY_RULES, SCAN_ODDS, SCAN_RARITY, rollBarcodeOutcome, rollFromRules } from "../lib/barcodeRegistry";
import { dropFromOutcome, weaponDrop, armorDrop } from "../lib/drops";
import { RARITY_WEIGHTS } from "../lib/items/budgets";
import { GEM_ESSENCE, GEM_TRADE, gemCount, gemKey, gemsFor, setGem, tradeGems } from "../lib/items/gems";
import { BUILD_MATERIAL_KEYS, isGem, MATERIALS } from "../lib/items/materials";
import { calibrationRoll } from "../lib/firstScans";
import type { CreatureOrItemDrop } from "../lib/types";
import { ITEM_KEYS } from "../lib/items/ceilings";
import { ARMOR_KEYS } from "../lib/items/armor";

const rare = () => weaponDrop(ITEM_KEYS[0], "rare") as CreatureOrItemDrop;

describe("scans", () => {
  it("give gems in gold's place, at the new rarities", () => {
    expect(SCAN_ODDS).not.toHaveProperty("gold");
    expect(SCAN_ODDS.gem).toBe(7);
    expect(Object.values(SCAN_ODDS).reduce((a, b) => a + b, 0)).toBe(100);
    expect(SCAN_RARITY).toEqual({ common: 22, uncommon: 27, rare: 30, epic: 16, legendary: 5 });
    expect(REGISTRY_RULES.rarity).toEqual(SCAN_RARITY);
  });

  it("a gem outcome (the server's shape: an item of category gem) opens as one gem", () => {
    const d = dropFromOutcome({ outcome: "item", itemCategory: "gem", rarity: "common" }, "123456");
    expect(d && d.dropType === "item" && d.material && isGem(d.material)).toBe(true);
    expect(d && d.dropType === "item" && d.qty).toBe(1);
  });

  it("chests, daily caches and calibration keep their old odds", () => {
    const n = 4000;
    let chestLegendary = 0, calibrationGems = 0, oldGems = 0;
    for (let i = 0; i < n; i++) {
      const c = rollBarcodeOutcome(CHEST_ODDS);
      if ("rarity" in c && c.rarity === "legendary" && c.outcome !== "item") chestLegendary++;
      const cr = calibrationRoll();
      if (cr.outcome === "item" && cr.itemCategory === "gem") calibrationGems++;
      const o = rollBarcodeOutcome(OLD_SCAN_ODDS);
      if (o.outcome === "item" && o.itemCategory === "gem") oldGems++;
    }
    // Chest creatures at RARITY_WEIGHTS' 1% legendary: of ~800 creatures, nowhere near SCAN_RARITY's 5%.
    expect(chestLegendary).toBeLessThan(30);
    expect(calibrationGems + oldGems).toBe(0);
    expect(RARITY_WEIGHTS.legendary).toBe(1);
  });

  it("scans roll legendary about 5% of the time", () => {
    let legendary = 0, ranked = 0;
    for (let i = 0; i < 20000; i++) {
      const o = rollFromRules(REGISTRY_RULES);
      if (o.outcome === "creature" || (o.outcome === "item" && (o.itemCategory === "weapon" || o.itemCategory === "armor"))) {
        ranked++;
        if (o.rarity === "legendary") legendary++;
      }
    }
    expect(legendary / ranked).toBeGreaterThan(0.04);
    expect(legendary / ranked).toBeLessThan(0.06);
  });
});

describe("Enchantment gems", () => {
  it("are materials, one for each enchantment, kept off the Den's top bar", () => {
    expect(MATERIALS[gemKey("vampiric")].name).toBe("Vampiric Gem");
    expect(BUILD_MATERIAL_KEYS.some(isGem)).toBe(false);
  });

  it("set into Rare+ gear of their own kind, for the gem and an Essence crystal", () => {
    const item = rare();
    const mats = { [gemKey("keen")]: 2, [gemKey("ironbound")]: 1, essence: 1 };
    expect(gemsFor(item, mats)).toEqual(["keen"]); // (an armour gem doesn't fit a weapon)
    const done = setGem(item, "keen", mats)!;
    expect(done.item.enchant).toBe("keen");
    expect(done.materials[gemKey("keen")]).toBe(1);
    expect(done.materials.essence).toBe(1 - GEM_ESSENCE);
    // Not without the crystal, not the armour gem, not the one it already has.
    expect(setGem(item, "keen", { [gemKey("keen")]: 1 })).toBeNull();
    expect(setGem(item, "ironbound", mats)).toBeNull();
    expect(gemsFor(done.item, done.materials)).toEqual([]);
  });

  it("replace an enchantment already there", () => {
    const item = { ...rare(), enchant: "bounty" as const };
    expect(setGem(item, "vampiric", { [gemKey("vampiric")]: 1, essence: 1 })!.item.enchant).toBe("vampiric");
  });

  it("don't fit Common or Uncommon gear", () => {
    const item = armorDrop(ARMOR_KEYS[0], "uncommon") as CreatureOrItemDrop;
    expect(gemsFor(item, { [gemKey("ironbound")]: 1, essence: 1 })).toEqual([]);
  });

  it(`trade ${GEM_TRADE} for an Essence crystal, from the biggest piles first`, () => {
    const mats = { [gemKey("keen")]: 3, [gemKey("fleet")]: 1, essence: 0 };
    const after = tradeGems(mats)!;
    expect(after.essence).toBe(1);
    expect(after[gemKey("fleet")]).toBe(1);
    expect(gemCount(after)).toBe(1);
    expect(tradeGems({ [gemKey("keen")]: 2 })).toBeNull();
  });
});
