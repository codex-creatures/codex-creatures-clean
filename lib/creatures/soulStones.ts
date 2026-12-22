// lib/creatures/soulStones.ts
// Soul stones (the user, 2026-10-25): a passive power some Rare, Epic and
// Legendary creatures are born with, shown under their weapon. They replaced
// the old abilities (Keen Eye, Divine Healing).
//
// - Only Rare or better, and not every one: SOUL_STONE_CHANCE by rarity
//   (cards too: a card's stone carries over when you summon from it).
// - Each species has a pool of stones it can get (POOLS: the user's picks,
//   mostly 2 to 4), so two of the same creature can differ. Edit the pools freely.
// - A creature's stone is rolled with it. Creatures and cards from before
//   soul stones get theirs rolled once, the first time the save loads
//   (soulStoneOf: seeded by the drop's id, so every screen sees the same).
//   null means it rolled none.
//
// What each one does is in the battle engine (lib/combat/battle.ts).

import type { Drop, Rarity } from "../types";
import type { CreatureTemplate } from "./creatureData";

export type SoulStoneKey = "toxic_skin" | "haunting_presence" | "unstoppable_force" | "perfectionist" | "trickster" | "revitalise"
  | "spiked_plating" | "inner_fire" | "absorbent_skin" | "reckless" | "energized";

export const SOUL_STONES: Record<SoulStoneKey, { name: string; icon: string; text: string }> = {
  toxic_skin:        { name: "Toxic Skin",        icon: "☣️", text: "Hit by a melee attack: 50% to poison the attacker (5% of its max HP a turn for 3–5 turns, even on the bench)." },
  haunting_presence: { name: "Haunting Presence", icon: "👻", text: "When it comes in, 25% that the enemy is crippled with fear and loses its next attack." },
  unstoppable_force: { name: "Unstoppable Force", icon: "🪨", text: "Can't be crippled." },
  perfectionist:     { name: "Perfectionist",     icon: "🎯", text: "Each use of the same move in a row hits 10% harder than the last." },
  trickster:         { name: "Trickster",         icon: "🃏", text: "Its utility moves always go first." },
  revitalise:        { name: "Revitalise",        icon: "💚", text: "Swapped out to the bench, it heals 25% of its max HP." },
  // The second five (the user, 2026-12-01).
  spiked_plating:    { name: "Spiked Plating",    icon: "🌿", text: "Hit by a melee attack: the attacker takes 10% of the damage back." },
  inner_fire:        { name: "Inner Fire",        icon: "🔥", text: "Fire moves heal it 20% of its max HP instead of hurting it, it can't be burned, and it burns away a poison cloud under its team." },
  absorbent_skin:    { name: "Absorbent Skin",    icon: "🧽", text: "Every heal on it is doubled." },
  reckless:          { name: "Reckless",          icon: "💢", text: "Its hits do 20% more damage, and hits on it do 20% more too." },
  energized:         { name: "Energized",         icon: "⚡", text: "Starts every fight on 120 energy instead of 100." },
};

// The numbers (used by lib/combat/battle.ts).
export const TOXIC_SKIN = { chance: 0.5, tick: 0.05, minRounds: 3, maxRounds: 5 };
export const HAUNT_CHANCE = 0.25;
export const PERFECTIONIST_STEP = 0.1;
export const REVITALISE_HEAL = 0.25;
export const SPIKED_REFLECT = 0.1;   // of the damage a melee hit did to it
export const INNER_FIRE_HEAL = 0.2;   // of its max HP, from a fire move
export const ABSORBENT_MULT = 2;
export const RECKLESS_MULT = 1.2;     // dealt, and taken
export const ENERGIZED_START = 120;   // energy at the start of a fight (the most is usually MAX_ENERGY, 100)
// The fire moves (Inner Fire): every move that burns or is made of flame, whatever its race. Not the Cyclops's
// Searing Beam (a beam of light).
export const FIRE_MOVES = new Set(["Flame Spit", "Flame Burst", "Ember Sling", "Eruption", "Erupt", "Firebolt", "Fireball", "Sacred Flame", "Emulate", "Fire Bolt"]);

// Chance a Rare / Epic / Legendary is born with a stone.
export const SOUL_STONE_CHANCE: Partial<Record<Rarity, number>> = { rare: 0.25, epic: 0.6, legendary: 1 };

// The stones each species can have: the user's ticks (2026-12-01, claude.ai/artifact/LMAtWKQgfCmLpN73onRiVz),
// Glob's untouched (Claude's draft). The user asked for 2 to 4, then kept four outside it: Cinder Husk, Sylvaran
// and Veilstalker have one, Thunderhead five.
export const POOLS: Record<string, SoulStoneKey[]> = {
  // Rare
  bellow_toad:      ["absorbent_skin", "toxic_skin"],
  crystalback:      ["spiked_plating", "unstoppable_force"],
  veilstalker:      ["haunting_presence"],
  dustwraith:       ["energized", "trickster"],
  aurelius:         ["perfectionist", "unstoppable_force"],
  deep_angler:      ["haunting_presence", "perfectionist"],
  glob:             ["toxic_skin", "revitalise", "absorbent_skin"],
  cinder_husk:      ["inner_fire"],
  troglodyte_brute: ["reckless", "revitalise", "unstoppable_force"],
  gravewarden:      ["perfectionist", "unstoppable_force"],
  // (The user's two of 2026-12-05; the pools Claude's draft, docs/codex-moves-2026-12-draft.md.)
  mazziki:          ["absorbent_skin", "unstoppable_force", "energized"],
  tribal_marksman:  ["perfectionist", "trickster", "energized"],
  // Epic
  dire_wolf:        ["energized", "haunting_presence", "reckless"],
  crystal_golem:    ["revitalise", "unstoppable_force"],
  the_watcher:      ["perfectionist", "trickster"],
  mr_shadows:       ["haunting_presence", "trickster"],
  swamp_witch:      ["absorbent_skin", "toxic_skin"],
  tunnel_wyrm:      ["spiked_plating", "inner_fire", "reckless", "unstoppable_force"],
  dreadpox:         ["reckless", "toxic_skin", "trickster"],
  hexed_puppet:     ["haunting_presence", "perfectionist", "trickster"],
  // Legendary
  ironhide:         ["spiked_plating", "reckless", "revitalise", "unstoppable_force"],
  hollow_matriarch: ["energized", "toxic_skin"],
  void_serpent:     ["absorbent_skin", "toxic_skin"],
  storm_phoenix:    ["energized", "haunting_presence", "perfectionist"],
  sylvaran:         ["perfectionist"],
  thunderhead:      ["absorbent_skin", "energized", "inner_fire", "trickster", "unstoppable_force"],
  pale_rider:       ["haunting_presence", "reckless", "unstoppable_force"],
};

export const stonesFor = (creatureId: string): SoulStoneKey[] => POOLS[creatureId] ?? [];

// A new creature's stone, if it gets one.
export function rollSoulStone(t: CreatureTemplate, rng: () => number = Math.random): SoulStoneKey | undefined {
  const pool = stonesFor(t.id);
  const chance = SOUL_STONE_CHANCE[t.rarity] ?? 0;
  if (pool.length === 0 || rng() >= chance) return undefined;
  return pool[Math.floor(rng() * pool.length)];
}

// A small seeded random (so a creature from before soul stones always rolls
// the same stone, whichever screen loads it first).
export function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let x = h;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// A creature's (or card's) stone, rolling one for an old one that never had
// the chance: the key, or null for none.
export function soulStoneOf(drop: { id: string; soulStone?: SoulStoneKey | null }, t: CreatureTemplate | undefined): SoulStoneKey | null {
  if (drop.soulStone !== undefined) return drop.soulStone;
  return (t && rollSoulStone(t, seeded(drop.id))) ?? null;
}

// ── Loose soul stones (the user, 2026-10-25) ────────────────────────────
// Found on their own: 1% of first-ever scans (SCAN_ODDS) and now and then in
// a boss's chest (lib/dungeon/run.ts). Each is one particular stone. It goes
// into any creature, from its window: free into an empty slot; replacing a
// stone costs SOUL_STONE_REPLACE_COST gold, and the old stone is destroyed.
export const SOUL_STONE_KEYS = Object.keys(SOUL_STONES) as SoulStoneKey[];
export const randomSoulStone = (rng: () => number = Math.random): SoulStoneKey => SOUL_STONE_KEYS[Math.floor(rng() * SOUL_STONE_KEYS.length)];
export const SOUL_STONE_REPLACE_COST = 5000;
export const setStoneCost = (current?: SoulStoneKey | null) => (current ? SOUL_STONE_REPLACE_COST : 0);

// Set loose stone `stoneId` in creature `creatureId`: the new inventory (the
// stone used up, any old stone gone) and the gold it costs, or null if it
// can't be done (no such creature or stone, or not enough gold).
export function setStoneIn(inventory: Drop[], creatureId: string, stoneId: string, gold: number): { inventory: Drop[]; cost: number } | null {
  const creature = inventory.find((d) => d.id === creatureId);
  const stone = inventory.find((d) => d.id === stoneId);
  const key = stone?.dropType === "item" ? stone.stone : undefined;
  if (creature?.dropType !== "creature" || !key) return null;
  const cost = setStoneCost(creature.soulStone);
  if (gold < cost) return null;
  return { cost, inventory: inventory.filter((d) => d.id !== stoneId).map((d) => (d.id === creatureId ? { ...d, soulStone: key } : d)) };
}
