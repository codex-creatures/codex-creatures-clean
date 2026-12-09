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

// (The user, 2026-12-10: AoE moves show their effect once, every target its hit at the same time; floats stack.)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { fighterFx, LingeringFloat, type Fx } from "@/components/BattleScreen";

describe("hits shown at once, and stacked", () => {
  it("a barrage's step gives each target its own hit", () => {
    const fx: Fx = { id: 1, kind: "attack", side: "A", damage: 5, precise: false, missed: false, crippled: false, targetIndex: 1, caption: "", move: "Fissure", style: "melee",
      hits: [{ targetIndex: 1, damage: 5, precise: false, missed: false, crippled: false }, { targetIndex: 2, damage: 7, precise: false, missed: false, crippled: false }, { targetIndex: 3, damage: 0, precise: false, missed: true, crippled: false }] };
    expect(fighterFx("B", 1, fx).float?.text).toBe("-5");
    expect(fighterFx("B", 2, fx).float?.text).toBe("-7");
    expect(fighterFx("B", 3, fx).float?.text).toBe("MISS");
    expect(fighterFx("B", 4, fx).float).toBeNull();
  });
  it("floats in quick succession on one creature stack, all on screen", async () => {
    const host = document.createElement("div"); document.body.appendChild(host);
    const root = createRoot(host);
    for (let id = 1; id <= 3; id++) await act(async () => root.render(<LingeringFloat float={{ text: `-${id}`, color: "#fff" }} id={id} />));
    expect([...host.querySelectorAll(".float-text")].map((e) => e.textContent)).toEqual(["-1", "-2", "-3"]);
    await act(async () => root.unmount()); host.remove();
  });
});

import { FloatText } from "@/components/BattleScreen";
describe("reflected damage", () => {
  it("shows a drawn arrow and the number, never a character the pixel font lacks (it showed as a box)", async () => {
    const host = document.createElement("div"); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<FloatText float={{ text: "-12", color: "#ffffff", reflect: true }} />));
    expect(host.querySelector("svg[aria-label='reflected']")).not.toBeNull();
    expect(host.textContent).toBe("-12");
    await act(async () => root.unmount()); host.remove();
  });
});
