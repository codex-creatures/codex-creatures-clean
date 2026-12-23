// lib/sprites/items.ts
// Item icons: PixelLab art (public/sprites/items), 64×64 drawn in the 32px
// space the old code-drawn icons took. Each sprite's grid is a single dot:
// there's no older drawing to fall back on.

import type { Sprite } from "./pixels";
import { withArt } from "./art";
import type { MaterialKey, ToolKey } from "../items/materials";
import type { SoulStoneKey } from "../creatures/soulStones";
import { ENCHANT_KEYS } from "../items/enchantments";
import type { TrinketKey, VendPotion } from "../dungeon/vend";
import type { PotionKind } from "../types";
import { ITEM_CEILINGS, type ItemKey } from "../items/ceilings";
import { ARMOR_KEYS, type ArmorKey } from "../items/armor";

const icon = (file: string): Sprite => withArt(["."], { src: `/sprites/items/${file}.png`, w: 64, h: 64, size: 32 });
const each = <K extends string>(keys: readonly K[], file: (k: K) => string) =>
  Object.fromEntries(keys.map((k) => [k, icon(file(k))])) as Record<K, Sprite>;

// Weapons, Klutz's club included (public/sprites/items/<key>.png).
export const WEAPON_SPRITES = each<ItemKey>(Object.keys(ITEM_CEILINGS) as ItemKey[], (k) => k);
// Armour: a chestpiece, helmet and legs for each set
// (public/sprites/items/armor/<piece>_<key>.png), so a set reads as one set.
export const ARMOR_SPRITES = each<ArmorKey>(ARMOR_KEYS, (k) => `armor/chest_${k}`);
export const HELMET_SPRITES = each<ArmorKey>(ARMOR_KEYS, (k) => `armor/helmet_${k}`);
export const LEGS_SPRITES = each<ArmorKey>(ARMOR_KEYS, (k) => `armor/legs_${k}`);

// Icons for the things that aren't gear (64px PixelLab art in a 32px space,
// like the gear): gold, the two potions, and the rugged backpack.
export const GOLD_SPRITE = icon("gold");
// (The Greater Healing Potion's: a gold-rimmed flask, approved by the user 2026-12-18.)
export const POTION_SPRITES: Record<PotionKind, Sprite> = { potion: icon("potion"), lesser: icon("lesser_potion"), greater: icon("greater_potion") };
export const BACKPACK_SPRITE = icon("backpack");
// Building materials.
export const MATERIAL_SPRITES: Partial<Record<MaterialKey, Sprite>> = { planks: icon("materials/planks"), nails: icon("materials/nails"), metal_bars: icon("materials/metal_bars"), essence: icon("materials/essence"), essence_stones: icon("materials/stone"), // (the essence crystal and Stone, 2026-11-16)
  // The Enchantment gems (2026-12-23): two PixelLab gems, a blade cut and a shield cut, tinted one colour each (PIXELLAB.md).
  ...Object.fromEntries(ENCHANT_KEYS.map((k) => [`gem_${k}`, icon(`gems/${k}`)])),
};
// The Labyrinth's tools (the Torch, drawn at 32px, keeps its old id: flare), codexes,
// XP scrolls and schematics.
export const TOOL_SPRITES: Record<ToolKey, Sprite> = {
  flare: withArt(["."], { src: "/sprites/items/tools/flare.png", w: 32, h: 32, size: 32 }),
  clairvoyance: icon("tools/clairvoyance"), revival: icon("tools/revival"),
  merchant_map: icon("tools/merchant_map"), crystal_ball: icon("tools/crystal_ball"), librarian_locator: icon("tools/librarian_locator"),
  gold_key: icon("tools/gold_key"), // (PixelLab's, 2026-11-13: PIXELLAB.md)
  klutz_pack: icon("tools/klutz_pack"),
};
export const CODEX_SPRITE = icon("codex");
// The soul stones (public/sprites/items/stones/<key>.png; the first six approved 2026-11-16; the second
// five's are drafts, 2026-12-01, awaiting the user's say: PIXELLAB.md). One without a picture shows its icon.
export const STONE_SPRITES: Partial<Record<SoulStoneKey, Sprite>> = {
  toxic_skin: icon("stones/toxic_skin"), haunting_presence: icon("stones/haunting_presence"), unstoppable_force: icon("stones/unstoppable_force"),
  perfectionist: icon("stones/perfectionist"), trickster: icon("stones/trickster"), revitalise: icon("stones/revitalise"),
  inner_fire: icon("stones/inner_fire"), absorbent_skin: icon("stones/absorbent_skin"), reckless: icon("stones/reckless"), energized: icon("stones/energized"), spiked_plating: icon("stones/spiked_plating"),
};
export const SCROLL_SPRITE = icon("xp_scroll");
// The Tattered XP Scroll: today's scroll, torn (the user, 2026-12-16).
export const TATTERED_SCROLL_SPRITE = icon("xp_scroll_tattered");
export const SCHEMATIC_SPRITE = icon("schematic");
// …and the rarity their glow shows in an inventory: gold and the backpack are
// treasure (legendary); a full potion rare, a lesser one common.
export const GOLD_RARITY = "legendary" as const;
export const BACKPACK_RARITY = "legendary" as const;
export const POTION_RARITY = { potion: "rare", lesser: "common", greater: "epic" } as const;

// The vending machine's wares (lib/dungeon/vend.ts; approved by the user 2026-12-06: PIXELLAB.md): the Mystery
// Box's seven trinkets (public/sprites/items/trinkets/<key>.png) and its three potions (items/vend/<key>.png).
export const TRINKET_SPRITES: Record<TrinketKey, Sprite> = each<TrinketKey>(["horseshoe", "glasses", "rock", "hats", "sunglasses", "receipt", "nugget"], (k) => `trinkets/${k}`);
export const VEND_POTION_SPRITES: Record<VendPotion, Sprite> = each<VendPotion>(["frenzy", "heal", "prejuice"], (k) => `vend/${k}`);
