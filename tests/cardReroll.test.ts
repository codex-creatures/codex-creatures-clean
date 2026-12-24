// @vitest-environment happy-dom
// A creature card from before the even birth roll (2026-12-21) is re-rolled with it, once, on load (the user: "no one tracks
// them"), and so is a creature born with the uneven roll of 2026-12-18; older creatures get an even roll in their old one's image (hooks/useGameState.ts
// loadSave, CARD_ROLL_V, ROLL_V2_FROM).
import { describe, it, expect } from "vitest";
import { loadSave } from "@/hooks/useGameState";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { CARD_ROLL_V, makeCreatureDrop } from "@/lib/creatures/summon";
import { ROLL_CAP, evenRollLike, isEvenRoll, rollProficiency, rollProficiencyOld } from "@/lib/creatures/creatureRoll";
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
  it("are re-rolled once, the same on every device; older creatures are moved onto it; new cards and creatures are marked", () => {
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
    // The old creature (+2 Melee, -2 Agility) gets an even roll that only raises Melee and only lowers Agility, once.
    const oa = find(a, "creature-1");
    expect(oa.rollV).toBe(CARD_ROLL_V);
    expect(isEvenRoll(t.proficiency, oa.proficiency!)).toBe(true);
    expect(oa.proficiency!.atk).toBeGreaterThan(t.proficiency.atk);
    expect(oa.proficiency!.agil - t.proficiency.agil).toBe(t.proficiency.atk - oa.proficiency!.atk);
    expect(oa.proficiency).toEqual(find(b, "creature-1").proficiency);
    expect(find(loadSave(JSON.parse(JSON.stringify(a)))!, "creature-1").proficiency).toEqual(oa.proficiency);
    // A creature born with the uneven roll is re-rolled evenly, the same on every device.
    const ra = find(a, "creature-2");
    expect(ra.rollV).toBe(CARD_ROLL_V);
    expect(sum(ra.proficiency!)).toBe(sum(t.proficiency));
    expect(ra.proficiency).toEqual(find(b, "creature-2").proficiency);
    expect(makeCreatureDrop(t, "card", "3").rollV).toBe(CARD_ROLL_V);
    expect(makeCreatureDrop(t, "creature", "4").rollV).toBe(CARD_ROLL_V);
  });
});

// Klutz brought foes home with their old roll, marked as the even one (till 2026-12-24): on load such a creature is re-rolled.
describe("Klutz's old-roll catches", () => {
  it("are re-rolled once if the even roll couldn't have made them; even ones, scanned ones and older ones are kept", () => {
    const old = { ...t.proficiency, atk: t.proficiency.atk + 2, rdef: t.proficiency.rdef - 1, agil: t.proficiency.agil - 1 };
    const even = { ...t.proficiency, atk: t.proficiency.atk + 5, rdef: t.proficiency.rdef - 5 };
    const caught = { ...makeCreatureDrop(t, "creature", ""), id: "klutz-1", proficiency: old, createdAt: "2026-12-23T10:00:00Z" };
    const fine = { ...makeCreatureDrop(t, "creature", ""), id: "klutz-2", proficiency: even, createdAt: "2026-12-23T10:00:00Z" };
    const scanned = { ...makeCreatureDrop(t, "creature", "9"), id: "scan-1", proficiency: old, createdAt: "2026-12-23T10:00:00Z" };
    const before = { ...makeCreatureDrop(t, "creature", ""), id: "klutz-0", proficiency: old, createdAt: "2026-12-10T10:00:00Z" };
    const save = () => JSON.parse(JSON.stringify({ inventory: [caught, fine, scanned, before] }));
    const a = loadSave(save())!, b = loadSave(save())!;
    const find = (s: typeof a, id: string) => s.inventory.find((d) => d.id === id) as CreatureOrItemDrop;
    const p = find(a, "klutz-1").proficiency!;
    expect(isEvenRoll(t.proficiency, p)).toBe(true);
    expect(p).toEqual(find(b, "klutz-1").proficiency); // (the same on every device)
    expect(find(loadSave(JSON.parse(JSON.stringify(a)))!, "klutz-1").proficiency).toEqual(p); // (once)
    expect(find(a, "klutz-2").proficiency).toEqual(even);
    expect(find(a, "scan-1").proficiency).toEqual(old);
    expect(find(a, "klutz-0").proficiency).toEqual(old);
  });

  it("isEvenRoll knows the even roll's results from the old roll's", () => {
    let fails = 0;
    for (let i = 0; i < 300; i++) if (!isEvenRoll(t.proficiency, rollProficiency(t.proficiency))) fails++;
    expect(fails).toBe(0);
    // (+1 and -1 alone could be three even rolls, +3 +3 -5: four stats a point out couldn't.)
    expect(isEvenRoll(t.proficiency, { ...t.proficiency, atk: t.proficiency.atk + 1, rdef: t.proficiency.rdef + 1, agil: t.proficiency.agil - 1, mag: t.proficiency.mag - 1 })).toBe(false);
  });
});

// Option B (the user, 2026-12-25): an old roll's even image keeps which stats went up and which down, at the even roll's size.
describe("evenRollLike", () => {
  it("is an even roll raising only what the old roll raised and lowering only what it lowered", () => {
    const keys = Object.keys(t.proficiency) as (keyof typeof t.proficiency)[];
    let bad = 0, moved = 0;
    for (let i = 0; i < 300; i++) {
      const old = rollProficiencyOld(t.proficiency), p = evenRollLike(t.proficiency, old);
      if (keys.every((k) => old[k] === t.proficiency[k])) continue; // (one that moved nothing gets a plain even roll)
      if (!isEvenRoll(t.proficiency, p)) bad++;
      for (const k of keys) {
        const was = (old[k] ?? 0) - (t.proficiency[k] ?? 0), now = (p[k] ?? 0) - (t.proficiency[k] ?? 0);
        if ((now > 0 && was <= 0) || (now < 0 && was >= 0)) bad++;
        moved += Math.abs(now);
      }
    }
    expect(bad).toBe(0);
    expect(moved / 300).toBeGreaterThan(8); // (the even roll's size, not the old one's ~5)
  });
});
