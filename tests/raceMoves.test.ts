import { describe, it, expect, vi } from "vitest";
import { createBattle, resolveRound, affordableSkills, type BattleAction } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { CREATURE_BY_ID as LIVE_BY_ID, CREATURE_TEMPLATES, isRetiredMove, PRE_V2_SPECIES, RACE_MOVES, LEARNABLE_MOVES, MOVE_BY_NAME, movesAvailableTo, resolveMoves, canLearnFromCodex } from "../lib/creatures/creatureData";
// Battle mechanics tests use the older species, with the moves they were written with.
const CREATURE_BY_ID = { ...LIVE_BY_ID, ...PRE_V2_SPECIES };
import { codexDrop, dropFromOutcome, RACE_CODEX_MOVES, SCAN_TATTERED_SHARE } from "../lib/drops";
import { retireLearned, retireMoves, upgradeMoveSet } from "../lib/creatures/instance";
import { makeCreatureDrop } from "../lib/creatures/summon";
import { KLUTZ, renamedMove } from "../lib/creatures/creatureData";
import type { CreatureOrItemDrop } from "../lib/types";

const hit = (skillName: string): BattleAction => ({ kind: "attack", skillName });
const fighter = (id: string, moves: string[]) => buildFighter(CREATURE_BY_ID[id], { melee: 20, ranged: 20 }, { mDef: 5, rDef: 5 }, moves);

describe("what a creature can use and learn", () => {
  it("its own (rolled) moves and what it learned from codexes: its core moves are its own", () => {
    const wolf = LIVE_BY_ID.moss_wolf; // Beast, melee
    const names = (own: string[], learned: string[] = []) => movesAvailableTo(wolf, learned, own).map((m) => m.name);
    expect(names([])).toEqual(["Strike", "Smash", "Rush"]);
    expect(names([LEARNABLE_MOVES[1].name])).toEqual([LEARNABLE_MOVES[1].name]);
    // A learnable move and Pounce (Beast), once learned; Mirage isn't Beast; Maul is retired.
    expect(names(["Strike", "Smash", "Rush"], ["Maul", LEARNABLE_MOVES[0].name, "Pounce", "Mirage"]))
      .toEqual(["Strike", "Smash", "Rush", LEARNABLE_MOVES[0].name, "Pounce"]);
    // Its core moves are neutral (2026-11-12).
    expect(movesAvailableTo(wolf).every((m) => m.asRace === undefined)).toBe(true);
  });

  it("the race kits are retired (2026-11-12): no one learns them, and their codexes become others of the same rarity", () => {
    expect(canLearnFromCodex(LIVE_BY_ID.moss_wolf, "Maul")).toBe(false);
    expect(canLearnFromCodex(LIVE_BY_ID.moss_wolf, "Heavy Blow")).toBe(false);
    const maul = codexDrop("Maul", "123") as CreatureOrItemDrop, lunge = codexDrop("Lunge", "123") as CreatureOrItemDrop;
    expect([maul.rarity, lunge.rarity]).toEqual(["rare", "common"]); // heavy: Rare; light: Common, as they were
    expect(isRetiredMove(maul.codexMove!) || isRetiredMove(lunge.codexMove!)).toBe(false);
    expect((codexDrop("Maul", "123") as CreatureOrItemDrop).codexMove).toBe(maul.codexMove); // the same every time
    expect(RACE_CODEX_MOVES.map((m) => m.name)).toEqual(expect.arrayContaining(["Pounce", "Mirage"]));
    for (const n of ["Strike", "Smash", "Maul", "Gore"]) expect(RACE_CODEX_MOVES.map((m) => m.name)).not.toContain(n);
  });

  it("learnable codexes work on anyone; race codexes only on that race", () => {
    expect(canLearnFromCodex(CREATURE_BY_ID.cave_bat, LEARNABLE_MOVES[0].name)).toBe(true);
    expect(canLearnFromCodex(CREATURE_BY_ID.cave_bat, "Mirage")).toBe(false);
    expect(canLearnFromCodex(CREATURE_BY_ID.moss_wolf, "Pounce")).toBe(true);
  });

  it("race moves: only the species on the user's list (the v2 codex review, 2026-11-16)", () => {
    const LISTS: Record<string, string[]> = {
      "Pounce":           ["moss_wolf", "bellow_toad", "dire_wolf", "cave_bat", "crystalback", "hollow_matriarch", "veilstalker", "void_serpent", "leafblade_scout", "aurelius", "gleamling", "deep_angler", "plague_rat", "cinder_husk", "gutsnout"],
      "Mirage":           ["dust_sprite", "flicker_wisp", "veilstalker", "the_watcher", "dustwraith", "mr_shadows", "swamp_witch", "sylvaran", "gleamling", "flame_imp", "thunderhead", "dreadpox", "pale_rider", "gloom_gnome", "hexed_puppet", "mole_hag", "labyrinth_sprite", "tribal_marksman"], // (+ the Tribal Marksman, the user's tick, 2026-12-06)
      "Erupt":            ["ironhide", "rust_beetle", "crystalback", "crystal_golem", "dust_sprite", "dustwraith", "mr_shadows", "swamp_witch", "gleamling", "flame_imp", "thunderhead", "tunnel_wyrm", "dreadpox", "cinder_husk"],
      "Bombard":          ["hollow_matriarch", "storm_phoenix", "thicket_archer", "leafblade_scout", "aurelius", "sylvaran", "rotgut_fly", "pale_rider"],
      "Rabid Bite":       ["moss_wolf", "bellow_toad", "ironhide", "cave_bat", "rust_beetle", "crystalback", "hollow_matriarch", "veilstalker", "void_serpent", "shambler", "dustwraith", "mr_shadows", "swamp_witch", "deep_angler", "tunnel_wyrm", "plague_rat", "rotgut_fly", "glob", "dreadpox", "skinwing"],
      "Corpsify":         ["rattlebones", "shambler", "dustwraith", "mr_shadows", "storm_phoenix", "plague_rat", "glob", "dreadpox", "pale_rider", "cinder_husk", "hexed_puppet"],
    };
    for (const [move, ids] of Object.entries(LISTS))
      for (const t of CREATURE_TEMPLATES) expect(canLearnFromCodex(t, move), `${move} ${t.id}`).toBe(ids.includes(t.id));
    // Taken off: Pounce from the Amber Wasp and Skull Raven, Mirage from the Void Serpent, Corpsify from the Hollow Matriarch.
    for (const [id, m] of [["amber_wasp", "Pounce"], ["storm_phoenix", "Pounce"], ["void_serpent", "Mirage"], ["hollow_matriarch", "Corpsify"]]) expect(canLearnFromCodex(CREATURE_BY_ID[id], m), `${m} ${id}`).toBe(false);
  });

  it("Erupt: 75 magic damage, 45 energy (60 until the user's option B, 2026-12-21; 70 until 2026-11-25), a 25% chance to cripple for 3-5 rounds", () => {
    expect(MOVE_BY_NAME.Erupt).toMatchObject({ damage: 75, energyCost: 45, /* (75 since Big moves, 2026-12-12) */ type: "magic", race: "geo", effect: { kind: "cripple", chance: 0.25, minRounds: 3, maxRounds: 5 } });
    // Its cripple lasts 3 to 5 rounds after this one (+1: it ticks at the end of this round).
    const lengths = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const st = createBattle([fighter("thunderhead", ["Erupt"])], [fighter("moss_wolf", ["Slash"])]);
      resolveRound(st, { A: hit("Erupt"), B: hit("Slash") });
      const c = st.sides.B.team[0].statuses.find((x) => x.id === "cripple");
      if (c) lengths.add(c.rounds);
    }
    expect([...lengths].sort()).toEqual([3, 4, 5]);
  });

  it("consumables: Common a Lesser Potion or a Common codex, Uncommon a Tattered XP Scroll or an Uncommon codex, Rare a Healing Potion or a Rare codex", () => {
    const random = vi.spyOn(Math, "random");
    random.mockReturnValue(0.99); // past the codex share: the potion
    const potion = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity: "common" });
    const healing = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity: "rare" });
    random.mockReturnValue(0);    // under it: a codex
    const basic = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity: "common" });
    const strong = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity: "rare" });
    const tattered = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity: "uncommon" });
    random.mockReturnValueOnce(SCAN_TATTERED_SHARE); // past the Tattered scroll's share: an Uncommon codex (the pick itself at 0)
    // (Pinned too: an Uncommon codex can also be a special one, past the learnable moves.)
    const codex = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity: "uncommon" });
    random.mockRestore();
    expect(healing && "potion" in healing && healing.potion).toBe("potion");
    expect(healing && "rarity" in healing && healing.rarity).toBe("rare");
    expect(strong && "codexMove" in strong && !!strong.codexMove).toBe(true);
    expect(strong && "rarity" in strong && strong.rarity).toBe("rare");
    expect(potion && "potion" in potion && potion.potion).toBe("lesser");
    expect(basic && "codexMove" in basic && !!basic.codexMove).toBe(true);
    expect(basic && "rarity" in basic && basic.rarity).toBe("common");
    expect(codex && "codexMove" in codex && LEARNABLE_MOVES.some((m) => m.name === codex.codexMove)).toBe(true);
    expect(tattered && "scroll" in tattered && tattered.scroll).toBe("tattered");
  });

  it("scans never give a codex of a retired move", () => {
    const bad: string[] = [];
    for (let i = 0; i < 300; i++) for (const rarity of ["common", "uncommon", "rare"] as const) {
      const d = dropFromOutcome({ outcome: "item", itemCategory: "consumable", rarity }) as CreatureOrItemDrop | null;
      if (d?.codexMove && isRetiredMove(d.codexMove)) bad.push(d.codexMove);
    }
    expect(bad).toEqual([]);
  });
});

describe("race moves", () => {
  it("each race has one, and only creatures of that race can learn it", () => {
    expect(new Set(RACE_MOVES.map((m) => m.race)).size).toBe(6);
    const wolf = CREATURE_BY_ID.moss_wolf; // beast
    expect(movesAvailableTo(wolf).map((m) => m.name)).not.toContain("Pounce"); // not until learned
    expect(movesAvailableTo(wolf, ["Pounce", "Mirage"]).map((m) => m.name)).toContain("Pounce");
    expect(movesAvailableTo(wolf, ["Pounce", "Mirage"]).map((m) => m.name)).not.toContain("Mirage");
    expect(resolveMoves(wolf, ["Pounce", "Mirage", "Slash"]).map((m) => m.name)).toEqual(["Pounce", "Slash"]);
  });

  it("Pounce strikes first even when slower, and hits the wounded harder", () => {
    const slow = fighter("crystalback", ["Pounce", "Slash"]);   // agility 4%
    const fast = fighter("bellow_toad", ["Slash", "Bolt"]);      // agility 24%
    const s = createBattle([slow], [fast]);
    resolveRound(s, { A: hit("Pounce"), B: hit("Slash") });
    const attacks = s.log.filter((e) => e.type === "attack");
    expect(attacks[0].type === "attack" && attacks[0].attacker).toBe("Crystalback");

    // Same hit on a healthy and a wounded target (no precise hits; the same damage roll).
    const fixed = vi.spyOn(Math, "random").mockReturnValue(0.5);
    const dmg = (st: ReturnType<typeof createBattle>) => {
      resolveRound(st, { A: hit("Pounce"), B: hit("Slash") });
      const e = st.log.find((x) => x.type === "attack" && x.side === "A");
      return e && e.type === "attack" && !e.precise ? e.damage : null;
    };
    let a: number | null = null, b: number | null = null;
    for (let i = 0; i < 50 && (a === null || b === null); i++) {
      a ??= dmg(createBattle([slow], [fast]));
      b ??= dmg(createBattle([slow], [fast], { B: [Math.floor(fast.maxHp / 3)] }));
    }
    fixed.mockRestore();
    expect(b!).toBe(Math.round(a! * 1.5));
  });

  it("Rabid Bite's venom ticks 10% of max HP for 3–5 rounds, even on the bench", () => {
    for (let n = 0; n < 30; n++) {
      const biter = fighter("rust_beetle", ["Rabid Bite", "Jab"]);
      const victim = { ...fighter("crystal_golem", ["Jab"]), maxHp: 500, hp: 500 };
      const spare = fighter("crystal_golem", ["Jab"]);
      const s = createBattle([biter], [victim, spare]);
      resolveRound(s, { A: hit("Rabid Bite"), B: hit("Jab") });
      expect(s.sides.B.team[0].statuses.find((x) => x.id === "venom")?.dmg).toBe(50);
      resolveRound(s, { A: hit("Jab"), B: { kind: "swap", to: 1 } }); // to the bench — still bitten
      for (let r = 0; r < 6; r++) resolveRound(s, { A: hit("Jab"), B: hit("Jab") });
      const ticks = s.log.filter((e) => e.type === "effect" && e.kind === "venom" && e.side === "B" && e.index === 0).length;
      expect(ticks).toBeGreaterThanOrEqual(3);
      expect(ticks).toBeLessThanOrEqual(5);
    }
  });

  it("Mirage makes attacks shimmer away", () => {
    const sprite = fighter("flicker_wisp", ["Mirage", "Spark"]); // Divine
    const wolf = fighter("moss_wolf", ["Slash"]);
    let dodged = 0, swings = 0;
    for (let n = 0; n < 200; n++) {
      const s = createBattle([{ ...sprite, maxHp: 999, hp: 999 }], [wolf]);
      resolveRound(s, { A: hit("Mirage"), B: hit("Slash") });
      resolveRound(s, { A: hit("Spark"), B: hit("Slash") });
      for (const e of s.log) if (e.type === "attack" && e.side === "B" && s.log.indexOf(e) > s.log.findIndex((x) => x.type === "effect")) {
        swings++;
        if (e.evaded) dodged++;
      }
    }
    expect(dodged / swings).toBeGreaterThan(0.2);
    expect(dodged / swings).toBeLessThan(0.4);
  });

  it("Corpsify: knocked out next round → back with 55% HP; then a 3-round cooldown", () => {
    const bones = fighter("rattlebones", ["Corpsify", "Slash"]);
    const brute = { ...fighter("dire_wolf", ["Devastator"]), maxHp: 999, hp: 999 };
    // Cast while healthy (the wolf is faster, so it hits first this round)…
    const s = createBattle([{ ...bones, maxHp: 400, hp: 400 }], [brute]);
    resolveRound(s, { A: hit("Corpsify"), B: hit("Devastator") });
    const me = s.sides.A.team[0];
    // …then it's knocked out next round, and rises again.
    me.hp = 5;
    s.sides.B.team[0].energy = 100;
    resolveRound(s, { A: hit("Slash"), B: hit("Devastator") });
    expect(me.hp).toBe(Math.round(me.maxHp * 0.55));
    expect(s.log.some((e) => e.type === "effect" && e.kind === "revive")).toBe(true);
    expect(s.winner).toBeNull();
    // Recharging for 3 rounds after it was cast (one has passed), then usable again.
    for (let r = 0; r < 2; r++) {
      expect(affordableSkills(me).map((x) => x.name)).not.toContain("Corpsify");
      me.energy = 100; me.hp = me.maxHp; s.sides.B.team[0].energy = 0;
      resolveRound(s, { A: hit("Slash"), B: { kind: "pass" } });
    }
    me.energy = 100;
    expect(affordableSkills(me).map((x) => x.name)).toContain("Corpsify");
  });

  it("Corpsify wears off after next round", () => {
    const bones = fighter("rattlebones", ["Corpsify", "Slash"]);
    const s = createBattle([bones], [fighter("moss_wolf", ["Jab"])]);
    resolveRound(s, { A: hit("Corpsify"), B: hit("Jab") });
    expect(s.sides.A.team[0].statuses.some((x) => x.id === "corpsify")).toBe(true);
    resolveRound(s, { A: hit("Slash"), B: hit("Jab") });
    expect(s.sides.A.team[0].statuses.some((x) => x.id === "corpsify")).toBe(false);
  });

  it("Bombard (Barrage until 2026-12-05) hits every enemy on the field", () => {
    const archer = fighter("thicket_archer", ["Bombard"]);
    const s = createBattle([archer], [fighter("moss_wolf", ["Jab"]), fighter("cave_bat", ["Flick"])]);
    s.sides.B.partner = 1;
    const rand = vi.spyOn(Math, "random").mockReturnValue(0.5); // no precise hits or dodges: both live to act
    resolveRound(s, { A: hit("Bombard"), B: hit("Jab") });
    rand.mockRestore();
    const targets = s.log.filter((e) => e.type === "attack" && e.side === "A").map((e) => e.type === "attack" && e.targetIndex);
    expect(targets.sort()).toEqual([0, 1]);
    expect(MOVE_BY_NAME.Bombard.race).toBe("humanoid");
  });
});

describe("saves from before the 3 starting moves", () => {
  it("a creature goes back to its starting 3 once, keeping what it learned", () => {
    const t = LIVE_BY_ID.moss_wolf;
    const c = { id: "x", dropType: "creature", creatureId: t.id, moves: ["Strike", "Gore", "Maul", "Lunge"], learned: ["Pounce"] } as CreatureOrItemDrop;
    expect(upgradeMoveSet(c, t)).toBe(true);
    expect(c.moves).toEqual(["Strike", "Smash", "Rush"]);
    expect(c.learned).toEqual(["Pounce"]);
    c.moves = ["Strike", "Smash", "Rush", "Pounce"];
    expect(upgradeMoveSet(c, t)).toBe(false); // only once
    expect(c.moves).toHaveLength(4);
  });

  it("the retired plain moves (2026-11-12): each becomes its closest core move, keeping as many moves", () => {
    const wolf = LIVE_BY_ID.moss_wolf;
    // Gore (15) → Strike; Maul (25) → Smash; Lunge (quick) → Rush; Pounce stays.
    expect(retireMoves(["Gore", "Maul", "Lunge", "Pounce"], wolf)).toEqual(["Strike", "Smash", "Rush", "Pounce"]);
    // Two that map to the same core move: the second takes the next one it doesn't have.
    expect(retireMoves(["Strike", "Gore", "Rush", "Throat Bite"], wolf)).toEqual(["Strike", "Smash", "Rush"]);
    expect(retireMoves(["Strike", "Gore", "Maul"], wolf)).toEqual(["Strike", "Smash", "Rush"]);
    // An older plain move and a retired learnable.
    expect(retireMoves(["Devastator", "Dash Lash", "Cripple"], wolf)).toEqual(["Smash", "Rush", "Cripple"]);
    // Nothing retired: the same list.
    const same = ["Strike", "Smash", "Rush"];
    expect(retireMoves(same, wolf)).toBe(same);
    // A hybrid's second style: Bellow Toad (a melee Ranger) keeps a ranged one as ranged.
    expect(retireMoves(["Strike", "Spine Volley"], LIVE_BY_ID.bellow_toad)).toEqual(["Strike", "Shot"]);
    // What it learned from codexes: retired ones go (it knows its core moves).
    expect(retireLearned(["Maul", "Pounce", "Precise Slice", "Blink"])).toEqual(["Pounce"]);
  });

  it("new creatures are already on it; Klutz and the old species are left alone", () => {
    const fresh = makeCreatureDrop(LIVE_BY_ID.moss_wolf, "creature", "");
    expect(upgradeMoveSet(fresh, LIVE_BY_ID.moss_wolf)).toBe(false);
    const klutz = { id: "k", dropType: "creature", moves: ["Slash"] } as CreatureOrItemDrop;
    expect(upgradeMoveSet(klutz, KLUTZ)).toBe(false);
  });
});

describe("renamed moves", () => {
  it("the old Blink is Quickcast; Blink is now the Neutral priority magic move", () => {
    expect(renamedMove("Blink")).toBe("Quickcast");
    expect(renamedMove("Gore")).toBe("Gore");
    expect(MOVE_BY_NAME.Quickcast.effect?.kind).toBe("dash");
    expect(MOVE_BY_NAME.Blink.effect?.kind).toBe("quick");
    expect(RACE_CODEX_MOVES.map((m) => m.name)).not.toContain("Blink"); // so a Blink codex is always the old one
  });
});

describe("a run under way when the plain moves were retired (2026-11-12)", () => {
  it("its librarian's offers and the codexes in its rooms become codexes of the same rarity, the same every time", async () => {
    const { retireRunCodexes } = await import("../lib/dungeon/run");
    const old = codexDrop("Maul", "x") as CreatureOrItemDrop; // (already converted on its way out: make it a retired one again)
    const run = {
      id: "run1", current: { kind: "librarian", offers: ["Gore", "Pounce"], bought: ["Gore"], done: false },
      walk: { rooms: { a: { kind: "chest", sack: [{ gear: { ...old, codexMove: "Maul", name: "Codex: Maul" } }, { gold: 5 }] }, b: { kind: "pool" } } },
    } as unknown as Parameters<typeof retireRunCodexes>[0];
    const next = retireRunCodexes(run);
    const offers = next.current!.offers!;
    expect(offers).toContain("Pounce");
    expect(offers.some(isRetiredMove)).toBe(false);
    expect(next.current!.bought).toEqual([offers[0]]); // (bought keeps naming the same codex)
    const sack = next.walk!.rooms.a.sack!;
    const codex = (sack[0] as { gear: CreatureOrItemDrop }).gear;
    expect(isRetiredMove(codex.codexMove!)).toBe(false);
    expect(codex.rarity).toBe("rare");
    expect(codex.id).toBe(old.id);
    expect(sack[1]).toEqual({ gold: 5 });
    expect(next.walk!.rooms.b).toBe(run.walk!.rooms.b);
    expect(retireRunCodexes(run).current!.offers).toEqual(offers); // the same every time
    expect(retireRunCodexes(next)).toBe(next); // nothing left to change
  });
});

describe("selling codexes (the user, 2026-11-12)", () => {
  it("a codex sells for half what a librarian asks, from the bookcase or to a merchant", async () => {
    const { codexSellPrice, codexPrice, merchantOffer, lootEntry } = await import("../lib/dungeon/run");
    for (const m of ["Meditate", "Pounce", "Cripple", "Impale"]) {
      expect(codexSellPrice(m)).toBe(Math.floor(codexPrice(m) / 2));
      const d = codexDrop(m) as CreatureOrItemDrop;
      expect(merchantOffer(lootEntry(d.id), d, () => 0)).toBe(codexSellPrice(m));
    }
    expect(codexSellPrice("Pounce")).toBeGreaterThan(codexSellPrice("Meditate")); // a race codex is dearer
  });
});
