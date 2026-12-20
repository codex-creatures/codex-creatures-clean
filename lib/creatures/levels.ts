// lib/creatures/levels.ts
// Creature levels (1 to MAX_LEVEL: 50 since 2026-11-23, the user; it was 30).
//
// A creature's %s have two parts:
// - its species' %s, which grow with level: none at level 1, the species'
//   full values at REF_LEVEL (what every creature used to be), and on up
//   past that to MAX_LEVEL;
// - its own roll (the ±s it was born with), which never changes.
// So at level 1 a creature is little more than its rolls — two Legendaries
// of the same species in the same gear are almost the same, bar their HP —
// and the higher it climbs, the more its species (and its rarity) shows.
//
// HP grows too, from HP_AT_LEVEL_1 of its level-REF_LEVEL HP. Everyone's HP
// is HP_SCALE times what it used to be.
//
// XP: every enemy knocked out adds to the fight's XP, which is shared across
// your team by how much each creature did (shareXp). Only a won fight gives
// XP (no levelling up by throwing yourself at a boss). Levelling
// needs xpToNext(level) XP.

import type { CreatureProficiency, CreatureTemplate } from "./creatureData";
import type { Rarity } from "../types";
import { ascendBonus, ascendHp } from "./ascendStats";

export const MAX_LEVEL = 50;
export const REF_LEVEL = 15;      // the level a creature's species %s are "as listed"
export const HP_SCALE = 2.25;     // HP is bigger in general (1.5 till 2026-12-12: ×1.5 with Big moves, the user's, to keep fights as long)
export const HP_AT_LEVEL_1 = 0.6; // share of its level-15 HP a creature has at level 1

const KEYS: (keyof CreatureProficiency)[] = ["atk", "rng", "mag", "agil", "mdef", "rdef", "magdef", "hp"];

export const clampLevel = (level: number | undefined) => Math.max(1, Math.min(MAX_LEVEL, Math.round(level ?? 1)));

// How much of its species' %s a creature has at this level (0 at level 1, 1 at REF_LEVEL).
export const levelFactor = (level: number) => (clampLevel(level) - 1) / (REF_LEVEL - 1);

// Its rolls: how its %s differ from its species' (the zero-sum ±s).
export function rollsOf(t: CreatureTemplate, rolled?: CreatureProficiency): CreatureProficiency {
  const out = {} as CreatureProficiency;
  for (const k of KEYS) out[k] = (rolled?.[k] ?? t.proficiency[k] ?? 0) - (t.proficiency[k] ?? 0);
  return out;
}

// Its %s at a level: the species' share for that level (with what its steps
// up a rarity add: ascendStats.ts), plus its own rolls.
// rolled: its saved %s (species + rolls, never the ascension bonus); missing = no rolls.
// steps: how many rarities it has climbed (a creature's `ascended`; 0 for
// enemies and cards). Required, so nothing that shows a creature can forget it.
export function proficiencyAt(t: CreatureTemplate, rolled: CreatureProficiency | undefined, level: number, steps: number): CreatureProficiency {
  const f = levelFactor(level);
  const rolls = rollsOf(t, rolled);
  const bonus = ascendBonus(t, steps);
  const out = {} as CreatureProficiency;
  for (const k of KEYS) out[k] = Math.round(((t.proficiency[k] ?? 0) + bonus[k]) * f) + rolls[k];
  return out;
}

// HP with an HP % on it (proficiencyAt's hp, at its level).
export const withHpPct = (hp: number, pct: number | undefined) => Math.round(hp * (1 + Math.max(0, pct ?? 0) / 100));

// Its HP at a level (before gear, and before its HP %: buildFighter puts that
// on the whole, gear included). steps: as for proficiencyAt.
export function hpAt(t: CreatureTemplate, level: number, steps: number): number {
  const f = levelFactor(level);
  return Math.round((t.baseHp + ascendHp(t, steps)) * HP_SCALE * (HP_AT_LEVEL_1 + (1 - HP_AT_LEVEL_1) * f));
}

// ── XP ────────────────────────────────────────────────────────────
// Gets steeper as you climb (the L² part), so the last levels take a while.
// XP_PACE slows the whole climb (1.5 = half as much XP again per level).
export const XP_PACE = 1.5;
export const xpToNext = (level: number) => { const L = clampLevel(level); return Math.round(XP_PACE * (25 + 15 * L + (L * L) / 2)); };
const RARITY_XP: Record<Rarity, number> = { common: 1, uncommon: 1.2, rare: 1.5, epic: 2, legendary: 3 };

// XP for knocking out one enemy.
export const xpForEnemy = (level: number, rarity: Rarity) => Math.round((8 + 4 * clampLevel(level)) * RARITY_XP[rarity]);
export const BOSS_XP = 200; // each part of a boss

export type Progress = { level: number; xp: number }; // xp: towards the next level

// Add XP; returns the new level and leftover XP (and how many levels it gained).
export function addXp(p: Progress, gained: number): Progress & { gained: number } {
  let level = clampLevel(p.level), xp = Math.max(0, p.xp) + Math.max(0, gained), up = 0;
  while (level < MAX_LEVEL && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level++;
    up++;
  }
  if (level >= MAX_LEVEL) xp = 0;
  return { level, xp, gained: up };
}

// ── Sharing a fight's XP ──────────────────────────────────────────
// A fight's XP (every enemy knocked out) is shared across your team by how
// much each creature did: damage dealt, plus half the damage it soaked up.
// Everyone on the team gets at least MIN_SHARE of it — even one that never
// left the bench — so a weak creature can be levelled up by tagging along.
// A creature at MAX_LEVEL can't use XP, so it takes only MAXED_SHARE of its
// share and the rest goes to the others (by their shares): only half, so a
// low creature can't be power-levelled behind a maxed one too quickly.
export const MIN_SHARE = 0.1;
export const TANK_WEIGHT = 0.5;
export const MAXED_SHARE = 0.5;

export type Impact = { dealt: number; taken: number; maxed?: boolean };
export const impactOf = (i: Impact) => Math.max(0, i.dealt) + TANK_WEIGHT * Math.max(0, i.taken);

// Each member's XP from a pool (rounded; the floor is MIN_SHARE each).
export function shareXp(pool: number, impacts: Impact[]): number[] {
  const n = impacts.length;
  if (n === 0 || pool <= 0) return impacts.map(() => 0);
  const floor = Math.min(MIN_SHARE, 1 / n);
  const rest = 1 - floor * n;
  const scores = impacts.map(impactOf);
  const total = scores.reduce((a, b) => a + b, 0);
  const base = scores.map((s) => floor + rest * (total > 0 ? s / total : 1 / n));
  const freed = impacts.reduce((sum, im, i) => sum + (im.maxed ? base[i] * (1 - MAXED_SHARE) : 0), 0);
  const growing = impacts.reduce((sum, im, i) => sum + (im.maxed ? 0 : base[i]), 0);
  return base.map((b, i) => Math.round(pool * (impacts[i].maxed ? b * MAXED_SHARE : growing > 0 ? b + freed * b / growing : b)));
}

// Who did what in a fight, from its log (attack entries carry indices).
export function impactsFromLog(
  log: readonly { type: string; side?: string; damage?: number; missed?: boolean; attackerIndex?: number; targetIndex?: number }[],
  side: "A" | "B", teamSize: number,
): Impact[] {
  const out: Impact[] = Array.from({ length: teamSize }, () => ({ dealt: 0, taken: 0 }));
  for (const e of log) {
    if (e.type !== "attack" || e.missed || !e.damage) continue;
    if (e.side === side && e.attackerIndex != null && out[e.attackerIndex]) out[e.attackerIndex].dealt += e.damage;
    if (e.side !== side && e.targetIndex != null && out[e.targetIndex]) out[e.targetIndex].taken += e.damage;
  }
  return out;
}

// ── The player's own level ────────────────────────────────────────
// You (the explorer) level up too, from every fight's full XP. SCAN_UNLOCK: how rare a find Klutz can bring home at your
// level (lib/klutz.ts). Until 2026-12-20 it also sealed scanned creatures too rare for you; scans open anything now.
export const PLAYER_MAX_LEVEL = 30;
export const playerXpToNext = (level: number) => 60 + 40 * Math.max(1, Math.round(level));
// (Sim: explorer Lv 2 comes on run 2–3, Lv 6 around run 7, Lv 12 around the first Cyclops kill.)
export const SCAN_UNLOCK: Record<Rarity, number> = { common: 1, uncommon: 1, rare: 2, epic: 6, legendary: 12 };
export const canFind = (playerLevel: number, rarity: Rarity) => playerLevel >= SCAN_UNLOCK[rarity];

export function addPlayerXp(p: Progress, gained: number): Progress & { gained: number } {
  let level = Math.max(1, Math.round(p.level)), xp = Math.max(0, p.xp) + Math.max(0, gained), up = 0;
  while (level < PLAYER_MAX_LEVEL && xp >= playerXpToNext(level)) {
    xp -= playerXpToNext(level);
    level++;
    up++;
  }
  if (level >= PLAYER_MAX_LEVEL) xp = 0;
  return { level, xp, gained: up };
}

// What a fight's XP did for one creature, to show after the fight: where
// it was and where it got to, each as a level and how full that level's bar
// is (0..1; full at the top level).
export type XpShown = { gained: number; from: Progress & { fill: number }; to: Progress & { fill: number; need: number } };
export function xpShown(p: Progress, gained: number): XpShown {
  const fill = (q: Progress) => (q.level >= MAX_LEVEL ? 1 : Math.min(1, q.xp / xpToNext(q.level)));
  const from = { level: clampLevel(p.level), xp: Math.max(0, p.xp) }, to = addXp(from, gained);
  return { gained, from: { ...from, fill: fill(from) }, to: { level: to.level, xp: to.xp, fill: fill(to), need: to.level >= MAX_LEVEL ? 0 : xpToNext(to.level) - to.xp } };
}

// Total XP needed to get from level 1 to this level.
export function xpToReach(level: number): number {
  let total = 0;
  for (let l = 1; l < clampLevel(level); l++) total += xpToNext(l);
  return total;
}

// A tattered XP scroll: read it to give one creature (or Klutz) SCROLL_XP,
// about what takes a creature from level 1 to 5, so it's big early on and
// fades as a creature climbs. Found in mini boss and boss chests; sometimes sold by
// a wandering merchant (lib/dungeon/run.ts).
// The scrolls by kind (the user, 2026-12-16): a Tattered XP Scroll (Uncommon, the small one), an Experience Scroll (Rare: the
// 400 XP one, called Tattered till then) and a Greater XP Scroll (Epic). A save's scroll is named by its kind when it loads.
export type ScrollKind = "tattered" | "xp" | "greater";
export const SCROLLS: Record<ScrollKind, { name: string; xp: number; rarity: Rarity; price: number }> = {
  tattered: { name: "Tattered XP Scroll", xp: 150, rarity: "uncommon", price: 80 },
  xp: { name: "Experience Scroll", xp: 400, rarity: "rare", price: 200 }, // (about xpToReach(5))
  greater: { name: "Greater XP Scroll", xp: 1000, rarity: "epic", price: 600 },
};
export const SCROLL_KINDS: ScrollKind[] = ["tattered", "xp", "greater"];
export const SCROLL_XP = SCROLLS.xp.xp;
export const GREATER_SCROLL_XP = SCROLLS.greater.xp;
export const TATTERED_SCROLL_XP = SCROLLS.tattered.xp;
// A scroll's kind (an old one, or a missing kind: the 400 XP one), and what it gives when it's read.
export const scrollKind = (d: { scroll?: string }): ScrollKind => (d.scroll === "tattered" || d.scroll === "greater" ? d.scroll : "xp");
export const scrollXp = (d: { scroll?: string }) => SCROLLS[scrollKind(d)].xp;
