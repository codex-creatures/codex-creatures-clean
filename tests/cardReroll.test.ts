// @vitest-environment happy-dom
// A creature card from before the 2026-12-18 birth roll is re-rolled with it, once, on load (the user: "no one tracks them");
// creatures keep their rolls (hooks/useGameState.ts loadSave, CARD_ROLL_V).
import { describe, it, expect } from "vitest";
import { loadSave } from "@/hooks/useGameState";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { CARD_ROLL_V, makeCreatureDrop } from "@/lib/creatures/summon";
import { ROLL_CAP } from "@/lib/creatures/creatureRoll";
import type { CreatureOrItemDrop } from "@/lib/types";

const t = CREATURE_BY_ID.dire_wolf;
// An old card and an old creature: zero-sum rolls, no rollV.
const oldRoll = { ...t.proficiency, atk: t.proficiency.atk + 2, agil: t.proficiency.agil - 2 };
const card = { ...makeCreatureDrop(t, "card", "1"), id: "card-1", proficiency: oldRoll, rollV: undefined };
const creature = { ...makeCreatureDrop(t, "creature", "2"), id: "creature-1", proficiency: oldRoll };
const raw = () => JSON.parse(JSON.stringify({ inventory: [card, creature] }));

describe("old cards' birth rolls", () => {
  it("are re-rolled once, the same on every device; creatures keep theirs; new cards are marked", () => {
    const a = loadSave(raw())!, b = loadSave(raw())!;
    const find = (s: typeof a, id: string) => s.inventory.find((d) => d.id === id) as CreatureOrItemDrop;
    const ca = find(a, "card-1"), cb = find(b, "card-1");
    expect(ca.rollV).toBe(CARD_ROLL_V);
    expect(ca.proficiency).toEqual(cb.proficiency); // (seeded on the card)
    for (const k of Object.keys(t.proficiency) as (keyof typeof oldRoll)[]) expect(Math.abs(ca.proficiency![k] - t.proficiency[k])).toBeLessThanOrEqual(ROLL_CAP);
    // Loaded again, it stays as it is.
    const again = find(loadSave(JSON.parse(JSON.stringify(a)))!, "card-1");
    expect(again.proficiency).toEqual(ca.proficiency);
    expect(find(a, "creature-1").proficiency).toEqual(oldRoll);
    expect(makeCreatureDrop(t, "card", "3").rollV).toBe(CARD_ROLL_V);
    expect(makeCreatureDrop(t, "creature", "4").rollV).toBeUndefined();
  });
});
