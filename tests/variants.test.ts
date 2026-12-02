import { describe, it, expect, vi, afterEach } from "vitest";
import { rollVariant, withVariant, summonedVariant, variantName, VARIANT_ODDS } from "../lib/creatures/variants";
import { scanDrop } from "../lib/scanning";
import { summonFromCards, makeCreatureDrop } from "../lib/creatures/summon";
import { CREATURE_BY_ID } from "../lib/creatures/creatureData";
import { goldDrop } from "../lib/drops";
import type { CreatureOrItemDrop } from "../lib/types";

afterEach(() => vi.restoreAllMocks());

const wolf = Object.values(CREATURE_BY_ID)[0];
const card = (variant?: CreatureOrItemDrop["variant"]): CreatureOrItemDrop => ({ ...makeCreatureDrop(wolf, "card", "123"), ...(variant ? { variant } : {}) });

describe("cursed and blessed creatures", () => {
  it("1 in 1,000 each", () => {
    expect(VARIANT_ODDS).toEqual({ cursed: 0.001, blessed: 0.001 });
    expect(rollVariant(() => 0)).toBe("cursed");
    expect(rollVariant(() => 0.0015)).toBe("blessed");
    expect(rollVariant(() => 0.002)).toBeUndefined();
    expect(rollVariant(() => 0.99)).toBeUndefined();
  });

  it("only creatures and cards get one", () => {
    expect(withVariant(card(), () => 0)).toMatchObject({ variant: "cursed" });
    expect(withVariant(makeCreatureDrop(wolf, "creature", ""), () => 0.0012)).toMatchObject({ variant: "blessed" });
    expect(withVariant(goldDrop(50), () => 0)).not.toHaveProperty("variant");
    expect(withVariant(card(), () => 0.5)).not.toHaveProperty("variant");
    expect(withVariant(null)).toBeNull();
  });

  it("a scanned creature can come cursed", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    expect(scanDrop({ outcome: "creature", rarity: wolf.rarity, creatureId: wolf.id }, "123")).toMatchObject({ creatureId: wolf.id, variant: "cursed" });
  });

  it("summoning keeps a card's look: the kept card's, else any of the three", () => {
    const [a, b, c] = [card(), card("blessed"), card()];
    expect(summonedVariant([a, b, c], a.id)).toBe("blessed");
    expect(summonedVariant([a, b, c], null)).toBe("blessed");
    expect(summonedVariant([a, card(), c], null)).toBeUndefined();
    expect(summonedVariant([card("cursed"), b, c], b.id)).toBe("blessed");
    expect(summonFromCards([a, b, c], a.id)).toMatchObject({ dropType: "creature", variant: "blessed", proficiency: a.proficiency });
    expect(summonFromCards([a, b, c], null).variant).toBe("blessed");
    expect(summonFromCards([a, card(), c], a.id)).not.toHaveProperty("variant");
  });

  it("names say so", () => {
    expect(variantName("Moss Wolf", "cursed")).toBe("Cursed Moss Wolf");
    expect(variantName("Moss Wolf")).toBe("Moss Wolf");
  });
});
