// @vitest-environment happy-dom
// The locked-identity stat model (lib/combat/statModel.ts) and the divide-damage flag (CombatRules.divideK): lab only.
import { describe, it, expect, afterEach } from "vitest";
import { CREATURE_BY_ID, CREATURE_TEMPLATES, KLUTZ } from "@/lib/creatures/creatureData";
import { SPECIES_RACES } from "@/lib/creatures/racesV2";
import { buildFighter } from "@/lib/combat/loadout";
import { calcDamage, setCombatRules, LIVE_RULES, combatRules, HIT_WHY, raceEffectUnder } from "@/lib/combat/engine";
import { RACE_BEATS, raceVsAll } from "@/lib/combat/raceChart";
import { createBattle } from "@/lib/combat/battle";
import { playBattle } from "@/lib/pvp/rivalMatch";
import { damageRange } from "@/components/BattleScreen";
import { makeEnemy, enemyFighter, withOpener, roomFoe } from "@/lib/dungeon/run";
import { chooseAiAction } from "@/lib/combat/thinkingAi";
import { bossTeam } from "@/lib/creatures/bosses";
import { dice } from "@/lib/sim/teamSim";
import { fighterFor } from "@/lib/creatures/instance";
import { STAT_TUNING, itemModelStat, IDENTITY, identityOf, shapedProf, modelStats, toStatModel, curve, STAT_MODEL_RULES, TODAY_LV50, gearStatShown, BASE_SCALE, FOE_V2, OPENER_V2, KLUTZ_V2, HP_FROM_WEAPONS } from "@/lib/combat/statModel";

const ROSTER = CREATURE_TEMPLATES.filter((t) => !t.boss && !t.companion && SPECIES_RACES[t.id]);
afterEach(() => { setCombatRules(LIVE_RULES); HIT_WHY.on = false; HIT_WHY.last = undefined; });

describe("stat model", () => {
  it("draws every creature's identity, three different styles, budgets kept", () => {
    const bad: string[] = [];
    for (const t of ROSTER) {
      const I = identityOf(t.id), p = t.proficiency, s = shapedProf(t.id);
      if (!IDENTITY[t.id] || new Set(I.atk).size !== 3) bad.push(`${t.id} styles`);
      if (!I.allRound && Math.abs(s.mdef + s.rdef + s.magdef - (p.mdef + p.rdef + p.magdef)) > 0.01) bad.push(`${t.id} defence budget`);
      if (!I.allRound && Math.abs(s.atk + s.rng + s.mag - (p.atk + p.rng + p.mag)) > 0.01) bad.push(`${t.id} attack budget`);
    }
    expect(bad).toEqual([]);
  });
  it("gives tanks two strong defences and one weak, and Ironhide none", () => {
    const w = shapedProf("tunnel_wyrm"), I = identityOf("tunnel_wyrm");
    const key = { melee: "mdef", ranged: "rdef", magic: "magdef" } as const;
    expect(w[key[I.def[0]]]).toBeCloseTo(w[key[I.def[1]]]);
    expect(w[key[I.def[2]]]).toBeLessThan(w[key[I.def[0]]] / 3);
    const h = shapedProf("ironhide");
    expect(h.mdef).toBeCloseTo(h.rdef);
    expect(h.rdef).toBeCloseTo(h.magdef);
  });
  it("makes the creature twice 70% of an average Lv 50 (×2 alongside gear's true rolls) and grows with level", () => {
    const sum = { atk: 0 };
    for (const t of ROSTER) { const s = modelStats({ level: 50 }, t), k = { melee: "atk", ranged: "rng", magic: "mag" } as const; sum.atk += s[k[identityOf(t.id).atk[0]]]; }
    expect(sum.atk / ROSTER.length / TODAY_LV50.atk).toBeCloseTo(0.7 * BASE_SCALE.atk, 2);
    const t = CREATURE_BY_ID.dire_wolf;
    expect(modelStats({ level: 50 }, t).atk).toBeGreaterThan(modelStats({ level: 40 }, t).atk);
    expect(curve(1)).toBeCloseTo(0.1);
    expect(curve(50)).toBe(1);
  });
  it("adds a weapon's true rolls, a point a point, and armour as a % of the creature's own stat (the user, 2026-12-17)", () => {
    const t = CREATURE_BY_ID.dire_wolf, bare = modelStats({ level: 50 }, t);
    const weapon = { id: "w", rarity: "legendary", itemCategory: "weapon", stats: { melee: 100, agility: 20 } } as never;
    const armed = modelStats({ level: 50 }, t, weapon);
    expect(armed.atk - bare.atk).toBeCloseTo(100, 6);
    expect(armed.agil - bare.agil).toBeCloseTo(20, 6);
    // (Every rarity's roll points count the same: its budget is its only band, the user 2026-12-17.)
    const epic = modelStats({ level: 50 }, t, { id: "e", rarity: "epic", itemCategory: "weapon", stats: { melee: 100 } } as never);
    expect(STAT_TUNING.gearRarity).toBe(0);
    expect(epic.atk - bare.atk).toBeCloseTo(100, 6);
    const chest = { id: "c", rarity: "legendary", itemCategory: "armor", stats: { mDef: 100, hp: 30 } } as never;
    const armoured = modelStats({ level: 50 }, t, undefined, [undefined, chest]);
    expect(armoured.mdef / bare.mdef).toBeCloseTo(1 + 0.44, 6);
    expect(armoured.hp / bare.hp).toBeCloseTo(1 + 0.306 * 0.3, 6);
    expect(armoured.atk).toBeCloseTo(bare.atk);
  });
  it("shows what an item adds: a weapon's true rolls, an armour piece's %", () => {
    expect(itemModelStat({ id: "w", rarity: "legendary", itemCategory: "weapon", stats: { melee: 100 } } as never, "melee")).toEqual({ value: 100, pct: false });
    expect(itemModelStat({ id: "a", rarity: "legendary", itemCategory: "armor", stats: { mDef: 100 } } as never, "mDef")).toEqual({ value: 44, pct: true });
  });
  it("keeps a fighter's moves and races, and changes its stats", () => {
    const t = CREATURE_BY_ID.swamp_witch, f = buildFighter(t, { magic: 50 }, {}, undefined, undefined, undefined, undefined, 50);
    const g = toStatModel(f, { level: 50 }, t);
    expect(g.skills.map((s) => s.name)).toEqual(f.skills.map((s) => s.name));
    expect(g.races).toEqual(f.races);
    expect(g.maxHp).not.toBe(f.maxHp);
  });
});

describe("divide-damage flag", () => {
  it("builds fighters with the model only while the lab's rules are on", () => {
    const t = CREATURE_BY_ID.dire_wolf, drop = { id: "x", level: 50 } as never;
    const today = fighterFor(drop, t);
    setCombatRules(STAT_MODEL_RULES);
    const lab = fighterFor(drop, t);
    expect(lab.maxHp).not.toBe(today.maxHp);
    setCombatRules(LIVE_RULES);
    expect(fighterFor(drop, t).maxHp).toBe(today.maxHp);
  });
  it("shows a move's damage as a real number, not one divided by no defence", () => {
    setCombatRules(STAT_MODEL_RULES);
    const t = CREATURE_BY_ID.dire_wolf, a = fighterFor({ id: "a", level: 50 } as never, t), d = fighterFor({ id: "d", level: 50 } as never, CREATURE_BY_ID.glob);
    const hi = Number(damageRange(t.skills[0], { ...a, statuses: [] }, { ...d, statuses: [] })!.split("–").pop());
    expect(hi).toBeGreaterThan(0);
    expect(hi).toBeLessThan(d.maxHp);
  });
  it("is off in the game's rules", () => {
    expect(LIVE_RULES.divideK).toBeUndefined();
    expect(combatRules().divideK).toBeUndefined();
  });
  it("halves a hit when defence doubles", () => {
    setCombatRules(STAT_MODEL_RULES);
    const t = CREATURE_BY_ID.dire_wolf, a = toStatModel(buildFighter(t, {}, {}, undefined, undefined, undefined, undefined, 50), { level: 50 }, t);
    const d = toStatModel(buildFighter(CREATURE_BY_ID.glob, {}, {}, undefined, undefined, undefined, undefined, 50), { level: 50 }, CREATURE_BY_ID.glob);
    const hit = (def: typeof d) => calcDamage(t.skills[0], a, def, false).damage;
    const doubled = { ...d, armor: { ...d.armor, mdef: d.armor.mdef * 2 } };
    expect(hit(doubled) / hit(d)).toBeCloseTo(0.5, 1);
  });
});

describe("🛠 Admin: why each hit", () => {
  it("puts its factors on each hit only while switched on, and they give the hit's damage", () => {
    const mk = (id: string) => fighterFor({ id, level: 50 } as never, CREATURE_BY_ID[id]);
    setCombatRules(STAT_MODEL_RULES);
    const off = playBattle(createBattle([mk("dire_wolf")], [mk("glob")]), "hard", "hard");
    expect(off.log.some((e) => e.type === "attack" && e.why)).toBe(false);
    HIT_WHY.on = true;
    const on = playBattle(createBattle([mk("dire_wolf"), mk("swamp_witch")], [mk("glob"), mk("sylvaran")]), "hard", "hard");
    const hits = on.log.filter((e): e is Extract<typeof e, { type: "attack" }> => e.type === "attack" && !e.missed && e.damage > 0 && e.skill.damage > 0);
    const why = hits.filter((e) => e.why);
    expect(why.length).toBeGreaterThan(hits.length / 2);
    const w = why[0].why!;
    expect(w.model).toBe("divide");
    expect(w.damage).toBeGreaterThan(0);
    // (Its own sum: the formula's result times the multipliers that weren't ×1, give or take rounding.)
    const sum = w.base * w.race * w.triangle * w.weakSpot * w.precise * w.mult * w.dealt * w.taken * w.stance * (w.braced ? 0.5 : 1);
    expect(Math.abs(sum - w.damage)).toBeLessThanOrEqual(Math.max(2, w.damage * 0.02));
  });
});

describe("additive bonuses (CombatRules.additive)", () => {
  it("adds a hit's bonuses and still multiplies its penalties", () => {
    const t = CREATURE_BY_ID.dire_wolf, mk = (id: string) => fighterFor({ id, level: 50 } as never, CREATURE_BY_ID[id]);
    setCombatRules(STAT_MODEL_RULES); // (additive is on in the model)
    const a = mk("dire_wolf"), d = mk("glob"), sk = { ...t.skills[0], race: undefined };
    const hit = (skill: typeof sk, att = a) => calcDamage(skill, att, d, false, undefined, 1).damage;
    const plain = hit(sk), twice = hit({ ...sk, mult: 2 }), empowered = hit(sk, { ...a, boost: { melee: 0.75 } });
    expect(twice / plain).toBeCloseTo(2, 1);
    expect(empowered / plain).toBeCloseTo(1.75, 1);
    expect(hit({ ...sk, mult: 2 }, { ...a, boost: { melee: 0.75 } }) / plain).toBeCloseTo(2.75, 1); // not 3.5
    expect(hit({ ...sk, mult: 0.5 }, { ...a, boost: { melee: 0.75 } }) / plain).toBeCloseTo(0.875, 1); // a penalty still multiplies
    setCombatRules({ ...STAT_MODEL_RULES, additive: false });
    expect(hit({ ...sk, mult: 2 }, { ...a, boost: { melee: 0.75 } }) / plain).toBeCloseTo(3.5, 1); // off: they multiply
  });
});

describe("foes and bosses under New stats", () => {
  it("builds a Labyrinth foe and a boss under the model only while its rules are on", () => {
    const e = makeEnemy("epic", "rare", [], dice(7), 20);
    const today = enemyFighter(e), boss = bossTeam("cyclops", 20)[0];
    setCombatRules(STAT_MODEL_RULES);
    const foe = enemyFighter(e), boss2 = bossTeam("cyclops", 20)[0];
    // (Built by the model: its stats all on the fighter's own, none in proficiency. Its HP can match today's by chance: today's gear rolls on Math.random.)
    expect(Object.values(foe.proficiency).every((v) => v === 0)).toBe(true);
    expect(Object.values(today.proficiency).some((v) => v !== 0)).toBe(true);
    expect(foe.skills[0].name).toBe(today.skills[0].name); // (its main attack kept; a codex move or two may join: FOE_V2)
    expect(boss2.maxHp).not.toBe(boss.maxHp);
    expect(boss2.level).toBe(20 + STAT_TUNING.bossLevels.cyclops); // a few levels up under the model, shown on it
    expect(boss.level).toBe(20);
    expect(bossTeam("broodmother", 26)[0].level).toBe(26 + STAT_TUNING.bossLevels.broodmother); // no cap at 50
    // (her own HP × 1.5 under the model, the user 2026-12-17; her damage as it was)
    const before = STAT_TUNING.bossHp.broodmother; STAT_TUNING.bossHp.broodmother = 1;
    const plain = bossTeam("broodmother", 26)[0].maxHp; STAT_TUNING.bossHp.broodmother = before;
    expect(bossTeam("broodmother", 26)[0].maxHp / plain).toBeCloseTo(1.5, 2);
    expect(boss2.name).toBe(boss.name);
    setCombatRules(LIVE_RULES);
    expect(enemyFighter(e).maxHp).toBe(today.maxHp);
  });

  it("a birth roll is a % of the creature's own stat (the user, 2026-12-17): a +10 roll is +10%", () => {
    const t = ROSTER[0], plain = modelStats({ level: 30 }, t);
    const rolled = modelStats({ level: 30, proficiency: { ...t.proficiency, atk: t.proficiency.atk + 10, hp: t.proficiency.hp - 5 } }, t);
    expect(rolled.atk / plain.atk).toBeCloseTo(1.1, 6);
    expect(rolled.hp / plain.hp).toBeCloseTo(0.95, 6);
    expect(rolled.mdef).toBeCloseTo(plain.mdef, 6);
  });

  it("items show what they add under the model: a weapon its true rolls (its HP none), an armour piece a %", () => {
    const armour = { id: "a", itemCategory: "armor", rarity: "epic", stats: { mDef: 40, hp: 20 } } as never;
    const weapon = { id: "w", itemCategory: "weapon", rarity: "epic", stats: { melee: 40 } } as never;
    expect(gearStatShown(armour, "mDef")).toEqual({ value: 40, unit: "" });
    setCombatRules(STAT_MODEL_RULES);
    expect(gearStatShown(armour, "mDef")).toEqual({ value: Math.round(40 * 0.44), unit: "%" }); // (every rarity at the same rate)
    expect(gearStatShown(weapon, "melee")).toEqual({ value: itemModelStat(weapon, "melee").value, unit: "" });
  });

  it("a weapon's HP is flat HP, STAT_TUNING.weaponHp a point, the same at every level (the user, 2026-12-20)", () => {
    const t = ROSTER[0], w = { id: "w", itemCategory: "weapon", rarity: "legendary", stats: { melee: 40, hp: 60 } } as never;
    const bare = { id: "w", itemCategory: "weapon", rarity: "legendary", stats: { melee: 40 } } as never;
    for (const level of [5, 50]) expect(modelStats({ level }, t, w).hp - modelStats({ level }, t, bare).hp).toBeCloseTo(60 * STAT_TUNING.weaponHp, 6);
    expect(itemModelStat(w, "hp").value).toBe(60 * STAT_TUNING.weaponHp);
  });

  it("a double race weakness is ×3 under the model, ×4 in the game (the user, 2026-12-17); one weakness ×2 in both", () => {
    const [move, foes] = Object.entries(RACE_BEATS).find(([, beats]) => beats.length >= 2)! as [never, never[]];
    const both = [foes[0], foes[1]], one = [foes[0]];
    expect(raceVsAll(move, both, raceEffectUnder(LIVE_RULES))).toBe(4);
    expect(raceVsAll(move, both, raceEffectUnder(STAT_MODEL_RULES))).toBe(3);
    expect(raceVsAll(move, one, raceEffectUnder(STAT_MODEL_RULES))).toBe(2);
  });

  it("a room foe under the model (FOE_V2): no gear in the fight, its own stats scaled, the same foe every time it's built", () => {
    setCombatRules(STAT_MODEL_RULES);
    const e = makeEnemy("rare", "legendary", [], dice(11), 30), t = CREATURE_BY_ID[e.creatureId];
    const a = enemyFighter(e), b = enemyFighter(e);
    expect(a.maxHp).toBe(b.maxHp); expect(a.level).toBe(b.level); expect(a.skills.map((s) => s.name)).toEqual(b.skills.map((s) => s.name));
    expect(Math.abs((a.level ?? 30) - 30)).toBeLessThanOrEqual(FOE_V2.levelSpread);
    // Its gear plays no part: the same foe in other gear is the same fighter.
    const bare = { ...e, gear: e.gear.map((g) => ({ ...g, stats: {} })) };
    expect(enemyFighter(bare).maxHp).toBe(a.maxHp);
    // Its stats: its own, × FOE_V2.stat (HP × FOE_V2.hp, on the ×HP_FROM_WEAPONS foes keep since weapon HP came back).
    const own = modelStats({ level: a.level, proficiency: e.proficiency }, t);
    expect(Math.abs(a.maxHp - own.hp * HP_FROM_WEAPONS * FOE_V2.hp)).toBeLessThanOrEqual(2);
    // No codex move over the cap.
    expect(a.skills.every((s) => CREATURE_BY_ID[e.creatureId].skills.some((x) => x.name === s.name) || s.damage <= FOE_V2.codexMaxPower)).toBe(true);
  });

  it("in the Minotaur's run under the model, about 70% of foes open with their style's priority move (the user, 2026-12-17)", () => {
    const foes = Array.from({ length: 200 }, (_, i) => makeEnemy("rare", "rare", [], dice(500 + i), 22));
    expect(foes.every((e) => !withOpener(enemyFighter(e), e, 4).opener)).toBe(true); // (today's rules: never)
    setCombatRules(STAT_MODEL_RULES);
    const built = foes.map((e) => withOpener(enemyFighter(e), e, 4)), share = built.filter((f) => f.opener).length / built.length;
    expect(share).toBeGreaterThan(OPENER_V2.chance - 0.1); expect(share).toBeLessThan(OPENER_V2.chance + 0.1);
    expect(built.every((f) => !f.opener || f.skills.some((s) => s.name === f.opener))).toBe(true);
    expect(foes.every((e) => !withOpener(enemyFighter(e), e, 3).opener)).toBe(true); // (only the Minotaur's run)
    // Its first action is the opener.
    const f = built.find((x) => x.opener)!, s = createBattle([enemyFighter(foes[0])], [f]);
    expect(chooseAiAction(s, "B", "hard")).toEqual({ kind: "attack", skillName: f.opener });
  });

  it("in the Minotaur's run under the model, room foes are FOE_V2.levelUp levels higher (+7, the user 2026-12-17)", () => {
    const e = makeEnemy("rare", "rare", [], dice(42), 20);
    expect(roomFoe(e, 4).level).toBe(enemyFighter(e).level); // (today's rules: as ever)
    setCombatRules(STAT_MODEL_RULES);
    expect(FOE_V2.levelUp[4]).toBe(7);
    expect(FOE_V2.levelUp[0]).toBe(4); // (the Encampment's: +5 on 2026-12-18, +4 since 2026-12-20)
    expect([FOE_V2.levelUp[2], FOE_V2.levelUp[3]]).toEqual([4, 7]); // (the Hydra's and the Brood Mother's)
    expect(roomFoe(e, 4).level).toBe(enemyFighter({ ...e, level: 27 }).level);
    expect(roomFoe(e, 1).level).toBe(enemyFighter(e).level); // (a run without one, the Cyclops's: no change)
  });

  it("Klutz: 80% of an average Rare at his level, each point he's spent +0.5% of that Rare's stat (the user, 2026-12-18)", () => {
    const rares = CREATURE_TEMPLATES.filter((t) => !t.boss && !t.companion && SPECIES_RACES[t.id] && t.rarity === "rare");
    for (const L of [10, 30]) {
      const hp = rares.reduce((n, t) => n + modelStats({ level: L }, t).hp, 0) / rares.length;
      const bare = modelStats({ level: L }, KLUTZ), built = modelStats({ level: L, proficiency: { ...KLUTZ.proficiency, hp: 20 } }, KLUTZ);
      expect(bare.hp / hp).toBeCloseTo(KLUTZ_V2.base, 6);
      expect(built.hp / hp).toBeCloseTo(KLUTZ_V2.base + 20 * KLUTZ_V2.perPoint, 6);
    }
    expect(KLUTZ_V2).toEqual({ base: 0.8, perPoint: 0.005 });
  });
});
