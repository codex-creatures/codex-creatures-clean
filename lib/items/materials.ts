// lib/items/materials.ts
// Materials, schematics and the Labyrinth's tools.
//
// - Materials (planks, nails, metal bars, stone, essence stones) are what you build
//   and upgrade things with. At home they're a tally, like gold (Materials:
//   a count of each). In the Labyrinth a find is a stack (a drop with a qty)
//   that takes a bag slot (more of the same joins its stack); it only joins
//   your tally once you bring it home.
// - A schematic is a plan for something you can build at home (the crooked
//   bookcase: BUILDS). Building it uses up the schematic and its materials.
// - Tools are used in the Labyrinth, from your bag:
//   - a Torch (id: flare; it was a Flare until 2026-10-30) lights up the dark
//     around you (twice your own light's radius) and lets you look at your map
//     scroll again;
//   - a clairvoyance scroll lets you look at the map and pick any room: you
//     see what's in it (even a mystery) and the rooms around it;
//   - the locators (decision 39, the user, 2026-11-10): a merchant map, a
//     crystal ball and a librarian locator show where the wandering merchant,
//     the closest card witch you can reach, or the librarian is, on your scroll
//     (lib/dungeon/people.ts). Used once, each works for the rest of the run.
//   Tools stay in your bag between runs.

import type { Drop, Rarity } from "../types";
import { SOUL_STONES, type SoulStoneKey } from "../creatures/soulStones";
import { ENCHANTS, ENCHANT_KEYS, type EnchantKey } from "./enchantments";

// (The key essence_stones is Stone: the rare material was the essence stone
// until 2026-11-03, when the user made essence stones epic and put Stone in
// its place. Saves keep the key, so the stones they hold are Stone now. The
// epic essence stone is essence.)
// An Enchantment gem (the user, 2026-12-23; lib/items/gems.ts) is a material too, one key for each enchantment.
export type GemKey = `gem_${EnchantKey}`;
export type MaterialKey = "planks" | "metal_bars" | "nails" | "essence_stones" | "essence" | GemKey;
export const MATERIALS: Record<MaterialKey, { name: string; icon: string; rarity: Rarity; desc: string }> = {
  planks:         { name: "Planks",         icon: "🪵", rarity: "common",   desc: "Rough-sawn wood. For building furniture." },
  nails:          { name: "Nails",          icon: "📌", rarity: "common",   desc: "A fistful of bent iron nails." },
  metal_bars:     { name: "Metal bars",     icon: "🧱", rarity: "uncommon", desc: "Dull iron ingots. For upgrades that need to be strong." },
  essence_stones: { name: "Stone",          icon: "🪨", /* (its art: materials/stone.png, 2026-11-16) */ rarity: "rare",     desc: "Squared blocks of cave stone. For building that has to last." },
  essence:        { name: "Essence crystal", icon: "💎", rarity: "epic",    desc: "A crystal that hums like the barcodes do. For magical building." }, // (named Essence stones till 2026-11-16)
  ...(Object.fromEntries(ENCHANT_KEYS.map((k) => [`gem_${k}`, {
    name: `${ENCHANTS[k].name} Gem`, icon: "💠", rarity: "epic",
    desc: `Sets ${ENCHANTS[k].name} into a Rare or better ${ENCHANTS[k].on === "weapon" ? "weapon" : "armour piece"}, from its window, with an Essence crystal. Only barcodes hold them.`,
  }])) as Record<GemKey, { name: string; icon: string; rarity: Rarity; desc: string }>),
};
export const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];
export const isGem = (k: MaterialKey): k is GemKey => k.startsWith("gem_");
// The building materials (the Den's top bar lists these; the gems sit in the Storehouse's Materials).
export const BUILD_MATERIAL_KEYS = MATERIAL_KEYS.filter((k) => !isGem(k));

export type ToolKey = "flare" | "clairvoyance" | "revival" | "gold_key" | "klutz_pack" | LocatorKey;
export type LocatorKey = "merchant_map" | "crystal_ball" | "librarian_locator";
export const LOCATORS: LocatorKey[] = ["merchant_map", "crystal_ball", "librarian_locator"];
export const isLocator = (k: ToolKey | undefined): k is LocatorKey => !!k && (LOCATORS as string[]).includes(k);
export const TOOLS: Record<ToolKey, { name: string; icon: string; rarity: Rarity; price: number; desc: string }> = {
  flare:        { name: "Torch",               icon: "🧨", rarity: "uncommon", price: 75,
                  desc: "Light it in the Labyrinth: see the rooms around you and look at your map again." },
  clairvoyance: { name: "Clairvoyance Scroll", icon: "🔮", rarity: "epic",     price: 200,
                  desc: "Read it in the Labyrinth: look at your map and pick any room — you see what's in it, and the rooms around it." },
  // Between rooms, or in a fight on a knocked-out teammate (it takes your turn): see REVIVE_HP in lib/dungeon/run.ts.
  revival:      { name: "Revival Elixir",      icon: "💖", rarity: "epic",     price: 500,
                  desc: "In the Labyrinth, between rooms or in a fight (it takes your turn): brings a knocked-out creature back with half its HP." },
  // A golden chest's key (the user, 2026-11-13): found in chests (CHEST_TOOLS), used up opening a mini boss's
  // golden chest (GOLDEN_CHEST in lib/dungeon/run.ts). Not for sale; its price is what selling it is worth.
  // Legendary since 2026-11-16 (the user): the Epic ones found before were taken back (lib/save.ts dropTakenBack).
  gold_key:     { name: "Gold Key",            icon: "🔑", rarity: "legendary", price: 400,
                  desc: "Opens a golden chest in the Labyrinth (it's used up). It has to be in your bag." },
  // A Pack Upgrade for Klutz (the user, 2026-11-14): +1 slot in his pack, sewn on from his page. In chests
  // now and then (CHEST_TOOLS) and on merchants' carts (KLUTZ_PACK_CHANCE), dearer each time (lib/klutz.ts PACK_UPGRADE_PRICES).
  klutz_pack:   { name: "Pack Upgrade",        icon: "🎒", rarity: "rare",     price: 500,
                  desc: "Sew it onto Klutz's pack at home: he can carry one more thing on his trips." },
  // The locators (lib/dungeon/people.ts: LOCATOR_PRICE is the merchant's price).
  merchant_map:      { name: "Merchant Map",      icon: "🗺️", rarity: "rare", price: 200,
                       desc: "Use it in the Labyrinth: your scroll shows where the wandering merchant is, for the rest of the run." },
  crystal_ball:      { name: "Crystal Ball",      icon: "🔮", rarity: "rare", price: 200,
                       desc: "Use it in the Labyrinth: your scroll shows where the closest card witch you can still reach is, for the rest of the run." },
  librarian_locator: { name: "Librarian Locator", icon: "📖", rarity: "rare", price: 200,
                       desc: "Use it in the Labyrinth: your scroll shows where the librarian is, for the rest of the run." },
};

// The Den's upgrades come from schematics, each building one stage (the user, 2026-11-20: Den
// progression, roadmap.md; lib/items/plans.ts has where each is found and what a merchant asks for it).
// A plan builds its stage outright: one held from before (a save's weapon_storage, say) can skip a stage.
// gold: paid on top of the materials (the carved bookcase).
export type SchematicKey = "crooked_bookcase" | "carved_bookcase" | "iron_cage" | "reinforced_cage"
  | "weapon_storage_1" | "weapon_storage" | "weapon_storage_3" | "weapon_storage_2"
  | "armor_storage_1" | "armor_storage" | "armor_storage_3" | "armor_storage_2"
  | "pit_slot_2" | "pit_slot_3";
// Every schematic is Epic or Legendary (the user, 2026-11-24; the racks and the iron cage were Rare).
export const SCHEMATICS: Record<SchematicKey, { name: string; rarity: Rarity; cost: Partial<Record<MaterialKey, number>>; gold?: number; desc: string }> = {
  // The bookcase (BOOKCASE_STAGES). The key crooked_bookcase is the Sturdy Bookcase's plan since 2026-11-20 (saves
  // and the campaign's reward for the rubble hold it): the crooked bookcase takes no plan now (BOOKCASE_CROOKED_COST).
  crooked_bookcase: { name: "Sturdy Bookcase Schematic", rarity: "epic", cost: { planks: 25, nails: 15, metal_bars: 5 },
                      desc: "Plans for a sturdy bookcase: it holds 30 codexes." },
  carved_bookcase:  { name: "Carved Bookcase Schematic", rarity: "legendary", cost: { planks: 25, nails: 15, metal_bars: 10, essence_stones: 2, essence: 1 }, gold: 1000,
                      desc: "Plans for a carved bookcase: it holds 50 codexes." },
  // The cage (CAGE_LEVELS).
  iron_cage:        { name: "Iron Cage Schematic", rarity: "epic", cost: { metal_bars: 10 },
                      desc: "Plans for a bigger cage: it holds 3 creatures instead of 1." },
  reinforced_cage:  { name: "Reinforced Cage Schematic", rarity: "legendary", cost: { metal_bars: 25, essence: 2 },
                      desc: "Plans for a reinforced cage: it holds 5 creatures instead of 3." },
  // The weapon and armour boxes (lib/items/storage.ts BOX_CAPS): 50 → 60 → 75 → 85 → 100, dearer each time, the
  // last with essence crystals (the user, 2026-11-20). The keys weapon_storage (75) and weapon_storage_2 (100) are
  // the merchant's two plans from before; _1 and _3 came in between.
  weapon_storage_1: { name: "Weapon Rack Schematic", rarity: "epic", cost: { planks: 10, nails: 5 },
                      desc: "Plans for a weapon rack: your weapon box holds 60." },
  weapon_storage:   { name: "Weapon Storage Schematic", rarity: "epic", cost: { planks: 15, nails: 10, metal_bars: 3 },
                      desc: "Plans for a bigger weapon box: it holds 75." },
  weapon_storage_3: { name: "Iron Weapon Storage Schematic", rarity: "epic", cost: { nails: 10, metal_bars: 10, essence_stones: 3 },
                      desc: "Plans for an iron weapon box: it holds 85." },
  weapon_storage_2: { name: "Reinforced Weapon Storage Schematic", rarity: "legendary", cost: { metal_bars: 15, essence_stones: 5, essence: 2 },
                      desc: "Plans for an iron-bound weapon box: it holds 100." },
  armor_storage_1:  { name: "Armour Rack Schematic", rarity: "epic", cost: { planks: 10, nails: 5 },
                      desc: "Plans for an armour rack: your armour box holds 60." },
  armor_storage:    { name: "Armour Storage Schematic", rarity: "epic", cost: { planks: 15, nails: 10, metal_bars: 3 },
                      desc: "Plans for a bigger armour box: it holds 75." },
  armor_storage_3:  { name: "Iron Armour Storage Schematic", rarity: "epic", cost: { nails: 10, metal_bars: 10, essence_stones: 3 },
                      desc: "Plans for an iron armour box: it holds 85." },
  armor_storage_2:  { name: "Reinforced Armour Storage Schematic", rarity: "legendary", cost: { metal_bars: 15, essence_stones: 5, essence: 2 },
                      desc: "Plans for an iron-bound armour box: it holds 100." },
  // The Training Pit's slots (lib/trainingPit.ts PIT_SLOTS): built on the Training Pit (🧪 Claude's costs, 2026-11-20).
  pit_slot_2:       { name: "Pit Extension Schematic", rarity: "epic", cost: { planks: 15, nails: 10, metal_bars: 20, essence_stones: 10, essence: 3 },
                      desc: "Plans to widen the Training Pit: two creatures train at once." },
  pit_slot_3:       { name: "Grand Pit Schematic", rarity: "legendary", cost: { planks: 20, nails: 15, metal_bars: 30, essence_stones: 15, essence: 6 },
                      desc: "Plans for a grand Training Pit: three creatures train at once." },
};
// Which box each storage schematic makes bigger, and to which tier (lib/items/storage.ts BOX_CAPS).
export const STORAGE_PLANS = {
  weapon_storage_1: "weapon", weapon_storage: "weapon", weapon_storage_3: "weapon", weapon_storage_2: "weapon",
  armor_storage_1: "armor", armor_storage: "armor", armor_storage_3: "armor", armor_storage_2: "armor",
} as const;
export type StoragePlan = keyof typeof STORAGE_PLANS;
export const STORAGE_TIER: Record<StoragePlan, number> = {
  weapon_storage_1: 1, weapon_storage: 2, weapon_storage_3: 3, weapon_storage_2: 4,
  armor_storage_1: 1, armor_storage: 2, armor_storage_3: 3, armor_storage_2: 4,
};
export const isStoragePlan = (k: string | undefined): k is StoragePlan => !!k && k in STORAGE_PLANS;

// The cage: how many creatures it holds at each level. 1: the cell you start with; 2: the iron cage (the Iron
// Cage Schematic); 3: the reinforced cage (the user, 2026-11-20: its schematic from the Hydra on, or 3,000 gold).
export const CAGE_LEVELS = [1, 3, 5];
export const cageSize = (level = 1) => CAGE_LEVELS[Math.min(CAGE_LEVELS.length, Math.max(1, level)) - 1];

// The bookcase in stages (the user, 2026-11-20; it stops at 50: there aren't that many codexes yet), saved as
// `shelf`: 1 the shelf you start with, 2 the crooked bookcase (materials only: BOOKCASE_CROOKED_COST), 3 the
// sturdy one (its schematic: the campaign's reward for the rubble, chests, merchants), 4 the carved one.
export const BOOKCASE_STAGES = [5, 15, 30, 50];
export const BOOKCASE_NAMES = ["Old shelf", "Crooked bookcase", "Sturdy bookcase", "Carved bookcase"];
export const BOOKCASE_CROOKED_COST: Partial<Record<MaterialKey, number>> = { planks: 7, nails: 4 };
export const bookcaseSize = (stage = 1) => BOOKCASE_STAGES[Math.min(BOOKCASE_STAGES.length, Math.max(1, stage)) - 1];
// A save from before the stages (its `bookcase` level: 1 the broken shelf of 10, 2–4 the crooked or iron-bound
// bookcase of 20–30) lands on the stage at or above its size: nobody loses room.
export const shelfFromOld = (bookcase: unknown) => (typeof bookcase === "number" && bookcase >= 2 ? 3 : 2);

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();

export function materialDrop(key: MaterialKey, qty: number): Drop {
  const m = MATERIALS[key];
  return { id: id(), barcode: "", dropType: "item", itemCategory: "material", rarity: m.rarity, roll: 0, name: m.name, material: key, qty, desc: m.desc, createdAt: now() };
}
export function toolDrop(key: ToolKey): Drop {
  const t = TOOLS[key];
  return { id: id(), barcode: "", dropType: "item", itemCategory: "consumable", rarity: t.rarity, roll: 0, name: t.name, tool: key, desc: t.desc, createdAt: now() };
}
export function schematicDrop(key: SchematicKey): Drop {
  const s = SCHEMATICS[key];
  return { id: id(), barcode: "", dropType: "item", itemCategory: "consumable", rarity: s.rarity, roll: 0, name: s.name, schematic: key, desc: s.desc, createdAt: now() };
}

// A scan's (or a find's) material outcome: a handful of materials, more and
// rarer the rarer the roll.
const BUNDLES: Record<Rarity, [MaterialKey, number, number][]> = {
  common:    [["planks", 2, 4], ["nails", 2, 5]],
  uncommon:  [["planks", 4, 7], ["nails", 4, 8], ["metal_bars", 1, 2]],
  rare:      [["planks", 6, 10], ["metal_bars", 2, 3], ["essence_stones", 1, 1]],
  epic:      [["metal_bars", 3, 5], ["essence_stones", 1, 2], ["essence", 1, 1]],
  legendary: [["metal_bars", 5, 8], ["essence_stones", 2, 4], ["essence", 1, 2]],
};
export function materialBundle(rarity: Rarity, rng: () => number = Math.random): Drop {
  const [key, min, max] = BUNDLES[rarity][Math.floor(rng() * BUNDLES[rarity].length)];
  return materialDrop(key, min + Math.floor(rng() * (max - min + 1)));
}

// Your materials at home: how many of each.
export type Materials = Partial<Record<MaterialKey, number>>;
export const countMaterial = (materials: Materials, key: MaterialKey): number => materials[key] ?? 0;
export const canAfford = (materials: Materials, cost: Materials) =>
  (Object.entries(cost) as [MaterialKey, number][]).every(([k, n]) => countMaterial(materials, k) >= n);
// Add (or, with negative counts, take away) materials.
export function addMaterials(materials: Materials, more: Materials): Materials {
  const out = { ...materials };
  for (const [k, n] of Object.entries(more) as [MaterialKey, number][]) out[k] = Math.max(0, (out[k] ?? 0) + n);
  return out;
}

// The emoji for a material, tool, schematic or soul stone (undefined for anything else).
export function goodsIcon(d: { material?: MaterialKey; tool?: ToolKey; schematic?: SchematicKey; stone?: SoulStoneKey }): string | undefined {
  return d.material ? MATERIALS[d.material].icon : d.tool ? TOOLS[d.tool].icon : d.schematic ? "📐" : d.stone ? SOUL_STONES[d.stone].icon : undefined;
}
