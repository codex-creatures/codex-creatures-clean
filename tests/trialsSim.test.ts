// tests/trialsSim.test.ts: the Trials' balance (docs/design/trials.md §6–7). Each dungeon played through on its main
// path, as the game plays it (today's rules, STAT_MODEL_RULES; foes as the game builds them, roomFoe; both sides the
// thinking AI, the foes at their room's level), the team's health carried from fight to fight and stage to stage, the
// crypt's campfires used, no potions, the optional fights skipped. Four kinds of team at the same level and gear:
// - "disadvantaged": only races the dungeon's race beats, with no answer to it;
// - "typical": any Uncommon or Rare creatures, a fresh random team each run (a general-purpose Cyclops party);
// - "counter": Common or Uncommon creatures of the races that beat it (an accessible counter);
// - "optimised": Rare and Epic creatures whose first race beats it, with their race moves.
// Slow, so only when asked:
//   SIM_TRIALS=1 SIM_N=60 SIM_L=10 npx vitest run tests/trialsSim.test.ts
// SIM_N runs per team kind (and per dungeon); SIM_L the team's level (gear Uncommon below 10, Rare from 10, as the game
// lets them wear: lib/items/gearLevel.ts); SIM_ONLY a dungeon id; SIM_RETRIES tries allowed per stage after the first.
// Repeatable: Math.random is seeded per dungeon and team kind (SIM_SEED).
import { it, vi } from "vitest";
import { createBattle, type BattleState } from "../lib/combat/battle";
import { playBattle } from "../lib/pvp/rivalMatch";
import { setCombatRules } from "../lib/combat/engine";
import { STAT_MODEL_RULES } from "../lib/combat/statModel";
import { RACE_BEATS, raceOfMove } from "../lib/combat/raceChart";
import { CREATURE_TEMPLATES, resolveMoves, canLearnFromCodex, type CreatureTemplate } from "../lib/creatures/creatureData";
import { SPECIES_RACES, type RaceV2 } from "../lib/creatures/racesV2";
import { makeCreatureDrop } from "../lib/creatures/summon";
import { fighterFor } from "../lib/creatures/instance";
import { codexTooLow } from "../lib/creatures/codexLevel";
import { RACE_CODEX_MOVES, weaponDrop, armorDrop } from "../lib/drops";
import { rollGear } from "../lib/items/gear";
import { ARMOR_SLOTS } from "../lib/items/armor";
import { fightEnemies, roomFoe } from "../lib/dungeon/run";
import { CAMPFIRE_HEAL } from "../lib/dungeon/campfire";
import { CHAPTERS, type TrialDungeon } from "../lib/trials/chapters";
import type { TrialStage } from "../lib/trials/stage";
import type { Fighter } from "../lib/combat/engine";
import type { Rarity } from "../lib/types";
import type { ItemKey } from "../lib/items/ceilings";
import type { ArmorKey } from "../lib/items/armor";

const N = Number(process.env.SIM_N ?? 40), L = Number(process.env.SIM_L ?? 10), RETRIES = Number(process.env.SIM_RETRIES ?? 2);
const SEED = Number(process.env.SIM_SEED ?? 20261227);
const GEAR: Rarity = L >= 10 ? "rare" : "uncommon";

function mulberry(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ── The player's creatures, built as the game builds yours (lib/creatures/instance.ts fighterFor) ──
// Moves: its steady move and its heavy one, then the strongest race codex moves of its own races it may learn at its
// level (codexes wait for a level: lib/creatures/codexLevel.ts), as a player who'd built for a fight would.
function movesFor(t: CreatureTemplate, level: number, raceMoves = true): string[] {
  const own = t.skills.map((s) => s.name);
  const races = SPECIES_RACES[t.id] ?? [];
  const codex = raceMoves ? RACE_CODEX_MOVES.filter((m) => m.race && races.includes(m.race as RaceV2) && canLearnFromCodex(t, m.name) && !codexTooLow(level, m.name) && m.damage > 0)
    .sort((a, b) => b.damage - a.damage).map((m) => m.name) : [];
  return resolveMoves(t, [...own.slice(0, 2), ...codex.slice(0, 2)]).map((m) => m.name);
}
function playerFighter(t: CreatureTemplate, level: number, raceMoves = true): Fighter {
  const drop = { ...makeCreatureDrop(t, "creature", ""), level };
  const g = rollGear(GEAR, t);
  const w = weaponDrop(g.weaponKey as ItemKey, GEAR, "", g.weapon);
  const pieces = ARMOR_SLOTS.map((s) => (g.armorPieces?.[s] ? armorDrop(g.armorKey as ArmorKey, GEAR, "", g.armorPieces[s], s) : undefined));
  return fighterFor(drop, t, w.dropType === "item" ? w.stats : undefined, pieces as never, movesFor(t, level, raceMoves), g.weaponKey as ItemKey, w as never);
}

// ── Teams ──
const real = CREATURE_TEMPLATES.filter((t) => (SPECIES_RACES[t.id]?.length ?? 0) > 0);
const beaters = (race: RaceV2) => (Object.keys(RACE_BEATS) as RaceV2[]).filter((r) => RACE_BEATS[r].includes(race) && !RACE_BEATS[race].includes(r));
const beaten = (race: RaceV2) => RACE_BEATS[race].filter((r) => !RACE_BEATS[r].includes(race));
const pool = (rarities: Rarity[], ok: (races: RaceV2[]) => boolean) => real.filter((t) => rarities.includes(t.rarity as Rarity) && ok(SPECIES_RACES[t.id]));
type Kind = "disadvantaged" | "typical" | "counter" | "optimised";
function team(kind: Kind, race: RaceV2, rng: () => number): Fighter[] {
  const pickFrom = (list: CreatureTemplate[]) => { const xs = [...list]; const out: CreatureTemplate[] = []; while (out.length < 3 && xs.length) out.push(xs.splice(Math.floor(rng() * xs.length), 1)[0]); return out; };
  const good = beaters(race), bad = beaten(race);
  const list = kind === "disadvantaged" ? pool(["uncommon", "rare"], (rs) => rs.every((r) => bad.includes(r)))
    : kind === "typical" ? pool(["uncommon", "rare"], () => true)
    : kind === "counter" ? pool(["common", "uncommon"], (rs) => good.includes(rs[0]) && !rs.some((r) => RACE_BEATS[race].includes(r)))
    : pool(["rare", "epic"], (rs) => good.includes(rs[0]));
  if (list.length < 3) throw new Error(`only ${list.length} ${kind} creatures for ${race}`);
  return pickFrom(list).map((t) => playerFighter(t, L));
}

// ── Playing a stage ──
type Tally = { races: number; attacks: number; moves: Record<string, number> };
// One fight: the team from the health it has (shares; 0 out), the room's foes as the game builds them. Back: the health after.
function fight(stage: TrialStage, room: string, A: Fighter[], hp: number[], race: RaceV2, tally: Tally): number[] | null {
  const standing = A.map((f, i) => ({ f, i })).filter((x) => hp[x.i] > 0);
  if (!standing.length) return null;
  const B = fightEnemies(stage.rooms[room]).map((e) => roomFoe(e, 1));
  const start = createBattle(standing.map((x) => ({ ...x.f })), B, { A: standing.map((x) => Math.max(1, Math.round(x.f.maxHp * hp[x.i]))) });
  const end: BattleState = playBattle(start, "hard", stage.rooms[room].level ?? "hard");
  for (const e of end.log) if (e.type === "attack" && e.side === "B") {
    tally.attacks++; tally.moves[e.skill.name] = (tally.moves[e.skill.name] ?? 0) + 1;
    if (raceOfMove(e.skill) === race) tally.races++;
  } else if (e.type === "effect" && e.side === "B" && e.kind === "self") tally.moves[e.text.slice(0, 18)] = (tally.moves[e.text.slice(0, 18)] ?? 0) + 1;
  if (end.winner !== "A") return null;
  const out = [...hp];
  standing.forEach((x, k) => { out[x.i] = end.sides.A.team[k].hp / end.sides.A.team[k].maxHp; });
  return out;
}
// The campfire: CAMPFIRE_HEAL of a creature's max HP to give, shared among the standing who aren't full (campfire.ts).
function campfire(hp: number[]): number[] {
  const out = [...hp];
  let left = CAMPFIRE_HEAL;
  while (left > 1e-6) {
    const hurt = out.map((h, i) => ({ h, i })).filter((x) => x.h > 0 && x.h < 1);
    if (!hurt.length) break;
    const share = left / hurt.length;
    for (const x of hurt) { const give = Math.min(share, 1 - out[x.i]); out[x.i] += give; left -= give; }
  }
  return out;
}
// A stage on its main path: its fights in order, then its guardian. Back: the health after, or where it was lost.
function playStage(stage: TrialStage, A: Fighter[], hp0: number[], race: RaceV2, tally: Tally): { hp: number[] } | { lost: string } {
  let hp = stage.fire ? campfire(hp0) : hp0;
  for (const room of [...stage.required, stage.layout.boss]) {
    const next = fight(stage, room, A, hp, race, tally);
    if (!next) return { lost: room };
    hp = next;
  }
  return { hp };
}

type Result = { first: number; withRetries: number; stageFirst: number[]; lostAt: Record<string, number>; hpLeft: number[] };
function runDungeon(d: TrialDungeon, kind: Kind, seed: number, tally: Tally): Result {
  const rng = mulberry(seed);
  vi.spyOn(Math, "random").mockImplementation(rng);
  const r: Result = { first: 0, withRetries: 0, stageFirst: d.stages.map(() => 0), lostAt: {}, hpLeft: d.stages.map(() => 0) };
  for (let n = 0; n < N; n++) {
    const A = team(kind, d.race, rng);
    if (A.length < 3) continue;
    // First attempt, straight through; then, as the game allows, retries from each stage's checkpoint.
    let hp = [1, 1, 1], first = true, cleared = true;
    for (const [si, stage] of d.stages.entries()) {
      let tries = 0, done: { hp: number[] } | null = null;
      while (tries <= RETRIES) {
        const out = playStage(stage, A, hp, d.race, tally);
        if ("hp" in out) { done = out; break; }
        r.lostAt[`${stage.name}: ${out.lost}`] = (r.lostAt[`${stage.name}: ${out.lost}`] ?? 0) + 1;
        if (tries === 0) first = false;
        tries++;
      }
      if (!done) { cleared = false; break; }
      if (tries === 0 && first) r.stageFirst[si]++;
      r.hpLeft[si] += done.hp.reduce((a, b) => a + b, 0) / 3;
      hp = done.hp;
    }
    if (cleared && first) r.first++;
    if (cleared) r.withRetries++;
  }
  vi.restoreAllMocks();
  return r;
}

setCombatRules(STAT_MODEL_RULES);
const ON = !!process.env.SIM_TRIALS;
it.skipIf(ON)("the Trials' balance sims run only when asked (SIM_TRIALS)", () => {});
const pct = (x: number) => `${Math.round((100 * x) / N)}%`;
for (const d of CHAPTERS[0].dungeons) if (ON && (!process.env.SIM_ONLY || process.env.SIM_ONLY === d.id)) it(`trials sim ${d.name}`, () => {
  const t0 = Date.now();
  const lines: string[] = [`SIM ${d.name} (${d.race}), team Lv ${L} in ${GEAR} gear, n=${N}, retries ${RETRIES}`];
  (["disadvantaged", "typical", "counter", "optimised"] as Kind[]).forEach((kind, k) => {
    const tally: Tally = { races: 0, attacks: 0, moves: {} };
    const r = runDungeon(d, kind, SEED + k * 1000 + d.id.length, tally);
    const lost = Object.entries(r.lostAt).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, c]) => `${w} ${c}`).join(", ");
    const stages = d.stages.length > 1 ? ` · stages first try ${r.stageFirst.map(pct).join("/")}` : "";
    lines.push(`  ${kind.padEnd(13)} first attempt ${pct(r.first).padStart(4)} · within ${RETRIES} retries a stage ${pct(r.withRetries).padStart(4)}${stages} · lost: ${lost || "-"} · foe race moves ${tally.attacks ? Math.round((100 * tally.races) / tally.attacks) : 0}% of hits`);
    if (kind === "counter") lines.push(`    foe moves used: ${Object.entries(tally.moves).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([m, c]) => `${m} ${c}`).join(", ")}`);
  });
  lines.push(`  (${Math.round((Date.now() - t0) / 1000)}s)`);
  console.log(lines.join("\n"));
}, 7_200_000);
