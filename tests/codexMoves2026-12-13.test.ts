// The user's 2026-12-13 codex moves (lib/creatures/codexMoves.ts; how they play: lib/combat/battle.ts).
import { describe, it, expect, vi, afterEach } from "vitest";
import { createBattle, resolveRound, sendInReplacement, activeOf, affordableSkills, FOCUS_ODDS, type BattleAction, type BattleEvent, type Combatant } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { calcDamage, effectiveStats, STAT_LADDERS } from "../lib/combat/engine";
import { CREATURE_BY_ID, MOVE_BY_NAME, SPECIAL_MOVES, canLearnFromCodex } from "../lib/creatures/creatureData";
import { CULL_GAIN, SUBSTITUTE_SHARE } from "../lib/creatures/codexMoves";
import { codexRarityOf } from "../lib/drops";
import { moveFx } from "../lib/fx/moveFx";
import { abilityOf } from "../lib/creatures/moveAbility";

const fighter = (id: string, moves: string[]) => buildFighter(CREATURE_BY_ID[id], { melee: 20, ranged: 20, magic: 20 }, { mDef: 5, rDef: 5, magDef: 5 }, moves);
const big = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 999, hp: 999 });
const frail = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 1, hp: 1 });
const attack = (skillName: string, swapTo?: number): BattleAction => ({ kind: "attack", skillName, ...(swapTo !== undefined ? { swapTo } : {}) });
const has = (f: Combatant, id: string) => f.statuses.some((s) => s.id === id);
const hits = (log: BattleEvent[], attacker: string) => log.filter((e): e is Extract<BattleEvent, { type: "attack" }> => e.type === "attack" && e.attacker === attacker);
const texts = (log: BattleEvent[]) => log.filter((e): e is Extract<BattleEvent, { type: "effect" }> => e.type === "effect").map((e) => e.text);
afterEach(() => vi.restoreAllMocks());

const NEW = ["Bloodthirst", "Life Swap", "Smell Weakness", "Substitute", "Copycat", "Cull", "Crystal Focus"];

describe("the 2026-12-13 codex moves: who, what rarity, what numbers", () => {
  it("are seven special-move codexes at the user's rarities, power and energy, each with learners, an ability word and an effect", () => {
    const want: Record<string, [string, number, number]> = {
      Bloodthirst: ["rare", 35, 40], "Life Swap": ["rare", 0, 35], "Smell Weakness": ["common", 0, 20], Substitute: ["common", 0, 35], // (energy: the user's option B, 2026-12-21)
      Copycat: ["epic", 0, 35], Cull: ["rare", 55, 40], "Crystal Focus": ["uncommon", 0, 30],
    };
    for (const n of NEW) {
      const m = MOVE_BY_NAME[n];
      expect(SPECIAL_MOVES, n).toContain(m);
      expect([codexRarityOf(n), m.damage, m.energyCost], n).toEqual(want[n]);
      expect(m.learners!.length, n).toBeGreaterThan(0);
      expect(abilityOf(m), n).toBeTruthy();
      expect(moveFx(m).fx, n).toBeTruthy();
    }
    expect(MOVE_BY_NAME.Cull.cooldown).toBe(3);
    // The user's ticks: a Gloom Gnome reads Cull but not Bloodthirst; a Mazziki reads Life Swap and Substitute.
    expect(canLearnFromCodex(CREATURE_BY_ID.gloom_gnome, "Cull")).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.gloom_gnome, "Bloodthirst")).toBe(false);
    expect(canLearnFromCodex(CREATURE_BY_ID.mazziki, "Life Swap")).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.mazziki, "Substitute")).toBe(true);
  });
});

describe("the 2026-12-13 codex moves in a fight", () => {
  it("Bloodthirst: a knockout leaves the swing waiting; it strikes the replacement as it comes in, once", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("cave_bat", ["Strike", "Bloodthirst"]))], [frail(fighter("moss_wolf", ["Strike"])), fighter("rust_beetle", ["Strike"])]);
    resolveRound(s, { A: attack("Bloodthirst"), B: attack("Strike") });
    expect(s.needsReplacement).toEqual(["B"]);
    const comer = s.sides.B.team[1], full = comer.hp;
    sendInReplacement(s, "B", 1);
    expect(comer.hp).toBeLessThan(full);
    expect(texts(s.log).some((t) => t.includes("is struck as it comes in"))).toBe(true);
    expect(s.sides.B.thirst).toBeUndefined();
    // A plain hit (not a knockout) leaves nothing waiting.
    const s2 = createBattle([big(fighter("cave_bat", ["Strike", "Bloodthirst"]))], [big(fighter("moss_wolf", ["Strike"])), fighter("rust_beetle", ["Strike"])]);
    resolveRound(s2, { A: attack("Bloodthirst"), B: attack("Strike") });
    expect(s2.sides.B.thirst).toBeUndefined();
  });

  it("Life Swap: the two trade HP %, once a fight", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const me = { ...big(fighter("mazziki", ["Strike", "Life Swap"])), hp: 200 }; // 20%
    const s = createBattle([me], [{ ...big(fighter("moss_wolf", ["Strike"])), hp: 900 }]); // 90%
    s.sides.A.team[0].hp = 200; s.sides.B.team[0].hp = 900;
    s.sides.B.team[0].weapon = { ...s.sides.B.team[0].weapon, atk: 0 }; // (its hit doesn't blur the numbers much)
    resolveRound(s, { A: attack("Life Swap"), B: attack("Strike") });
    const a = activeOf(s.sides.A), b = activeOf(s.sides.B);
    expect(b.hp).toBe(200);
    const theirHit = hits(s.log, b.name)[0]?.damage ?? 0;
    expect(a.hp).toBe(900 - theirHit);
    expect(affordableSkills(a).some((sk) => sk.name === "Life Swap")).toBe(false);
  });

  it("Smell Weakness: marks the target's lowest defence, and the mark stays when it swaps out", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const foe = fighter("rust_beetle", ["Strike"]);
    foe.armor = { ...foe.armor, mdef: 30, rdef: 4, magdef: 20 };
    const s = createBattle([big(fighter("moss_wolf", ["Strike", "Smell Weakness"]))], [big(foe), fighter("moss_wolf", ["Strike"])]);
    resolveRound(s, { A: attack("Smell Weakness"), B: attack("Strike") });
    const sniffed = s.sides.B.team[0].statuses.find((x) => x.id === "sniffed");
    expect(sniffed?.style).toBe("ranged");
    resolveRound(s, { A: attack("Strike"), B: { kind: "swap", to: 1 } });
    expect(has(s.sides.B.team[0], "sniffed")).toBe(true);
  });

  it("Substitute: a swap to the one picked, who comes in with half of each stat change (175% → 137.5%; a 60% weaken → 80%)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("gravewarden", ["Strike", "Substitute"])), big(fighter("moss_wolf", ["Strike"])), big(fighter("rust_beetle", ["Strike"]))],
      [big(fighter("moss_wolf", ["Strike"]))]);
    const leaving = s.sides.A.team[0];
    const step = STAT_LADDERS.buff[1] - 1;
    leaving.boost = { melee: step };
    leaving.statuses = [{ id: "boost", rounds: 99, gain: step, style: "melee", stacks: 1 }, { id: "weaken", rounds: 3, loss: 0.4, stacks: 1 }];
    resolveRound(s, { A: attack("Substitute", 2), B: attack("Strike") });
    expect(s.sides.A.active).toBe(2);
    const comer = s.sides.A.team[2];
    expect(comer.boost?.melee).toBeCloseTo(step * SUBSTITUTE_SHARE);
    expect(comer.statuses.find((x) => x.id === "weaken")?.loss).toBeCloseTo(0.2);
    expect(comer.statuses.find((x) => x.id === "boost")?.stacks).toBe(0);
    expect(has(leaving, "boost")).toBe(false); // (the one leaving loses them, as any swap does)
    expect(leaving.energy).toBeLessThan(100);  // (paid as a move)
    expect(hits(s.log, comer.name)).toHaveLength(0); // (it came in with the swaps: it doesn't act this round)
    expect(hits(s.log, activeOf(s.sides.B).name)[0].target).toBe(comer.name);
  });

  it("Copycat: goes first and takes each of the foe's stat increases that beats its own", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("moss_wolf", ["Strike", "Copycat"]))], [big(fighter("dire_wolf", ["Strike"]))]);
    const them = s.sides.B.team[0];
    them.boost = { melee: 1.5 }; them.statuses = [{ id: "boost", rounds: 99, gain: 1.5, style: "melee", stacks: 2 }]; them.agilityUp = 0.5;
    resolveRound(s, { A: attack("Copycat"), B: attack("Strike") });
    const me = activeOf(s.sides.A);
    expect(me.boost?.melee).toBe(1.5);
    expect(me.agilityUp).toBe(0.5);
    // (It went first, though the foe's Mythiclaw is the faster.)
    expect(s.log.findIndex((e) => e.type === "effect" && e.text.startsWith("copies"))).toBeLessThan(s.log.findIndex((e) => e.type === "attack" && e.attacker === activeOf(s.sides.B).name));
  });

  it("Cull: each knockout adds +50% melee attack and agility, stacking, gone on a swap; a 3-round cooldown", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("cave_bat", ["Strike", "Cull"])), big(fighter("moss_wolf", ["Strike"]))],
      [frail(fighter("moss_wolf", ["Strike"])), frail(fighter("rust_beetle", ["Strike"])), big(fighter("rust_beetle", ["Strike"]))]);
    const me = s.sides.A.team[0];
    const atk0 = effectiveStats(me).atk;
    resolveRound(s, { A: attack("Cull"), B: attack("Strike") });
    expect(effectiveStats(me).atk).toBeCloseTo(atk0 * (1 + CULL_GAIN));
    expect(me.cooldowns?.Cull).toBeGreaterThan(0);
    // (Its next knockout stacks: +100%.)
    sendInReplacement(s, "B", 1);
    me.cooldowns = undefined;
    resolveRound(s, { A: attack("Cull"), B: attack("Strike") });
    expect(effectiveStats(me).atk).toBeCloseTo(atk0 * (1 + 2 * CULL_GAIN));
    const melee = calcDamage(MOVE_BY_NAME.Strike, me, s.sides.B.team[2], false).damage;
    expect(melee).toBeGreaterThan(calcDamage(MOVE_BY_NAME.Strike, { ...me, statuses: [] } as Combatant, s.sides.B.team[2], false).damage);
    sendInReplacement(s, "B", 2);
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: attack("Strike") });
    expect(has(me, "cull")).toBe(false);
  });

  it("Crystal Focus: its multi-hits land more (Barrage's extra hits on FOCUS_ODDS; Hail of Blades one more at the least), till it swaps out", () => {
    expect(FOCUS_ODDS).toEqual([0.75, 0.55, 0.3, 0.15]);
    // A roll of 0.6: Barrage's 4th fails on its own odds (≥ 0.5) but lands focused (< 0.75); the 5th fails (≥ 0.55).
    vi.spyOn(Math, "random").mockReturnValue(0.6);
    const s = createBattle([big(fighter("thicket_archer", ["Shot", "Barrage", "Crystal Focus"])), big(fighter("moss_wolf", ["Strike"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    const archer = s.sides.A.team[0];
    resolveRound(s, { A: attack("Barrage"), B: attack("Strike") });
    expect(hits(s.log, archer.name)).toHaveLength(3);
    resolveRound(s, { A: attack("Crystal Focus"), B: attack("Strike") });
    expect(has(archer, "focus")).toBe(true);
    archer.energy = 100;
    const before = hits(s.log, archer.name).length;
    resolveRound(s, { A: attack("Barrage"), B: attack("Strike") });
    expect(hits(s.log, archer.name).length - before).toBe(4);
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: attack("Strike") });
    expect(has(archer, "focus")).toBe(false);
    // Hail of Blades (2–5, any as likely): the lowest roll is 3 when focused.
    vi.spyOn(Math, "random").mockReturnValue(0);
    const h = createBattle([big(fighter("cave_bat", ["Strike", "Hail of Blades", "Crystal Focus"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    const bat = h.sides.A.team[0];
    resolveRound(h, { A: attack("Crystal Focus"), B: attack("Strike") });
    resolveRound(h, { A: attack("Hail of Blades"), B: attack("Strike") });
    expect(hits(h.log, bat.name)).toHaveLength(3);
  });
});
