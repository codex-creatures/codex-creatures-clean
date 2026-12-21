// Big moves, in the game since 2026-12-12 (the user's, from the PvP lab: docs/balance-refresh-2026-11.md "Big moves"): moves'
// powers 5–150 in steps of 5 with the user's own numbers, HP ×1.5, the race chart ×2 / ×0.5 (two races stacking),
// and stat ladders (tests/statLadders.test.ts).
import { describe, it, expect } from "vitest";
import { CREATURE_TEMPLATES, LEARNABLE_MOVES, MOVE_BY_NAME, RACE_MOVES, SPECIAL_MOVES } from "@/lib/creatures/creatureData";
import { CORE_MOVES, CORE_NUMBERS } from "@/lib/creatures/raceKitsV2";
import { RACE_EFFECT, raceVsAll } from "@/lib/combat/raceChart";
import { HP_SCALE } from "@/lib/creatures/levels";
import { BACKSTAB_MULT, SPIRIT_BLADE } from "@/lib/creatures/codexMoves";
import { codexRarityOf } from "@/lib/drops";

const seen = new Set<string>();
const LIVE = [...CORE_MOVES, ...CREATURE_TEMPLATES.flatMap((c) => c.skills), ...LEARNABLE_MOVES, ...RACE_MOVES, ...SPECIAL_MOVES]
  .filter((m) => m.damage > 0 && !seen.has(m.name) && seen.add(m.name));

describe("Big moves", () => {
  it("every live move's power is 5 to 150 in steps of 5, Mega Smash alone at the top", () => {
    expect(LIVE.filter((m) => m.damage % 5 !== 0 || m.damage < 5 || m.damage > 150).map((m) => m.name)).toEqual([]);
    expect(LIVE.filter((m) => m.damage === 150).map((m) => m.name)).toEqual(["Mega Smash"]);
    expect(MOVE_BY_NAME["Mega Smash"].mult).toBeUndefined(); // (its ×2.5 is in its power)
  });
  it("carries the user's numbers", () => {
    expect([CORE_NUMBERS.light, CORE_NUMBERS.heavy, CORE_NUMBERS.first]).toEqual([{ damage: 30, energyCost: 20 }, { damage: 55, energyCost: 40 }, { damage: 35, energyCost: 40 }]); // (energy: the user's option B, 2026-12-21)
    const n = (name: string) => [MOVE_BY_NAME[name].damage, MOVE_BY_NAME[name].energyCost];
    expect([n("Mega Smash"), n("Sun Blaze"), n("Bone Javelin"), n("Pin Down"), n("Smoke Bomb"), n("Spirit Blade")]).toEqual([[150, 45], [140, 40], [75, 40], [45, 45], [15, 35], [30, 45]]); // (energy: the user's option B, 2026-12-21)
    expect([BACKSTAB_MULT, SPIRIT_BLADE.share, SPIRIT_BLADE.boss]).toEqual([3, 0.1, 0.05]);
    expect([codexRarityOf("Mega Smash"), codexRarityOf("Sun Blaze")]).toEqual(["epic", "rare"]);
    expect((MOVE_BY_NAME["Septic Shock"].effect as { mult: number }).mult).toBe(2); // (only sometimes: kept on the move)
  });
  it("HP ×1.5, and the race chart ×2 / ×0.5, two races stacking", () => {
    expect(HP_SCALE).toBe(2.25);
    expect([RACE_EFFECT.strong, RACE_EFFECT.resisted, RACE_EFFECT.noStack]).toEqual([2, 0.5, undefined]);
    expect(raceVsAll("undead", ["geo", "toxic"])).toBe(4);
    expect(raceVsAll("geo", ["underkin", "humanoid"])).toBe(0.25);
  });
});
