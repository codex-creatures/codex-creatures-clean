import { describe, it, expect, vi } from "vitest";
import { BALANCED_MOVES, CORE_MOVES, CORE_NUMBERS, HEAVY_MOVES, NEUTRAL_QUICK_MOVES, RETIRED_KIT_MOVES, coreFor } from "../lib/creatures/raceKitsV2";
import { rollMoves, BORN_MOVES } from "../lib/creatures/creatureRoll";
import { ARCHETYPE_INFO, NEW_SPECIES_V2, SPECIES_ARCHETYPE, V2_RESTYLE, v2Moves } from "../lib/creatures/rosterV2";
import { PCT_SHIFT_2026_11_25 } from "../lib/creatures/instance";
import { CREATURE_TEMPLATES as ROSTER_V2 } from "../lib/creatures/creatureData";
import { RACES_V2, SPECIES_RACES } from "../lib/creatures/racesV2";
import { ALL_SKILLS, LEARNABLE_MOVES, MOVE_BY_NAME, PRE_V2_SPECIES, STARTING_MOVES, defaultMoveNames, resolveMoves } from "../lib/creatures/creatureData";
import { createBattle, resolveRound, type BattleAction } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { raceMultiplier, raceOfMove, RACE_EFFECT, MATCH_BONUS } from "../lib/combat/raceChart";
import { calcDamage, LIVE_RULES, setCombatRules, TRIANGLE_RULES } from "../lib/combat/engine";
import { afterEach } from "vitest";

afterEach(() => setCombatRules(LIVE_RULES));

const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"];
const v2 = (id: string) => ROSTER_V2.find((c) => c.id === id)!;

describe("Combat V2 core moves (the user, 2026-11-12)", () => {
  it("3 per style: a light (10/20), a heavy (25/50) and a first-strike move (15/50); 9 in all, none with a race", () => {
    expect(CORE_MOVES.map((m) => m.name)).toEqual(["Strike", "Smash", "Rush", "Shot", "Power Shot", "Quickshot", "Zap", "Blast", "Blink"]);
    for (const m of CORE_MOVES) {
      expect(MOVE_BY_NAME[m.name], m.name).toBe(m);
      expect(raceOfMove(m), m.name).toBeUndefined();
    }
    for (const style of ["melee", "ranged", "magic"] as const) {
      expect([BALANCED_MOVES[style], HEAVY_MOVES[style], NEUTRAL_QUICK_MOVES[style]].map((m) => [m.damage, m.energyCost])).toEqual([[30, 20], [55, 40], [35, 40]]); // (the user's option B, 2026-12-21: 50 and 45 energy before; Big moves, 2026-12-12: 10/20, 25/50, 15/50 before that)
      expect(NEUTRAL_QUICK_MOVES[style].effect?.kind).toBe("quick");
    }
    expect(CORE_NUMBERS.heavy).toEqual({ damage: 55, energyCost: 40 }); // (25 till Big moves, 2026-12-12) (energy: the user's option B, 2026-12-21)
    // None of the older moves' names is reused.
    expect(new Set([...CORE_MOVES.map((m) => m.name), ...ALL_SKILLS.map((m) => m.name), ...LEARNABLE_MOVES.map((m) => m.name)]).size)
      .toBe(CORE_MOVES.length + ALL_SKILLS.length + LEARNABLE_MOVES.length);
  });

  it("core moves are neutral (the user, 2026-11-12): no race, no match bonus, for everyone", () => {
    for (const t of ROSTER_V2) expect(t.skills.every((m) => m.asRace === undefined), t.id).toBe(true);
    const smash = v2("moss_wolf").skills.find((m) => m.name === "Smash")!;
    expect(raceOfMove(smash)).toBe(undefined);
    expect(raceMultiplier(smash, { races: ["beast"] }, { races: ["humanoid"] }, "drafted")).toBe(1);
    // A codex move of the creature's own race still gets the match bonus.
    expect(raceMultiplier(MOVE_BY_NAME["Mega Smash"], { races: ["beast"] }, { races: ["humanoid"] }, "drafted")).toBeCloseTo(RACE_EFFECT.strong * MATCH_BONUS);
  });

  it("the 104 retired race-kit moves (105 till Judgement went, 2026-12-22) each become their closest core move", () => {
    expect(Object.keys(RETIRED_KIT_MOVES)).toHaveLength(104);
    expect(["Claw Swipe", "Gore", "Maul", "Lunge", "Throat Bite"].map((n) => RETIRED_KIT_MOVES[n])).toEqual(["Strike", "Strike", "Smash", "Rush", "Strike"]);
    expect(resolveMoves(v2("moss_wolf"), ["Claw Swipe", "Maul"]).map((m) => m.name)).toEqual(["Strike", "Smash"]);
    expect(MOVE_BY_NAME["Claw Swipe"]).toBe(BALANCED_MOVES.melee);
  });

  it("the first-strike move strikes first even when slower", () => {
    const hit = (skillName: string): BattleAction => ({ kind: "attack", skillName });
    const slow = buildFighter(v2("ironhide"), { melee: 20 }, { mDef: 5, rDef: 5 }, ["Rush", "Strike"]); // agility 10%
    const fast = buildFighter(v2("amber_wasp"), { ranged: 20 }, { mDef: 5, rDef: 5 });                 // agility 22%
    const s = createBattle([slow], [fast]);
    resolveRound(s, { A: hit("Rush"), B: hit("Strike") });
    const first = s.log.find((e) => e.type === "attack");
    expect(first?.type === "attack" && first.attacker).toBe("Ironhide");
  });
});

describe("Combat V2: no damage types", () => {
  it("force, pierce and arcane hit the same with damage types off", () => {
    const wolf = buildFighter(v2("moss_wolf"), { melee: 30 }, { mDef: 30, rDef: 30, magDef: 30 });
    const golem = buildFighter(v2("crystal_golem"), { melee: 30 }, { mDef: 30, rDef: 30, magDef: 30 });
    const as = (dmgType: "force" | "pierce" | "arcane") => ({ name: "Test", damage: 25, energyCost: 50, type: "melee" as const, dmgType });
    const dmg = (t: "force" | "pierce" | "arcane") => { const r = vi.spyOn(Math, "random").mockReturnValue(0.5); const d = calcDamage(as(t), wolf, golem, false).damage; r.mockRestore(); return d; };
    setCombatRules(TRIANGLE_RULES);
    expect(dmg("force")).not.toBe(dmg("pierce")); // the old rules: they differ
    setCombatRules(LIVE_RULES);
    expect(new Set([dmg("force"), dmg("pierce"), dmg("arcane")]).size).toBe(1);
  });
});

describe("Combat V2 roster", () => {
  it("the 35 are one of each rarity per race by first race (the Pale Rider made Undead's Legendary a pair); 10 more since", () => {
    const picks = new Set(["skinwing", "gutsnout", "grub_keeper", "mole_hag", "gloom_gnome", "cinder_husk", "troglodyte_brute", "gravewarden", "hexed_puppet", "labyrinth_sprite", "mazziki", "tribal_marksman"]); // (the user's picks, 2026-11-26: a race can now have two of a rarity)
    expect(ROSTER_V2).toHaveLength(35 + picks.size);
    for (const race of RACES_V2) {
      const rs = ROSTER_V2.filter((c) => SPECIES_RACES[c.id][0] === race && !picks.has(c.id)).map((c) => c.rarity).sort();
      const want = race === "undead" ? [...RARITIES, "legendary"] : race === "toxic" ? RARITIES.slice(0, 4) : RARITIES;
      expect(rs, race).toEqual([...want].sort());
    }
  });

  // (Even at 4 each, 3 Snipers, until the Deep Angler became a melee Battlemage, 2026-10-26.)
  // (Near even at first; the user's restyles of 2026-10-27 moved six creatures towards melee and magic.)
  it("the archetypes: every one is used", () => {
    const counts: Record<string, number> = {};
    for (const c of ROSTER_V2) counts[SPECIES_ARCHETYPE[c.id]] = (counts[SPECIES_ARCHETYPE[c.id]] ?? 0) + 1;
    // (The user's 9 picks of 2026-11-26 added 5 Bruisers, a Bulwark, an Arcanist and 2 Battlemages.)
    // (The Labyrinth Sprite, 2026-11-26, another Arcanist. The Mazziki a Warden and the Tribal Marksman a Spellbow, 2026-12-05.)
    expect(counts).toEqual({ bruiser: 11, bulwark: 6, sniper: 2, skirmisher: 2, arcanist: 7, warden: 3, ranger: 4, battlemage: 9, spellbow: 3 });
  });

  it("a V2 restyle changes the style but keeps the % total", () => {
    // (Leaving out the HP % and the 2026-11-25 zeros filled, which came later.)
    const sum = (p: Record<string, number>) => Object.entries(p).reduce((a, [k, v]) => a + (k === "hp" ? 0 : v), 0);
    for (const [id, r] of Object.entries(V2_RESTYLE)) {
      const later = sum((PCT_SHIFT_2026_11_25[id] ?? {}) as Record<string, number>);
      expect(sum(r.proficiency) - later, id).toBe(sum(PRE_V2_SPECIES[id].proficiency));
      expect(v2(id).cls).toBe(r.cls);
    }
    expect(PRE_V2_SPECIES.the_watcher.cls).toBe("ranged");
    expect(v2("the_watcher").skills.every((m) => m.type === "magic")).toBe(true);
  });

  it("every creature has an archetype whose styles include its class", () => {
    for (const c of ROSTER_V2) {
      const a = SPECIES_ARCHETYPE[c.id];
      expect(a, c.id).toBeDefined();
      expect(ARCHETYPE_INFO[a].styles, c.id).toContain(c.cls);
    }
  });

  it("starting moves: its main style's core moves (light, heavy, first); the fourth slot is empty", () => {
    const wolf = v2Moves(v2("moss_wolf")).slice(0, STARTING_MOVES);
    expect(wolf.map((m) => m.name)).toEqual(["Strike", "Smash", "Rush"]);
    expect(wolf.map((m) => m.energyCost)).toEqual([20, 40, 40]); // (energy: the user's option B, 2026-12-21)
    const angler = v2Moves(v2("deep_angler")); // Underkin Battlemage: melee, then magic
    expect(angler.map((m) => m.name)).toEqual(["Strike", "Smash", "Rush", "Zap", "Blast", "Blink"]);
    expect(coreFor("magic").map((m) => m.name)).toEqual(["Zap", "Blast", "Blink"]);
    for (const t of ROSTER_V2) {
      expect(defaultMoveNames(t), t.id).toHaveLength(3);
      // no rare move: still 3 (bar a born move: the Labyrinth Sprite's Mirage, BORN_MOVES)
      expect(rollMoves(t, () => 0.99), t.id).toEqual(BORN_MOVES[t.id] ? [...defaultMoveNames(t), BORN_MOVES[t.id]] : defaultMoveNames(t));
    }
  });

  it("the new species' %s sit within today's range for their rarity", () => {
    const sum = (p: Record<string, number>) => Object.entries(p).reduce((a, [k, v]) => a + (k === "hp" ? 0 : v), 0);
    for (const c of NEW_SPECIES_V2) {
      // (Their bulk is their HP %, not their %s: the user, 2026-11-25/26.)
      if (c.id === "glob" || c.id === "gloom_gnome") continue;
      const today = ROSTER_V2.filter((o) => o.rarity === c.rarity && !NEW_SPECIES_V2.some((n) => n.id === o.id));
      const sums = today.map((o) => sum(o.proficiency));
      expect(sum(c.proficiency), c.id).toBeGreaterThanOrEqual(Math.min(...sums) - 5);
      expect(sum(c.proficiency), c.id).toBeLessThanOrEqual(Math.max(...sums) + 5);
    }
  });
});
