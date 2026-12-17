// Big moves (the user, 2026-12-11; in the game since 2026-12-12): stat changes stack on ladders (lib/combat/engine.ts
// CombatRules.ladders, LIVE_RULES). A pure buff (a blessing) 175% → 250% → 300%, a pure debuff (Roar's weaken) 60% → 40% → 20%,
// and every stat change goes when the creature swaps out.
import { describe, it, expect, afterEach } from "vitest";
import { createBattle, resolveRound, type BattleState } from "@/lib/combat/battle";
import { setCombatRules, LIVE_RULES, weakenOf, stageUp, stageDown, STAT_STAGES, slowedAgil } from "@/lib/combat/engine";
import { buildFighter } from "@/lib/combat/loadout";
import { CREATURE_BY_ID, MOVE_BY_NAME } from "@/lib/creatures/creatureData";
import { STAT_LADDERS as BIG_LADDERS } from "@/lib/combat/engine";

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
  it("are the game's: its rules stack a blessing (175%) and a weaken (60%) without being asked", () => {
    const s = fight();
    act(s, "Divine Strength");
    expect(Math.round((1 + (s.sides.A.team[0].boost?.melee ?? 0)) * 100)).toBe(175);
    act(s, "Strike", "Roar");
    expect(Math.round((1 - weakenOf(s.sides.A.team[0], "melee")) * 100)).toBe(60);
  });
});

describe("the user's own balancing (2026-12-12)", () => {
  afterEach(() => setCombatRules(LIVE_RULES));
  it("Voltage Surge stacks +25% a use, three stages (+75%; four till 2026-12-18), and goes on swapping out", () => {
    setCombatRules({ ...LIVE_RULES, ladders: BIG_LADDERS });
    const s = createBattle([f(["Voltage Surge", "Strike"]), f(["Strike"])], [f(["Strike"]), f(["Strike"])]);
    const surges: number[] = [];
    for (let i = 0; i < 5; i++) { act(s, "Voltage Surge"); surges.push(Math.round((s.sides.A.team[0].surge ?? 0) * 100)); }
    expect(surges).toEqual([25, 50, 75, 75, 75]);
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Strike" } });
    expect(s.sides.A.team[0].surge).toBeUndefined();
  });

  it("every stat change takes up to three stages, a weaker one still filling a stage (the user, 2026-12-18)", () => {
    expect(STAT_STAGES).toBe(3);
    // Ups add, each its own size; a fourth does nothing.
    let up = { size: 0, stacks: 0 };
    for (const g of [0.5, 0.1, 0.5, 0.5]) up = stageUp(up.size, up.stacks, g);
    expect(up).toEqual({ size: 1.1, stacks: 3 });
    // Downs take their share of what's left: three 50% slows leave 12.5%.
    let down = { size: 0, stacks: 0 };
    for (let i = 0; i < 4; i++) down = stageDown(down.size, down.stacks, 0.5);
    expect(down.stacks).toBe(3); expect(1 - down.size).toBeCloseTo(0.125, 6);
  });

  it("Whiplash speeds it up a stage a use, three at most, and swapping out clears them", () => {
    const s = createBattle([f(["Whiplash", "Strike"]), f(["Strike"])], [f(["Strike"]), f(["Strike"])]), me = () => s.sides.A.team[0];
    const ups: number[] = [];
    for (let i = 0; i < 4; i++) { act(s, "Whiplash"); ups.push(Math.round((me().agilityUp ?? 0) * 100)); }
    expect(ups).toEqual([50, 100, 150, 150]);
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Strike" } });
    expect(s.sides.A.team[0].agilityUp).toBeUndefined();
    expect(s.sides.A.team[0].upStacks).toBeUndefined();
  });

  it("slows stack on the creature's speed: a slowed one slowed again is slower still", () => {
    const g = { ...f(["Strike"]), statuses: [] as never[] };
    const one = slowedAgil({ ...g, statuses: [{ id: "slow", rounds: 3, loss: 0.5 }] } as never);
    const two = slowedAgil({ ...g, statuses: [{ id: "slow", rounds: 3, loss: stageDown(0.5, 1, 0.5).size, stacks: 2 }] } as never);
    expect(two).toBeCloseTo(one / 2, 6);
  });
});
