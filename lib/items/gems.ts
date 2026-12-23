// lib/items/gems.ts
// Enchantment gems (the user, 2026-12-23): only barcodes hold them (SCAN_ODDS.gem,
// lib/barcodeRegistry.ts). Each is one enchantment's (lib/items/enchantments.ts),
// kept with your materials (gem_<enchantment>). From a Rare or better item's
// window you set one into it, for the gem and GEM_ESSENCE Essence crystals: the
// item takes that enchantment, at its rarity's strength, in place of any it had.
// A weapon's gems fit weapons only, an armour gem armour. The Enchantress takes
// GEM_TRADE spare gems for an Essence crystal.

import { addMaterials, canAfford, countMaterial, materialDrop, MATERIAL_KEYS, isGem, type GemKey, type Materials } from "./materials";
import { canEnchant, enchantOf, ENCHANTS, ENCHANT_KEYS, type EnchantKey } from "./enchantments";
import type { CreatureOrItemDrop, Drop } from "../types";

export const GEM_ESSENCE = 1;  // Essence crystals to set a gem (the user, 2026-12-23)
export const GEM_TRADE = 3;    // gems the Enchantress takes for one Essence crystal (the user, 2026-12-23)

export const gemKey = (k: EnchantKey): GemKey => `gem_${k}`;
export const gemEnchant = (k: GemKey): EnchantKey => k.slice(4) as EnchantKey;

// A gem from a scan: any of them, each as likely (rolled per player, like an item's stats).
export function gemDrop(barcode = "", rng: () => number = Math.random): Drop {
  return { ...materialDrop(gemKey(ENCHANT_KEYS[Math.floor(rng() * ENCHANT_KEYS.length)]), 1), barcode };
}

// The gems you hold that this item can take: its kind's, and not the enchantment it already has.
export function gemsFor(item: CreatureOrItemDrop, materials: Materials): EnchantKey[] {
  if (!canEnchant(item)) return [];
  const slot = item.itemCategory === "weapon" ? "weapon" : "armor";
  return ENCHANT_KEYS.filter((k) => ENCHANTS[k].on === slot && k !== enchantOf(item) && countMaterial(materials, gemKey(k)) > 0);
}
// What setting one costs.
export const gemCost = (k: EnchantKey): Materials => ({ [gemKey(k)]: 1, essence: GEM_ESSENCE });

// The item with the gem set in it, and your materials after (null: it can't be done).
export function setGem(item: CreatureOrItemDrop, k: EnchantKey, materials: Materials): { item: CreatureOrItemDrop; materials: Materials } | null {
  if (!gemsFor(item, materials).includes(k) || !canAfford(materials, gemCost(k))) return null;
  const cost = Object.fromEntries(Object.entries(gemCost(k)).map(([m, n]) => [m, -n!]));
  return { item: { ...item, enchant: k }, materials: addMaterials(materials, cost) };
}

// How many gems you hold, all kinds together.
export const gemCount = (materials: Materials) => MATERIAL_KEYS.filter(isGem).reduce((n, k) => n + countMaterial(materials, k), 0);

// The Enchantress's trade: GEM_TRADE gems for an Essence crystal. She takes them from your biggest
// piles first (the spares), so a gem you hold one of is the last to go. Null: not enough gems.
export function tradeGems(materials: Materials): Materials | null {
  if (gemCount(materials) < GEM_TRADE) return null;
  const out = { ...materials };
  for (let i = 0; i < GEM_TRADE; i++) {
    const most = MATERIAL_KEYS.filter(isGem).reduce((a, b) => (countMaterial(out, b) > countMaterial(out, a) ? b : a));
    out[most] = countMaterial(out, most) - 1;
  }
  return addMaterials(out, { essence: 1 });
}
