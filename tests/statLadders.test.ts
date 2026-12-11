// The PvP lab's Big moves (the user, 2026-12-11): stat changes stack on ladders, off in the game (lib/combat/engine.ts
// CombatRules.ladders). A pure buff (a blessing) 175% → 250% → 300%, a pure debuff (Roar's weaken) 60% → 40% → 20%,
// and every stat change goes when the creature swaps out.
import { describe, it, expect, afterEach } from "vitest";
import { createBattle, resolveRound, type BattleState } from "@/lib/combat/battle";
import { setCombatRules, LIVE_RULES, weakenOf } from "@/lib/combat/engine";
import { buildFighter } from "@/lib/combat/loadout";
import { CREATURE_BY_ID, MOVE_BY_NAME } from "@/lib/creatures/creatureData";
import { BIG_LADDERS } from "@/app/lab/pvp/rules";

const f = (moves: string[]) => ({ ...buildFighter(CREATURE_BY_ID.ironhide, { melee: 30 }, { mDef: 10, rDef: 10, magDef: 10 }), hp: 99999, maxHp: 99999, skills: moves.map((n) => MOVE_BY_NAME[n]), cooldowns: undefined });
const fight = () => createBattle([f(["Divine Strength", "Roar", "Strike"]), f(["Strike"])], [f(["Roar", "Strike"]), f(["Strike"])]);
const act = (s: BattleState, a: string, b = "Strike") => {
  for (const k of ["A", "B"] as const) { const c = s.sides[k].team[s.sides[k].active]; c.energy = 100; c.cooldowns = undefined; }
  resolveRound(s, { A: { kind: "attack", skillName: a }, B: { kind: "attack", skillName: b } });
};

describe("stat ladders", () => {
  afterEach(() => setCombatRules(LIVE_RULES));
  it("blessings stack 175 → 250 → 300% and stop; weakens 60 → 40 → 20%", () => {
    setCombatRules({ ...LIVE_RULES, ladders: BIG_LADDERS });
    const s = fight(), me = () => s.sides.A.team[0];
    const boosts: number[] = [];
    for (let i = 0; i < 4; i++) { act(s, "Divine Strength"); boosts.push(Math.round((1 + (me().boost?.melee ?? 0)) * 100)); }
    expect(boosts).toEqual([175, 250, 300, 300]);
    const left: number[] = [];
    for (let i = 0; i < 4; i++) { act(s, "Strike", "Roar"); left.push(Math.round((1 - weakenOf(me(), "melee")) * 100)); }
    expect(left).toEqual([60, 40, 20, 20]);
  });
  it("swapping out wipes every stat change, speed included", () => {
    setCombatRules({ ...LIVE_RULES, ladders: BIG_LADDERS });
    const s = fight();
    act(s, "Divine Strength", "Roar");
    Object.assign(s.sides.A.team[0], { agilityUp: 0.3 });
    s.sides.A.team[0].statuses.push({ id: "cripple", rounds: 5, loss: 0.3 });
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Strike" } });
    const gone = s.sides.A.team[0];
    expect([gone.boost, gone.agilityUp, gone.statuses.map((x) => x.id).filter((id) => ["boost", "weaken", "cripple"].includes(id))]).toEqual([undefined, undefined, []]);
  });
  it("off in the game: a blessing is +50% and doesn't stack, the strongest weaken counts", () => {
    const s = fight();
    act(s, "Divine Strength"); act(s, "Divine Strength");
    expect(s.sides.A.team[0].boost?.melee).toBe(MOVE_BY_NAME["Divine Strength"].effect && "boost" in MOVE_BY_NAME["Divine Strength"].effect! ? (MOVE_BY_NAME["Divine Strength"].effect as { boost: number }).boost : 0.5);
    act(s, "Strike", "Roar"); act(s, "Strike", "Roar");
    expect(weakenOf(s.sides.A.team[0], "melee")).toBe(0.5);
  });
});
