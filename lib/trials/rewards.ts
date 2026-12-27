// lib/trials/rewards.ts
// What a Trials dungeon gives the first time it's cleared (docs/design/trials.md §Rewards; every number 🧪, the
// user's to play-test). No fight XP and no foe drops in the Trials: this, and what lies in their containers, is all.
// Kept modest (the user's rule: rewards in small steps). The gear is rolled by the game's own rollers
// (lib/drops.ts weaponDrop and armorDrop: lib/items/rollItemStats.ts, rollArmorStats.ts), so its stats are any such
// piece's; only which piece, and its rarity, are the Trials' own.
//
// A reward is rolled once, as the dungeon's cleared, and kept in the save till it's in your storage
// (lib/trials/progress.ts finishExpedition): closing the window, a reload or a double tap never rolls it again.

import type { Drop, Rarity } from "../types";
import type { ItemKey } from "../items/ceilings";
import type { ArmorKey, ArmorSlot } from "../items/armor";
import type { ScrollKind } from "../creatures/levels";
import { weaponDrop, armorDrop, scrollDrop, potionDrop } from "../drops";
import { ITEM_KEYS } from "../items/ceilings";
import { ARMOR_KEYS, ARMOR_SLOTS } from "../items/armor";
import type { PotionKey } from "../dungeon/run";

type Rng = () => number;

// A piece of gear, fixed: its kind and rarity (its stats rolled as any piece's). slot: an armour piece's (missing: any).
export type FixedGear = { weapon: ItemKey; rarity: Rarity } | { armor: ArmorKey; rarity: Rarity; slot?: ArmorSlot };
// A weighted table: each line a rarity of weapon or armour, its piece any of its kind.
export type LootLine = { weight: number; rarity: Rarity; kind: "weapon" | "armor" };
export type ClearReward = { scrolls: ScrollKind[]; gear: FixedGear[]; potions?: PotionKey[]; table?: LootLine[] };

// The boss's roll (the Hollow King's, Chapter I's end): Rare mostly, now and then Epic. 🧪
export const BOSS_TABLE: LootLine[] = [
  { weight: 45, rarity: "rare", kind: "weapon" },
  { weight: 45, rarity: "rare", kind: "armor" },
  { weight: 5, rarity: "epic", kind: "weapon" },
  { weight: 5, rarity: "epic", kind: "armor" },
];
export const tableOdds = (table: LootLine[], rarity: Rarity) =>
  table.filter((l) => l.rarity === rarity).reduce((n, l) => n + l.weight, 0) / table.reduce((n, l) => n + l.weight, 0);

const pick = <T,>(xs: readonly T[], rng: Rng) => xs[Math.floor(rng() * xs.length) % xs.length];

export function gearDrop(g: FixedGear, rng: Rng = Math.random): Drop {
  return "weapon" in g ? weaponDrop(g.weapon, g.rarity) : armorDrop(g.armor, g.rarity, "", undefined, g.slot ?? pick(ARMOR_SLOTS, rng));
}
export function rollLine(table: LootLine[], rng: Rng = Math.random): Drop {
  const total = table.reduce((n, l) => n + l.weight, 0);
  let r = rng() * total, line = table[table.length - 1];
  for (const l of table) { if (r < l.weight) { line = l; break; } r -= l.weight; }
  return line.kind === "weapon" ? weaponDrop(pick(ITEM_KEYS, rng), line.rarity) : armorDrop(pick(ARMOR_KEYS, rng), line.rarity, "", undefined, pick(ARMOR_SLOTS, rng));
}

// Everything a clear gives, rolled: its scrolls, its fixed gear, its potions, and its table's one roll.
export function rollReward(r: ClearReward, rng: Rng = Math.random): Drop[] {
  return [
    ...r.scrolls.map((k) => scrollDrop("", k)),
    ...r.gear.map((g) => gearDrop(g, rng)),
    ...(r.potions ?? []).map((p) => potionDrop("", p)),
    ...(r.table ? [rollLine(r.table, rng)] : []),
  ];
}
