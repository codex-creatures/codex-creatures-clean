import { describe, it, expect, vi } from "vitest";
import { createBattle, resolveRound, sendInReplacement, currentAgility, fieldOf, type BattleState } from "../lib/combat/battle";
import { effectiveAgil, calcDamage, setCombatRules, LIVE_RULES } from "../lib/combat/engine";
import { chooseAiAction, chooseAiReplacement } from "../lib/combat/thinkingAi";
import { CYCLOPS, HYDRA, BOSS_CLEANSE } from "../lib/combat/bossAi";
import { bossTeam } from "../lib/creatures/bosses";
import { buildFighter } from "../lib/combat/loadout";
import { CREATURE_BY_ID as LIVE_BY_ID, PRE_V2_SPECIES, MOVE_BY_NAME } from "../lib/creatures/creatureData";
// Battle mechanics tests use the older species, with the moves they were written with.
const CREATURE_BY_ID = { ...LIVE_BY_ID, ...PRE_V2_SPECIES };

// A sturdy player creature with plain moves.
const hero = (hp = 5000) => ({ ...buildFighter(CREATURE_BY_ID.ironhide, { melee: 30, ranged: 30 }, { mDef: 10, rDef: 10, magDef: 10 }, ["Slash", "Heavy Blow", "Crush", "Devastator"]), hp, maxHp: hp });
const pass = { kind: "pass" } as const;
const fight = () => createBattle([hero(), hero(), hero()], bossTeam("cyclops"), {}, "cyclops");

function toPhase2(s: BattleState) {
  const body = s.sides.B.team[CYCLOPS.BODY];
  body.hp = Math.floor(body.maxHp * CYCLOPS.SPLIT_AT) + 1;
  // Fixed dice for this set-up round: no cripple from a Stomp, no stumble, so
  // the blow always lands and splits the body.
  const dice = vi.spyOn(Math, "random").mockReturnValue(0.99);
  resolveRound(s, { A: { kind: "attack", skillName: "Heavy Blow" }, B: pass });
  dice.mockRestore();
}

describe("the Cyclops", () => {
  it("starts as the body alone; the hands and eye are hidden", () => {
    const s = fight();
    expect(fieldOf(s.sides.B)).toEqual([CYCLOPS.BODY]);
    expect(s.sides.B.team.map((f) => !!f.hidden)).toEqual([false, true, true, true]);
  });

  it("can't be knocked out as the body: at half health it falls apart into two hands", () => {
    const s = fight();
    s.sides.B.team[0].hp = 2;
    resolveRound(s, { A: { kind: "attack", skillName: "Crush" }, B: pass });
    expect(s.sides.B.boss!.phase).toBe(2);
    expect(s.sides.B.team[0].hp).toBe(0);
    expect(fieldOf(s.sides.B)).toEqual(CYCLOPS.HANDS);
    expect(s.sides.B.team[1].hidden).toBe(false);
    expect(s.log.some((e) => e.type === "faint" && e.name === "Cyclops")).toBe(false);
    expect(s.log.some((e) => e.type === "lineup" && e.text)).toBe(true);
    expect(s.needsReplacement).toEqual([]);
  });

  it("both hands attack every round, and you choose which one to hit", () => {
    const s = fight();
    toPhase2(s);
    const before = s.log.length;
    resolveRound(s, { A: { kind: "attack", skillName: "Slash", target: 2 }, B: pass });
    const attacks = s.log.slice(before).filter((e) => e.type === "attack");
    expect(attacks.filter((e) => e.side === "B")).toHaveLength(2);
    const mine = attacks.find((e) => e.side === "A")!;
    expect(mine.type === "attack" && mine.targetIndex).toBe(2);
    expect(s.sides.B.team[2].hp).toBeLessThan(s.sides.B.team[2].maxHp);
    expect(s.sides.B.team[1].hp).toBe(s.sides.B.team[1].maxHp);
  });

  it("when one hand falls the other fights on; when both fall, the floating Eye appears", () => {
    const s = fight();
    toPhase2(s);
    s.sides.B.team[1].hp = 1;
    resolveRound(s, { A: { kind: "attack", skillName: "Slash", target: 1 }, B: pass });
    expect(fieldOf(s.sides.B)).toEqual([2]);
    s.sides.B.team[2].hp = 1;
    resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: pass });
    expect(s.sides.B.boss!.phase).toBe(3);
    expect(fieldOf(s.sides.B)).toEqual([CYCLOPS.EYE]);
    expect(s.sides.B.team[CYCLOPS.EYE].stance).toBe("float");
    expect(s.winner).toBeNull();
  });

  it("caltrops laid under it hurt the hands as they tear free (10% each), but not the floating Eye (the user, 2026-11-24)", () => {
    const s = fight();
    const trops = { kind: "caltrops" as const, move: "Caltrops", entry: 0.1 };
    s.sides.B.ground = [trops];
    toPhase2(s);
    const [l, r] = CYCLOPS.HANDS.map((i) => s.sides.B.team[i]);
    expect(l.hp).toBe(l.maxHp - Math.round(l.maxHp * 0.1));
    expect(r.hp).toBe(r.maxHp - Math.round(r.maxHp * 0.1));
    expect(s.log.filter((e) => e.type === "effect" && e.text.includes("steps on the caltrops")).length).toBe(2);
    s.sides.B.ground = [trops];
    for (const i of CYCLOPS.HANDS) s.sides.B.team[i].hp = 1;
    resolveRound(s, { A: { kind: "attack", skillName: "Slash", target: 1 }, B: pass });
    resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: pass });
    expect(s.sides.B.boss!.phase).toBe(3);
    const eye = s.sides.B.team[CYCLOPS.EYE];
    expect(eye.hp).toBe(eye.maxHp);
    expect(s.log.filter((e) => e.type === "effect" && e.text.includes("steps on the caltrops")).length).toBe(2);
  });

  it("the Eye's Float stance: ranged hits it harder than the same melee hit", () => {
    const eye = bossTeam("cyclops")[CYCLOPS.EYE];
    const base = buildFighter(CREATURE_BY_ID.void_serpent, { melee: 30, ranged: 30 }, {});
    const a = { ...base, proficiency: { ...base.proficiency, atk: 30, rng: 30 } }; // equal melee and ranged %
    const flat = { ...eye, stance: "float" as const, armor: { ...eye.armor, mdef: 0, rdef: 0 } };
    setCombatRules({ ...LIVE_RULES, races: null }); // the stance alone: the two moves' races differ
    expect(calcDamage(MOVE_BY_NAME.Bolt, a, flat, false).damage).toBeGreaterThan(calcDamage(MOVE_BY_NAME.Slash, a, flat, false).damage);
    setCombatRules(LIVE_RULES);
  });

  it("Stomp's cripple is the strong one (−50% agility)", () => {
    const s = fight();
    const me = s.sides.A.team[0];
    me.statuses = [{ id: "cripple", rounds: 3, loss: MOVE_BY_NAME.Stomp.effect!.kind === "cripple" ? MOVE_BY_NAME.Stomp.effect!.agilityLoss : 0 }];
    expect(currentAgility(me)).toBeCloseTo(effectiveAgil(me) * 0.5);
  });

  it("the boss never swaps or asks for a replacement, and the AI leaves it to its script", () => {
    const s = fight();
    expect(chooseAiAction(s, "B", "hard")).toEqual(pass);
    for (let r = 0; r < 30 && !s.winner; r++) {
      resolveRound(s, { A: { kind: "attack", skillName: "Slash" }, B: { kind: "swap", to: 3 } });
      for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "easy"));
    }
    expect(s.sides.B.swaps).toBe(0);
  });

  it("full battles against the AI always finish, with a winner", () => {
    for (let i = 0; i < 20; i++) {
      const A = [0, 1, 2].map(() => buildFighter(CREATURE_BY_ID.dire_wolf, { melee: 30, ranged: 10 }, { mDef: 20, rDef: 20, agility: 20 }));
      const s = createBattle(A, bossTeam("cyclops"), {}, "cyclops");
      while (!s.winner) {
        resolveRound(s, { A: chooseAiAction(s, "A", "easy"), B: pass });
        for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "easy"));
      }
      expect(["A", "B"]).toContain(s.winner);
    }
  });
});

describe("the Hydra", () => {
  // Heads that can't be knocked out by accident, unless a test sets them low.
  const hydra = () => {
    const s = createBattle([hero(), hero(), hero()], bossTeam("hydra", 16), {}, "hydra");
    for (const f of s.sides.B.team) { f.hp = 99999; f.maxHp = 99999; }
    return s;
  };
  const slash = (target?: number) => ({ kind: "attack" as const, skillName: "Slash", target });
  const headTurns = (s: BattleState, from: number) => s.log.slice(from)
    .flatMap((e) => (e.type === "attack" && e.side === "B" ? [e.attackerIndex] : e.type === "effect" && e.side === "B" && e.kind === "self" ? [e.index] : []));

  it("has all three heads on the field from the start, and you can hit any of them", () => {
    const s = hydra();
    expect(fieldOf(s.sides.B)).toEqual(HYDRA.HEADS);
    expect(s.sides.B.team.every((f) => !f.hidden)).toBe(true);
    resolveRound(s, { A: slash(2), B: pass });
    expect(s.sides.B.team[2].hp).toBeLessThan(99999);
    expect(s.sides.B.team[0].hp).toBe(99999);
  });

  it("each head takes 1.5× from its weak style (the old triangle) and resists nothing", () => {
    const heads = bossTeam("hydra", 16);
    expect(heads.map((h) => h.weakTo)).toEqual(["melee", "ranged", "magic"]); // (Spitter, Hex, Fang: left to right, as drawn)
    const base = buildFighter(CREATURE_BY_ID.void_serpent, { melee: 30, ranged: 30, magic: 30 }, {});
    const a = { ...base, proficiency: { ...base.proficiency, atk: 30, rng: 30, mag: 30 } };
    const moves = { melee: MOVE_BY_NAME.Slash, ranged: MOVE_BY_NAME.Bolt, magic: MOVE_BY_NAME.Hex };
    for (const head of heads) {
      for (const [style, move] of Object.entries(moves)) {
        const plain = calcDamage(move, a, { ...head, weakTo: undefined }, false).damage;
        const hit = calcDamage(move, a, head, false).damage;
        if (style === head.weakTo) expect(hit / plain).toBeCloseTo(1.5, 1);
        else expect(hit).toBe(plain);
      }
    }
    // The same defences on every head: no style is resisted.
    expect(new Set(heads.flatMap((h) => [h.armor.mdef, h.armor.rdef, h.armor.magdef])).size).toBe(1);
  });

  it("one head acts each round, left to right from where it started, skipping a head that's down", () => {
    const s = hydra();
    s.sides.B.boss!.breathAt = 99;
    s.sides.B.boss!.next = 1;
    const from = s.log.length;
    for (let r = 0; r < 4; r++) resolveRound(s, { A: slash(), B: pass });
    expect(headTurns(s, from)).toEqual([1, 2, 0, 1]);
    s.sides.B.team[2].hp = 0; // the next head is down
    const later = s.log.length;
    resolveRound(s, { A: slash(), B: pass });
    resolveRound(s, { A: slash(), B: pass });
    expect(headTurns(s, later)).toEqual([0, 1]);
  });

  it("breathes once in rounds 3–5: your creature on the field is poisoned (2.5% a round for 20 rounds)", () => {
    for (let n = 0; n < 20; n++) {
      const s = hydra();
      const breathRounds: number[] = [];
      for (let r = 0; r < 5; r++) {
        const from = s.log.length;
        resolveRound(s, { A: slash(), B: pass });
        if (s.log.slice(from).some((e) => e.type === "effect" && e.side === "B" && e.text.startsWith("uses Toxic Breath"))) breathRounds.push(s.round);
      }
      expect(breathRounds).toHaveLength(1);
      expect(breathRounds[0]).toBeGreaterThanOrEqual(3);
      const poison = s.sides.A.team[0].statuses.find((x) => x.id === "poison")!;
      expect(poison.dmg).toBe(Math.round(5000 * HYDRA.POISON_TICK));
      expect(poison.rounds).toBe(HYDRA.POISON_ROUNDS - (s.round - breathRounds[0] + 1));
    }
  });

  it("the cloud poisons whoever comes in while it hangs (one already poisoned keeps whichever has more left); after it clears, nobody", () => {
    const s = hydra();
    s.sides.B.boss!.breathAt = 1;
    resolveRound(s, { A: slash(), B: pass }); // round 1: it breathes; the cloud hangs over rounds 2–4
    s.sides.B.boss!.cloudUntil = 4;
    s.sides.B.boss!.flame = false; // (the Spitter holds its fire: the cloud's own rounds are what's tested)
    vi.spyOn(Math, "random").mockReturnValue(0.99); // (no second breath)
    expect(s.sides.A.team[0].statuses.some((x) => x.id === "poison")).toBe(true);
    const ticks = s.sides.A.team[0].statuses.find((x) => x.id === "poison")!.rounds;
    resolveRound(s, { A: { kind: "swap", to: 1 }, B: pass }); // round 2: in comes number 2…
    expect(s.sides.A.team[1].statuses.some((x) => x.id === "poison")).toBe(true);
    resolveRound(s, { A: { kind: "swap", to: 0 }, B: pass }); // …and back comes the first: a fresh dose has more left (2026-11-12: poison keeps the one with most left)
    expect(s.sides.A.team[0].statuses.find((x) => x.id === "poison")!.rounds).toBe(ticks);
    resolveRound(s, { A: slash(), B: pass }); // round 4: the cloud's last
    resolveRound(s, { A: { kind: "swap", to: 2 }, B: pass }); // round 5: it's gone
    expect(s.sides.A.team[2].statuses.some((x) => x.id === "poison")).toBe(false);
    vi.restoreAllMocks();
  });

  it("after a breath the Spitter's next turn is Flame Spit: double while the cloud lies under you (and it burns away), a weak shot once it's cleared, no more on one that can't burn", () => {
    // The Hex Head breathes in round 1, the Fang Head bites in round 2, the Spitter spits in round 3.
    const spit = (clear: boolean, geo = false) => {
      const s = hydra();
      s.sides.B.boss!.breathAt = 1; s.sides.B.boss!.next = 1;
      if (geo) s.sides.A.team[0].races = ["geo"];
      resolveRound(s, { A: slash(), B: pass });
      resolveRound(s, { A: slash(), B: pass });
      if (clear) s.sides.A.ground = (s.sides.A.ground ?? []).filter((g) => g.kind !== "cloud");
      const from = s.log.length;
      vi.spyOn(Math, "random").mockReturnValue(0.5); // (no precise hit, no dodge, no second breath)
      resolveRound(s, { A: slash(), B: pass });
      vi.restoreAllMocks();
      const hit = s.log.slice(from).find((e) => e.type === "attack" && e.side === "B");
      return { hit: hit?.type === "attack" ? hit : undefined, cloud: (s.sides.A.ground ?? []).some((g) => g.kind === "cloud"), events: s.log.slice(from) };
    };
    const lit = spit(false), weak = spit(true), geo = spit(false, true);
    expect([lit.hit?.skill.name, lit.hit?.attackerIndex, weak.hit?.skill.name]).toEqual(["Flame Spit", 0, "Flame Spit"]);
    expect(lit.cloud).toBe(false);
    expect(lit.hit!.damage).toBeGreaterThanOrEqual(weak.hit!.damage * 1.8);
    expect(geo.hit!.damage).toBe(weak.hit!.damage);
    // On screen (BattleScreen plays the log in order): the hit, marked as setting the cloud alight while it still
    // lies there, then the cloud gone, then its fire. A shot with no cloud to light isn't marked.
    const order = lit.events.filter((e) => (e.type === "attack" && e.side === "B") || (e.type === "ground" && e.side === "A") || (e.type === "effect" && e.kind === "burst"))
      .map((e) => e.type === "attack" ? `hit${e.ignited ? " ignited" : ""}` : e.type === "ground" ? `ground ${e.ground.some((g) => g.kind === "cloud") ? "cloud" : "clear"}` : "fire");
    expect(order).toEqual(["hit ignited", "ground clear", "fire"]);
    expect([weak.hit!.ignited, geo.hit!.ignited]).toEqual([undefined, undefined]);
  });

  it("a creature sent in after a knockout breathes the cloud in too", () => {
    const s = hydra();
    s.sides.B.boss!.breathAt = 1;
    s.sides.A.team[0].hp = 1;
    s.sides.A.team[0].statuses = [{ id: "venom", rounds: 3, dmg: 50 }];
    resolveRound(s, { A: slash(), B: pass });
    expect(s.needsReplacement).toEqual(["A"]);
    sendInReplacement(s, "A", 1);
    expect(s.sides.A.team[1].statuses.some((x) => x.id === "poison")).toBe(true);
  });

  it("a head that's cut down grows back after 5 rounds with 75% HP; two grow back with 50%", () => {
    const s = hydra();
    s.sides.B.boss!.breathAt = 99;
    s.sides.B.team[0].hp = 1;
    resolveRound(s, { A: slash(0), B: pass });
    expect(s.sides.B.team[0].hp).toBe(0);
    for (let r = 0; r < HYDRA.REGROW_ROUNDS - 1; r++) resolveRound(s, { A: slash(1), B: pass });
    expect(s.sides.B.team[0].hp).toBe(0);
    resolveRound(s, { A: slash(1), B: pass });
    expect(s.sides.B.team[0].hp).toBe(Math.round(99999 * 0.75));

    s.sides.B.team[0].hp = 1;
    resolveRound(s, { A: slash(0), B: pass });
    for (let r = 0; r < 3; r++) resolveRound(s, { A: slash(2), B: pass });
    s.sides.B.team[1].hp = 1;
    resolveRound(s, { A: slash(1), B: pass }); // a second head down: the count starts again
    for (let r = 0; r < HYDRA.REGROW_ROUNDS - 1; r++) resolveRound(s, { A: slash(2), B: pass });
    expect(s.sides.B.team[0].hp).toBe(0);
    resolveRound(s, { A: slash(2), B: pass });
    expect(s.sides.B.team[0].hp).toBe(Math.round(99999 * 0.5));
    expect(s.sides.B.team[1].hp).toBe(Math.round(99999 * 0.5));
  });

  it("is beaten when all three heads are down at once", () => {
    const s = hydra();
    s.sides.B.boss!.breathAt = 99;
    for (const i of HYDRA.HEADS) {
      s.sides.B.team[i].hp = 1;
      resolveRound(s, { A: slash(i), B: pass });
    }
    expect(s.winner).toBe("A");
  });

  it("full battles against the AI always finish, with a winner", () => {
    for (let i = 0; i < 10; i++) {
      const A = [0, 1, 2].map(() => buildFighter(CREATURE_BY_ID.dire_wolf, { melee: 30, ranged: 10 }, { mDef: 20, rDef: 20, agility: 20 }, undefined, undefined, undefined, undefined, 16));
      const s = createBattle(A, bossTeam("hydra", 16), {}, "hydra");
      while (!s.winner) {
        resolveRound(s, { A: chooseAiAction(s, "A", "easy"), B: pass });
        for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "easy"));
      }
      expect(["A", "B", "draw"]).toContain(s.winner);
    }
  });
});

describe("the Minotaur", () => {
  // Five sturdy heroes against a Minotaur that can't fall by accident.
  const minotaur = () => {
    const s = createBattle([hero(), hero(), hero(), hero(), hero()], bossTeam("minotaur", 20), {}, "minotaur");
    const m = s.sides.B.team[0];
    m.hp = 99999; m.maxHp = 99999; m.energy = 100;
    return s;
  };
  const jab = { kind: "attack" as const, skillName: "Slash" };
  const said = (s: BattleState, from: number, text: string) => s.log.slice(from).some((e) => e.type === "effect" && e.side === "B" && e.text.includes(text));

  it("lowers its horns one round, and the next fells whoever is in front, whatever its health", () => {
    const s = minotaur();
    s.round = 1; // (it doesn't charge in round 1: this is round 2)
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.01); // (a charge, and no luck for the heroes)
    resolveRound(s, { A: jab, B: pass });
    expect(said(s, 0, "lowers its horns")).toBe(true);
    expect(s.sides.A.team.every((f) => f.hp > 0)).toBe(true);
    // You swap someone else in front: it's them that fall.
    resolveRound(s, { A: { kind: "swap", to: 3 }, B: pass });
    dice.mockRestore();
    expect(s.sides.A.team[3].hp).toBe(0);
    expect(s.sides.A.team[0].hp).toBeGreaterThan(0);
  });

  it("no armour, brace or dodge saves the one in front", () => {
    const s = minotaur();
    s.round = 1;
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.01);
    resolveRound(s, { A: jab, B: pass });
    const front = s.sides.A.team[s.sides.A.active];
    front.statuses.push({ id: "mirage", rounds: 5, chance: 1 }, { id: "brace", rounds: 1, loss: 0.9 });
    resolveRound(s, { A: jab, B: pass });
    dice.mockRestore();
    expect(front.hp).toBe(0);
  });

  it("never lowers its horns in round 1, then again only after its 7-round cooldown", () => {
    const s = minotaur();
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.01);
    const winds: number[] = [];
    for (let r = 0; r < 8 && !s.winner; r++) {
      const at = s.log.length, round = s.round + 1; // (rounds count from 1: resolveRound steps it first)
      resolveRound(s, { A: jab, B: pass });
      if (said(s, at, "lowers its horns")) winds.push(round);
      for (const k of [...s.needsReplacement]) sendInReplacement(s, k, s.sides[k].team.findIndex((f) => f.hp > 0));
    }
    dice.mockRestore();
    expect(winds[0]).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < winds.length; i++) expect(winds[i] - winds[i - 1]).toBeGreaterThanOrEqual(8); // (the charge, then 7 rounds)
  });

  // (Water Body, a one-in-five roll every 7 rounds, washed venom off and it went straight back on: the sims'
  // parties with a bleed or venom still won every time. Cleanse took its place, for every boss.)
  it("cleanses the round after venom's on it: it's gone, and nothing sticks for 3 rounds (the user, 2026-11-23)", () => {
    const s = minotaur();
    const m = s.sides.B.team[0];
    m.statuses.push({ id: "venom", rounds: 9, dmg: 1 });
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.99); // (its roll: a Horn Jab, never the charge)
    const used = () => { const at = s.log.length; resolveRound(s, { A: jab, B: pass }); return said(s, at, BOSS_CLEANSE.move); };
    expect(used()).toBe(false);
    expect(used()).toBe(true);
    expect(m.statuses.some((st) => st.id === "venom")).toBe(false);
    expect(m.statuses.some((st) => st.id === "ward")).toBe(true);
    // Warded, a bleed doesn't take; three rounds on it does, and the round after that it cleanses again.
    const arrows = { kind: "attack" as const, skillName: "Obsidian Arrows" };
    const archer = s.sides.A.team[s.sides.A.active];
    archer.skills = [...archer.skills, MOVE_BY_NAME["Obsidian Arrows"]];
    const bleeding = () => m.statuses.some((st) => st.id === "bleed");
    archer.energy = 100; resolveRound(s, { A: arrows, B: pass });
    expect(bleeding()).toBe(false);
    for (let i = 0; i < 2; i++) resolveRound(s, { A: jab, B: pass });
    archer.energy = 100; resolveRound(s, { A: arrows, B: pass });
    expect(bleeding()).toBe(true);
    expect(used()).toBe(true);
    expect(bleeding()).toBe(false);
    dice.mockRestore();
  });

  it("rolls its moves at random, rolling again for one on cooldown (the user, 2026-11-21)", () => {
    const used: Record<string, number[]> = {};
    for (let fight = 0; fight < 20; fight++) {
      const s = minotaur();
      const m = s.sides.B.team[0];
      const seen: Record<string, number[]> = {};
      for (let r = 1; r <= 30 && !s.winner; r++) {
        if (r % 4 === 0) m.statuses.push({ id: "venom", rounds: 3, dmg: 1 }); // (now and then, something to wash off)
        const at = s.log.length;
        resolveRound(s, { A: jab, B: pass });
        for (const e of s.log.slice(at)) {
          const name = e.type === "attack" && e.side === "B" ? e.skill.name : e.type === "effect" && e.side === "B" && e.text.startsWith("lowers its horns") ? "horns"
            : e.type === "effect" && e.side === "B" && e.text.includes(BOSS_CLEANSE.move) ? BOSS_CLEANSE.move : undefined;
          if (name) (seen[name] ??= []).push(r);
        }
        for (const k of [...s.needsReplacement]) sendInReplacement(s, k, s.sides[k].team.findIndex((f) => f.hp > 0));
      }
      const gaps = (xs: number[] = []) => xs.slice(1).map((x, i) => x - xs[i]);
      for (const g of gaps(seen.Kick)) expect(g).toBeGreaterThanOrEqual(2);
      for (const g of gaps(seen.horns)) expect(g).toBeGreaterThanOrEqual(8);
      for (const [k, v] of Object.entries(seen)) (used[k] ??= []).push(...v);
    }
    // …and it isn't a fixed pattern: every move turns up, and the horns don't always come in round 2.
    for (const k of ["Kick", "horns", "Labrys Cleave", "Horn Jab", BOSS_CLEANSE.move]) expect(used[k]?.length).toBeGreaterThan(0);
    expect(used.horns.some((r) => r > 2 && r < 10)).toBe(true);
  });

  it("its Kick knocks your creature aside for a random teammate", () => {
    const s = minotaur();
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.3); // (round 1: no charge yet, so the kick; then a teammate picked)
    resolveRound(s, { A: jab, B: pass });
    dice.mockRestore();
    expect(s.log.some((e) => e.type === "attack" && e.side === "B" && e.skill.name === "Kick")).toBe(true);
    expect(s.sides.A.active).not.toBe(0);
    expect(s.log.some((e) => e.type === "swap" && e.side === "A")).toBe(true);
  });

  it("full battles against the AI always finish, with a winner", () => {
    for (let i = 0; i < 10; i++) {
      const A = [0, 1, 2, 3, 4].map(() => buildFighter(CREATURE_BY_ID.dire_wolf, { melee: 30, ranged: 10 }, { mDef: 20, rDef: 20, agility: 20 }, undefined, undefined, undefined, undefined, 20));
      const s = createBattle(A, bossTeam("minotaur", 20), {}, "minotaur");
      while (!s.winner) {
        resolveRound(s, { A: chooseAiAction(s, "A", "easy"), B: pass });
        for (const k of [...s.needsReplacement]) sendInReplacement(s, k, chooseAiReplacement(s, k, "easy"));
      }
      expect(["A", "B", "draw"]).toContain(s.winner);
    }
  });
});
