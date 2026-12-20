// lib/types.ts
// Single source of truth for all shared game types.
// Import Rarity from here everywhere — never redefine it locally.

// The potions (POTIONS in lib/dungeon/run.ts): Lesser, Healing, and the Greater (2026-12-18).
export type PotionKind = "potion" | "lesser" | "greater";
export type { Rarity } from "./items/budgets";

export type ItemCategory = "weapon" | "armor" | "material" | "consumable";
export type RewardKind = "resource";

export type CreatureOrItemDrop = {
  id: string;
  barcode: string;
  dropType: "creature" | "item" | "card"; // card: a creature card (3 of a kind summon a creature)
  rarity: import("./items/budgets").Rarity;
  roll: number;
  name: string;
  itemCategory?: ItemCategory;
  itemKey?: import("./items/ceilings").ItemKey;
  armorKey?: import("./items/armor").ArmorKey;
  armorSlot?: import("./items/armor").ArmorSlot; // armour: helmet, chest or legs
  enchant?: import("./items/enchantments").EnchantKey; // weapons and armour, Rare+: its enchantment (lib/items/enchantments.ts); missing = none
  armorV?: number; // armour on the full-roll scale (ARMOR_V2); missing = older, upgraded on load (lib/save.ts)
  creatureId?: string; // stable id from lib/creatures/creatureData.ts
  // Creatures and cards: this individual's rolled %s and starting moves.
  // Missing on older creatures → the species' standard values.
  proficiency?: import("./creatures/creatureData").CreatureProficiency;
  moves?: string[];
  learned?: string[];   // creatures: the moves in its slots that came from codexes (every move it knows is in its slots since 2026-11-24: lib/creatures/instance.ts pruneMoves)
  nick?: string;        // creatures: the name you gave it (lib/creatures/nickname.ts); its `name` is set to it on load. Missing: the species' name
  moveSet?: number;     // creatures/cards: MOVE_SET (lib/creatures/instance.ts) once on Combat V2's 3 starting moves; missing: reset on load
  codexSet?: number;   // creatures/cards: CODEX_SET (lib/creatures/instance.ts) once an old Smite or Ambush is wiped; missing: checked on load
  styleSet?: number;    // creatures/cards: STYLE_SET (lib/creatures/instance.ts) once moved over to its species' current style; missing: checked on load
  pctSet?: number;      // creatures/cards: PCT_SET (lib/creatures/instance.ts) how far it has moved over to the species %s (1: 2026-11-25, 2: 2026-11-26 defences); missing: from the start, on load
  level?: number;       // creatures: level (lib/creatures/levels.ts); missing = 1
  xp?: number;          // …and XP towards the next one
  ascended?: number;    // creatures: rarities climbed at the Soul Altar (lib/creatures/ascend.ts); missing = 0. Its `rarity` is its species' plus these (fixed up on load)
  rollV?: number; // cards and creatures: 3 once rolled with the even birth roll of 2026-12-21 (lib/creatures/creatureRoll.ts; summon.ts CARD_ROLL_V)
  soulStone?: import("./creatures/soulStones").SoulStoneKey | null; // creatures/cards: its soul stone (Rare+); null: rolled none; missing: not rolled yet (an old save)
  variant?: import("./creatures/variants").Variant; // creatures/cards: cursed or blessed, a 1-in-1,000 look from scans (lib/creatures/variants.ts); missing: neither
  codexMove?: string;   // a codex (consumable item): the move it teaches
  stone?: import("./creatures/soulStones").SoulStoneKey; // a loose soul stone (consumable item), to set in a creature
  scroll?: "tattered" | "xp" | "greater"; // an XP scroll (consumable item), by kind: SCROLLS in lib/creatures/levels.ts
  potion?: PotionKind; // a potion (consumable item; see POTIONS in lib/dungeon/run.ts)
  // lib/items/materials.ts:
  material?: import("./items/materials").MaterialKey; // a material: a stack of qty
  qty?: number;
  tool?: import("./items/materials").ToolKey;          // a Labyrinth tool (flare, clairvoyance scroll)
  trinket?: import("./dungeon/vend").TrinketKey;        // a vending machine's trinket: this run's only (lib/dungeon/vend.ts)
  schematic?: import("./items/materials").SchematicKey; // plans for something to build at home
  stats?: {
    melee?: number;
    ranged?: number;
    magic?: number;
    mDef?: number;
    rDef?: number;
    magDef?: number;
    agility?: number;
    hp?: number;
  };
  desc?: string;
  createdAt: string;
};

export type RewardDrop = {
  id: string;
  barcode: string;
  dropType: "reward";
  rewardKind: RewardKind;
  amount: number;
  createdAt: string;
};

export type Drop = CreatureOrItemDrop | RewardDrop;

// ── Type guards ──────────────────────────────────────────
export function isRewardDrop(d: Drop): d is RewardDrop {
  return d.dropType === "reward";
}

export function isCreatureOrItemDrop(d: Drop): d is CreatureOrItemDrop {
  return d.dropType === "creature" || d.dropType === "item" || d.dropType === "card";
}

export function isCardDrop(d: Drop): d is CreatureOrItemDrop & { dropType: "card" } {
  return d.dropType === "card";
}

export function isCreatureDrop(d: Drop): d is CreatureOrItemDrop & { dropType: "creature" } {
  return d.dropType === "creature";
}

export function isItemDrop(d: Drop): d is CreatureOrItemDrop & { dropType: "item" } {
  return d.dropType === "item";
}

export function isSellableItem(d: Drop): d is CreatureOrItemDrop & { dropType: "item" } {
  return isItemDrop(d) && (d.itemCategory === "weapon" || d.itemCategory === "armor");
}