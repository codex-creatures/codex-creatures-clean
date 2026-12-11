// tests/labPvpRules.test.ts: the PvP balance lab's two-style transform (app/lab/pvp/rules.ts) stays whole: no magic
// left anywhere under a two-style package, both styles' core moves on every creature, gear rolled under the swapped
// ceilings still spends its whole budget, and the game's own ceilings are put back after each roll.
import { describe, expect, it } from "vitest";
import { PCT_SHIFT_2026_11_25 } from "../lib/creatures/instance";
import { CREATURE_TEMPLATES } from "../lib/creatures/creatureData";
import { DRAFT } from "../app/lab/pvp/rules";
// The packages were drawn for the 35 species of 2026-11-25; the picks since aren't in them.
// (Not the Mythiclaw: the packages were drawn for the Dire Wolf, whose id and place it took on 2026-11-26.)
const DRAWN = CREATURE_TEMPLATES.filter((c) => DRAFT[c.id] && c.id !== "dire_wolf");
import { ITEM_CEILINGS, ITEM_KEYS } from "../lib/items/ceilings";
import { ARMOR_KEYS } from "../lib/items/armor";
import { RARITY_BUDGETS } from "../lib/items/budgets";
import { RULES, SHARP3, swingUnits, templateUnder, fighterUnder, rollWeaponUnder, rollPieceUnder, toBigMoves, type RulesKey } from "../app/lab/pvp/rules";

const TWO = (Object.keys(RULES) as RulesKey[]).filter((k) => RULES[k].two);

describe("the PvP lab's rules", () => {
  it("today's rules hand back the species untouched (bar the game's HP %, which the lab puts on itself)", () => {
    for (const c of CREATURE_TEMPLATES) expect(templateUnder(c.id, "today")).toEqual({ ...c, proficiency: { ...c.proficiency, hp: 0 } });
  });

  it("a two-style package leaves no magic and gives every creature both styles' core moves", () => {
    for (const rules of TWO) for (const c of DRAWN) {
      // (The packages were drawn on the %s before 2026-11-25's: the zeros filled, the Glob's goo.)
      const d = PCT_SHIFT_2026_11_25[c.id] ?? {};
      const t = templateUnder(c.id, rules), p = t.proficiency, q = Object.fromEntries(Object.entries(c.proficiency).map(([k, v]) => [k, v - (d[k as keyof typeof d] ?? 0)])) as typeof c.proficiency;
      expect(p.mag).toBe(0);
      expect(p.magdef).toBe(0);
      expect(p.atk + p.rng, `${c.id} attack total`).toBe(q.atk + q.rng + q.mag);
      expect(p.atk, `${c.id} melee`).toBeGreaterThan(0);
      expect(p.rng, `${c.id} ranged`).toBeGreaterThan(0);
      expect(p.mdef + p.rdef, `${c.id} defence total`).toBe(q.mdef + q.rdef + q.magdef);
      expect(t.skills.map((s) => s.name).sort()).toEqual(["Power Shot", "Quickshot", "Rush", "Shot", "Smash", "Strike"]);
      const f = fighterUnder(c.id, rules, 16, { melee: 40, ranged: 40 }, { mDef: 60, rDef: 60, hp: 30 }, undefined);
      expect(f.skills.every((s) => s.type !== "magic"), `${c.id} fights without magic`).toBe(true);
      expect(f.maxHp).toBeGreaterThan(0);
      expect(f.weapon.mag).toBe(0);
    }
  });

  it("a three-style package keeps every attack % and agility, takes its defences from the user's table, and leaves magic in", () => {
    for (const rules of ["M1", "T1", "T2", "T3"] as RulesKey[]) for (const c of DRAWN) {
      const t = templateUnder(c.id, rules), p = t.proficiency, q = c.proficiency;
      expect([p.atk, p.rng, p.mag, p.agil]).toEqual([q.atk, q.rng, q.mag, q.agil]);
      expect([p.mdef, p.rdef, p.magdef], `${c.id} defences`).toEqual(SHARP3[c.id]);
      expect(Math.min(p.mdef, p.rdef, p.magdef), `${c.id} has a weak side`).toBeLessThan(Math.max(p.mdef, p.rdef, p.magdef));
      expect(t.skills).toBe(c.skills);
      const f = fighterUnder(c.id, rules, 16, { melee: 40, magic: 40 }, { mDef: 60, rDef: 60, magDef: 60, hp: 30 }, undefined);
      expect(f.armor.mdef).toBe(60 * 3 * RULES[rules].W);
      expect(f.armor.magdef).toBe(60 * 3 * RULES[rules].W);
      // The refresh package: every move in swing units (a heavy is 15, a light 10).
      if (RULES[rules].multiply) for (const s of f.skills) expect(s.damage, `${c.id} ${s.name}`).toBe(swingUnits(c.skills.find((m) => m.name === s.name)!.damage));
    }
    expect(swingUnits(25)).toBe(15);
    expect(swingUnits(62.5)).toBe(38);
  });

  it("gear rolled under a two-style package spends its budget with no magic, and the game's ceilings are restored", () => {
    const before = JSON.stringify(ITEM_CEILINGS);
    for (const key of ITEM_KEYS) for (const rarity of ["rare", "epic", "legendary"] as const) {
      const w = rollWeaponUnder(key, rarity, "K9");
      expect(w.magic ?? 0).toBe(0);
      expect(Object.values(w).reduce((a, b) => a + b, 0), `${key} ${rarity}`).toBe(RARITY_BUDGETS[rarity]);
    }
    for (const key of ARMOR_KEYS) {
      const a = rollPieceUnder(key, "rare", "K9");
      expect(a.magDef ?? 0).toBe(0);
      expect(Object.values(a).reduce((x, y) => x + y, 0), key).toBe(RARITY_BUDGETS.rare);
    }
    expect(JSON.stringify(ITEM_CEILINGS)).toBe(before);
  });
});

describe("the Big moves package (the user, 2026-12-10)", () => {
  it("stretches every move's power to 5–150 in order, HP ×1.5, and the race chart ×2 / ×0.5 without stacking", async () => {
    const { BIG_POWER, BIG_HP, BIG_TABLE, BIG_FOLDED } = await import("../app/lab/pvp/rules");
    const { raceVsAll, RACE_EFFECT } = await import("../lib/combat/raceChart");
    expect([5, 15, 25, 45].map(BIG_POWER)).toEqual([5, 41, 78, 150]);
    const today = fighterUnder("dire_wolf", "today", 20, undefined, undefined, undefined), big = fighterUnder("dire_wolf", "P150", 20, undefined, undefined, undefined);
    expect(big.maxHp).toBe(Math.round(today.maxHp * BIG_HP));
    expect(big.skills.map((s) => s.damage)).toEqual(today.skills.map((s) => (s.damage > 0 ? BIG_TABLE[s.name] ?? BIG_POWER(s.damage) : s.damage)));
    // The redraft (the user, 2026-12-11): steps of 5, Mega Smash the largest at 150 with its multiplier folded in.
    const powers = Object.values(BIG_TABLE);
    expect(powers.every((p) => p % 5 === 0 && p >= 5 && p <= 150)).toBe(true);
    expect(Math.max(...powers)).toBe(150);
    expect(Object.entries(BIG_TABLE).filter(([, p]) => p === 150).map(([n]) => n)).toEqual(["Mega Smash"]); // (the largest; Sun Blaze 140: the user, 2026-12-12)
    expect(BIG_FOLDED.has("Mega Smash")).toBe(true);
    const smash = toBigMoves({ ...today, skills: [{ name: "Mega Smash", damage: 25, energyCost: 50, type: "melee", dmgType: "force", mult: 2.5 }] }).skills[0];
    expect([smash.damage, smash.mult]).toEqual([150, undefined]);
    expect(raceVsAll("undead", ["geo", "toxic"], big.raceEffect)).toBe(2);          // a double weakness: ×2, not ×4
    expect(raceVsAll("geo", ["underkin", "humanoid"], big.raceEffect)).toBe(0.5);       // a double resistance: ×0.5, not ×0.25
    expect(raceVsAll("undead", ["geo", "toxic"])).toBeCloseTo(RACE_EFFECT.strong ** 2); // (the game's chart: as it was)
  });
});
