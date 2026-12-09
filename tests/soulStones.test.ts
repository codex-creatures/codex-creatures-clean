import { describe, it, expect, vi, afterEach } from "vitest";
import { CREATURE_BY_ID as LIVE_BY_ID, PRE_V2_SPECIES, CREATURES_BY_RARITY, SPECIAL_MOVES, RACE_MOVES, LEARNABLE_MOVES } from "../lib/creatures/creatureData";
// Battle mechanics tests use the older species, with the moves they were written with.
const CREATURE_BY_ID = { ...LIVE_BY_ID, ...PRE_V2_SPECIES };
import { buildFighter } from "../lib/combat/loadout";
import { createBattle, resolveRound, activeOf, isCrippled, isUtilityMove, turnPriority, burnImmune, type BattleEvent } from "../lib/combat/battle";
import { MOVE_BY_NAME } from "../lib/creatures/creatureData";
import { MAX_ENERGY, ENERGY_REGEN } from "../lib/combat/engine";
import type { Fighter } from "../lib/combat/engine";
import {
  POOLS, SOUL_STONE_CHANCE, TOXIC_SKIN, REVITALISE_HEAL, PERFECTIONIST_STEP, SPIKED_REFLECT, INNER_FIRE_HEAL, RECKLESS_MULT, ENERGIZED_START, ABSORBENT_MULT, FIRE_MOVES,
  rollSoulStone, soulStoneOf, stonesFor, type SoulStoneKey,
} from "../lib/creatures/soulStones";
import { makeCreatureDrop, summonFromCards } from "../lib/creatures/summon";
import { rollCreature } from "../lib/creatures/creatureRoll";
import { makeEnemy, enemyFighter } from "../lib/dungeon/run";

afterEach(() => vi.restoreAllMocks());

const with_ = (f: Fighter, soulStone?: SoulStoneKey): Fighter => (soulStone ? { ...f, soulStone } : f);
const attacks = (log: BattleEvent[], side: "A" | "B") => log.filter((e): e is Extract<BattleEvent, { type: "attack" }> => e.type === "attack" && e.side === side);

describe("who gets a soul stone", () => {
  it("only Rare or better, every one of those has a pool to roll from (the user's picks, 2026-12-01: mostly 2 to 4), and nothing else does", () => {
    for (const r of ["common", "uncommon"] as const) for (const t of CREATURES_BY_RARITY[r]) expect(stonesFor(t.id)).toEqual([]);
    const bad = (["rare", "epic", "legendary"] as const).flatMap((r) => CREATURES_BY_RARITY[r].filter((t) => {
      const p = stonesFor(t.id);
      return p.length < 1 || p.length > 5 || new Set(p).size !== p.length || p.some((k) => !SOUL_STONE_KEYS.includes(k));
    }).map((t) => t.id));
    expect(bad).toEqual([]);
    // Every stone is in some pool, so each can be born with.
    expect(SOUL_STONE_KEYS.filter((k) => !Object.values(POOLS).some((p) => p.includes(k)))).toEqual([]);
    const rarePlus = new Set((["rare", "epic", "legendary"] as const).flatMap((r) => CREATURES_BY_RARITY[r].map((t) => t.id)));
    for (const id of Object.keys(POOLS)) expect(rarePlus.has(id)).toBe(true);
  });

  it("Rare 25%, Epic 60%, Legendary always, from the species' pool", () => {
    const n = 4000;
    for (const [id, chance] of [["aurelius", SOUL_STONE_CHANCE.rare], ["dire_wolf", SOUL_STONE_CHANCE.epic], ["ironhide", SOUL_STONE_CHANCE.legendary]] as const) {
      const got = Array.from({ length: n }, () => rollSoulStone(CREATURE_BY_ID[id]));
      expect(got.filter(Boolean).length / n).toBeCloseTo(chance!, 1);
      for (const s of got) if (s) expect(POOLS[id]).toContain(s);
    }
    expect(SOUL_STONE_CHANCE).toEqual({ rare: 0.25, epic: 0.6, legendary: 1 });
  });

  it("new creatures and cards are rolled with theirs (null: none)", () => {
    const d = makeCreatureDrop(CREATURE_BY_ID.sylvaran, "card", "");
    expect(POOLS.sylvaran).toContain(d.soulStone);
    expect(makeCreatureDrop(CREATURE_BY_ID[CREATURES_BY_RARITY.common[0].id], "creature", "").soulStone).toBeNull();
  });

  it("an old creature gets the same roll every time it's loaded, and a rolled one keeps its own", () => {
    const old = { id: "an-old-creature-id" };
    const first = soulStoneOf(old, CREATURE_BY_ID.ironhide);
    expect(first).not.toBeNull(); // (Legendary: always)
    for (let i = 0; i < 5; i++) expect(soulStoneOf(old, CREATURE_BY_ID.ironhide)).toBe(first);
    expect(soulStoneOf({ id: "x", soulStone: null }, CREATURE_BY_ID.ironhide)).toBeNull();
    expect(soulStoneOf({ id: "x", soulStone: "trickster" }, CREATURE_BY_ID.ironhide)).toBe("trickster");
  });

  it("summoning from a card keeps its stone", () => {
    const t = CREATURE_BY_ID.void_serpent;
    const cards = Array.from({ length: 3 }, () => makeCreatureDrop(t, "card", "", { ...rollCreature(t), soulStone: "trickster" }));
    expect(summonFromCards(cards, cards[1].id).soulStone).toBe("trickster");
  });
});

describe("enemies' soul stones", () => {
  it("enemies roll them at the usual rates, and fight with them", () => {
    const n = 2000;
    const legends = Array.from({ length: 200 }, () => makeEnemy("legendary", "common", []));
    for (const e of legends) {
      expect(POOLS[e.creatureId]).toContain(e.soulStone);
      expect(enemyFighter(e).soulStone).toBe(e.soulStone);
    }
    const epics = Array.from({ length: n }, () => makeEnemy("epic", "common", []));
    expect(epics.filter((e) => e.soulStone).length / n).toBeCloseTo(SOUL_STONE_CHANCE.epic!, 1);
    for (const e of Array.from({ length: 300 }, () => makeEnemy("common", "common", []))) {
      expect(e.soulStone).toBeUndefined();
      expect(enemyFighter(e).soulStone).toBeUndefined();
    }
  });
});

describe("soul stones in battle", () => {
  const brute = (stone?: SoulStoneKey, agility = 0) => with_(buildFighter(CREATURE_BY_ID.ironhide, { melee: 40, hp: 900, agility }, undefined, ["Slash", "Crush"]), stone);
  const wall = (stone?: SoulStoneKey, moves = ["Jab"]) => with_(buildFighter(CREATURE_BY_ID.crystal_golem, undefined, { hp: 900 }, moves), stone);

  it("Toxic Skin: a melee hit can poison the attacker for 3–5 turns, ticking on the bench too, and a new one replaces it", () => {
    const s = createBattle([brute(), brute()], [wall("toxic_skin")]);
    vi.spyOn(Math, "random").mockReturnValue(0); // every roll succeeds: poisoned for the shortest time (3)
    resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "attack", skillName: "Jab" } });
    const me = activeOf(s.sides.A);
    const poison = me.statuses.find((x) => x.id === "poison");
    expect(poison).toMatchObject({ dmg: Math.round(me.maxHp * TOXIC_SKIN.tick) });
    expect(s.log.some((e) => e.type === "effect" && e.kind === "poison")).toBe(true); // ticked this round
    // Swapped out, it keeps ticking on the bench.
    const hp = s.sides.A.team[0].hp;
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Jab" } });
    expect(s.sides.A.team[0].hp).toBe(hp - poison!.dmg!);
    vi.restoreAllMocks();
    // A 5-turn roll on the next hit replaces what's left.
    vi.spyOn(Math, "random").mockReturnValue(0.4); // 0.4 < 50%, and 3 + floor(0.4 × 3) = 4 turns
    resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "attack", skillName: "Jab" } });
    expect(activeOf(s.sides.A).statuses.find((x) => x.id === "poison")?.rounds).toBe(4 - 1); // (one tick already)
  });

  it("Toxic Skin ignores ranged and magic hits", () => {
    const archer = buildFighter(CREATURE_BY_ID.sylvaran, { ranged: 40, hp: 900 }, undefined, ["Piercing Shot"]);
    const s = createBattle([archer], [wall("toxic_skin")]);
    vi.spyOn(Math, "random").mockReturnValue(0);
    resolveRound(s, { A: { kind: "attack", skillName: "Piercing Shot" }, B: { kind: "attack", skillName: "Jab" } });
    expect(activeOf(s.sides.A).statuses.some((x) => x.id === "poison")).toBe(false);
  });

  it("Haunting Presence: the first creature out can strike fear, and the foe loses its attack (no energy spent)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const s = createBattle([wall("haunting_presence")], [brute()]);
    expect(activeOf(s.sides.B).statuses.some((x) => x.id === "fear")).toBe(true);
    resolveRound(s, { A: { kind: "attack", skillName: "Jab" }, B: { kind: "attack", skillName: "Crush" } });
    expect(attacks(s.log, "B")).toHaveLength(0);
    expect(activeOf(s.sides.B).energy).toBe(100);
    expect(activeOf(s.sides.B).statuses.some((x) => x.id === "fear")).toBe(false); // used up
  });

  it("Haunting Presence: swapping it in can stop the attack coming that same turn", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99); // no fear at the start
    const s = createBattle([wall(), wall("haunting_presence")], [brute()]);
    expect(activeOf(s.sides.B).statuses).toEqual([]);
    vi.restoreAllMocks();
    vi.spyOn(Math, "random").mockReturnValue(0);
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Crush" } });
    expect(attacks(s.log, "B")).toHaveLength(0);
    expect(s.log.filter((e) => e.type === "effect" && e.kind === "fear")).toHaveLength(1); // only when it bites, not when struck
  });

  it("Haunting Presence fails 75% of the time", () => {
    let feared = 0;
    for (let i = 0; i < 2000; i++) if (activeOf(createBattle([wall("haunting_presence")], [brute()]).sides.B).statuses.length) feared++;
    expect(feared / 2000).toBeCloseTo(0.25, 1);
  });

  it("Unstoppable Force: can't be crippled", () => {
    const crippler = buildFighter(CREATURE_BY_ID.ironhide, { melee: 40, hp: 900 }, undefined, ["Cripple"]);
    vi.spyOn(Math, "random").mockReturnValue(0);
    const plain = createBattle([crippler], [wall()]);
    resolveRound(plain, { A: { kind: "attack", skillName: "Cripple" }, B: { kind: "attack", skillName: "Jab" } });
    expect(isCrippled(activeOf(plain.sides.B))).toBe(true);
    const s = createBattle([crippler], [wall("unstoppable_force")]);
    resolveRound(s, { A: { kind: "attack", skillName: "Cripple" }, B: { kind: "attack", skillName: "Jab" } });
    expect(isCrippled(activeOf(s.sides.B))).toBe(false);
  });

  it("Perfectionist: each use of the same move in a row hits 10% harder, and a new move starts again", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5); // no precise hits, no damage spread
    const run = (stone?: SoulStoneKey) => {
      const s = createBattle([brute(stone)], [wall()]);
      for (let i = 0; i < 4; i++) resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "attack", skillName: "Jab" } });
      resolveRound(s, { A: { kind: "attack", skillName: "Crush" }, B: { kind: "attack", skillName: "Jab" } });
      return attacks(s.log, "A").map((e) => e.damage);
    };
    const plain = run(), perfect = run("perfectionist");
    for (let i = 0; i < 4; i++) expect(perfect[i]).toBe(Math.round(plain[i] * (1 + PERFECTIONIST_STEP) ** i));
    expect(perfect[4]).toBe(plain[4]); // Crush: a new run
  });

  it("Trickster: every utility move (no damage) goes first, attacks don't (the user, 2026-11-16)", () => {
    const utility = [...SPECIAL_MOVES, ...RACE_MOVES, ...LEARNABLE_MOVES].filter(isUtilityMove);
    // The ones aimed at a foe count as much as the ones on itself.
    for (const n of ["Mirage", "Corpsify", "Brace", "Meditate", "Nullifying Voice", "Enfeeble", "Caltrops", "Choking Smog", "Haunting Scream", "Corrosive Soak", "Cleansing Water", "Flame Body", "Healing Blessing", "Blood Sacrifice", "Crystal Armour", "Divine Strength"])
      expect(utility.map((m) => m.name), n).toContain(n);
    const base = { ...buildFighter(CREATURE_BY_ID.moss_wolf, { hp: 50 }), statuses: [] };
    for (const m of utility) {
      const f = { ...base, skills: [m], soulStone: "trickster" as const };
      expect(turnPriority(f, { kind: "attack", skillName: m.name }), m.name).toBe(2);
      expect(turnPriority({ ...f, soulStone: undefined }, { kind: "attack", skillName: m.name }), m.name).toBeLessThan(2);
    }
    for (const m of [...SPECIAL_MOVES, ...RACE_MOVES, ...LEARNABLE_MOVES].filter((x) => !isUtilityMove(x)))
      expect(turnPriority({ ...base, skills: [m], soulStone: "trickster" }, { kind: "attack", skillName: m.name }), m.name).toBeLessThan(2);
    expect(SOUL_STONES.trickster.text).toBe("Its utility moves always go first.");
  });
  it("Trickster: its utility move goes before a faster attacker", () => {
    const slow = with_(buildFighter(CREATURE_BY_ID.flicker_wisp, { hp: 900, agility: 0 }, undefined, ["Mirage", "Slash"]), "trickster");
    const fast = brute(undefined, 200);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([slow], [fast]);
    resolveRound(s, { A: { kind: "attack", skillName: "Mirage" }, B: { kind: "attack", skillName: "Slash" } });
    const order = s.log.flatMap((e) => ((e.type === "effect" && e.kind === "self") || e.type === "attack" ? [e.side] : []));
    expect(order).toEqual(["A", "B"]);
    // Without the stone, the faster one goes first.
    const s2 = createBattle([{ ...slow, soulStone: undefined }], [fast]);
    resolveRound(s2, { A: { kind: "attack", skillName: "Mirage" }, B: { kind: "attack", skillName: "Slash" } });
    expect(s2.log.flatMap((e) => ((e.type === "effect" && e.kind === "self") || e.type === "attack" ? [e.side] : []))).toEqual(["B", "A"]);
  });

  it("Revitalise: swapped out to the bench, it heals 25% of its max HP", () => {
    const healer = wall("revitalise");
    const s = createBattle([healer, wall()], [wall()]);
    s.sides.A.team[0].hp = 10;
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Jab" } });
    expect(s.sides.A.team[0].hp).toBe(10 + Math.round(healer.maxHp * REVITALISE_HEAL));
    expect(s.log.some((e) => e.type === "effect" && e.kind === "ability")).toBe(true);
  });
});

import { starterCreature } from "../lib/creatures/starter";
import { giveKlutzStone, KLUTZ_STONES, type KlutzState } from "../lib/klutz";
describe("the second five (the user, 2026-12-01)", () => {
  const brute = (stone?: SoulStoneKey) => with_(buildFighter(CREATURE_BY_ID.ironhide, { melee: 40, hp: 900 }, undefined, ["Slash", "Crush"]), stone);
  // (The foe only meditates: no hit back to muddle the numbers.)
  const withMoves = (f: Fighter, names: string[]): Fighter => ({ ...f, skills: names.map((n) => MOVE_BY_NAME[n]) });
  const wall = (stone?: SoulStoneKey) => with_(withMoves(buildFighter(CREATURE_BY_ID.crystal_golem, undefined, { hp: 900 }), ["Meditate", "Jab"]), stone);
  const caster = () => withMoves(buildFighter(CREATURE_BY_ID.sylvaran, { magic: 40, ranged: 40, hp: 900 }), ["Fireball", "Piercing Shot"]);
  const hitsOn = (s: ReturnType<typeof createBattle>, side: "A" | "B") => attacks(s.log, side).map((e) => e.damage);

  it("Spiked Plating: a melee hit sends 10% of its damage back; a ranged one doesn't", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([brute()], [wall("spiked_plating")]);
    resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "attack", skillName: "Meditate" } });
    const back = Math.max(1, Math.round(hitsOn(s, "A")[0] * SPIKED_REFLECT));
    expect(s.log.some((e) => e.type === "effect" && e.side === "A" && e.text.includes("Spiked Plating") && e.reflected && e.damage === back)).toBe(true); // (shown as ↩ and the number)
    expect(activeOf(s.sides.A).maxHp - activeOf(s.sides.A).hp).toBe(back);
    const r = createBattle([caster()], [wall("spiked_plating")]);
    resolveRound(r, { A: { kind: "attack", skillName: "Piercing Shot" }, B: { kind: "attack", skillName: "Meditate" } });
    expect(activeOf(r.sides.A).hp).toBe(activeOf(r.sides.A).maxHp);
  });

  it("Inner Fire: a fire move heals it 20% instead of hurting it, and it can't be burned", () => {
    expect([...FIRE_MOVES].filter((n) => !MOVE_BY_NAME[n])).toEqual([]); // every fire move is a real move
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([caster()], [wall("inner_fire")]);
    const me = s.sides.B.team[0];
    me.hp = 100;
    resolveRound(s, { A: { kind: "attack", skillName: "Fireball" }, B: { kind: "attack", skillName: "Meditate" } });
    expect(hitsOn(s, "A")).toEqual([0]);
    expect(me.hp).toBe(100 + Math.round(me.maxHp * INNER_FIRE_HEAL));
    expect(burnImmune(me)).toBe(true);
    // A plain wall takes the Fireball.
    const p = createBattle([caster()], [wall()]);
    resolveRound(p, { A: { kind: "attack", skillName: "Fireball" }, B: { kind: "attack", skillName: "Meditate" } });
    expect(hitsOn(p, "A")[0]).toBeGreaterThan(0);
  });

  it("Inner Fire: no burn back on melee attackers (the user, 2026-12-01), but a poison cloud under its team burns away", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = createBattle([brute()], [wall("inner_fire")]);
    resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "attack", skillName: "Meditate" } });
    expect(activeOf(s.sides.A).hp).toBe(activeOf(s.sides.A).maxHp);
    // A cloud laid under it goes up in smoke before it poisons anyone.
    const smog = () => withMoves(buildFighter(CREATURE_BY_ID.swamp_witch, { magic: 40, hp: 900 }), ["Choking Smog", "Jab"]);
    const c = createBattle([smog()], [wall("inner_fire")]);
    resolveRound(c, { A: { kind: "attack", skillName: "Choking Smog" }, B: { kind: "attack", skillName: "Meditate" } });
    expect(c.sides.B.ground?.some((g) => g.kind === "cloud") ?? false).toBe(false);
    expect(activeOf(c.sides.B).statuses.some((x) => x.id === "poison")).toBe(false);
    // Without the stone it stays and poisons.
    const p = createBattle([smog()], [wall()]);
    resolveRound(p, { A: { kind: "attack", skillName: "Choking Smog" }, B: { kind: "attack", skillName: "Meditate" } });
    expect(p.sides.B.ground?.some((g) => g.kind === "cloud")).toBe(true);
    // A cloud already there burns away when it comes in, before it can poison it.
    const q = createBattle([smog()], [wall(), wall("inner_fire")]);
    resolveRound(q, { A: { kind: "attack", skillName: "Choking Smog" }, B: { kind: "attack", skillName: "Meditate" } });
    resolveRound(q, { A: { kind: "attack", skillName: "Jab" }, B: { kind: "swap", to: 1 } });
    expect(q.sides.B.ground?.some((g) => g.kind === "cloud") ?? false).toBe(false);
    expect(q.sides.B.team[1].statuses.some((x) => x.id === "poison")).toBe(false);
  });

  it("Absorbent Skin: heals on it are doubled", () => {
    const run = (stone?: SoulStoneKey) => {
      const s = createBattle([wall(stone)], [wall()]);
      s.sides.A.team[0].hp = 100;
      resolveRound(s, { A: { kind: "item", item: "Lesser Potion", heal: 50 }, B: { kind: "attack", skillName: "Meditate" } });
      return s.sides.A.team[0].hp;
    };
    expect(run()).toBe(150);
    expect(run("absorbent_skin")).toBe(100 + 50 * ABSORBENT_MULT);
  });

  it("Absorbent Skin: Vampiric Bite's drain and Blood Sacrifice's pool heal it double too (the user, 2026-12-01)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const healedBy = (move: string, text: string, stone?: SoulStoneKey) => {
      const me = with_(withMoves(buildFighter(CREATURE_BY_ID.ironhide, { melee: 40, magic: 40, hp: 900 }), [move, "Jab"]), stone);
      const s = createBattle([me], [wall()]);
      s.sides.A.team[0].hp = Math.round(s.sides.A.team[0].maxHp / 2);
      resolveRound(s, { A: { kind: "attack", skillName: move }, B: { kind: "attack", skillName: "Meditate" } });
      return s.log.flatMap((e) => (e.type === "effect" && e.side === "A" && e.text.includes(text) && "damage" in e ? [e.damage ?? 0] : []))[0] ?? 0;
    };
    for (const [move, text] of [["Vampiric Bite", "drains"], ["Blood Sacrifice", "drinks from the blood"]] as const) {
      const plain = healedBy(move, text);
      expect(plain, move).toBeGreaterThan(0);
      expect(Math.abs(healedBy(move, text, "absorbent_skin") - plain * ABSORBENT_MULT), move).toBeLessThanOrEqual(1); // (rounding)
    }
  });

  it("Reckless: 20% more damage dealt, and 20% more taken", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const hit = (a?: SoulStoneKey, b?: SoulStoneKey) => {
      const s = createBattle([brute(a)], [wall(b)]);
      resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "attack", skillName: "Meditate" } });
      return hitsOn(s, "A")[0];
    };
    const plain = hit();
    expect(hit("reckless")).toBe(Math.round(plain * RECKLESS_MULT));
    expect(hit(undefined, "reckless")).toBe(Math.round(plain * RECKLESS_MULT));
    expect(hit("reckless", "reckless")).toBe(Math.round(plain * RECKLESS_MULT * RECKLESS_MULT));
  });

  it("Energized: starts on 120 energy, keeps it until spent, and never tops back up past 100", () => {
    const s = createBattle([wall("energized"), wall()], [wall()]);
    expect(activeOf(s.sides.A).energy).toBe(ENERGIZED_START);
    expect(s.sides.A.team[1].energy).toBe(MAX_ENERGY);
    resolveRound(s, { A: { kind: "attack", skillName: "Meditate" }, B: { kind: "attack", skillName: "Meditate" } }); // meditating doesn't take the extra away
    expect(activeOf(s.sides.A).energy).toBe(ENERGIZED_START);
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: { kind: "attack", skillName: "Jab" } }); // nor does a swap
    expect(s.sides.A.team[0].energy).toBe(ENERGIZED_START);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const t = createBattle([brute("energized")], [wall()]);
    resolveRound(t, { A: { kind: "attack", skillName: "Crush" }, B: { kind: "attack", skillName: "Meditate" } });
    const crush = activeOf(t.sides.A).skills.find((m) => m.name === "Crush")!;
    const left = ENERGIZED_START - crush.energyCost;
    expect(activeOf(t.sides.A).energy).toBe(Math.max(left, Math.min(MAX_ENERGY, left + ENERGY_REGEN)));
  });
});

describe("the starter's and Klutz's soul stones", () => {
  it("the starter always has a soul stone from its species pool", () => {
    for (let i = 0; i < 200; i++) {
      const s = starterCreature() as { creatureId?: string; soulStone?: string | null };
      expect(stonesFor(s.creatureId!)).toContain(s.soulStone);
    }
  });
  it("Klutz gets a stone only by being given one of your loose stones, like a creature", () => {
    const a = soulStoneDrop("perfectionist"), b = soulStoneDrop("toxic_skin");
    let inv: Drop[] = [a, b];
    const first = giveKlutzStone({}, inv, a.id, 0)!;
    expect(first.cost).toBe(0); // free into an empty slot
    expect(first.klutz.soulStone).toBe("perfectionist");
    expect(first.inventory.map((d) => d.id)).toEqual([b.id]); // the stone is used up
    inv = first.inventory;
    expect(giveKlutzStone(first.klutz, inv, b.id, SOUL_STONE_REPLACE_COST - 1)).toBeNull(); // replacing costs gold
    const second = giveKlutzStone(first.klutz, inv, b.id, SOUL_STONE_REPLACE_COST)!;
    expect(second.cost).toBe(SOUL_STONE_REPLACE_COST);
    expect(second.klutz.soulStone).toBe("toxic_skin");
    expect(second.inventory).toEqual([]);
    expect(giveKlutzStone({}, [], "nothing", 0)).toBeNull(); // no stone, no stone
  });
  it("only stones that do something for him, and not while he's out hunting", () => {
    expect(KLUTZ_STONES).not.toContain("revitalise");
    expect(KLUTZ_STONES).not.toContain("trickster");
    expect(KLUTZ_STONES).not.toContain("absorbent_skin");
    const r = soulStoneDrop("revitalise");
    expect(giveKlutzStone({}, [r], r.id, 0)).toBeNull();
    const p = soulStoneDrop("perfectionist");
    const out = { expedition: { endsAt: 2000, collected: false } } as unknown as KlutzState;
    expect(giveKlutzStone(out, [p], p.id, 0, 1000)).toBeNull();
    expect(giveKlutzStone(out, [p], p.id, 0, 3000)?.klutz.soulStone).toBe("perfectionist");
  });
});

import { SOUL_STONES, SOUL_STONE_KEYS, SOUL_STONE_REPLACE_COST, setStoneIn } from "../lib/creatures/soulStones";
import { soulStoneDrop } from "../lib/drops";
import { bossSoulStone, CYCLOPS_SOUL_STONE, WARDEN_SOUL_STONE } from "../lib/dungeon/run";
import type { Drop } from "../lib/types";
describe("loose soul stones", () => {
  const creature = (soulStone: SoulStoneKey | null) => ({ ...makeCreatureDrop(CREATURE_BY_ID.bellow_toad, "creature", ""), soulStone }) as Drop;

  it("a found stone is one particular stone", () => {
    const d = soulStoneDrop("trickster");
    expect(d).toMatchObject({ dropType: "item", itemCategory: "consumable", stone: "trickster", name: "Soul Stone: Trickster" });
  });

  it("goes into an empty slot free, on any creature (a Common too), and is used up", () => {
    const c = creature(null), s = soulStoneDrop("perfectionist");
    const done = setStoneIn([c, s], c.id, s.id, 0)!;
    expect(done.cost).toBe(0);
    expect(done.inventory).toHaveLength(1);
    expect(done.inventory[0]).toMatchObject({ id: c.id, soulStone: "perfectionist" });
  });

  it("replacing a stone costs 5,000 gold and the old one is gone", () => {
    const c = creature("toxic_skin"), s = soulStoneDrop("revitalise");
    expect(setStoneIn([c, s], c.id, s.id, SOUL_STONE_REPLACE_COST - 1)).toBeNull();
    const done = setStoneIn([c, s], c.id, s.id, SOUL_STONE_REPLACE_COST)!;
    expect(done.cost).toBe(5000);
    expect(done.inventory).toEqual([{ ...c, soulStone: "revitalise" }]);
  });

  it("only into a creature (not a card), only with a stone", () => {
    const card = { ...creature(null), dropType: "card" } as Drop, s = soulStoneDrop("trickster");
    expect(setStoneIn([card, s], card.id, s.id, 1e9)).toBeNull();
    const c = creature(null);
    expect(setStoneIn([c, card], c.id, card.id, 1e9)).toBeNull();
  });

  it("boss chests: the Cyclops 2%, the Warden 5%, any of the stones", () => {
    expect([CYCLOPS_SOUL_STONE, WARDEN_SOUL_STONE]).toEqual([0.02, 0.05]);
    expect(bossSoulStone(true, () => 0.019)).toHaveLength(1);
    expect(bossSoulStone(true, () => 0.02)).toHaveLength(0);
    expect(bossSoulStone(false, () => 0.049)).toHaveLength(1);
    expect(bossSoulStone(false, () => 0.05)).toHaveLength(0);
    const seen = new Set<string>();
    for (let i = 0; i < 600; i++) for (const x of bossSoulStone(false, Math.random)) if ("gear" in x && x.gear.dropType === "item") seen.add(x.gear.stone!);
    expect(seen.size).toBeGreaterThan(0);
    expect([...seen].every((k) => SOUL_STONE_KEYS.includes(k as SoulStoneKey))).toBe(true);
  });
});
