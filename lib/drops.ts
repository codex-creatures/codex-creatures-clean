// lib/drops.ts
// Turning an outcome (from a barcode, a dungeon chest, a defeated enemy…)
// into a drop for the player's inventory. Item stats are rolled here with the
// real rollers, so every source gives items exactly like scanning does.

import type { Drop, Rarity, ItemCategory } from "./types";
import type { ItemKey } from "./items/ceilings";
import type { ArmorKey, ArmorSlot } from "./items/armor";
import { rollItemStats } from "./items/rollItemStats";
import { rollArmorPiece } from "./items/rollArmorStats";
import { ITEM_META } from "./items/metadata";
import { ARMOR_META, ARMOR_SLOTS, ARMOR_SLOT_INFO, ARMOR_V2, pieceName } from "./items/armor";
import { CLASS_INFO, CREATURE_BY_ID, isRetiredMove, LEARNABLE_MOVES, MOVE_BY_NAME, learnRacesOf, RACE_MOVES, SPECIAL_MOVES, type Skill } from "./creatures/creatureData";
import { creatureOrCard } from "./creatures/summon";
import { CORE_MOVE_NAMES, CORE_SLOTS, coreFor } from "./creatures/raceKitsV2";
import type { BarcodeOutcome } from "./barcodeRegistry";
import { SCROLLS, type ScrollKind } from "./creatures/levels";
import { materialBundle } from "./items/materials";
import { gemDrop } from "./items/gems";
import { seeded, SOUL_STONES, SOUL_STONE_REPLACE_COST, type SoulStoneKey } from "./creatures/soulStones";

const now = () => new Date().toISOString();

export function goldDrop(amount: number, barcode = ""): Drop {
  return { id: crypto.randomUUID(), barcode, dropType: "reward", rewardKind: "resource", amount, createdAt: now() };
}

// A weapon or armour item. Pass `stats` to keep stats that were already
// rolled (e.g. an enemy's gear); otherwise they're rolled fresh.
export function weaponDrop(itemKey: ItemKey, rarity: Rarity, barcode = "", stats?: Record<string, number>): Drop {
  const meta = ITEM_META[itemKey];
  return {
    id: crypto.randomUUID(), barcode, dropType: "item", itemCategory: "weapon", itemKey, rarity,
    roll: Math.floor(Math.random() * 100), name: meta?.name ?? itemKey, desc: meta?.desc ?? "",
    stats: stats ?? rollItemStats(itemKey, rarity, Math.random).stats, createdAt: now(),
  };
}

// A piece of armour (helmet, chest or legs — a random one if not given).
export const randomArmorSlot = (): ArmorSlot => ARMOR_SLOTS[Math.floor(Math.random() * ARMOR_SLOTS.length)];

export function armorDrop(armorKey: ArmorKey, rarity: Rarity, barcode = "", stats?: Record<string, number>, slot: ArmorSlot = randomArmorSlot()): Drop {
  const meta = ARMOR_META[armorKey];
  return {
    id: crypto.randomUUID(), barcode, dropType: "item", itemCategory: "armor", armorKey, armorSlot: slot, armorV: ARMOR_V2, rarity,
    roll: Math.floor(Math.random() * 100), name: meta ? pieceName(armorKey, slot) : armorKey,
    desc: meta ? `${ARMOR_SLOT_INFO[slot].name} piece. ${meta.desc}` : "",
    stats: stats ?? rollArmorPiece(armorKey, rarity, Math.random), createdAt: now(),
  };
}

// A codex: read it (once) to teach its move to a creature, then it crumbles.
// Race moves (Epic codexes) only to a creature of that race; learnable
// moves (Uncommon codexes, from scans and Labyrinth chests) to anyone;
// special moves (SPECIAL_MOVES): their own rarity, to the species listed.
// (The plain moves don't come as codexes since 2026-11-12: every creature
// knows its core moves. A codex of a retired one becomes another: retiredCodex.)
// A codex's rarity: a special move's own, else a race move's Epic, the rest Uncommon.
export function codexRarityOf(moveName: string): Rarity {
  const move = MOVE_BY_NAME[moveName];
  return move?.codexRarity ?? (move?.race ? "epic" : "uncommon");
}

// What a codex of a retired move was: an older or kit move's Common (up to
// 20 damage) or Rare (more), a retired learnable's Uncommon.
const OLD_BASIC_MAX_DAMAGE = 20;
// (A retired kit move stands for its closest core move, whose power went up with Big moves, 2026-12-12: such a codex is judged
// on the core move's power from before, so an old codex in a bag becomes the same rarity it always did.)
const PRE_BIG_CORE = { light: 10, heavy: 25, first: 15 };
function retiredCodexRarity(moveName: string): Rarity {
  const move = MOVE_BY_NAME[moveName];
  if (move?.effect?.kind === "dash" || move?.effect?.kind === "precise") return "uncommon";
  const slot = move && CORE_MOVE_NAMES.has(move.name) ? (CORE_SLOTS.find((k) => coreFor(move.type).indexOf(move) === CORE_SLOTS.indexOf(k)) ?? "light") : undefined;
  return (slot ? PRE_BIG_CORE[slot] : move?.damage ?? 0) > OLD_BASIC_MAX_DAMAGE ? "rare" : "common";
}
// A codex of a retired move becomes a codex of the same rarity (the user,
// 2026-11-12), the same one every time for the same seed (its id).
export const retiredCodexMove = (moveName: string, seed: string) => randomCodexOfRarity(retiredCodexRarity(moveName), seeded(seed));

export function codexDrop(moveName: string, barcode = ""): Drop {
  if (isRetiredMove(moveName)) moveName = retiredCodexMove(moveName, `${moveName}:${barcode}`);
  const move = MOVE_BY_NAME[moveName];
  const learners = move ? learnRacesOf(move) : [];
  const species = move?.learners?.map((id) => CREATURE_BY_ID[id]?.name).filter(Boolean) ?? [];
  const who = move?.learnStyles ? `one creature that fights ${move.learnStyles.map((st) => CLASS_INFO[st].name.toLowerCase()).join(" or ")}`
    : species.length ? `one of: ${species.join(", ")}`
    : move?.codexRarity ? "any one creature"
    : learners.length ? "one creature"   // (who: the label on the codex, and greyed-out creatures)
    : "any one creature";
  return {
    id: crypto.randomUUID(), barcode, dropType: "item", itemCategory: "consumable", rarity: codexRarityOf(moveName), roll: 0,
    name: `Codex: ${moveName}`, codexMove: moveName,
    desc: `Teaches ${moveName} to ${who}, then crumbles to dust. ${move?.desc ?? ""}`, createdAt: now(),
  };
}

// Race codexes (librarians, chests, the Cyclops): the race moves and the special moves.
export const RACE_CODEX_MOVES: Skill[] = [...RACE_MOVES, ...SPECIAL_MOVES];
// Special moves also come from scans, by their codex rarity (an Epic one, Impale, only from the Labyrinth).
const specialCodexes = (r: Skill["codexRarity"]) => SPECIAL_MOVES.filter((m) => m.codexRarity === r);
export const randomCodexMove = () => RACE_CODEX_MOVES[Math.floor(Math.random() * RACE_CODEX_MOVES.length)].name;
export const randomLearnableMove = () => LEARNABLE_MOVES[Math.floor(Math.random() * LEARNABLE_MOVES.length)].name;
const SCAN_BASIC_CODEXES = specialCodexes("common");
const SCAN_STRONG_CODEXES = specialCodexes("rare");
const SCAN_UNCOMMON_CODEXES = [...LEARNABLE_MOVES, ...specialCodexes("uncommon")];
export const randomBasicMove = () => SCAN_BASIC_CODEXES[Math.floor(Math.random() * SCAN_BASIC_CODEXES.length)].name;
export const randomStrongMove = () => SCAN_STRONG_CODEXES[Math.floor(Math.random() * SCAN_STRONG_CODEXES.length)].name;
export const randomUncommonMove = () => SCAN_UNCOMMON_CODEXES[Math.floor(Math.random() * SCAN_UNCOMMON_CODEXES.length)].name;
// Every codex there is, by its rarity (a library's broken bookcases pick from these: decision 39).
const ALL_CODEXES = [...new Set([...SCAN_BASIC_CODEXES, ...SCAN_UNCOMMON_CODEXES, ...SCAN_STRONG_CODEXES, ...RACE_CODEX_MOVES].map((m) => m.name))];
export const codexesOfRarity = (r: Rarity): string[] => ALL_CODEXES.filter((n) => codexRarityOf(n) === r);
// A codex of this rarity, any of them equally likely (a rarity with none: the next one down that has some).
export function randomCodexOfRarity(r: Rarity, rng: () => number = Math.random): string {
  const order: Rarity[] = ["legendary", "epic", "rare", "uncommon", "common"];
  for (const k of order.slice(order.indexOf(r))) {
    const list = codexesOfRarity(k);
    if (list.length > 0) return list[Math.floor(rng() * list.length)];
  }
  return ALL_CODEXES[0];
}

// A Common consumable from a scan is a basic codex this often, otherwise a
// Lesser Potion; a Rare one is a strong codex this often, otherwise a Healing Potion.
export const BASIC_CODEX_SHARE = 0.5;
export const STRONG_CODEX_SHARE = 0.5;

// A potion in your storage: a Lesser Potion (heals 100) is a Common
// consumable from scans; a Healing Potion (heals 200) a Rare one, a Greater
// Healing Potion (half a creature's HP) an Epic one, and they also come out of
// the Labyrinth (stored from your bag). Pack one in your bag to take it back in.
// (Their heal is POTIONS' in lib/dungeon/run.ts: doubled 2026-12-18.)
const STORED_POTIONS = {
  lesser: { name: "Lesser Potion", heal: "100 HP", rarity: "common" },
  potion: { name: "Healing Potion", heal: "200 HP", rarity: "rare" },
  greater: { name: "Greater Healing Potion", heal: "half its HP", rarity: "epic" },
} as const;
export function potionDrop(barcode = "", kind: keyof typeof STORED_POTIONS = "lesser"): Drop {
  const p = STORED_POTIONS[kind];
  return {
    id: crypto.randomUUID(), barcode, dropType: "item", itemCategory: "consumable", rarity: p.rarity, roll: 0,
    name: p.name, potion: kind, desc: `Restores ${p.heal} to one creature. Pack it in your bag to use it in the Labyrinth.`, createdAt: now(),
  };
}

// An XP scroll of a kind (SCROLLS in lib/creatures/levels.ts): read it on a creature (or Klutz) for its XP, then it's gone.
export const scrollDesc = (kind: ScrollKind) => `Read it to give one creature, or Klutz, ${SCROLLS[kind].xp} XP.`;
// Of a scan's Uncommon consumables, this share is a Tattered XP Scroll (the rest an Uncommon codex: the user, 2026-12-16).
export const SCAN_TATTERED_SHARE = 0.35;
// Of a scan's Epic consumables, this share is a Greater Healing Potion (the user, 2026-12-18). 🧪 Claude's number.
export const SCAN_GREATER_SHARE = 0.3;
export function scrollDrop(barcode = "", kind: ScrollKind = "xp"): Drop {
  return {
    id: crypto.randomUUID(), barcode, dropType: "item", itemCategory: "consumable", rarity: SCROLLS[kind].rarity, roll: 0,
    name: SCROLLS[kind].name, scroll: kind, desc: scrollDesc(kind), createdAt: now(),
  };
}

// A loose soul stone: set it in a creature from its window (lib/creatures/soulStones.ts).
export function soulStoneDrop(stone: SoulStoneKey, barcode = ""): Drop {
  const s = SOUL_STONES[stone];
  return {
    id: crypto.randomUUID(), barcode, dropType: "item", itemCategory: "consumable", rarity: "legendary", roll: 0,
    name: `Soul Stone: ${s.name}`, stone,
    desc: `${s.text} Set it in any creature from its window: free into an empty slot, ${SOUL_STONE_REPLACE_COST.toLocaleString()} gold to replace a stone (the old one is destroyed).`, createdAt: now(),
  };
}

function plainItemDrop(itemCategory: ItemCategory, rarity: Rarity, barcode = ""): Drop {
  return { id: crypto.randomUUID(), barcode, dropType: "item", itemCategory, rarity, roll: 0, name: `${rarity} ${itemCategory}`, createdAt: now() };
}

// The drop a barcode-style outcome gives this player (null if it can't be made).
export function dropFromOutcome(result: BarcodeOutcome, barcode = ""): Drop | null {
  if (result.outcome === "gold") return goldDrop(result.amount, barcode);
  if (result.outcome === "soul_stone") return soulStoneDrop(result.stone, barcode);
  if (result.outcome === "creature") {
    // The outcome fixes WHICH creature; you usually get a card of it.
    const creature = CREATURE_BY_ID[result.creatureId];
    return creature ? creatureOrCard(creature, barcode) : null;
  }
  const { itemCategory, rarity, itemKey, armorKey, armorSlot } = result;
  if (itemCategory === "gem") return gemDrop(barcode);
  // Consumables: a Lesser Potion or a Common codex, a codex of a learnable
  // move or an Uncommon special (Uncommon), or a Healing Potion or a Rare codex (Rare).
  if (itemCategory === "consumable") {
    if (rarity === "common") return Math.random() < BASIC_CODEX_SHARE ? codexDrop(randomBasicMove(), barcode) : potionDrop(barcode);
    if (rarity === "rare") return Math.random() < STRONG_CODEX_SHARE ? codexDrop(randomStrongMove(), barcode) : potionDrop(barcode, "potion");
    // (An Epic one is sometimes a Greater Healing Potion, 2026-12-18; else as an Uncommon one, as it always was.)
    if (rarity === "epic" && Math.random() < SCAN_GREATER_SHARE) return potionDrop(barcode, "greater");
    return Math.random() < SCAN_TATTERED_SHARE ? scrollDrop(barcode, "tattered") : codexDrop(randomUncommonMove(), barcode);
  }
  if (itemCategory === "weapon") return itemKey ? weaponDrop(itemKey, rarity, barcode) : null;
  if (itemCategory === "armor") return armorKey ? armorDrop(armorKey, rarity, barcode, undefined, armorSlot) : null;
  if (itemCategory === "material") return { ...materialBundle(rarity), barcode };
  return plainItemDrop(itemCategory, rarity, barcode);
}
