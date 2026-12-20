// lib/items/gearLevel.ts
// A weapon or armour piece can only be put on a creature of at least this level, by the piece's rarity (the user, 2026-12-20:
// "weapons and armour also being locked behind level too. So 10/20/30... You can get legendary item, but need to be level 30
// to use it"), as codexes are (lib/creatures/codexLevel.ts): Rare from Lv 10, Epic from Lv 20, Legendary from Lv 30; Common
// and Uncommon at any level. Klutz by his own level. Gear already worn when this came in stays on (only putting on waits).
// Ranked fights at the format's level (Lv 30 and 50), where everything's wearable.

import type { Rarity } from "./budgets";
import type { CreatureOrItemDrop } from "../types";

export const GEAR_LEVEL: Record<Rarity, number> = { common: 1, uncommon: 1, rare: 10, epic: 20, legendary: 30 };
export const gearLevelOf = (item: Pick<CreatureOrItemDrop, "rarity">) => GEAR_LEVEL[item.rarity as Rarity] ?? 1;
// Too young to put it on yet?
export const gearTooLow = (level: number | undefined, item: Pick<CreatureOrItemDrop, "rarity">) => (level ?? 1) < gearLevelOf(item);
