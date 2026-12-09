// @vitest-environment happy-dom
// The Brood Mother's brood plays fast on the fight screen (the user, 2026-12-10): bites, her feeding and the brood coming
// out each get a short step, and they come out with no banner.
import { describe, it, expect } from "vitest";
import { broodStep, BROOD_MS } from "@/components/BattleScreen";
import { createBattle, resolveRound } from "@/lib/combat/battle";
import { BROOD } from "@/lib/combat/bossAi";
import { bossTeam } from "@/lib/creatures/bosses";
import { buildFighter } from "@/lib/combat/loadout";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";

const hero = () => ({ ...buildFighter(CREATURE_BY_ID.ironhide, { melee: 30 }, { mDef: 10, rDef: 10, magDef: 10 }), hp: 50000, maxHp: 50000 });

describe("the brood's pace", () => {
  it("bites, feeding and the brood coming out are quick steps; the rest of the fight as it was", () => {
    const s = createBattle([hero(), hero(), hero(), hero(), hero()], bossTeam("broodmother", 26), {}, "broodmother");
    const slash = { kind: "attack", skillName: s.sides.A.team[0].skills[0].name } as const;
    for (let r = 0; r < 12; r++) { s.sides.B.team[BROOD.MOTHER].hp = Math.round(s.sides.B.team[BROOD.MOTHER].maxHp / 2); resolveRound(s, { A: slash, B: { kind: "pass" } }); }
    const seen = new Set<number | undefined>();
    for (const e of s.log) {
      const ms = broodStep(e, s);
      if (e.type === "attack" && e.attacker === "Spiderling") expect(ms).toBe(BROOD_MS.bite);
      if (e.type === "attack" && e.side === "A") expect(ms).toBeUndefined();
      if (e.type === "lineup" && e.reveal?.length) { expect(e.text).toBeUndefined(); expect(ms).toBe(BROOD_MS.out); }
      seen.add(ms);
    }
    expect([BROOD_MS.bite, BROOD_MS.feed, BROOD_MS.out].every((ms) => seen.has(ms))).toBe(true);
  });
});
