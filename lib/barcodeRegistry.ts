// lib/barcodeRegistry.ts
// The barcode registry: what each barcode holds.
//
// The barcode number has no influence on the outcome. The first time any
// barcode is scanned, its outcome is rolled at random and registered; every
// later scan (by anyone) gets that registered outcome. Item STATS are not
// stored — each player rolls their own when they receive the item.
//
// One registry, the GLOBAL one (docs/design.md §12): the roll is made on the server, by the
// database function in supabase/migrations, from a copy of REGISTRY_RULES (lib/online/registry.ts
// asks it). Out of its reach (offline, signed out, or a copy with no online settings) a new barcode
// waits as a sealed Code Cache until it can be asked. (A copy without online kept a LOCAL registry
// in the browser, REGISTRY_KEY, till 2026-11-24; the user: "everything is online until we make an
// app". The key stays a part of a save file, so old saves and files still load.)

import type { Rarity, ItemCategory } from "./types";
import type { ItemKey } from "./items/ceilings";
import { ITEM_KEYS } from "./items/ceilings";
import { RARITY_WEIGHTS } from "./items/budgets";
import { ARMOR_KEYS, ARMOR_SLOTS, type ArmorKey, type ArmorSlot } from "./items/armor";
import { CREATURES_BY_RARITY } from "./creatures/creatureData";
import { SOUL_STONE_KEYS, type SoulStoneKey } from "./creatures/soulStones";
import { SCAN_ENCHANT } from "./items/enchantments";

export type BarcodeOutcome =
  | { outcome: "gold"; amount: number }
  | { outcome: "soul_stone"; stone: SoulStoneKey } // only for whoever scans it first: later finders get gold (claimedOutcome)
  | { outcome: "creature"; rarity: Rarity; creatureId: string }
  | {
      outcome: "item";
      itemCategory: ItemCategory | "gem"; // (a gem: its kind is rolled per player, lib/items/gems.ts; the server rolls it a rarity, unused)
      rarity: Rarity;
      itemKey?: ItemKey;
      armorKey?: ArmorKey;
      armorSlot?: ArmorSlot;
    };

export type BarcodeEntry = BarcodeOutcome & { registeredAt: string };

// A barcode looked up: what it holds, and whether this scan was the first ever.
// place: how many players had found it, you included (the global registry
// only; 1 for the first).
export type Lookup = { entry: BarcodeEntry; first: boolean; place?: number };

export const REGISTRY_KEY = "codex_creatures_registry_v3"; // (the old local registry: a save file's part, read and written by lib/saveFile.ts only)

// What a fresh barcode gives, out of 100. Weapons and armour share 40, armour
// twice as often (it comes in three pieces, so you need more of it).
// A soul stone (1%, the user 2026-10-25, taken from armour) only for the
// first to scan the barcode. An Enchantment gem (7%, scans only: the user,
// 2026-12-23) took the place of gold, the dud; a rescan still gives gold.
export type DropOdds = Partial<Record<"creature" | ItemCategory | "gold" | "soul_stone" | "gem", number>>;
export const SCAN_ODDS = { creature: 40, weapon: 13, armor: 26, consumable: 7, material: 6, gem: 7, soul_stone: 1 } satisfies DropOdds;
// A scan's rarities, for its creatures and gear (the user, 2026-12-23: with gear waiting for a creature's level,
// scans can be better; "legendary should feel like a big achievement", 5%). 40% creature at 5% legendary: a legendary
// creature or card about every 50 scans, a real one about every 250. Chests, daily caches and calibration keep
// RARITY_WEIGHTS (40/30/20/9/1); a scan's consumables too (consumableRarity).
export const SCAN_RARITY: Record<Rarity, number> = { common: 22, uncommon: 27, rare: 30, epic: 16, legendary: 5 };
// A Labyrinth chest keeps the original table (its creatures come as cards).
export const CHEST_ODDS = { creature: 20, weapon: 12, armor: 24, consumable: 12, material: 12, gold: 20, soul_stone: 0 } satisfies DropOdds;

// Everything a barcode's roll needs, as plain data. The server rolls from a
// copy of this (supabase/migrations: the latest registry_rules), so after
// changing any of it run `npm run registry:rules` and apply the new
// migration; a test fails until the copy matches.
// Consumables are Common (a Lesser Potion or a Common codex), Uncommon (a
// learnable or Uncommon codex) or Rare (a Healing Potion or a Rare codex), at
// the usual odds between those three rarities.
export type RegistryRules = {
  odds: Record<string, number>;
  rarity: Record<string, number>;
  consumableRarity: Record<string, number>;
  gold: { min: number; max: number };
  creatures: Record<string, string[]>;
  weapons: string[];
  armors: string[];
  armorSlots: string[];
  soulStones: string[];
  enchant: number; // the share of Rare+ weapons and armour that come enchanted (rolled per player, like stats: lib/items/enchantments.ts)
};

export const REGISTRY_RULES: RegistryRules = {
  odds: SCAN_ODDS,
  rarity: { ...SCAN_RARITY },
  consumableRarity: { common: RARITY_WEIGHTS.common, uncommon: RARITY_WEIGHTS.uncommon, rare: RARITY_WEIGHTS.rare },
  gold: { min: 50, max: 150 },
  creatures: Object.fromEntries(Object.keys(RARITY_WEIGHTS).map((r) => [r, CREATURES_BY_RARITY[r].map((c) => c.id)])),
  weapons: [...ITEM_KEYS],
  armors: [...ARMOR_KEYS],
  armorSlots: [...ARMOR_SLOTS],
  soulStones: [...SOUL_STONE_KEYS],
  enchant: SCAN_ENCHANT,
};

// A key, at the weights given.
function pickWeighted(weights: Record<string, number>, rng: () => number): string {
  const entries = Object.entries(weights);
  let roll = rng() * entries.reduce((n, [, w]) => n + w, 0);
  for (const [k, w] of entries) {
    if ((roll -= w) < 0) return k;
  }
  return entries[entries.length - 1][0];
}
const pickAny = <T>(list: readonly T[], rng: () => number): T => list[Math.floor(rng() * list.length)];

// One roll from the rules. The server's registry_roll does the same steps.
export function rollFromRules(rules: RegistryRules, rng: () => number = Math.random): BarcodeOutcome {
  const pick = pickWeighted(rules.odds, rng);

  if (pick === "gold") return { outcome: "gold", amount: rules.gold.min + Math.floor(rng() * (rules.gold.max - rules.gold.min + 1)) };
  if (pick === "soul_stone") return { outcome: "soul_stone", stone: pickAny(rules.soulStones, rng) as SoulStoneKey };
  // (A gem, like the server: the fall-through below, a rarity and nothing else.)

  if (pick === "creature") {
    const rarity = pickWeighted(rules.rarity, rng) as Rarity;
    return { outcome: "creature", rarity, creatureId: pickAny(rules.creatures[rarity], rng) };
  }

  const itemCategory = pick as ItemCategory | "gem";
  if (itemCategory === "consumable") return { outcome: "item", itemCategory, rarity: pickWeighted(rules.consumableRarity, rng) as Rarity };
  const rarity = pickWeighted(rules.rarity, rng) as Rarity;
  if (itemCategory === "weapon") return { outcome: "item", itemCategory, rarity, itemKey: pickAny(rules.weapons, rng) as ItemKey };
  if (itemCategory === "armor") {
    return { outcome: "item", itemCategory, rarity, armorKey: pickAny(rules.armors, rng) as ArmorKey, armorSlot: pickAny(rules.armorSlots, rng) as ArmorSlot };
  }
  return { outcome: "item", itemCategory, rarity };
}

// A fresh random outcome, at SCAN_ODDS and SCAN_RARITY (or the odds given, at RARITY_WEIGHTS: a chest's). Any rarity
// can come up, for anyone (no explorer-level lock since 2026-12-20).
export const rollBarcodeOutcome = (odds: DropOdds = SCAN_ODDS): BarcodeOutcome =>
  rollFromRules({ ...REGISTRY_RULES, odds: odds as Record<string, number>, rarity: odds === SCAN_ODDS ? REGISTRY_RULES.rarity : { ...RARITY_WEIGHTS } });
// A scan's odds before gems (2026-12-23), at RARITY_WEIGHTS: still a daily quest's Code Cache (daily rewards stay
// small steps) and a calibration scan's (lib/firstScans.ts: a new player's first finds stay as they were).
export const OLD_SCAN_ODDS = { creature: 40, weapon: 13, armor: 26, consumable: 7, material: 6, gold: 7, soul_stone: 1 } satisfies DropOdds;

const goldOutcome = (): BarcodeOutcome => rollFromRules({ ...REGISTRY_RULES, odds: { gold: 1 } });

// A barcode someone else scanned first: its soul stone was theirs, so you get gold.
export const claimedOutcome = (entry: BarcodeOutcome): BarcodeOutcome => (entry.outcome === "soul_stone" ? goldOutcome() : entry);
