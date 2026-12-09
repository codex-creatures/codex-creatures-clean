import { describe, it, expect } from "vitest";
import { createBattle, resolveRound, sendInReplacement, fieldOf, type BattleState } from "../lib/combat/battle";
import { chooseAiAction, chooseAiReplacement } from "../lib/combat/thinkingAi";
import { BROOD, SILK, broodOut, silkSide } from "../lib/combat/bossAi";
import { bossTeam, BOSS_TOUGHER } from "../lib/creatures/bosses";
import { buildFighter } from "../lib/combat/loadout";
import { CREATURE_BY_ID as LIVE_BY_ID, PRE_V2_SPECIES, MOVE_BY_NAME } from "../lib/creatures/creatureData";
const CREATURE_BY_ID = { ...LIVE_BY_ID, ...PRE_V2_SPECIES };

// The Brood Mother (the Abyss's boss; the user, 2026-12-09; lib/combat/bossAi.ts BROOD).
const hero = (hp = 50000) => ({ ...buildFighter(CREATURE_BY_ID.ironhide, { melee: 30, ranged: 30 }, { mDef: 10, rDef: 10, magDef: 10 }, ["Slash", "Heavy Blow", "Crush", "Devastator"]), hp, maxHp: hp });
const pass = { kind: "pass" } as const;
const slash = { kind: "attack", skillName: "Slash" } as const; // (a weak hit: the player side must act)
const fight = () => createBattle([hero(), hero(), hero(), hero(), hero()], bossTeam("broodmother", 26), {}, "broodmother");
const B = (s: BattleState) => s.sides.B;
const mother = (s: BattleState) => B(s).team[BROOD.MOTHER];

describe("the Brood Mother", () => {
  it("starts alone: her spiderling slots hidden and not standing", () => {
    const s = fight();
    expect(B(s).team).toHaveLength(1 + BROOD.SLOTS.length);
    for (const i of BROOD.SLOTS) expect(B(s).team[i]).toMatchObject({ hidden: true, hp: 0 });
    expect(broodOut(B(s))).toEqual([]);
    expect(fieldOf(B(s))).toContain(BROOD.MOTHER);
  });

  it("has a lot of HP: more than any other boss; her spiderlings are brittle, and untouched by her toughness", () => {
    const her = bossTeam("broodmother", 26);
    // (Each boss at its own level: the Cyclops 6, the Hydra 16, the Minotaur 20; she, 26.)
    for (const [kind, lv] of [["cyclops", 6], ["hydra", 16], ["minotaur", 20]] as const) for (const part of bossTeam(kind, lv)) expect(her[0].maxHp).toBeGreaterThan(part.maxHp);
    expect(her[1].maxHp).toBeLessThan(her[0].maxHp / 10);
    const tough = bossTeam("broodmother", 26, { hp: 3, damage: 1 });
    expect(tough[0].maxHp).toBe(Math.round(her[0].maxHp * 3 / BOSS_TOUGHER.broodmother.hp));
    expect(tough[1].maxHp).toBe(her[1].maxHp);
  });

  it("sends out two spiderlings after every 2 or 3 of her attacks, never more than six out at once", () => {
    const s = fight();
    let hatches = 0, attacksSince = 0, most = 0;
    for (let r = 0; r < 30 && !s.winner; r++) {
      const before = broodOut(B(s)).length;
      resolveRound(s, { A: slash, B: pass });
      const out = broodOut(B(s)).length;
      most = Math.max(most, out);
      const hatched = s.log.some((e) => e.type === "lineup" && e.side === "B" && (e.reveal?.length ?? 0) > 0 && s.round === r + 1);
      if (out > before) {
        hatches++;
        expect(out - before).toBeLessThanOrEqual(BROOD.HATCH_COUNT);
        if (hatches === 1) expect(attacksSince).toBeGreaterThanOrEqual(BROOD.HATCH_EVERY[0]);
        attacksSince = 0;
      } else attacksSince++;
      void hatched;
    }
    expect(hatches).toBeGreaterThan(0);
    expect(most).toBe(BROOD.SLOTS.length);
  });

  it("each spiderling bite that lands heals her a little (BROOD.HEAL of her max HP)", () => {
    const s = fight();
    for (let r = 0; r < 10 && broodOut(B(s)).length === 0; r++) resolveRound(s, { A: slash, B: pass });
    expect(broodOut(B(s)).length).toBeGreaterThan(0);
    mother(s).hp = Math.round(mother(s).maxHp / 2);
    const from = s.log.length;
    resolveRound(s, { A: slash, B: pass });
    const feeds = s.log.slice(from).filter((e) => e.type === "effect" && e.side === "B" && e.index === BROOD.MOTHER && e.kind === "heal");
    const bites = s.log.slice(from).filter((e) => e.type === "attack" && e.side === "B" && e.attacker === "Spiderling" && !e.missed && e.damage > 0);
    expect(feeds.length).toBe(bites.length);
    for (const e of feeds) if (e.type === "effect") expect(e.damage).toBe(Math.round(mother(s).maxHp * BROOD.HEAL));
  });

  it("falls, and her brood scatters with her: the fight's won", () => {
    const s = fight();
    for (let r = 0; r < 10 && broodOut(B(s)).length === 0; r++) resolveRound(s, { A: slash, B: pass });
    expect(broodOut(B(s)).length).toBeGreaterThan(0);
    // (A creature that hits far harder than she can heal from a round's bites, at her with little left.)
    s.sides.A.team[s.sides.A.active] = { ...s.sides.A.team[s.sides.A.active], ...buildFighter(CREATURE_BY_ID.ironhide, { melee: 5000 }, { mDef: 10, rDef: 10, magDef: 10 }, ["Slash"]), hp: 50000, maxHp: 50000, statuses: [] } as typeof s.sides.A.team[0];
    mother(s).hp = Math.round(mother(s).maxHp * 0.1);
    for (let r = 0; r < 10 && !s.winner; r++) resolveRound(s, { A: { kind: "attack", skillName: "Slash", target: BROOD.MOTHER }, B: pass });
    expect(s.winner).toBe("A");
    expect(BROOD.SLOTS.every((i) => B(s).team[i].hp <= 0)).toBe(true);
    expect(s.log.some((e) => e.type === "lineup" && e.text?.includes("scatter"))).toBe(true);
  });

  it("her Venom Bite poisons: 2% of max HP a round for 10 rounds", () => {
    const s = fight();
    for (let r = 0; r < 12 && !s.sides.A.team[s.sides.A.active].statuses.some((x) => x.id === "poison"); r++) resolveRound(s, { A: slash, B: pass });
    const me = s.sides.A.team[s.sides.A.active], poison = me.statuses.find((x) => x.id === "poison");
    expect(poison).toBeDefined();
    expect(poison!.dmg).toBe(Math.max(1, Math.round(me.maxHp * 0.02)));
  });

  it("full battles against the AI always finish, with a winner", () => {
    for (let i = 0; i < 8; i++) {
      const A = [0, 1, 2, 3, 4].map(() => buildFighter(CREATURE_BY_ID.dire_wolf, { melee: 30, ranged: 10 }, { mDef: 20, rDef: 20, agility: 20 }, undefined, undefined, undefined, undefined, 24));
      const s = createBattle(A, bossTeam("broodmother", 26), {}, "broodmother");
      while (!s.winner) {
        resolveRound(s, { A: chooseAiAction(s, "A", "easy"), B: pass });
        for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "easy"));
      }
      expect(["A", "B", "draw"]).toContain(s.winner);
    }
  }, 120_000);
});

describe("the Brood Mother grown by her brood's bites in the Abyss", () => {
  it("+1% max HP a bite, up to +50%; her spiderlings and every other boss as they were", async () => {
    const { broodGrown } = await import("../lib/creatures/bosses");
    const { broodGrowth, BROOD_GROWTH_MAX } = await import("../lib/dungeon/run");
    expect(broodGrowth({})).toBe(0);
    expect(broodGrowth({ broodBites: 7 })).toBeCloseTo(0.07);
    expect(broodGrowth({ broodBites: 500 })).toBe(BROOD_GROWTH_MAX);
    const team = bossTeam("broodmother", 26), grown = broodGrown(team, "broodmother", 0.1);
    expect(grown[0].maxHp).toBe(Math.round(team[0].maxHp * 1.1));
    expect(grown[0].hp).toBe(grown[0].maxHp);
    expect(grown[1]).toBe(team[1]);
    const mino = bossTeam("minotaur", 20);
    expect(broodGrown(mino, "minotaur", 0.5)).toBe(mino);
  });
});

describe("the Abyss, walked (2026-12-09)", () => {
  const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  it("her brood patrols its dens: one spiderling, or now and then two moving as one, always walking; the Brood Mother waits at the top", async () => {
    const { startWalkRun, walkRoom } = await import("../lib/dungeon/walkRun");
    const { newWalkRun } = await import("../lib/world/migrate");
    const { dungeonOf } = await import("../lib/dungeon/run");
    const { placeWalk } = await import("../lib/world/place");
    const { BROOD_SPECIES, BROOD_PACK } = await import("../lib/dungeon/brood");
    const { WALK_V } = await import("../lib/world/version");
    let singles = 0, pairs = 0, dens = 0;
    for (let s = 1; s <= 4; s++) {
      const run = newWalkRun(startWalkRun(["a"], ["a"], { a: 1 }, 1, [], false, seeded(s * 131 + 3), 3));
      expect(run.dungeon).toBe(3);
      const rooms = run.walk!.rooms;
      expect(rooms[run.map.boss]?.boss).toBe("broodmother");
      for (const [id, r] of Object.entries(rooms)) {
        if (r.kind === "easy") dens++;
        if (!r.brood) continue;
        expect(r.enemies!.every((e) => e.creatureId === BROOD_SPECIES)).toBe(true);
        if (r.enemies!.length === 1) { singles++; expect(r.pack).toBeUndefined(); } else { pairs++; expect(r.enemies).toHaveLength(2); expect(r.pack).toBe(BROOD_PACK); }
        const foes = run.walk!.placed!.filter((i) => i.def === "foe" && i.room === id);
        expect(foes.length).toBe(r.enemies!.length);
        expect(foes.every((f) => f.foe?.walks)).toBe(true);
      }
      const { report } = placeWalk({ ...run.walk!, v: WALK_V }, run.map, dungeonOf(run), (k) => walkRoom(run, k));
      expect(report.problems.filter((p) => rooms[p.room]?.brood || p.room === run.map.boss)).toEqual([]);
    }
    expect(singles).toBeGreaterThan(0);
    expect(singles + pairs).toBeLessThan(dens);
  }, 120_000);

  it("counts the bites her spiderlings land (and only theirs, on your creatures)", async () => {
    const { broodBitesIn } = await import("../lib/dungeon/brood");
    const bite = (attacker: string, side: "A" | "B", missed = false, damage = 10) => ({ type: "attack", side, attacker, target: "x", skill: { name: "Brood Bite" }, damage, missed }) as never;
    expect(broodBitesIn([bite("Spiderling", "B"), bite("Spiderling", "B", true), bite("Spiderling", "B", false, 0), bite("Moss Wolf", "B"), bite("Spiderling", "A")])).toBe(1);
  });
});

describe("the Brood Mother's Web Snare (the user, 2026-12-09)", () => {
  it("now and then snares your creature: it can't swap out for 1 to 3 rounds", async () => {
    const { isValidAction } = await import("../lib/combat/battle");
    const lengths = new Set<number>();
    let snares = 0;
    for (let k = 0; k < 40 && lengths.size < 3; k++) {
      const s = fight();
      for (let r = 0; r < 15 && !s.winner; r++) {
        const from = s.log.length;
        resolveRound(s, { A: slash, B: pass });
        const snare = s.log.slice(from).find((e) => e.type === "attack" && e.side === "B" && e.skill.name === "Web Snare" && !e.missed);
        if (!snare) continue;
        snares++;
        const me = s.sides.A.team[s.sides.A.active], seal = me.statuses.find((x) => x.id === "seal");
        expect(seal).toBeDefined();
        lengths.add(seal!.rounds - 1); // (it ticks once at the end of the round it lands)
        expect(isValidAction(s, "A", { kind: "swap", to: (s.sides.A.active + 1) % 5 })).toBe(false);
        break;
      }
    }
    expect(snares).toBeGreaterThan(0);
    expect([...lengths].every((n) => n >= 0 && n <= 2)).toBe(true);
  }, 60_000);

  // (The user, 2026-12-10.)
  const sweeper = (hp = 50000) => ({ ...hero(hp), skills: ["Slash", "Fissure", "Firebolt", "Blood Sacrifice"].map((n) => MOVE_BY_NAME[n]) });
  const swept = () => createBattle([sweeper(), sweeper(), sweeper(), sweeper(), sweeper()], bossTeam("broodmother", 26), {}, "broodmother");
  const bringOut = (s: BattleState, slots: number[], hp = 1) => {
    for (const i of slots) Object.assign(B(s).team[i], { hidden: false, hp, statuses: [] });
  };

  it("never runs out: killed spiderlings' spots fill again", () => {
    const s = fight();
    bringOut(s, [...BROOD.SLOTS], 0);
    for (const i of BROOD.SLOTS) B(s).team[i].hidden = true; // (six out and killed)
    B(s).boss!.hatchIn = 0;
    resolveRound(s, { A: slash, B: pass });
    expect(broodOut(B(s)).length).toBe(BROOD.HATCH_COUNT);
  });

  it("a spiderling killed bursts on your creature in front, more for each that bursts in the same round", () => {
    const s = swept();
    bringOut(s, [1, 2, 3]);
    B(s).boss!.hatchIn = 9;
    const me = s.sides.A.team[s.sides.A.active], from = s.log.length;
    resolveRound(s, { A: { kind: "attack", skillName: "Fissure" }, B: pass });
    const bursts = s.log.slice(from).filter((e) => e.type === "effect" && e.side === "A" && e.kind === "burst");
    expect(bursts.map((e) => (e.type === "effect" ? e.damage : 0))).toEqual([1, 2, 3].map((n) => Math.round(me.maxHp * BROOD.BURST * n)));
  });

  it("spreads silk when something lies on the floor: it wipes it, and nothing else can be laid while it's there", () => {
    const s = swept();
    B(s).boss!.hatchIn = 9;
    resolveRound(s, { A: { kind: "attack", skillName: "Blood Sacrifice" }, B: pass });
    for (let r = 0; r < 3 && !silkSide(s); r++) resolveRound(s, { A: slash, B: pass });
    expect(silkSide(s)).toBe("B");
    expect([...(s.sides.A.ground ?? []), ...(B(s).ground ?? [])].map((g) => g.kind)).toEqual(["silk"]);
    s.sides.A.team[s.sides.A.active].energy = 100;
    resolveRound(s, { A: { kind: "attack", skillName: "Blood Sacrifice" }, B: pass });
    expect(B(s).ground?.some((g) => g.kind === "blood")).toBeFalsy();
  });

  it("under silk your creature is slowed and she is quickened; a fire move burns it off", async () => {
    const { silkPace } = await import("../lib/combat/bossAi");
    const s = swept();
    B(s).ground = [{ kind: "silk", move: "Spread Silk", rounds: SILK.ROUNDS }];
    expect(silkPace(s, "A")).toBe(SILK.SLOW);
    expect(silkPace(s, "B")).toBe(SILK.QUICK);
    resolveRound(s, { A: { kind: "attack", skillName: "Firebolt" }, B: pass });
    expect(silkSide(s)).toBeUndefined();
    expect(silkPace(s, "A")).toBe(1);
  });

  it("her patrols are small fry: below their den's level, give or take a few, never under the floor", async () => {
    const { withBrood, BROOD_LEVEL_DROP, BROOD_LEVEL_SPREAD, BROOD_LEVEL_MIN } = await import("../lib/dungeon/brood");
    const { makeEnemy } = await import("../lib/dungeon/run");
    const levels = new Set<number>();
    for (let k = 0; k < 400; k++) {
      const den = { id: "r", kind: "easy", enemies: [makeEnemy("rare", "epic", [], Math.random, 22)] } as unknown as Parameters<typeof withBrood>[0];
      const r = withBrood(den, 3, Math.random);
      if (r.brood) for (const e of r.enemies!) levels.add(e.level!);
    }
    expect(Math.min(...levels)).toBe(Math.max(BROOD_LEVEL_MIN, 22 - BROOD_LEVEL_DROP - BROOD_LEVEL_SPREAD));
    expect(Math.max(...levels)).toBe(22 - BROOD_LEVEL_DROP + BROOD_LEVEL_SPREAD);
  });

  it("her patrolling spiderlings are quick, but not the quickest", async () => {
    const { makeEnemy, enemyFighter, BROOD_PATROL_AGILITY } = await import("../lib/dungeon/run");
    const e = makeEnemy("rare", "epic", [], Math.random, 13, "brood_spiderling");
    const plain = buildFighter(CREATURE_BY_ID.brood_spiderling, e.gear.find((p) => p.slot === "weapon")?.stats, e.gear.find((p) => p.slot === "armor")?.stats, e.moves, e.proficiency, undefined, undefined, 13);
    expect(enemyFighter(e).armor.agil).toBe(plain.armor.agil + BROOD_PATROL_AGILITY);
  });
});
