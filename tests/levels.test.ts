import { describe, it, expect } from "vitest";
import { CREATURE_BY_ID, CREATURES_BY_RARITY } from "../lib/creatures/creatureData";
import { rollCreature } from "../lib/creatures/creatureRoll";
import { proficiencyAt, rollsOf, hpAt, addXp, xpToNext, MAX_LEVEL, REF_LEVEL, HP_SCALE, shareXp, impactsFromLog, addPlayerXp, playerXpToNext, canFind, SCAN_UNLOCK, xpShown } from "../lib/creatures/levels";
import { starterCreature, STARTER_LEVEL } from "../lib/creatures/starter";
import { buildFighter } from "../lib/combat/loadout";
import { newWitchGame, guess, walkAway, remaining, drawNext, odds, sitDown, isSeated, DECK, MAX_CORRECT, type WitchGame } from "../lib/dungeon/witch";
import { startRun, curse, illnessTick, illnessesOf, stabTarget, makeRoom, enemyLevel, ILLNESS_DAMAGE, ILLNESS_ACTIONS, DEEP_ROUTE } from "../lib/dungeon/run";
import { rollMap, routeLength } from "../lib/dungeon/map";
import { DUNGEONS, ABYSS_WARDEN_LEVEL, BROOD_LEVEL, bossLevel, endRun } from "../lib/dungeon/run";

describe("creature levels", () => {
  it("level 1 is only its rolls; level 15 is the species plus its rolls", () => {
    for (const t of Object.values(CREATURES_BY_RARITY).flat()) {
      const roll = rollCreature(t).proficiency;
      const rolls = rollsOf(t, roll);
      expect(proficiencyAt(t, roll, 1, 0)).toEqual(rolls);
      expect(proficiencyAt(t, roll, REF_LEVEL, 0)).toEqual(roll);
      // (Rolls were zero-sum till 2026-12-18; now each is within ROLL_CAP of nothing.)
      expect(Object.values(rolls).every((v) => Math.abs(v) <= 10)).toBe(true);
    }
  });

  it("two Legendaries of a species at level 1 in the same gear differ only by their rolls (HP only by their HP % roll)", () => {
    const t = CREATURE_BY_ID.ironhide;
    const ra = rollCreature(t).proficiency, rb = rollCreature(t).proficiency;
    const a = buildFighter(t, { melee: 20 }, { mDef: 20 }, undefined, ra, undefined, undefined, 1);
    const b = buildFighter(t, { melee: 20 }, { mDef: 20 }, undefined, rb, undefined, undefined, 1);
    // At level 1 the species' HP % is none yet: what's left is each one's roll on it.
    expect(a.proficiency.hp).toBe(ra.hp - t.proficiency.hp);
    // (Their HP with each one's HP % taken back off: the same within a few %, the taking off being rounded; birth rolls' HP %
    // moves are 3–10 since 2026-12-18.)
    const bareA = a.maxHp / (1 + a.proficiency.hp / 100), bareB = b.maxHp / (1 + b.proficiency.hp / 100);
    expect(Math.abs(bareA - bareB) / bareB).toBeLessThan(0.06);
    for (const k of Object.keys(a.proficiency) as (keyof typeof a.proficiency)[]) expect(Math.abs(a.proficiency[k] - b.proficiency[k])).toBeLessThanOrEqual(20);
  });

  it("HP is bigger in general, and grows with level", () => {
    const t = CREATURE_BY_ID.moss_wolf;
    expect(hpAt(t, REF_LEVEL, 0)).toBe(Math.round(t.baseHp * HP_SCALE));
    expect(hpAt(t, 1, 0)).toBeLessThan(hpAt(t, 10, 0));
    expect(hpAt(t, 30, 0)).toBeGreaterThan(hpAt(t, REF_LEVEL, 0));
  });

  it("XP levels you up, and stops at the max level", () => {
    expect(addXp({ level: 1, xp: 0 }, xpToNext(1))).toMatchObject({ level: 2, xp: 0, gained: 1 });
    expect(addXp({ level: 1, xp: 0 }, xpToNext(1) + xpToNext(2) + 5)).toMatchObject({ level: 3, xp: 5 });
    expect(addXp({ level: MAX_LEVEL - 1, xp: 0 }, 1e6)).toMatchObject({ level: MAX_LEVEL, xp: 0 });
    // The top is 50 (the user, 2026-11-23: it was 30): a Lv 30 creature levels on.
    expect(MAX_LEVEL).toBe(50);
    expect(addXp({ level: 30, xp: 0 }, xpToNext(30))).toMatchObject({ level: 31, xp: 0, gained: 1 });
  });
});

describe("the card witch", () => {
  it("deals from a 33-card deck (1–11 in three suits), every card left equally likely", () => {
    expect(DECK).toHaveLength(33);
    const firsts = new Map<number, number>();
    for (let i = 0; i < 11000; i++) { const n = newWitchGame().card.n; firsts.set(n, (firsts.get(n) ?? 0) + 1); }
    for (let n = 1; n <= 11; n++) expect((firsts.get(n) ?? 0) / 11000).toBeCloseTo(1 / 11, 1);
    // From a 6 with nothing else played: 15 higher, 15 lower, 2 more sixes.
    const g = { card: { n: 6, suit: "melee" as const }, history: [] };
    expect(remaining(g)).toHaveLength(32);
    const [right, stick, wrong] = odds(g, "higher");
    expect(right).toBeCloseTo(15 / 32);
    expect(stick).toBeCloseTo(2 / 32);
    expect(wrong).toBeCloseTo(15 / 32);
    expect(odds({ card: { n: 11, suit: "magic" }, history: [] }, "lower")[2]).toBe(0); // can't lose at the top
  });

  it("a card that's been played never comes up again", () => {
    // All three sixes and every high card gone: from the last six, the next is always lower.
    const history = [{ n: 6, suit: "melee" as const }, { n: 6, suit: "ranged" as const },
      ...DECK.filter((c) => c.n > 6)];
    const g = { card: { n: 6, suit: "magic" as const }, history };
    expect(odds(g, "lower")).toEqual([1, 0, 0]);
    for (let i = 0; i < 200; i++) expect(drawNext(g).n).toBeLessThan(6);
    // Play a whole game out: no card twice.
    let w = newWitchGame();
    for (let i = 0; i < 100 && w.state === "playing"; i++) w = guess(w, w.card.n >= 6 ? "lower" : "higher");
    const seen = [...w.history, w.card].map((c) => `${c.n}${c.suit}`);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("right +1, stick nothing, wrong loses; walk away any time and see the next card; the deck runs out", () => {
    const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };
    const g = { ...newWitchGame(), card: { n: 6, suit: "melee" as const } };
    // The 32 cards left run 1–5, 7–11 melee, then 1–11 ranged…: index 31 is the 11 of magic, index 5 the 7 of melee.
    const at = (i: number) => seq([(i + 0.5) / 32]);
    expect(guess(g, "higher", at(5)).last?.result).toBe("right");
    expect(guess(g, "higher", at(15))).toMatchObject({ correct: 0, state: "playing", last: { result: "stick" } }); // the 6 of ranged
    expect(guess(g, "lower", at(31))).toMatchObject({ state: "lost" });
    const left = walkAway({ ...g, correct: 3 });
    expect(left).toMatchObject({ state: "left", correct: 3 });
    expect(left.peek).toBeDefined();
    expect(remaining(g).some((c) => c.n === left.peek!.n && c.suit === left.peek!.suit)).toBe(true);
    expect(guess({ ...g, correct: MAX_CORRECT - 1 }, "higher", at(5))).toMatchObject({ state: "left", peek: expect.anything() });
  });

  it("losing stabs whoever was last on the field (else the first of your team): 15% a room for 3 rooms", () => {
    const run = { ...startRun(["a", "b"], ["a", "b"], {}, 2), lastOnField: "b" };
    expect(stabTarget(run)).toBe("b");
    expect(stabTarget({ ...run, lastOnField: undefined })).toBe("a");
    let r = curse(run);
    expect(illnessesOf(r)).toEqual([{ id: "b", left: ILLNESS_ACTIONS }]);
    for (let i = 0; i < ILLNESS_ACTIONS; i++) r = illnessTick(r).run;
    expect(r.hp.b).toBeCloseTo(1 - ILLNESS_DAMAGE * ILLNESS_ACTIONS);
    expect(illnessesOf(r)).toEqual([]);
    expect("illnesses" in r || "illness" in r).toBe(false);
    expect(illnessTick(r).hurt).toBeUndefined();
  });

  it("illnesses stack, each counting down on its own (decision 39): two on one creature hurt twice as much", () => {
    const run = { ...startRun(["a", "b"], ["a", "b"], {}, 2), lastOnField: "b" };
    let r = curse(run);
    r = illnessTick(r).run;                        // the first has 2 left
    r = curse(r);                                  // a second witch: 3
    expect(illnessesOf(r).map((i) => i.left)).toEqual([ILLNESS_ACTIONS - 1, ILLNESS_ACTIONS]);
    const hp = r.hp.b;
    const t = illnessTick(r);
    expect(t.hurt).toBe("b");
    expect(t.run.hp.b).toBeCloseTo(hp - 2 * ILLNESS_DAMAGE);
    r = illnessTick(illnessTick(t.run).run).run;   // the first ran out a tick before the second
    expect(r.hp.b).toBeCloseTo(1 - ILLNESS_DAMAGE * 2 * ILLNESS_ACTIONS);
    expect(illnessesOf(r)).toEqual([]);
    // A run saved before they stacked: its one illness is read, and counts down the same.
    const old = { ...run, illness: { id: "a", left: 1 } };
    expect(illnessesOf(old)).toEqual([{ id: "a", left: 1 }]);
    expect(illnessTick(old)).toMatchObject({ hurt: "a", run: { hp: { a: 1 - ILLNESS_DAMAGE } } });
    expect(illnessTick(old).run.illness).toBeUndefined();
  });
});

describe("the Deep Labyrinth", () => {
  it(`is ${DEEP_ROUTE} rooms from the entrance to the lair`, () => {
    for (let i = 0; i < 10; i++) expect(routeLength(rollMap(false, Math.random, DUNGEONS[2].spec))).toBe(DEEP_ROUTE);
  });
  it("has higher-level, rarer creatures than the Labyrinth, and the Hydra at the top", () => {
    expect(enemyLevel(2, "easy", 1)).toBeGreaterThan(enemyLevel(1, "easy", 1));
    const den = makeRoom("easy", Math.random, 10, 2);
    expect(den.enemies!.every((e) => (e.level ?? 0) >= 9)).toBe(true); // rooms 6–10: Lv 9+
    const boss = makeRoom("boss", Math.random, 15, 2);
    expect(boss.boss).toBe("hydra");
    expect(boss.enemies).toBeUndefined();
    expect(makeRoom("boss", Math.random, 8, 1).boss).toBe("cyclops");
  });
  it("the Abyss: the Deep Labyrinth's climb with higher levels and rarer gear, and the Brood Mother at the top", () => {
    const rank = (r: string) => ["common", "uncommon", "rare", "epic", "legendary"].indexOf(r);
    expect(DUNGEONS[3].spec).toEqual(DUNGEONS[2].spec);
    for (const [i, [upTo, min, max]] of DUNGEONS[3].levels.entries()) {
      const [upTo2, min2, max2] = DUNGEONS[2].levels[i];
      expect([upTo, min > min2, max > max2]).toEqual([upTo2, true, true]);
    }
    expect(DUNGEONS[3].maxLevel).toBeGreaterThan(DUNGEONS[2].maxLevel);
    for (const kind of ["easy", "hard", "camp", "miniboss"] as const) {
      const [c3, g3] = DUNGEONS[3].foes[0][kind], [c2, g2] = DUNGEONS[2].foes[0][kind];
      expect(c3).toBe(c2);                         // the same creatures…
      expect(rank(g3)).toBe(rank(g2) + 1);         // …a rarity up in gear
    }
    const den = makeRoom("easy", Math.random, 10, 3);
    expect(den.enemies!.every((e) => (e.level ?? 0) >= 20)).toBe(true); // (Lv 18–28 since 2026-12-09)
    // At the top since 2026-12-09: the Brood Mother (the Warden's pack retired; a run rolled before keeps it).
    const boss = makeRoom("boss", Math.random, 15, 3);
    expect(boss.boss).toBe("broodmother");
    expect(boss.enemies).toBeUndefined();
    expect(bossLevel(3)).toBe(BROOD_LEVEL);
    expect(ABYSS_WARDEN_LEVEL).toBe(25); // (kept for runs from before)
  });
  it("counts Abyss runs apart from the other two", () => {
    const run = { ...startRun(["a"], ["a"], {}, 1, Math.random, 3), status: "cleared" as const };
    expect(run.dungeon).toBe(3);
    const after = endRun({ meta: { runs: 9, clears: 3, deepClears: 1, injuries: {}, bag: [] }, run }).meta;
    expect([after.clears, after.deepClears, after.abyssClears]).toEqual([3, 1, 1]);
  });
});

describe("enemy levels by depth", () => {
  const range = (d: 1 | 2, kind: Parameters<typeof enemyLevel>[1], depth: number) => {
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) seen.add(enemyLevel(d, kind, depth));
    return [Math.min(...seen), Math.max(...seen)];
  };
  it("the Labyrinth: rooms 1–2 are Lv 1–3, room 3 Lv 1–4, rooms 4–6 Lv 1–7, the rest Lv 3–7", () => {
    for (const depth of [1, 2]) expect(range(1, "easy", depth)).toEqual([1, 3]);
    expect(range(1, "easy", 3)).toEqual([1, 4]);
    for (const depth of [4, 5, 6]) expect(range(1, "easy", depth)).toEqual([1, 7]);
    for (const depth of [7, 8, 9]) expect(range(1, "easy", depth)).toEqual([3, 7]);
  });
  it("nothing in the Labyrinth is over Lv 7 (bar the Cyclops); the Deep Labyrinth goes higher", () => {
    for (const kind of ["easy", "hard", "miniboss"] as const) for (const depth of [1, 5, 9]) expect(range(1, kind, depth)[1]).toBeLessThanOrEqual(7);
    expect(range(2, "easy", 1)[0]).toBeGreaterThan(5);
    expect(range(2, "easy", 15)[1]).toBeGreaterThan(7);
  });
});

describe("sharing a fight's XP", () => {
  it("goes by impact, but everyone on the team gets at least 10% — even one that never fought", () => {
    const shares = shareXp(100, [{ dealt: 300, taken: 100 }, { dealt: 50, taken: 0 }, { dealt: 0, taken: 0 }]);
    expect(shares[2]).toBe(10);
    expect(shares[0]).toBeGreaterThan(shares[1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(99);
    expect(shareXp(90, [{ dealt: 0, taken: 0 }, { dealt: 0, taken: 0 }, { dealt: 0, taken: 0 }])).toEqual([30, 30, 30]);
  });
  it("a creature at the top level takes half its share; the rest goes to the others", () => {
    const even = [{ dealt: 10, taken: 0 }, { dealt: 10, taken: 0 }, { dealt: 10, taken: 0 }];
    expect(shareXp(90, even)).toEqual([30, 30, 30]);
    expect(shareXp(90, [{ ...even[0], maxed: true }, even[1], even[2]])).toEqual([15, 38, 38]);
    expect(shareXp(90, even.map((e) => ({ ...e, maxed: true })))).toEqual([15, 15, 15]);
  });
  it("reads who did what from the fight's log", () => {
    const log = [
      { type: "attack", side: "A", attackerIndex: 0, targetIndex: 0, damage: 20 },
      { type: "attack", side: "A", attackerIndex: 1, targetIndex: 0, damage: 5, missed: true },
      { type: "attack", side: "B", attackerIndex: 0, targetIndex: 2, damage: 8 },
    ];
    expect(impactsFromLog(log, "A", 3)).toEqual([{ dealt: 20, taken: 0 }, { dealt: 0, taken: 0 }, { dealt: 0, taken: 8 }]);
  });
});

describe("your explorer level", () => {
  it("levels up from XP and decides how rare a creature a scan can find", () => {
    expect(addPlayerXp({ level: 1, xp: 0 }, playerXpToNext(1)).level).toBe(2);
    expect(canFind(1, "uncommon")).toBe(true);
    expect(canFind(1, SCAN_UNLOCK.legendary > 1 ? "legendary" : "common")).toBe(SCAN_UNLOCK.legendary <= 1);
    expect(canFind(SCAN_UNLOCK.epic, "epic")).toBe(true);
  });
  it("your first creature is a Rare at level 3", () => {
    const s = starterCreature() as { rarity: string; level?: number };
    expect(s.rarity).toBe("rare");
    expect(s.level).toBe(STARTER_LEVEL);
    expect(STARTER_LEVEL).toBe(3);
  });
});

describe("the card witch's prizes", () => {
  it("shows the card you'd win; a right guess wins it and turns over another", () => {
    let n = 0;
    const roll = () => `prize${++n}`;
    let g = newWitchGame(Math.random, roll);
    expect(g.prize).toBe("prize1");
    expect(g.won).toEqual([]);
    // Force a right guess: from 1, the next card can only be higher or the same.
    g = { ...g, card: { n: 1, suit: "melee" } };
    for (let i = 0; i < 50 && g.correct === 0; i++) g = guess({ ...g, card: { n: 1, suit: "melee" } }, "higher", Math.random, roll);
    expect(g.won).toEqual(["prize1"]);
    expect(g.prize).toBe("prize2");
  });

  it("the prize after this one waits face down behind it, and comes forward on a right guess", () => {
    let n = 0;
    const roll = () => `prize${++n}`;
    let g = newWitchGame(Math.random, roll);
    expect([g.prize, g.nextPrize]).toEqual(["prize1", "prize2"]);
    const fromOne = (w: WitchGame) => { let x = w; for (let i = 0; i < 50 && x.correct === w.correct; i++) x = guess({ ...x, card: { n: 1, suit: "melee" } }, "higher", Math.random, roll); return x; };
    g = fromOne(g);
    expect([g.prize, g.nextPrize]).toEqual(["prize2", "prize3"]);
    // Her last prize has nothing behind it, and winning it ends the game.
    g = fromOne({ ...g, correct: MAX_CORRECT - 2 });
    expect(g.prize).toBe("prize3");
    expect(g.nextPrize).toBeUndefined();
    g = fromOne(g);
    expect(g.state).toBe("left");
    expect(g.won?.at(-1)).toBe("prize3");
  });

  it("you sit down at her table first (a game underway from an old save counts)", () => {
    const g = newWitchGame();
    expect(isSeated(g)).toBe(false);
    expect(isSeated(sitDown(g))).toBe(true);
    expect(isSeated({ ...g, history: [{ n: 3, suit: "magic" }] })).toBe(true);
  });
});

import { withQuickAttack, QUICK_ATTACK } from "../lib/creatures/starter";
import { MOVE_BY_NAME as MOVES } from "../lib/creatures/creatureData";

describe("the starter's quick attack", () => {
  it("every starter knows a quick attack (its race kit's, or haste), whatever it rolls", () => {
    for (let i = 0; i < 300; i++) {
      const s = starterCreature() as { moves?: string[] };
      expect(s.moves?.some((n) => ["dash", "quick"].includes(MOVES[n]?.effect?.kind ?? ""))).toBe(true);
      expect(s.moves?.length).toBeLessThanOrEqual(4);
    }
  });
  it("takes the last species move's place, of its own class; one it rolled is kept", () => {
    const t = CREATURES_BY_RARITY.rare[0];
    // (Species now start with their quick move, so take four of its moves without one.)
    const own = t.skills.filter((s) => !["dash", "quick"].includes(s.effect?.kind ?? "")).map((s) => s.name).slice(0, 4);
    const out = withQuickAttack(t, own);
    expect(out).toContain(QUICK_ATTACK[t.cls]);
    expect(MOVES[QUICK_ATTACK[t.cls]].type).toBe(t.cls);
    expect(out.slice(0, own.length - 1)).toEqual(own.slice(0, own.length - 1));
    expect(withQuickAttack(t, [...own.slice(0, 3), "Quickcast"])).toEqual([...own.slice(0, 3), "Quickcast"]);
  });
});

describe("the XP shown after a fight (xpShown)", () => {
  it("shows where a creature was and got to, and what's left to its next level", () => {
    const s = xpShown({ level: 3, xp: 10 }, 20);
    expect(s.from).toEqual({ level: 3, xp: 10, fill: 10 / xpToNext(3) });
    expect(s.to).toEqual({ level: 3, xp: 30, fill: 30 / xpToNext(3), need: xpToNext(3) - 30 });
  });
  it("carries over a level up, and is full with nothing left at the top", () => {
    const s = xpShown({ level: 3, xp: xpToNext(3) - 5 }, 12);
    expect(s.to.level).toBe(4);
    expect(s.to.xp).toBe(7);
    const top = xpShown({ level: MAX_LEVEL - 1, xp: 0 }, 1e6);
    expect(top.to).toEqual({ level: MAX_LEVEL, xp: 0, fill: 1, need: 0 });
  });
});
