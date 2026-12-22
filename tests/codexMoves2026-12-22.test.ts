// The user's 2026-12-22 codex moves (lib/creatures/codexMoves.ts; how they play: lib/combat/battle.ts).
import { describe, it, expect, vi, afterEach } from "vitest";
import { createBattle, resolveRound, activeOf, turnPriority, type BattleAction, type BattleEvent, type Combatant } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { CREATURE_BY_ID, MOVE_BY_NAME, SPECIAL_MOVES, canLearnFromCodex, renamedMove } from "../lib/creatures/creatureData";
import { codexRarityOf } from "../lib/drops";
import { moveFx } from "../lib/fx/moveFx";
import { abilityOf } from "../lib/creatures/moveAbility";
import { pendingOn } from "../lib/combat/thinkingAi";
import { aiChooseSkill } from "../lib/combat/teamBattle";

const fighter = (id: string, moves: string[]) => buildFighter(CREATURE_BY_ID[id], { melee: 20, ranged: 20, magic: 20 }, { mDef: 5, rDef: 5, magDef: 5 }, moves);
const big = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 999, hp: 999 });
const frail = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 1, hp: 1 });
const attack = (skillName: string): BattleAction => ({ kind: "attack", skillName });
const has = (f: Combatant, id: string) => f.statuses.some((s) => s.id === id);
const texts = (log: BattleEvent[]) => log.filter((e): e is Extract<BattleEvent, { type: "effect" }> => e.type === "effect").map((e) => e.text);
afterEach(() => vi.restoreAllMocks());

const NEW = ["Fire Bolt", "Judo Throw", "Mud Bolt", "Bone Boomerang", "Conjure Cave-in", "Bone-barb Harpoon", "Jungle Echo", "Venom Strike", "Toxbomb", "Judgement", "Countdown"];

describe("the 2026-12-22 codex moves: who, what rarity, what numbers", () => {
  it("are eleven special-move codexes at the user's style, rarity, power and energy, each with learners, an ability word and an effect", () => {
    const want: Record<string, [string, string, number, number, number | undefined]> = {
      "Fire Bolt": ["magic", "uncommon", 40, 30, undefined], "Judo Throw": ["melee", "common", 25, 30, undefined], "Mud Bolt": ["magic", "common", 30, 20, undefined],
      "Bone Boomerang": ["ranged", "uncommon", 80, 40, undefined], "Conjure Cave-in": ["magic", "epic", 80, 45, 2], "Bone-barb Harpoon": ["ranged", "legendary", 75, 45, 2],
      "Jungle Echo": ["magic", "common", 35, 30, undefined], "Venom Strike": ["magic", "uncommon", 45, 35, undefined], Toxbomb: ["magic", "rare", 35, 40, 3],
      Judgement: ["melee", "rare", 85, 40, 4], Countdown: ["magic", "rare", 0, 25, undefined],
    };
    for (const n of NEW) {
      const m = MOVE_BY_NAME[n];
      expect(SPECIAL_MOVES, n).toContain(m);
      expect([m.type, codexRarityOf(n), m.damage, m.energyCost, m.cooldown], n).toEqual(want[n]);
      expect(m.learners!.length, n).toBeGreaterThan(0);
      expect(abilityOf(m), n).toBeTruthy();
      expect(moveFx(m).fx, n).toBeTruthy();
    }
    // The user's ticks.
    expect(canLearnFromCodex(CREATURE_BY_ID.pale_rider, "Countdown")).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.rattlebones, "Countdown")).toBe(false);
    expect(canLearnFromCodex(CREATURE_BY_ID.hollow_matriarch, "Bone-barb Harpoon")).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.deep_angler, "Bone-barb Harpoon")).toBe(false);
    // Venom Orb, its name for a day: a save that has it reads Venom Strike.
    expect(renamedMove("Venom Orb")).toBe("Venom Strike");
  });
});

describe("the 2026-12-22 codex moves in a fight", () => {
  it("Fire Bolt sets a cloud under the target alight only 10% of the time", () => {
    const cloud = () => [{ kind: "cloud" as const, move: "Choking Smog", rounds: 5, tick: 0.1, tailMin: 1, tailMax: 2 }];
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("swamp_witch", ["Fire Bolt"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    s.sides.B.ground = cloud();
    resolveRound(s, { A: attack("Fire Bolt"), B: attack("Strike") });
    expect(s.sides.B.ground?.some((g) => g.kind === "cloud")).toBe(true);
    vi.spyOn(Math, "random").mockReturnValue(0.05);
    const s2 = createBattle([big(fighter("swamp_witch", ["Fire Bolt"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    s2.sides.B.ground = cloud();
    resolveRound(s2, { A: attack("Fire Bolt"), B: attack("Strike") });
    expect(s2.sides.B.ground?.some((g) => g.kind === "cloud")).toBe(false);
    expect(s2.log.some((e) => e.type === "attack" && e.ignited)).toBe(true);
  });

  it("Judo Throw goes last, then throws the target out for a random teammate", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const me = big(fighter("gravewarden", ["Judo Throw"]));
    expect(turnPriority({ ...me, statuses: [] }, attack("Judo Throw"))).toBe(-1);
    const s = createBattle([me], [big(fighter("moss_wolf", ["Strike"])), fighter("rust_beetle", ["Strike"])]);
    resolveRound(s, { A: attack("Judo Throw"), B: attack("Strike") });
    const order = s.log.filter((e) => e.type === "attack").map((e) => (e as Extract<BattleEvent, { type: "attack" }>).side);
    expect(order).toEqual(["B", "A"]);
    expect(s.sides.B.active).toBe(1);
  });

  it("Bone Boomerang does nothing now, then lands rounds later on whoever is in front", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5); // lands in 2 + 2 = 4 rounds
    const s = createBattle([big(fighter("cave_bat", ["Bone Boomerang", "Brace"]))], [big(fighter("moss_wolf", ["Brace"]))]);
    const wolf = s.sides.B.team[0];
    resolveRound(s, { A: attack("Bone Boomerang"), B: attack("Brace") });
    expect(wolf.hp).toBe(999);
    expect(s.sides.B.boomerangs?.length).toBe(1);
    for (let i = 0; i < 3; i++) resolveRound(s, { A: attack("Brace"), B: attack("Brace") });
    expect(wolf.hp).toBe(999);
    resolveRound(s, { A: attack("Brace"), B: attack("Brace") });
    expect(wolf.hp).toBeLessThan(999);
    expect(texts(s.log).some((t) => t.includes("as it comes back round"))).toBe(true);
    expect(s.sides.B.boomerangs).toBeUndefined();
  });

  it("Conjure Cave-in: the target can't swap out next round", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("tunnel_wyrm", ["Conjure Cave-in"]))], [big(fighter("moss_wolf", ["Strike"])), fighter("rust_beetle", ["Strike"])]);
    resolveRound(s, { A: attack("Conjure Cave-in"), B: attack("Strike") });
    expect(has(activeOf(s.sides.B), "seal")).toBe(true);
  });

  it("Bone-barb Harpoon drags a benched foe in and hits it; with no bench it hits the one in front", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("hollow_matriarch", ["Bone-barb Harpoon"]))], [big(fighter("moss_wolf", ["Brace"])), big(fighter("rust_beetle", ["Strike"])), big(fighter("skinwing", ["Strike"]))]);
    resolveRound(s, { A: attack("Bone-barb Harpoon"), B: attack("Brace") });
    expect(s.sides.B.active).not.toBe(0);
    expect(activeOf(s.sides.B).hp).toBeLessThan(999);
    expect(s.sides.B.team[0].hp).toBe(999);
    const solo = createBattle([big(fighter("hollow_matriarch", ["Bone-barb Harpoon"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(solo, { A: attack("Bone-barb Harpoon"), B: attack("Strike") });
    expect(solo.sides.B.team[0].hp).toBeLessThan(999);
  });

  it("Toxbomb hits every foe on the field, and one that faints leaves a poison cloud under its team", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("dreadpox", ["Toxbomb"]))], [frail(fighter("moss_wolf", ["Strike"])), frail(fighter("skinwing", ["Strike"])), fighter("rust_beetle", ["Strike"])], {}, undefined, { pairB: true });
    resolveRound(s, { A: attack("Toxbomb"), B: attack("Strike") });
    expect(s.sides.B.team[0].hp).toBe(0);
    expect(s.sides.B.team[1].hp).toBe(0);
    expect(s.sides.B.ground?.some((g) => g.kind === "cloud" && g.move === "Toxbomb")).toBe(true);
    // A hit that leaves it standing just marks it, for 2 rounds.
    const s2 = createBattle([big(fighter("dreadpox", ["Toxbomb"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s2, { A: attack("Toxbomb"), B: attack("Strike") });
    expect(has(s2.sides.B.team[0], "toxbomb")).toBe(true);
    expect(s2.sides.B.ground?.some((g) => g.kind === "cloud") ?? false).toBe(false);
  });

  it("Countdown counts 3 down over three casts; at 0 the foe in front faints, and a boss pays it no heed", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("hexed_puppet", ["Countdown"]))], [big(fighter("moss_wolf", ["Brace"])), fighter("rust_beetle", ["Strike"])]);
    resolveRound(s, { A: attack("Countdown"), B: attack("Brace") });
    expect(s.sides.B.ground?.find((g) => g.kind === "countdown")).toMatchObject({ left: 2 });
    resolveRound(s, { A: attack("Countdown"), B: attack("Brace") });
    expect(s.sides.B.team[0].hp).toBe(999);
    resolveRound(s, { A: attack("Countdown"), B: attack("Brace") });
    expect(s.sides.B.team[0].hp).toBe(0);
    expect(s.needsReplacement).toContain("B");
    expect(s.sides.B.ground?.some((g) => g.kind === "countdown") ?? false).toBe(false);
  });
});

describe("the AI sees what's still to come (the user, 2026-12-23)", () => {
  it("counts a Bone Boomerang in the air, and a brittle foe's next melee hit, as damage to come", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("cave_bat", ["Bone Boomerang", "Brace"]))], [big(fighter("moss_wolf", ["Brace"]))]);
    expect(pendingOn(s, "B")).toBe(0);
    resolveRound(s, { A: attack("Bone Boomerang"), B: attack("Brace") });
    expect(pendingOn(s, "B")).toBeGreaterThan(0);
    const b = createBattle([big(fighter("dire_wolf", ["Strike", "Smash"]))], [big(fighter("moss_wolf", ["Brace"]))]);
    expect(pendingOn(b, "B")).toBe(0);
    b.sides.B.team[0].statuses.push({ id: "brittle", rounds: 99, gain: 0.5 });
    expect(pendingOn(b, "B")).toBeGreaterThan(0);
  });

  it("the quick read hits a brittle foe in melee, and counts Brittle Snap's follow-up", () => {
    // A magic caster hits with Zap, until the foe is brittle: then Strike (+50%) out-hits it.
    const me = { ...big(fighter("mr_shadows", ["Strike", "Zap"])), statuses: [] } as Combatant;
    const them = { ...big(fighter("moss_wolf", ["Strike"])), statuses: [] } as Combatant;
    expect(aiChooseSkill(me, them)?.name).toBe("Zap");
    expect(aiChooseSkill(me, { ...them, statuses: [{ id: "brittle", rounds: 99, gain: 0.5 }] })?.name).toBe("Strike");
  });
});
