import { describe, it, expect, vi, afterEach } from "vitest";
import { createBattle, resolveRound, sendInReplacement, activeOf, poisonWith, CRIPPLE, CRIPPLE_ROUNDS, CRIPPLE_ROUNDS_MAX, type BattleAction, type BattleEvent, type Combatant } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { calcDamage } from "../lib/combat/engine";
import { CREATURE_BY_ID, CREATURE_TEMPLATES, MOVE_BY_NAME, SPECIAL_MOVES, RACE_MOVES, LEARNABLE_MOVES, canLearnFromCodex, isRetiredMove, REUSED_NAMES } from "../lib/creatures/creatureData";
import { CODEX_MOVES_2026 } from "../lib/creatures/codexMoves";
import { codexesOfRarity, codexRarityOf } from "../lib/drops";
import { wipeReusedNames } from "../lib/creatures/instance";
import { HYDRA } from "../lib/combat/bossAi";
import { abilityOf } from "../lib/creatures/moveAbility";
import { raceOfMove, raceMultiplier, RACE_EFFECT, MATCH_BONUS } from "../lib/combat/raceChart";

const fighter = (id: string, moves: string[]) => buildFighter(CREATURE_BY_ID[id], { melee: 20, ranged: 20, magic: 20 }, { mDef: 5, rDef: 5, magDef: 5 }, moves);
const big = <T extends { maxHp: number; hp: number }>(f: T) => ({ ...f, maxHp: 999, hp: 999 });
const attack = (skillName: string): BattleAction => ({ kind: "attack", skillName });
const swap = (to: number): BattleAction => ({ kind: "swap", to });
const has = (f: Combatant, id: string) => f.statuses.some((s) => s.id === id);
afterEach(() => vi.restoreAllMocks());

describe("the 2026-11 codex moves: who, what rarity, where they come from", () => {
  it("all 74 are special-move codexes, each with learners, a rarity and a short description", () => {
    expect(CODEX_MOVES_2026).toHaveLength(74); // (+3 healing moves, the user, 2026-12-01; +12, the user, 2026-12-05; +7, the user, 2026-12-13; +11, the user, 2026-12-22)
    for (const m of CODEX_MOVES_2026) {
      expect(SPECIAL_MOVES).toContain(m);
      expect(MOVE_BY_NAME[m.name], m.name).toBe(m);
      expect(codexRarityOf(m.name), m.name).toBe(m.codexRarity);
      expect(codexesOfRarity(m.codexRarity!), m.name).toContain(m.name);
      const learners = CREATURE_TEMPLATES.filter((t) => canLearnFromCodex(t, m.name));
      expect(learners.length, m.name).toBeGreaterThan(0);
      expect(m.desc!.length, m.name).toBeLessThanOrEqual(130);
    }
    // By race and look, not race-locked: the Deep Angler (Underkin) learns Cleansing Water (Geo).
    expect(canLearnFromCodex(CREATURE_BY_ID.deep_angler, "Cleansing Water")).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.moss_wolf, "Cleansing Water")).toBe(false);
  });
  it("every codex move has an ability in a word or two for its snapshot (CodexMove)", () => {
    for (const m of [...SPECIAL_MOVES, ...RACE_MOVES, ...LEARNABLE_MOVES]) {
      const a = abilityOf(m);
      expect(a, m.name).toBeTruthy();
      expect(a!.length, m.name).toBeLessThanOrEqual(16);
    }
    expect(abilityOf(MOVE_BY_NAME["Rabid Bite"])).toBe("Venom");
    expect(abilityOf(MOVE_BY_NAME["Haunting Scream"])).toBe("Scare off");
  });
  it("the older special moves land as their own race (2026-11-13; Dark Seal Divine and Impale Geo from the v2 review, 2026-11-16)", () => {
    expect(["Dark Seal", "Impale", "Pin Down", "Blood Sacrifice"].map((n) => raceOfMove(MOVE_BY_NAME[n]))).toEqual(["undead", "geo", "humanoid", "undead"]); // (Dark Seal Undead since 2026-11-20, the user)
    // Caltrops lands as Humanoid now, and Hobble Hex as neutral (the v2 review).
    expect(raceOfMove(MOVE_BY_NAME.Caltrops)).toBe("humanoid");
    expect(raceOfMove(MOVE_BY_NAME["Hobble Hex"])).toBeUndefined();
    // Underkin beats Toxic: an Underkin move is effective on a Toxic creature, with the own-race bonus for an Underkin.
    expect(raceMultiplier(MOVE_BY_NAME["Vampiric Bite"], { races: ["underkin"] }, { races: ["toxic"] }, "drafted")).toBeCloseTo(RACE_EFFECT.strong * MATCH_BONUS);
  });
  it("Smite and Ambush are the new moves now; an old one in a save is wiped once", () => {
    expect(isRetiredMove("Smite")).toBe(false);
    expect(MOVE_BY_NAME.Smite.effect?.kind).toBe("execute");
    expect(Object.keys(REUSED_NAMES)).toEqual(["Smite", "Ambush", "Hunter's Mark", "Ice Spike", "Backstab", "Judgement"]); // (+3, the user's 2026-12-05 codexes; Judgement 2026-12-22)
    const t = CREATURE_BY_ID.flicker_wisp; // learns the new Smite
    const old = { moves: ["Zap", "Smite", "Blast"], learned: ["Smite"] };
    expect(wipeReusedNames(old, t)).toBe(true);
    expect(old.moves).not.toContain("Smite");
    expect(old.moves).toHaveLength(3);
    expect(old.learned).toEqual([]);
    // Once stamped, a Smite it learns is kept.
    const now = { ...old, moves: [...old.moves, "Smite"] };
    expect(wipeReusedNames(now, t)).toBe(false);
    expect(now.moves).toContain("Smite");
    // A creature stamped with the 2026-11 set keeps its new Smite, and has only the 2026-12 names (an old kit Ice Spike) wiped.
    const between = { moves: ["Zap", "Smite", "Ice Spike"], learned: ["Smite"], codexSet: 1 };
    expect(wipeReusedNames(between, CREATURE_BY_ID.flicker_wisp)).toBe(true);
    expect(between.moves).toContain("Smite");
    expect(between.moves).not.toContain("Ice Spike");
    expect(between.learned).toEqual(["Smite"]);
    expect(between.codexSet).toBe(3);
    // One stamped with set 2 keeps its new Ice Spike, and only an old kit Judgement goes (the 2026-12-22 codex took the name).
    const set2 = { moves: ["Zap", "Ice Spike", "Judgement"], learned: ["Ice Spike"], codexSet: 2 };
    expect(wipeReusedNames(set2, CREATURE_BY_ID.flicker_wisp)).toBe(true);
    expect(set2.moves).toContain("Ice Spike");
    expect(set2.moves).not.toContain("Judgement");
    expect(set2.codexSet).toBe(3);
  });
});

describe("the 2026-11 codex moves in a fight", () => {
  it("Mega Smash winds up (paying), then strikes for 2.5× next turn for free; meanwhile only it or a swap", () => {
    const s = createBattle([big(fighter("ironhide", ["Strike", "Smash", "Mega Smash"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    const me = () => activeOf(s.sides.A);
    resolveRound(s, { A: attack("Mega Smash"), B: attack("Strike") });
    expect(has(me(), "charged")).toBe(true);
    expect(me().energy).toBe(100 - 45 + 30); // (45 energy since the user's option B, 2026-12-21; 55 from Big moves)
    expect(() => resolveRound(s, { A: attack("Smash"), B: attack("Strike") })).toThrow(); // wound up: strike or swap
    const hp = activeOf(s.sides.B).hp, energy = me().energy;
    resolveRound(s, { A: attack("Mega Smash"), B: attack("Strike") });
    expect(hp - activeOf(s.sides.B).hp).toBeGreaterThan(calcDamage(MOVE_BY_NAME.Smash, me(), activeOf(s.sides.B), false).damage * 2);
    expect(me().energy).toBe(Math.min(100, energy + 30));
    expect(has(me(), "charged")).toBe(false);
  });

  it("Smoke Bomb goes first, hits, and swaps out; the one coming in takes their hit", () => {
    const s = createBattle([fighter("flame_imp", ["Zap", "Smoke Bomb"]), big(fighter("ironhide", ["Strike"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s, { A: attack("Smoke Bomb"), B: attack("Strike") });
    expect(s.sides.A.active).toBe(1);
    expect(s.sides.A.team[0].hp).toBe(s.sides.A.team[0].maxHp);
    expect(s.sides.A.team[1].hp).toBeLessThan(999);
  });

  it("Choking Smog: a cloud under the foes for 5–7 rounds; whoever stands in it is poisoned 10% a round, and 1–3 rounds more after; Toxic are immune", () => {
    const s = createBattle([big(fighter("dreadpox", ["Zap", "Choking Smog"]))], [big(fighter("moss_wolf", ["Strike"])), big(fighter("glob", ["Strike"])), big(fighter("rattlebones", ["Strike"]))]);
    resolveRound(s, { A: attack("Choking Smog"), B: attack("Strike") });
    const cloud = s.sides.B.ground?.find((g) => g.kind === "cloud");
    expect(cloud && "rounds" in cloud && cloud.rounds).toBeGreaterThanOrEqual(5);
    expect(s.sides.A.ground ?? []).toEqual([]); // only theirs
    const wolf = s.sides.B.team[0];
    expect(999 - wolf.hp).toBeGreaterThanOrEqual(100); // a tenth of 999, plus the hit
    const before = wolf.hp;
    resolveRound(s, { A: attack("Zap"), B: swap(1) }); // the Glob (Toxic) comes in: immune
    expect(has(s.sides.B.team[1], "poison")).toBe(false);
    // The wolf keeps it on the bench: the round it left is the first of its 1–3 rounds after (so it
    // ticks then), and 0–2 are left. (It used to expect one still left, which a roll of 1 can't give:
    // a quarter of runs failed.)
    expect(before - wolf.hp).toBeGreaterThanOrEqual(100);
    const left = wolf.statuses.find((x) => x.id === "poison")?.rounds ?? 0;
    expect(left).toBeLessThanOrEqual(2);
  });

  it("clouds don't stack; blood under a cloud is soaked up and makes it stronger", () => {
    const s = createBattle([big(fighter("hollow_matriarch", ["Strike", "Haemorrhage"])), big(fighter("dreadpox", ["Zap", "Choking Smog"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(s, { A: attack("Haemorrhage"), B: attack("Strike") });
    expect(s.sides.B.ground?.map((g) => g.kind)).toEqual(["gore"]);
    resolveRound(s, { A: swap(1), B: attack("Strike") });
    resolveRound(s, { A: attack("Choking Smog"), B: attack("Strike") });
    expect(s.sides.B.ground?.map((g) => g.kind)).toEqual(["cloud"]);
    const cloud = s.sides.B.ground![0];
    expect(cloud.kind === "cloud" && cloud.boost).toBe(1.5);
  });

  it("Flame Body burns away only the cloud under its own team; Emulate doubles on a cloud under the target and burns it", () => {
    const s = createBattle([big(fighter("flame_imp", ["Zap", "Flame Body", "Emulate"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    const cloud = { kind: "cloud" as const, move: "x", rounds: 5, tick: 0.1, tailMin: 1, tailMax: 3 };
    s.sides.A.ground = [{ ...cloud }];
    s.sides.B.ground = [{ ...cloud }];
    resolveRound(s, { A: attack("Flame Body"), B: attack("Strike") });
    expect(s.sides.A.ground).toEqual([]);
    expect(s.sides.B.ground?.length).toBe(1);
    const imp = activeOf(s.sides.A), wolf = activeOf(s.sides.B);
    const plain = calcDamage(MOVE_BY_NAME.Emulate, imp, wolf, false).damage;
    vi.spyOn(Math, "random").mockReturnValue(0.5); // (no precise hit, the middle damage roll)
    const hp = wolf.hp;
    resolveRound(s, { A: attack("Emulate"), B: attack("Strike") });
    expect(hp - wolf.hp).toBeGreaterThanOrEqual(plain * 2 - 2 + Math.round(999 * 0.1)); // ×2, and one more tick as it burns
    expect(s.log.some((e) => e.type === "effect" && e.text.includes("goes up in flames"))).toBe(true);
    expect(s.sides.B.ground).toEqual([]);
  });

  it("cripple lasts 3–5 rounds with a 50% stumble (the user, 2026-11-13); Enfeeble a sure 3", () => {
    expect([CRIPPLE_ROUNDS, CRIPPLE_ROUNDS_MAX, CRIPPLE.stumble]).toEqual([3, 5, 0.5]);
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const s = createBattle([big(fighter("thicket_archer", ["Shot", "Bolas Shot"]))], [big(fighter("moss_wolf", ["Strike"]))]);
      resolveRound(s, { A: attack("Bolas Shot"), B: attack("Strike") });
      const c = activeOf(s.sides.B).statuses.find((x) => x.id === "cripple");
      if (c) seen.add(c.rounds);
    }
    expect([...seen].sort()).toEqual([3, 4, 5]); // (after this round's tick: 3–5 more)
    expect(MOVE_BY_NAME.Enfeeble.effect).toMatchObject({ chance: 1, minRounds: 3, maxRounds: 3 });
  });

  it("poison doesn't stack: the one with more left stays", () => {
    const [f] = createBattle([fighter("moss_wolf", ["Strike"])], [fighter("moss_wolf", ["Strike"])]).sides.A.team;
    expect(poisonWith(f, 10, 5)).toBe(true);
    expect(poisonWith(f, 10, 2)).toBe(false);
    expect(poisonWith(f, 30, 2)).toBe(true);
    expect(f.statuses.filter((x) => x.id === "poison")).toEqual([{ id: "poison", rounds: 2, dmg: 30 }]);
  });

  it("Crystal Armour clears its statuses and blocks new ones (and clouds) for 3 rounds", () => {
    const s = createBattle([big(fighter("crystal_golem", ["Strike", "Crystal Armour"]))], [big(fighter("aurelius", ["Shot", "Obsidian Arrows", "Bolas Shot"]))]);
    const golem = activeOf(s.sides.A);
    golem.statuses.push({ id: "venom", rounds: 3, dmg: 5 });
    vi.spyOn(Math, "random").mockReturnValue(0.01);
    resolveRound(s, { A: attack("Crystal Armour"), B: attack("Shot") });
    expect(has(golem, "venom")).toBe(false);
    resolveRound(s, { A: attack("Strike"), B: attack("Obsidian Arrows") });
    resolveRound(s, { A: attack("Strike"), B: attack("Bolas Shot") });
    expect(has(golem, "bleed") || has(golem, "cripple")).toBe(false);
  });

  it("Obsidian Arrows: the target bleeds (6% a round since 2026-11-25) until it leaves the field; Undead don't bleed", () => {
    expect(MOVE_BY_NAME["Obsidian Arrows"].effect).toMatchObject({ kind: "bleed", chance: 1, tick: 0.06 });
    expect(MOVE_BY_NAME["Razor Arrows"].effect).toMatchObject({ kind: "bleed", chance: 0.25, tick: 0.1 });
    const s = createBattle([big(fighter("thicket_archer", ["Shot", "Obsidian Arrows"]))], [big(fighter("moss_wolf", ["Strike"])), big(fighter("rattlebones", ["Strike"]))]);
    resolveRound(s, { A: attack("Obsidian Arrows"), B: attack("Strike") });
    expect(has(s.sides.B.team[0], "bleed")).toBe(true);
    resolveRound(s, { A: attack("Shot"), B: swap(1) });
    expect(has(s.sides.B.team[0], "bleed")).toBe(false);
    resolveRound(s, { A: attack("Obsidian Arrows"), B: attack("Strike") });
    expect(has(s.sides.B.team[1], "bleed")).toBe(false);
  });

  it("Caltrops: each creature that comes in on their side loses 10% of its max HP", () => {
    const s = createBattle([big(fighter("cave_bat", ["Strike", "Caltrops"]))], [big(fighter("moss_wolf", ["Strike"])), big(fighter("glob", ["Strike"]))]);
    resolveRound(s, { A: attack("Caltrops"), B: attack("Strike") });
    resolveRound(s, { A: attack("Strike"), B: swap(1) });
    expect(999 - s.sides.B.team[1].hp).toBeGreaterThanOrEqual(100);
  });

  it("Caltrops is an Epic codex now (the user, 2026-11-24: they last the whole fight); Force Push, its answer, is Rare", () => {
    expect(codexRarityOf("Caltrops")).toBe("epic");
    expect(codexRarityOf("Force Push")).toBe("rare");
    expect(MOVE_BY_NAME["Force Push"]).toMatchObject({ type: "magic", damage: 10, energyCost: 35, race: "geo" }); // (energy: the user's option B, 2026-12-21) // (10 since Big moves, 2026-12-12) // (40 energy since 2026-11-25: it was 60, and went unused)
  });

  it("Force Push: a small hit; the caltrops under your team are hurled at the target for 10% of its max HP and go; the cloud goes; blood stays", () => {
    const s = createBattle([big(fighter("flicker_wisp", ["Zap", "Force Push"]))], [big(fighter("cave_bat", ["Strike", "Caltrops"])), big(fighter("glob", ["Strike"]))]);
    const round = (a: string, b: string) => { s.sides.A.team[0].energy = 100; resolveRound(s, { A: attack(a), B: attack(b) }); };
    const lastHit = () => s.log.filter((e) => e.type === "attack" && e.attacker === "Flicker Wisp").at(-1)! as Extract<BattleEvent, { type: "attack" }>;
    const blood = { kind: "blood" as const, move: "Blood Sacrifice", by: 0, count: 0, tick: 0.05, entry: 0.05, entries: 3, burst: 40, leech: 0.1 };
    // Nothing under A yet: just a weak hit, nothing hurled.
    round("Force Push", "Strike");
    expect(lastHit().armorFx).toBeUndefined();
    expect(lastHit().damage).toBeGreaterThan(0);
    round("Zap", "Caltrops");
    s.sides.A.ground = [...s.sides.A.ground!, { kind: "cloud", move: "Choking Smog", rounds: 5, tick: 0.1, tailMin: 1, tailMax: 3 }];
    expect(s.sides.A.ground.map((g) => g.kind)).toEqual(["caltrops", "cloud"]);
    const before = s.sides.B.team[0].hp;
    round("Force Push", "Strike");
    expect(lastHit().armorFx).toContain("Caltrops hurled back: 100");
    expect(before - s.sides.B.team[0].hp).toBeGreaterThanOrEqual(100);
    expect(s.sides.A.ground).toEqual([]); // caltrops and cloud both gone
    // Blood alone under A: Force Push leaves it, and hurls nothing.
    s.sides.A.ground = [blood];
    round("Force Push", "Strike");
    expect(lastHit().armorFx).toBeUndefined();
    expect(s.sides.A.ground.map((g) => g.kind)).toEqual(["blood"]);
  });

  it("Haunting Scream: 70% they flee for a random teammate (who doesn't act this round); otherwise their attacks are halved", () => {
    const s = createBattle([big(fighter("pale_rider", ["Strike", "Haunting Scream"]))], [big(fighter("moss_wolf", ["Strike"])), big(fighter("glob", ["Strike"]))]);
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const rider = activeOf(s.sides.A);
    s.sides.A.team[0] = { ...rider, weapon: { ...rider.weapon, agil: 50 } }; // goes first
    resolveRound(s, { A: attack("Haunting Scream"), B: attack("Strike") });
    expect(s.sides.B.active).toBe(1);
    expect(s.sides.A.team[0].hp).toBe(999); // the wolf fled before it struck, the Glob doesn't act
  });

  it("Fissure hits every foe on the field, no one on the bench", () => {
    const s = createBattle([big(fighter("tunnel_wyrm", ["Strike", "Fissure"])), big(fighter("moss_wolf", ["Strike"]))], [big(fighter("moss_wolf", ["Strike"])), big(fighter("glob", ["Strike"])), big(fighter("rattlebones", ["Strike"]))], {}, undefined, { pairB: true });
    resolveRound(s, { A: attack("Fissure"), B: attack("Strike") });
    expect(s.sides.B.team[0].hp).toBeLessThan(999);
    expect(s.sides.B.team[1].hp).toBeLessThan(999);
    expect(s.sides.B.team[2].hp).toBe(999);
    expect(s.sides.A.team[1].hp).toBe(999);
  });

  it("Vampiric Bite heals 30% of its damage; Headbutt costs the user 35% of it (20% until 2026-11-25)", () => {
    expect(MOVE_BY_NAME.Headbutt.effect).toMatchObject({ kind: "recoil", share: 0.35 });
    const s = createBattle([big(fighter("deep_angler", ["Strike", "Vampiric Bite"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    activeOf(s.sides.A).hp = 400; // (hurt, with room to heal)
    resolveRound(s, { A: attack("Vampiric Bite"), B: attack("Strike") });
    expect(s.log.some((e) => e.type === "effect" && e.text.startsWith("drains"))).toBe(true);
    const t = createBattle([big(fighter("ironhide", ["Strike", "Headbutt"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    resolveRound(t, { A: attack("Headbutt"), B: attack("Strike") });
    expect(t.log.some((e) => e.type === "effect" && e.text.includes("recoil"))).toBe(true);
    // The hit plays first, then what it sets off.
    const drain = s.log.findIndex((e) => e.type === "effect" && e.text.startsWith("drains"));
    const bite = s.log.findIndex((e) => e.type === "attack" && e.skill.name === "Vampiric Bite");
    expect(bite).toBeLessThan(drain);
    const recoil = t.log.findIndex((e) => e.type === "effect" && e.text.includes("recoil"));
    expect(t.log.findIndex((e) => e.type === "attack" && e.skill.name === "Headbutt")).toBeLessThan(recoil);
  });

  it("the Hydra's breath is a cloud like Choking Smog's: Cleansing Water washes it away", () => {
    const s = createBattle([big(fighter("thunderhead", ["Zap", "Cleansing Water"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    s.sides.A.ground = [{ kind: "cloud", move: "Toxic Breath", rounds: HYDRA.CLOUD_ROUNDS, tick: HYDRA.POISON_TICK, tailMin: 19, tailMax: 19, onEntry: true }];
    activeOf(s.sides.A).statuses.push({ id: "poison", rounds: 19, dmg: 5 });
    resolveRound(s, { A: attack("Cleansing Water"), B: attack("Strike") });
    expect(s.sides.A.ground).toEqual([]);
    expect(has(activeOf(s.sides.A), "poison")).toBe(false);
    sendInReplacement(s, "A", 0); // (nothing to do: no one's down)
  });
});

// The user's healing moves (2026-12-01).
import { FEAST_HEAL, LICK_HEAL, LEACHING_VINES } from "../lib/creatures/codexMoves";
describe("the healing moves (the user, 2026-12-01)", () => {
  const healOf = (s: ReturnType<typeof createBattle>, side: "A" | "B", text: string) =>
    s.log.flatMap((e) => (e.type === "effect" && e.side === side && e.text.includes(text) && "damage" in e ? [e.damage ?? 0] : []));

  it("they're what the user asked for: Leaching Vines ranged Geo, Feast Beast, Lick Wounds a Common Beast utility with a 5-round cooldown; Feast 60 energy (the user, 2026-12-06)", () => {
    expect(MOVE_BY_NAME["Leaching Vines"]).toMatchObject({ type: "ranged", race: "geo", effect: { kind: "lifesteal", share: LEACHING_VINES } });
    expect(MOVE_BY_NAME.Feast).toMatchObject({ type: "melee", race: "beast", damage: 70, energyCost: 45 /* (energy: the user's option B, 2026-12-21) */, effect: { kind: "feast", share: FEAST_HEAL } }); // (70 since Big moves, 2026-12-12)
    expect(MOVE_BY_NAME["Lick Wounds"]).toMatchObject({ race: "beast", codexRarity: "common", cooldown: 5, self: true, damage: 0, effect: { kind: "lick", heal: LICK_HEAL } });
    expect([LEACHING_VINES, FEAST_HEAL, LICK_HEAL]).toEqual([0.3, 0.3, 0.3]);
  });

  it("Leaching Vines: a ranged hit that heals 30% of its damage", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("mole_hag", ["Leaching Vines", "Strike"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    s.sides.A.team[0].hp = 500;
    resolveRound(s, { A: attack("Leaching Vines"), B: attack("Strike") });
    const hit = s.log.find((e): e is Extract<BattleEvent, { type: "attack" }> => e.type === "attack" && e.side === "A")!;
    expect(healOf(s, "A", "drains")).toEqual([Math.round(hit.damage * LEACHING_VINES)]);
  });

  it("Feast: only a knockout heals, 30% of the fallen foe's max HP", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const foe = { ...fighter("moss_wolf", ["Strike"]), maxHp: 400, hp: 400 };
    const s = createBattle([big(fighter("dire_wolf", ["Feast", "Strike"]))], [foe, big(fighter("moss_wolf", ["Strike"]))]);
    s.sides.A.team[0].hp = 300;
    resolveRound(s, { A: attack("Feast"), B: attack("Strike") });
    expect(healOf(s, "A", "feasts")).toEqual([]); // (not knocked out: no heal)
    s.sides.B.team[0].hp = 1;
    const before = s.sides.A.team[0].hp;
    resolveRound(s, { A: attack("Feast"), B: attack("Strike") });
    expect(healOf(s, "A", "feasts")).toEqual([Math.round(400 * FEAST_HEAL)]);
    expect(s.sides.A.team[0].hp).toBeGreaterThan(before);
  });

  it("Lick Wounds: heals 30% of its max HP and stops its bleeding; then 5 rounds to wait", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([big(fighter("moss_wolf", ["Lick Wounds", "Strike"]))], [big(fighter("moss_wolf", ["Strike"]))]);
    const me = s.sides.A.team[0];
    me.hp = 300;
    me.statuses = [{ id: "bleed", rounds: 99, dmg: 20 }];
    resolveRound(s, { A: attack("Lick Wounds"), B: attack("Strike") });
    expect(has(me, "bleed")).toBe(false);
    expect(s.log.some((e) => e.type === "effect" && e.side === "A" && e.text.includes(`+${Math.round(999 * LICK_HEAL)} HP, and the bleeding stops`))).toBe(true);
    expect(() => resolveRound(s, { A: attack("Lick Wounds"), B: attack("Strike") })).toThrow(); // cooling down
    expect(abilityOf(MOVE_BY_NAME["Lick Wounds"])).toBe("Heal");
    expect(abilityOf(MOVE_BY_NAME.Feast)).toBe("Feast");
  });
});
