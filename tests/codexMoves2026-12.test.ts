// The user's 2026-12-05 codex moves (lib/creatures/codexMoves.ts; how they play: lib/combat/battle.ts), and the
// Barrage → Bombard rename that came with them (the Humanoid race move gave its name to the new codex).
import { describe, it, expect, vi, afterEach } from "vitest";
import { createBattle, resolveRound, activeOf, type BattleAction, type BattleEvent, type Combatant } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { calcDamage, effectiveStats, rollDamage, PRECISE_IGNORE } from "../lib/combat/engine";
import { CREATURE_BY_ID, MOVE_BY_NAME, RACE_MOVES, SPECIAL_MOVES, RENAMED_ONCE, MOVE_SET, canLearnFromCodex } from "../lib/creatures/creatureData";
import { BACKSTAB_MULT, BARRAGE_ODDS, FROST_ARMOUR, HUNTERS_MARK, RECKLESS_SWING } from "../lib/creatures/codexMoves";
import { codexRarityOf } from "../lib/drops";
import { moveFx } from "../lib/fx/moveFx";
import { abilityOf } from "../lib/creatures/moveAbility";
import type { SoulStoneKey } from "../lib/creatures/soulStones";

const fighter = (id: string, moves: string[], stone?: SoulStoneKey) =>
  ({ ...buildFighter(CREATURE_BY_ID[id], { melee: 20, ranged: 20, magic: 20 }, { mDef: 5, rDef: 5, magDef: 5 }, moves), ...(stone ? { soulStone: stone } : {}) });
const big = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 999, hp: 999 });
const attack = (skillName: string): BattleAction => ({ kind: "attack", skillName });
const swap = (to: number): BattleAction => ({ kind: "swap", to });
const has = (f: Combatant, id: string) => f.statuses.some((s) => s.id === id);
const hits = (log: BattleEvent[], attacker: string) => log.filter((e): e is Extract<BattleEvent, { type: "attack" }> => e.type === "attack" && e.attacker === attacker);
const texts = (log: BattleEvent[]) => log.filter((e): e is Extract<BattleEvent, { type: "effect" }> => e.type === "effect").map((e) => e.text);
afterEach(() => vi.restoreAllMocks());

const NEW = ["Reckless Swing", "Barrage", "Hunter's Mark", "Hail of Blades", "Roar", "Ice Spike", "Reflect", "Sun Blaze", "Frost Armour", "Soul Swap", "Backstab", "Brittle Snap"];

describe("the 2026-12 codex moves: who, what rarity", () => {
  it("are twelve special-move codexes at the user's rarities, each with learners, an ability word and an effect", () => {
    const rarity: Record<string, string> = { "Reckless Swing": "uncommon", Barrage: "rare", "Hunter's Mark": "common", "Hail of Blades": "rare", Roar: "common", "Ice Spike": "uncommon",
      Reflect: "rare", "Sun Blaze": "rare" /* (epic until 2026-12-12: the user swapped it with Mega Smash) */, "Frost Armour": "common", "Soul Swap": "epic", Backstab: "common", "Brittle Snap": "uncommon" };
    for (const n of NEW) {
      const m = MOVE_BY_NAME[n];
      expect(SPECIAL_MOVES, n).toContain(m);
      expect(codexRarityOf(n), n).toBe(rarity[n]);
      expect(m.learners!.length, n).toBeGreaterThan(0);
      expect(abilityOf(m), n).toBeTruthy();
      expect(moveFx(m).fx, n).toBeTruthy();
    }
    // The user's ticks: a Gloom Gnome reads Backstab and Reflect, not Barrage; a Thicket Archer reads Barrage.
    expect(canLearnFromCodex(CREATURE_BY_ID.gloom_gnome, "Backstab")).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.gloom_gnome, "Barrage")).toBe(false);
    expect(canLearnFromCodex(CREATURE_BY_ID.thicket_archer, "Barrage")).toBe(true);
  });

  it("Bombard is the Humanoid race move that was Barrage; Barrage is the new Rare codex; the rename is read once by a save's moveSet", () => {
    expect(RACE_MOVES.find((m) => m.name === "Bombard")?.effect?.kind).toBe("barrage");
    expect(RACE_MOVES.some((m) => m.name === "Barrage")).toBe(false);
    expect(MOVE_BY_NAME.Barrage.effect?.kind).toBe("multihit");
    expect(RENAMED_ONCE).toEqual({ Barrage: "Bombard" });
    expect(MOVE_SET).toBe(1);
  });
});

describe("the 2026-12 codex moves in a fight", () => {
  it("Reckless Swing: 70% to land for 1.5×; a miss costs it half of what the swing would have done", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.9); // (≥ 0.7: a miss; no precise)
    const s = createBattle([big(fighter("moss_wolf", ["Strike", "Reckless Swing"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s, { A: attack("Reckless Swing"), B: attack("Strike") });
    const me = activeOf(s.sides.A), them = activeOf(s.sides.B);
    expect(hits(s.log, me.name)[0].missed).toBe(true);
    expect(them.hp).toBe(999);
    const would = calcDamage(MOVE_BY_NAME["Reckless Swing"], me, them, false, PRECISE_IGNORE, rollDamage()).damage;
    expect(999 - me.hp - hits(s.log, them.name)[0].damage).toBe(Math.max(1, Math.round(would * RECKLESS_SWING.selfShare)));
    expect(texts(s.log).some((t) => t.includes("swings wide"))).toBe(true);
    vi.spyOn(Math, "random").mockReturnValue(0.5); // (< 0.7: it lands)
    const s2 = createBattle([big(fighter("moss_wolf", ["Strike", "Reckless Swing"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s2, { A: attack("Reckless Swing"), B: attack("Strike") });
    const h = hits(s2.log, activeOf(s2.sides.A).name)[0];
    expect(h.missed).toBe(false);
    expect(h.damage).toBeGreaterThan(calcDamage(MOVE_BY_NAME.Strike, activeOf(s2.sides.A), activeOf(s2.sides.B), false).damage);
    expect(RECKLESS_SWING.hit).toBe(0.7);
  });

  it("Barrage: 3 hits, then a 4th, 5th, 6th and 7th each rolled in turn (stopping at the first miss); Hail of Blades 2 to 5", () => {
    expect(BARRAGE_ODDS).toEqual([0.5, 0.3, 0.1, 0.05]);
    vi.spyOn(Math, "random").mockReturnValue(0.01); // every roll succeeds
    const s = createBattle([big(fighter("thicket_archer", ["Shot", "Barrage"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s, { A: attack("Barrage"), B: attack("Strike") });
    expect(hits(s.log, activeOf(s.sides.A).name)).toHaveLength(7);
    expect(activeOf(s.sides.A).energy).toBe(100 - 45 + 30); // (paid once; 45 energy since the user's option B, 2026-12-21)
    vi.spyOn(Math, "random").mockReturnValue(0.6); // the 4th fails (0.6 ≥ 0.5): 3 hits
    const s2 = createBattle([big(fighter("thicket_archer", ["Shot", "Barrage"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s2, { A: attack("Barrage"), B: attack("Strike") });
    expect(hits(s2.log, activeOf(s2.sides.A).name)).toHaveLength(3);
    vi.spyOn(Math, "random").mockReturnValue(0.2); // the 4th lands (0.2 < 0.5), the 5th fails (0.2 ≥ 0.3... no: 0.2 < 0.3 lands), the 6th fails (0.2 ≥ 0.1): 5 hits
    const s3 = createBattle([big(fighter("thicket_archer", ["Shot", "Barrage"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s3, { A: attack("Barrage"), B: attack("Strike") });
    expect(hits(s3.log, activeOf(s3.sides.A).name)).toHaveLength(5);
    // Hail of Blades: any count from 2 to 5.
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const h = createBattle([big(fighter("veilstalker", ["Strike", "Hail of Blades"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(h, { A: attack("Hail of Blades"), B: attack("Strike") });
    expect(hits(h.log, activeOf(h.sides.A).name)).toHaveLength(5);
    vi.spyOn(Math, "random").mockReturnValue(0);
    const h2 = createBattle([big(fighter("veilstalker", ["Strike", "Hail of Blades"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(h2, { A: attack("Hail of Blades"), B: attack("Strike") });
    expect(hits(h2.log, activeOf(h2.sides.A).name)).toHaveLength(2);
  });

  it("a flurry stops when the target falls (one faint, no hits on the fallen)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.01);
    const s = createBattle([big(fighter("thicket_archer", ["Shot", "Barrage"]))], [{ ...fighter("dust_sprite", ["Zap"]), hp: 2, maxHp: 50 }, big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s, { A: attack("Barrage"), B: attack("Zap") });
    expect(hits(s.log, activeOf(s.sides.A).name)).toHaveLength(1);
    expect(s.log.filter((e) => e.type === "faint")).toHaveLength(1);
  });

  it("Hunter's Mark: Humanoid hits on the marked target do +25% for 5 rounds (3 on a boss); it goes when the target leaves the field", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("thicket_archer", ["Shot", "Hunter's Mark"]))], [big(fighter("rust_beetle", ["Strike"])), big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s, { A: attack("Shot"), B: attack("Strike") });
    const plain = hits(s.log, activeOf(s.sides.A).name)[0].damage;
    resolveRound(s, { A: attack("Hunter's Mark"), B: attack("Strike") });
    const target = activeOf(s.sides.B);
    expect(has(target, "marked")).toBe(true);
    expect(target.statuses.find((st) => st.id === "marked")!.rounds).toBe(HUNTERS_MARK.rounds); // (5 after this round's tick)
    resolveRound(s, { A: attack("Shot"), B: attack("Strike") });
    const marked = hits(s.log, activeOf(s.sides.A).name).at(-1)!;
    expect(marked.damage).toBe(Math.round(plain * (1 + HUNTERS_MARK.bonus)));
    expect(marked.armorFx).toContain("Hunter's Mark");
    resolveRound(s, { A: attack("Shot"), B: swap(1) });
    expect(has(s.sides.B.team[0], "marked")).toBe(false);
    // A non-Humanoid hit gets nothing from it.
    const w = createBattle([big(fighter("moss_wolf", ["Strike"])), big(fighter("thicket_archer", ["Shot", "Hunter's Mark"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(w, { A: attack("Strike"), B: attack("Strike") });
    const before = hits(w.log, activeOf(w.sides.A).name)[0].damage;
    resolveRound(w, { A: swap(1), B: attack("Strike") });
    resolveRound(w, { A: attack("Hunter's Mark"), B: attack("Strike") });
    resolveRound(w, { A: swap(0), B: attack("Strike") });
    resolveRound(w, { A: attack("Strike"), B: attack("Strike") });
    expect(hits(w.log, w.sides.A.team[0].name).at(-1)!.damage).toBe(before);
    expect(HUNTERS_MARK.bossRounds).toBe(3);
  });

  it("Roar: the target's attacks are halved for 2–4 rounds; 5-round cooldown; the longer of two weakens stays", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99); // (the longest roll: 4 rounds)
    const s = createBattle([big(fighter("moss_wolf", ["Strike", "Roar"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    const plain = hits(s.log, activeOf(s.sides.B).name)[0].damage;
    resolveRound(s, { A: attack("Roar"), B: attack("Strike") });
    const w = activeOf(s.sides.B).statuses.find((st) => st.id === "weaken")!;
    expect(w.rounds).toBe(4); expect(w.loss).toBeCloseTo(0.4); expect(w.style).toBeUndefined(); // (the debuff ladder's first step, 60% left, since 2026-12-12)
    expect(activeOf(s.sides.A).cooldowns?.Roar).toBe(5);
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    expect(hits(s.log, activeOf(s.sides.B).name).at(-1)!.damage).toBeLessThan(plain);
    expect(() => resolveRound(s, { A: attack("Roar"), B: attack("Strike") })).toThrow(); // (on cooldown)
    vi.spyOn(Math, "random").mockReturnValue(0); // (a 2-round roar can't shorten the one still running)
    const s2 = createBattle([big(fighter("moss_wolf", ["Strike", "Roar"])), big(fighter("gutsnout", ["Strike", "Roar"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    resolveRound(s2, { A: attack("Roar"), B: attack("Strike") });
    resolveRound(s2, { A: swap(1), B: attack("Strike") });
    vi.spyOn(Math, "random").mockReturnValue(0);
    resolveRound(s2, { A: attack("Roar"), B: attack("Strike") });
    expect(activeOf(s2.sides.B).statuses.find((st) => st.id === "weaken")!.rounds).toBe(2); // (4, less the two rounds since)
  });

  it("Ice Spike is a plain 25-power hit for 40 energy; Sun Blaze winds up then strikes for 3×", () => {
    expect(MOVE_BY_NAME["Ice Spike"]).toMatchObject({ damage: 60, energyCost: 35, type: "ranged", race: "geo" }); // (energy: the user's option B, 2026-12-21) // (Big moves, 2026-12-12: 25 before)
    expect(MOVE_BY_NAME["Ice Spike"].effect).toBeUndefined();
    expect(MOVE_BY_NAME["Sun Blaze"]).toMatchObject({ damage: 140, energyCost: 40, effect: { kind: "charge" } }); // (Big moves: its ×3 folded into 140) (energy: the user's option B, 2026-12-21)
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("flame_imp", ["Zap", "Sun Blaze"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s, { A: attack("Sun Blaze"), B: attack("Strike") });
    expect(has(activeOf(s.sides.A), "charged")).toBe(true);
    expect(activeOf(s.sides.B).hp).toBe(999);
    resolveRound(s, { A: attack("Sun Blaze"), B: attack("Strike") });
    expect(999 - activeOf(s.sides.B).hp).toBeGreaterThan(calcDamage(MOVE_BY_NAME.Zap, activeOf(s.sides.A), activeOf(s.sides.B), false).damage * 2.5);
  });

  it("Reflect goes first; the statuses aimed at it this round land on their sender; a cloud's breath goes to the foe", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    // A slow Crystalback reflects; the archer's sure bleed (Obsidian Arrows) comes back on the archer.
    const s = createBattle([big(fighter("crystalback", ["Zap", "Reflect"]))], [big(fighter("thicket_archer", ["Shot", "Obsidian Arrows"]))]);
    resolveRound(s, { A: attack("Reflect"), B: attack("Obsidian Arrows") });
    const me = activeOf(s.sides.A), them = activeOf(s.sides.B);
    expect(has(me, "bleed")).toBe(false);
    expect(has(them, "bleed")).toBe(true);
    expect(texts(s.log).some((t) => t.includes("reflects it"))).toBe(true);
    expect(has(me, "reflect")).toBe(false); // (this round only)
    expect(me.cooldowns?.Reflect).toBe(3);
    // Order: the reflect was logged before the arrows, though the beetle is slower.
    const order = s.log.map((e) => (e.type === "effect" && e.text.startsWith("uses Reflect") ? "R" : e.type === "attack" ? "A" : "")).filter(Boolean);
    expect(order[0]).toBe("R");
    // A poison cloud under it: the breath goes to the foe in front.
    const c = createBattle([big(fighter("crystalback", ["Zap", "Reflect"]))], [big(fighter("the_watcher", ["Zap", "Choking Smog"]))]); // (a Toxic caster couldn't be poisoned back)
    resolveRound(c, { A: attack("Zap"), B: attack("Choking Smog") });
    expect(has(activeOf(c.sides.A), "poison")).toBe(true);
    activeOf(c.sides.A).statuses = activeOf(c.sides.A).statuses.filter((st) => st.id !== "poison");
    resolveRound(c, { A: attack("Reflect"), B: attack("Zap") });
    expect(has(activeOf(c.sides.A), "poison")).toBe(false);
    expect(has(activeOf(c.sides.B), "poison")).toBe(true);
  });

  it("Frost Armour: defences +50% for 2 rounds, then the armour shatters on the foe; swapping out loses it", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("rust_beetle", ["Strike", "Frost Armour"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    const plain = hits(s.log, activeOf(s.sides.B).name)[0].damage;
    const bare = effectiveStats(activeOf(s.sides.A)).mdef;
    resolveRound(s, { A: attack("Frost Armour"), B: attack("Strike") });
    const me = activeOf(s.sides.A);
    expect(has(me, "frost")).toBe(true);
    expect(effectiveStats(me).mdef).toBeCloseTo(bare * (1 + FROST_ARMOUR.guard));
    expect(hits(s.log, activeOf(s.sides.B).name).at(-1)!.damage).toBeLessThan(plain);
    expect(texts(s.log).some((t) => t.includes("cut by the shards"))).toBe(false);
    const hp = activeOf(s.sides.B).hp;
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") }); // (the 2nd guarded round: it shatters at the end)
    expect(has(activeOf(s.sides.A), "frost")).toBe(false);
    expect(texts(s.log).some((t) => t.includes("cut by the shards"))).toBe(true);
    expect(activeOf(s.sides.B).hp).toBeLessThan(hp - hits(s.log, activeOf(s.sides.A).name).at(-1)!.damage);
    expect(me.cooldowns?.["Frost Armour"]).toBe(4);
    // Swapped out before it shatters: nothing.
    const w = createBattle([big(fighter("rust_beetle", ["Strike", "Frost Armour"])), big(fighter("moss_wolf", ["Strike"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(w, { A: attack("Frost Armour"), B: attack("Strike") });
    resolveRound(w, { A: swap(1), B: attack("Strike") });
    expect(has(w.sides.A.team[0], "frost")).toBe(false);
    expect(texts(w.log).some((t) => t.includes("cut by the shards"))).toBe(false);
  });

  it("Soul Swap trades the two creatures' soul stones for the fight (one with none gives nothing; neither: no trade)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("the_watcher", ["Zap", "Soul Swap"], "perfectionist"))], [big(fighter("ironhide", ["Strike"], "reckless"))]);
    resolveRound(s, { A: attack("Soul Swap"), B: attack("Strike") });
    expect(activeOf(s.sides.A).soulStone).toBe("reckless");
    expect(activeOf(s.sides.B).soulStone).toBe("perfectionist");
    expect(texts(s.log).some((t) => t.includes("trades soul stones"))).toBe(true);
    resolveRound(s, { A: attack("Soul Swap"), B: attack("Strike") }); // (back again)
    expect(activeOf(s.sides.A).soulStone).toBe("perfectionist");
    const n = createBattle([big(fighter("the_watcher", ["Zap", "Soul Swap"]))], [big(fighter("ironhide", ["Strike"], "reckless"))]);
    resolveRound(n, { A: attack("Soul Swap"), B: attack("Strike") });
    expect(activeOf(n.sides.A).soulStone).toBe("reckless");
    expect(activeOf(n.sides.B).soulStone).toBeUndefined();
    const z = createBattle([big(fighter("the_watcher", ["Zap", "Soul Swap"]))], [big(fighter("ironhide", ["Strike"]))]);
    resolveRound(z, { A: attack("Soul Swap"), B: attack("Strike") });
    expect(texts(z.log).some((t) => t.includes("trades soul stones"))).toBe(false);
  });

  it("Backstab strikes the one swapping out before it goes, 2.5×, and doesn't attack again that round; a plain hit otherwise", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("cave_bat", ["Strike", "Backstab"]))], [big(fighter("rust_beetle", ["Strike"])), big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s, { A: attack("Backstab"), B: attack("Strike") });
    const plain = hits(s.log, activeOf(s.sides.A).name)[0];
    expect(plain.armorFx).toBeUndefined();
    resolveRound(s, { A: attack("Backstab"), B: swap(1) });
    const mine = hits(s.log, activeOf(s.sides.A).name);
    expect(mine).toHaveLength(2); // (one strike this round, not two)
    const stab = mine[1];
    expect(stab.target).toBe(s.sides.B.team[0].name);
    expect(stab.armorFx).toContain("×3"); // (×2.5 till Big moves, 2026-12-12)
    expect(stab.damage).toBe(Math.round(calcDamage(MOVE_BY_NAME.Backstab, activeOf(s.sides.A), s.sides.B.team[0], false).damage * BACKSTAB_MULT));
    expect(s.sides.B.active).toBe(1); // (the swap still happened)
    expect(s.sides.B.team[1].hp).toBe(999); // (the newcomer wasn't hit)
    expect(activeOf(s.sides.A).energy).toBe(100); // (20 paid, 30 back, each round)
  });

  it("Brittle Snap: the next melee hit on the target does +50% and clears it; a magic hit leaves it", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("hexed_puppet", ["Strike", "Zap", "Brittle Snap"]))], [big(fighter("rust_beetle", ["Strike"]))]);
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    const plain = hits(s.log, activeOf(s.sides.A).name)[0].damage;
    resolveRound(s, { A: attack("Brittle Snap"), B: attack("Strike") });
    expect(has(activeOf(s.sides.B), "brittle")).toBe(true);
    resolveRound(s, { A: attack("Zap"), B: attack("Strike") });
    expect(has(activeOf(s.sides.B), "brittle")).toBe(true);
    resolveRound(s, { A: attack("Strike"), B: attack("Strike") });
    const shattered = hits(s.log, activeOf(s.sides.A).name).at(-1)!;
    expect(shattered.damage).toBe(Math.round(plain * 1.5));
    expect(shattered.armorFx).toContain("Brittle");
    expect(has(activeOf(s.sides.B), "brittle")).toBe(false);
  });
});
