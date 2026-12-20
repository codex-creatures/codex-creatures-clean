// @vitest-environment happy-dom
// A creature card from before the even birth roll (2026-12-21) is re-rolled with it, once, on load (the user: "no one tracks
// them"), and so is a creature born with the uneven roll of 2026-12-18; older creatures keep their rolls (hooks/useGameState.ts
// loadSave, CARD_ROLL_V, ROLL_V2_FROM).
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
const creature = { ...makeCreatureDrop(t, "creature", "2"), id: "creature-1", proficiency: oldRoll, rollV: undefined, createdAt: "2026-12-01T10:00:00Z" };
// One born with the uneven roll: +5 with nothing taken away.
const uneven = { ...t.proficiency, atk: t.proficiency.atk + 5 };
const recent = { ...makeCreatureDrop(t, "creature", "5"), id: "creature-2", proficiency: uneven, rollV: undefined, createdAt: "2026-12-19T10:00:00Z" };
const raw = () => JSON.parse(JSON.stringify({ inventory: [card, creature, recent] }));
const sum = (p: object) => Object.values(p).reduce((a: number, b) => a + (b as number), 0);

describe("old cards' birth rolls", () => {
  it("are re-rolled once, the same on every device; older creatures keep theirs; new cards and creatures are marked", () => {
    const a = loadSave(raw())!, b = loadSave(raw())!;
    const find = (s: typeof a, id: string) => s.inventory.find((d) => d.id === id) as CreatureOrItemDrop;
    const ca = find(a, "card-1"), cb = find(b, "card-1");
    expect(ca.rollV).toBe(CARD_ROLL_V);
    expect(ca.proficiency).toEqual(cb.proficiency); // (seeded on the card)
    for (const k of Object.keys(t.proficiency) as (keyof typeof oldRoll)[]) expect(Math.abs(ca.proficiency![k] - t.proficiency[k])).toBeLessThanOrEqual(ROLL_CAP);
    // Loaded again, it stays as it is.
    const again = find(loadSave(JSON.parse(JSON.stringify(a)))!, "card-1");
    expect(again.proficiency).toEqual(ca.proficiency);
    expect(sum(ca.proficiency!)).toBe(sum(t.proficiency));
    expect(find(a, "creature-1").proficiency).toEqual(oldRoll);
    expect(find(a, "creature-1").rollV).toBeUndefined();
    // A creature born with the uneven roll is re-rolled evenly, the same on every device.
    const ra = find(a, "creature-2");
    expect(ra.rollV).toBe(CARD_ROLL_V);
    expect(sum(ra.proficiency!)).toBe(sum(t.proficiency));
    expect(ra.proficiency).toEqual(find(b, "creature-2").proficiency);
    expect(makeCreatureDrop(t, "card", "3").rollV).toBe(CARD_ROLL_V);
    expect(makeCreatureDrop(t, "creature", "4").rollV).toBe(CARD_ROLL_V);
  });
});
