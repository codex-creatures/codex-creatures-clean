// The thinking AI's nudges (lib/combat/thinkingAi.ts): the small, human-like
// weights laid over its lookahead since 2026-11-24, after the user watched the
// ranked rivals walk into caltrops every swap.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createBattle, resolveRound, type BattleAction } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { CREATURE_BY_ID } from "../lib/creatures/creatureData";
import { entryCost, foeSwapChance, chooseAiAction, stackedAgainst, HAZARD_LAY_BONUS, DEBUFF_BONUS, THINKING, MAX_DEPTH, type AiLevel } from "../lib/combat/thinkingAi";
import { SWAP_COOLDOWN, maySwap } from "../lib/combat/teamBattle";

const fighter = (id: string, moves: string[]) => buildFighter(CREATURE_BY_ID[id], { melee: 20, ranged: 20, magic: 20 }, { mDef: 5, rDef: 5, magDef: 5 }, moves);
const big = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 1000, hp: 1000 });
const attack = (skillName: string): BattleAction => ({ kind: "attack", skillName });
const swap = (to: number): BattleAction => ({ kind: "swap", to });
afterEach(() => vi.restoreAllMocks());

describe("the thinking AI weighs entry hazards and likely swaps", () => {
  it("a swap onto caltrops costs their entry damage as a share of the team's HP; a Toxic creature ignores a cloud", () => {
    const s = createBattle(
      [big(fighter("cave_bat", ["Strike", "Caltrops"]))],
      [big(fighter("moss_wolf", ["Strike"])), big(fighter("rattlebones", ["Strike"])), big(fighter("rotgut_fly", ["Strike"]))],
    );
    expect(entryCost(s, "B", 1)).toBe(0); // nothing under B yet
    resolveRound(s, { A: attack("Caltrops"), B: attack("Strike") });
    expect(entryCost(s, "B", 1)).toBeCloseTo(0.1 / 3); // 10% of the comer's HP, over a team of 3
    // A cloud under B as well: its first tick counts, unless the comer can't be poisoned.
    s.sides.B.ground = [...(s.sides.B.ground ?? []), { kind: "cloud", move: "Choking Smog", rounds: 5, tick: 0.1, tailMin: 1, tailMax: 3 }];
    expect(entryCost(s, "B", 1)).toBeCloseTo(0.2 / 3);
    expect(entryCost(s, "B", 2)).toBeCloseTo(0.1 / 3); // the Rotgut Fly is Toxic
  });

  it("a hurt foe, or one that swapped lately, looks likely to swap; a foe with no bench never does", () => {
    const s = createBattle(
      [big(fighter("cave_bat", ["Strike"]))],
      [big(fighter("moss_wolf", ["Strike"])), big(fighter("glob", ["Strike"]))],
    );
    expect(foeSwapChance(s, "A")).toBe(0);
    expect(foeSwapChance(s, "B")).toBe(0); // A has nobody benched
    s.sides.B.team[0].hp = 250;
    expect(foeSwapChance(s, "A")).toBeCloseTo(0.35);
    s.sides.B.team[0].hp = 1000;
    resolveRound(s, { A: attack("Strike"), B: swap(1) });
    expect(foeSwapChance(s, "A")).toBeCloseTo(0.35); // swapped this round
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    expect(foeSwapChance(s, "A")).toBeCloseTo(0.35); // and still counts a round later
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    expect(foeSwapChance(s, "A")).toBe(0); // two rounds on, forgotten
  });

  it("the nudges are small next to a win, and the Hard AI still finishes a last foe it can kill", () => {
    expect(HAZARD_LAY_BONUS * 4).toBeLessThan(0.1);
    expect(DEBUFF_BONUS).toBeLessThan(0.1);
    const s = createBattle(
      [big(fighter("cave_bat", ["Strike", "Caltrops", "Cripple"]))],
      [{ ...fighter("moss_wolf", ["Strike"]), maxHp: 1000, hp: 5 }],
    );
    // Their last creature is at 5 HP: any hit wins, and caltrops have nobody left to catch.
    for (let i = 0; i < 5; i++) {
      const a = chooseAiAction(s, "A", "hard");
      expect(a.kind === "attack" && ["Strike", "Cripple"].includes(a.skillName)).toBe(true);
    }
  });

  it("with caltrops under it and nothing to gain, the Hard AI stops swapping for nothing", () => {
    // Two identical Globs on B facing a Cave Bat: swapping gains nothing, and caltrops make it cost.
    const make = () => createBattle(
      [big(fighter("cave_bat", ["Strike", "Caltrops"]))],
      [big(fighter("glob", ["Strike"])), big(fighter("glob", ["Strike"]))],
    );
    let swaps = 0;
    for (let i = 0; i < 12; i++) {
      const s = make();
      resolveRound(s, { A: attack("Caltrops"), B: attack("Strike") });
      if (chooseAiAction(s, "B", "hard").kind === "swap") swaps++;
    }
    expect(swaps).toBeLessThanOrEqual(1);
  });

  it("sees the end of a slow tank race: it swaps out of one it's losing to a teammate that wins it, and stays in one it's winning", () => {
    // (The user, 2026-12-05, after a ranked match: "everyone can see I'd win if we both just spam basic moves", and
    // the rival never swapped.) Armour so heavy each hit chips about 1.4%: the race runs 70 rounds, far past the lookahead.
    const tank = (melee: number) => big(buildFighter(CREATURE_BY_ID.moss_wolf, { melee, ranged: melee, magic: melee }, { mDef: 100, rDef: 100, magDef: 100 }, ["Strike"]));
    const losing = () => createBattle([tank(22)], [tank(20), tank(24)]); // B's tank loses the race slowly; its teammate wins it narrowly
    const winning = () => createBattle([tank(20)], [tank(22), tank(22)]); // B's tank is winning and its teammate's no better: no reason to take a free hit
    let swapsLosing = 0, swapsWinning = 0;
    for (let i = 0; i < 8; i++) {
      if (chooseAiAction(losing(), "B", "hard").kind === "swap") swapsLosing++;
      if (chooseAiAction(winning(), "B", "hard").kind === "swap") swapsWinning++;
    }
    expect(swapsLosing).toBeGreaterThanOrEqual(7);
    expect(swapsWinning).toBeLessThanOrEqual(1);
  });
});

// The user, 2026-12-06, after ranked matches: "constant swapping from the AI... they even wind up a mega smash and
// then swap. They could have hit me for a basic attack and killed me... AI predicts the next move, not 8 ahead, at
// most the 2nd move ahead... lower level AI should swap less."
describe("swapping is the exception, and the AI looks two moves ahead at most", () => {
  const tank = (melee: number) => big(buildFighter(CREATURE_BY_ID.moss_wolf, { melee, ranged: melee, magic: melee }, { mDef: 100, rDef: 100, magDef: 100 }, ["Strike"]));
  const losing = () => createBattle([tank(22)], [tank(20), tank(24)]); // B's tank loses the race slowly; its teammate wins it
  const LEVELS: AiLevel[] = ["easy", "normal", "hard", "master"];
  const swapsOf = (make: () => ReturnType<typeof createBattle>, level: AiLevel, n = 8) => { let k = 0; for (let i = 0; i < n; i++) if (chooseAiAction(make(), "B", level).kind === "swap") k++; return k; };

  it("every level plays out at most two rounds", () => {
    for (const t of Object.values(THINKING)) expect(t.depth).toBeLessThanOrEqual(MAX_DEPTH);
    expect(MAX_DEPTH).toBe(2);
  });

  it("never swaps when its hit knocks the foe out this round, even about to fall itself", () => {
    // The Cave Bat at 1 HP, the Glob at 5; the bat is faster, so the Glob is losing the matchup, but one Strike wins it.
    // (createBattle starts everyone at full: the HP is set after.)
    const make = () => {
      const s = createBattle([big(fighter("cave_bat", ["Strike"]))], [big(fighter("glob", ["Strike"])), big(fighter("moss_wolf", ["Strike"]))]);
      s.sides.A.team[0].hp = 1; s.sides.B.team[0].hp = 5;
      return s;
    };
    expect(maySwap(make(), "B", make().sides.A.team[0])).toBe(false);
    for (const level of LEVELS) expect(swapsOf(make, level, 4)).toBe(0);
  });

  it("wound up for a Mega Smash, it smashes instead of swapping", () => {
    const make = () => {
      const s = createBattle([big(fighter("cave_bat", ["Strike"]))], [big(fighter("moss_wolf", ["Strike", "Mega Smash"])), big(fighter("glob", ["Strike"]))]);
      s.sides.B.team[0].hp = 60; // (losing the matchup)
      s.sides.B.team[0].statuses = [{ id: "charged", rounds: 3, move: "Mega Smash" }];
      return s;
    };
    expect(maySwap(make(), "B", make().sides.A.team[0])).toBe(false);
    for (const level of LEVELS) {
      const a = chooseAiAction(make(), "B", level);
      expect(a).toEqual({ kind: "attack", skillName: "Mega Smash" });
    }
  });

  it(`a creature that came in by choice fights ${SWAP_COOLDOWN} rounds before it may swap again, even losing the race`, () => {
    const soon = () => { const s = losing(); s.round = 10; s.sides.B.lastSwapRound = 10 - (SWAP_COOLDOWN - 1); return s; };
    const later = () => { const s = losing(); s.round = 10; s.sides.B.lastSwapRound = 10 - SWAP_COOLDOWN; return s; };
    for (const level of LEVELS) expect(swapsOf(soon, level, 4)).toBe(0);
    expect(swapsOf(later, "hard")).toBeGreaterThanOrEqual(7);
  });

  it("Normal swaps less than Hard: it stays in a race it's only slowly losing", () => {
    expect(THINKING.normal.swapBelow).toBeLessThan(THINKING.hard.swapBelow);
    expect(swapsOf(losing, "normal")).toBeLessThanOrEqual(1);
    expect(swapsOf(losing, "easy")).toBe(0);
  });
});

// The brain (docs/ai-sim-plan.md phase b): one AI with settings; the four levels are brains with them off.
describe("the brain's settings", () => {
  const seeded = (seed: number) => { let x = seed; return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); };
  const fight = () => createBattle(
    [fighter("cave_bat", ["Strike", "Caltrops", "Divine Strength"]), fighter("moss_wolf", ["Strike"])],
    [fighter("glob", ["Strike", "Nullifying Voice"]), fighter("rattlebones", ["Strike"])],
  );

  it("a level and a brain with its settings, the new ones off, choose alike (the game plays as before)", () => {
    for (const level of ["normal", "hard"] as const) for (let seed = 1; seed <= 4; seed++) {
      vi.spyOn(Math, "random").mockImplementation(seeded(seed));
      const byLevel = chooseAiAction(fight(), "A", level);
      vi.spyOn(Math, "random").mockImplementation(seeded(seed));
      expect(chooseAiAction(fight(), "A", { ...THINKING[level], name: "copy" })).toEqual(byLevel);
    }
  });

  it("with every setting on it still picks a legal action, and never looks past MAX_DEPTH", () => {
    const brain = { ...THINKING.hard, name: "all", depth: 9, readSwap: 1, energy: 1, ladders: 1 };
    for (let i = 0; i < 4; i++) {
      const s = fight(), a = chooseAiAction(s, "A", brain);
      expect(a.kind === "attack" ? s.sides.A.team[0].skills.some((k) => k.name === a.skillName) : a.kind === "swap").toBe(true);
    }
  });

  it("stacked against (a weaken of two steps, or the foe's buff of two) it would swap out to clear it", () => {
    const s = fight(), me = s.sides.A.team[0], them = s.sides.B.team[0];
    expect(stackedAgainst(me, them)).toBe(false);
    me.statuses = [{ id: "weaken", rounds: 3, loss: 0.6, style: "melee", stacks: 2 }];
    expect(stackedAgainst(me, them)).toBe(true);
    me.statuses = [];
    them.statuses = [{ id: "boost", rounds: 3, gain: 1.5, style: "melee", stacks: 2 }];
    expect(stackedAgainst(me, them)).toBe(true);
  });
});

// Brain.discipline (the user's ranked games, 2026-12-14): the rivals' AI.
describe("a disciplined brain fights like a good player", () => {
  const disc = { ...THINKING.hard, name: "disc", discipline: true };
  it("pushes hazards only when there are some under its own field", () => {
    const s = createBattle(
      [big(fighter("crystal_golem", ["Strike", "Force Push"])), big(fighter("glob", ["Strike"]))],
      [big(fighter("cave_bat", ["Strike", "Caltrops"])), big(fighter("moss_wolf", ["Strike"]))],
    );
    for (let i = 0; i < 6; i++) {
      const a = chooseAiAction(s, "A", disc);
      expect(a.kind === "attack" && a.skillName === "Force Push").toBe(false);
    }
  });
  it("stays in a matchup that isn't clearly lost instead of handing over a free hit", () => {
    // Two identical Globs: no swap is ever worth its free hit.
    let swaps = 0;
    for (let i = 0; i < 10; i++) {
      const s = createBattle([big(fighter("cave_bat", ["Strike"]))], [big(fighter("glob", ["Strike"])), big(fighter("glob", ["Strike"]))]);
      if (chooseAiAction(s, "B", disc).kind === "swap") swaps++;
    }
    expect(swaps).toBe(0);
  });
  it("a hurt creature stays in and fights rather than swapping out, unless it's threatened", () => {
    const s = createBattle(
      [big(fighter("dire_wolf", ["Strike"]))],
      [{ ...fighter("dust_sprite", ["Zap"]), maxHp: 1000, hp: 200 }, big(fighter("tunnel_wyrm", ["Strike"]))],
    );
    s.round = 10;
    for (let i = 0; i < 5; i++) expect(chooseAiAction(s, "B", disc).kind).toBe("attack");
  });
  it("never lays a hazard that's already down, nor in front of a creature that has Force Pushed this fight", () => {
    const mixed = { ...disc, name: "mixed", mix: 1 }; // (it would pick anything near the best by chance)
    const s = createBattle(
      [big(fighter("aurelius", ["Shot", "Caltrops"]))],
      [big(fighter("crystal_golem", ["Strike", "Force Push"])), big(fighter("glob", ["Strike"]))],
    );
    resolveRound(s, { A: attack("Caltrops"), B: attack("Strike") });
    for (let i = 0; i < 8; i++) { const a = chooseAiAction(s, "A", mixed); expect(a.kind === "attack" && a.skillName === "Caltrops").toBe(false); }
    resolveRound(s, { A: attack("Shot"), B: attack("Force Push") }); // pushed away: none down now, but this one pushes
    for (let i = 0; i < 8; i++) { const a = chooseAiAction(s, "A", mixed); expect(a.kind === "attack" && a.skillName === "Caltrops").toBe(false); }
  });
  it("mix picks among near-equal options, so it can't be read every time", () => {
    const mixed = { ...disc, name: "mixed", mix: 1 }; // (everything counts as near-equal)
    const s = createBattle([big(fighter("cave_bat", ["Strike", "Smash", "Rush"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) { const a = chooseAiAction(s, "A", mixed); if (a.kind === "attack") seen.add(a.skillName); }
    expect(seen.size).toBeGreaterThan(1);
  });
});
