// lib/klutz.ts
// Klutz, your helper. He isn't one of your creatures: he wanders the Den,
// and you can send him into the Labyrinth to hunt.
//
// Expeditions (the user, 2026-11-14: "Klutz v2"; docs/design/klutz.md):
// - Where: one of the dungeons (KlutzDest), opened by beating its boss
//   yourself (the Encampment from the start). Each costs half your own entry
//   fee (the Encampment is free), and decides the best rarity he can meet
//   there, how much tougher its creatures are, and how many of them strike
//   first (chip damage, so a glass-cannon Klutz doesn't walk through it).
// - In each FIND_EVERY_MS, at a random moment, something happens (FIND_MIX):
//   a wild creature he fights, a codex, a material or consumable, a weapon or
//   armour piece, or (less often as he levels: findChance) nothing.
//   Rarities roll at the usual split, capped by the dungeon, by what his level
//   has opened (SCAN_UNLOCK) and by your own explorer level.
// - A beaten creature is caught at CATCH_CHANCE for its rarity (more with
//   Trapping) and goes to the cage (spares he lets go, as before); 20% of the
//   time it also drops a piece of its gear (GEAR_DROP_CHANCE).
// - His skills (a point a level) give a chance of an extra find: in each
//   SKILL_EVERY_MS, each in a random order, each at a random moment:
//   Armourer (gear), Scavenger (materials, consumables), Scholar (codexes);
//   Trapping raises his catch chances. His traits, one picked at each of
//   Lv 5, 10 and 15 in any order: a bigger pack (bought), Selective (leave
//   things below a rarity), and a cage filter (only cage creatures of a
//   rarity or better).
// - He comes home when his pack is full, when he's down to HOME_AT of his HP
//   (he doesn't heal on the way), or when something beats him (no penalty:
//   he keeps everything). You can call him back any time. He can set off
//   again from SEND_AT of his HP (he heals HEAL_MS_PER_HP an HP in the pool),
//   but not while his chest at home is full.
// - He levels as a creature does, at XP_SHARE of what he used to get (so XP
//   scrolls matter); his level opens rarities and makes him stronger.
//
// Trips planned before v2 (no `v`) keep what they were planned with: their
// fights in `encounters`, a find on each (`find`), read as they always were.
// The whole trip is decided when he sets off (so it plays out even with the
// game closed); the screens reveal it as the time passes.

import { createBattle, resolveRound, sendInReplacement } from "./combat/battle";
import { chooseAiAction, chooseAiReplacement } from "./combat/thinkingAi";
import type { Fighter } from "./combat/engine";
import { makeEnemy, enemyFighter, droppedPieceStats, ENTRY_FEES, POTIONS, type DungeonId, type Enemy, type PotionKey } from "./dungeon/run";
import { RARITY_WEIGHTS, type Rarity } from "./items/budgets";
import { CREATURE_BY_ID } from "./creatures/creatureData";
import { coreMove } from "./creatures/raceKitsV2";
import { makeCreatureDrop } from "./creatures/summon";
import { weaponDrop, armorDrop, randomArmorSlot, codexDrop, randomCodexOfRarity, potionDrop } from "./drops";
import { ARMOR_KEYS, ARMOR_SLOTS, pieceName, type ArmorKey, type ArmorSlot } from "./items/armor";
import { ITEM_META } from "./items/metadata";
import { ITEM_KEYS, type ItemKey } from "./items/ceilings";
import { rollItemStats } from "./items/rollItemStats";
import { rollArmorPiece } from "./items/rollArmorStats";
import { materialBundle, MATERIALS, TOOLS, SCHEMATICS, type MaterialKey, type ToolKey, type SchematicKey } from "./items/materials";
import { isCreatureDrop, type CreatureOrItemDrop, type Drop } from "./types";
import type { CreatureProficiency } from "./creatures/creatureData";
import { setStoneCost, SOUL_STONES, seeded, type SoulStoneKey } from "./creatures/soulStones";
import { rollProficiency } from "./creatures/creatureRoll";
import { addXp, canFind, clampLevel, xpForEnemy } from "./creatures/levels";

// ── v2 trips ──
// (The user, 2026-11-19: "far too rigid", so each window's encounter comes at a random moment in it, and may be nothing.)
export const FIND_EVERY_MS = 20 * 60 * 1000;  // a window: one encounter in each 20 minutes he's out, at a random moment
export const FIND_MIX = { creature: 0.3, codex: 0.1, goods: 0.2, gear: 0.4 }; // what it is, when it's something
// Nothing at all, NOTHING_START less NOTHING_STEP a level (the user, 2026-11-20: so at Lv 30 he always finds something).
export const NOTHING_START = 0.3;
export const NOTHING_STEP = 0.01;
export const findChance = (level?: number) => Math.min(1, 1 - NOTHING_START + NOTHING_STEP * clampLevel(level));
// His find skills roll on a clock of their own: in each SKILL_EVERY_MS, each in a random order, each at a random moment.
export const SKILL_EVERY_MS = 30 * 60 * 1000;
export const GOODS_MATERIAL = 0.5;            // …a material or consumable: a material bundle this often, else a potion
export const HEALING_POTION = 0.3;            // …a potion: a Healing Potion this often, else a Lesser one
export const CATCH_CHANCE: Record<Rarity, number> = { common: 1, uncommon: 0.9, rare: 0.7, epic: 0.4, legendary: 0.15 };
export const GEAR_DROP_CHANCE = 0.2;          // a beaten creature drops a piece of its gear
export const HOME_AT = 0.1;                   // down to this share of his HP, he comes home
export const SEND_AT = 0.4;                   // he can set off again from this share of his HP
export const XP_SHARE = 0.5;                  // his XP, as a share of the old rules' (the user: "so you use more books")
export const MAX_WINDOWS = 100;               // a safety stop: about 33 hours out
export const PACK_START = 8;                  // his pack: slots for what he finds (creatures go to the cage)
export const PACK_MAX = 20;
export const PACK_TRAIT = { cost: 0, slots: 4 }; // the Bigger Pack trait (free since 2026-11-14, the user: the trait pick is its price; it cost 1,000 gold)
export const PACK_UPGRADE_PRICES = [500, 750, 1000, 1500, 2000, 2500, 3000, 4000]; // a merchant's pack upgrade (+1), dearer each time
export const CHEST_START = 30;                // his chest at home
export const CHEST_STEP = 10;                 // …each upgrade
export const CHEST_PRICES = [500, 1000, 2000, 3000, 5000];
// His shack (the user, 2026-11-20: Klutz's Den starts broken down): its crate holds SHACK_CHEST until it's repaired
// (SHACK_REPAIR, from your materials) into his cabin, CHEST_START; then the gold upgrades. New games start in it.
export const SHACK_CHEST = 10;
export const SHACK_REPAIR = { planks: 20, nails: 10 } as const;
export const SKILL_MAX = 10;
export const SKILL_STEP = 0.03;               // Armourer, Scavenger, Scholar: an extra find's chance a level, each window
export const TRAP_STEP = 0.02;                // Trapping: catch chance a level
// His traits (the user, 2026-11-14): a pick at each of these levels, any trait not yet picked, in any order.
export const TRAIT_LEVELS = [5, 10, 15];

// 0 the Encampment, 1 the Cyclops, 2 the Hydra, 4 the Minotaur, 3 the Brood Mother (the Abyss), in the order they get harder.
export type KlutzDest = DungeonId;
// lift: a roll goes up a rarity this often, more the deeper he goes (the user, 2026-12-14: with each, the creatures hit
// harder and the average rarity climbs; till then only the Brood Mother's did, and the Minotaur wasn't on his list).
export const KLUTZ_DESTS: Record<KlutzDest, { name: string; best: Rarity; levelsUp: number; firstStrike: number; lift: number }> = {
  0: { name: "The Encampment", best: "rare", levelsUp: 0, firstStrike: 0.1, lift: 0 },
  1: { name: "The Cyclops", best: "epic", levelsUp: 1, firstStrike: 0.2, lift: 0.1 },
  2: { name: "The Hydra", best: "legendary", levelsUp: 2, firstStrike: 0.3, lift: 0.2 },
  4: { name: "The Minotaur", best: "legendary", levelsUp: 2, firstStrike: 0.35, lift: 0.25 },
  3: { name: "The Brood Mother", best: "legendary", levelsUp: 3, firstStrike: 0.4, lift: 0.3 },
};
// The order the picker shows them in, easiest first.
export const DEST_ORDER: KlutzDest[] = [0, 1, 2, 4, 3];
// What sending him costs: your own entry fee (the user, 2026-11-21: it was half); the Encampment always free.
export const destCost = (d: KlutzDest) => (d === 0 ? 0 : ENTRY_FEES[d]);
// Which he can go to: the Encampment, and each dungeon whose boss you've beaten.
export type BossClears = { cyclops: number; hydra: number; abyss: number; minotaur?: number };
export const destOpen = (d: KlutzDest, c: BossClears) => d === 0 || (d === 1 && c.cyclops > 0) || (d === 2 && c.hydra > 0) || (d === 4 && (c.minotaur ?? 0) > 0) || (d === 3 && c.abyss > 0);

export type SkillKey = "trapping" | "armourer" | "scavenger" | "scholar";
export const SKILL_KEYS: SkillKey[] = ["trapping", "armourer", "scavenger", "scholar"];
export type TraitKey = "pack" | "selective" | "cageFilter";
export const TRAIT_KEYS: TraitKey[] = ["pack", "selective", "cageFilter"];
// picked: the traits he's picked, in order; pack: the Bigger Pack is his; selective, cageFilter: their settings.
export type KlutzTraits = { picked?: TraitKey[]; pack?: boolean; selective?: Rarity | null; cageFilter?: Rarity | null };

export const HEAL_MS_PER_HP = 10_000;  // in the pool: 1 HP every 10 seconds
export const HUNT_BELOW = 2;           // what he meets is his level, up to this many under…
export const HUNT_ABOVE = 1;           // …or this many over
export const CATCH_MAX_LEVEL = 5;      // the highest level a catch comes home at (it fought at its own)
export const CAPTURE_XP = 50;          // on top of the KO's XP, for bringing a creature home (× XP_SHARE)
export const FIND_XP = 20;             // for each thing he brings home (× XP_SHARE)

// His %s are points you spend: POINTS_PER_LEVEL for each level over 1 (so at
// level 15 he has 84, about what a Rare creature has there), +1% each.
// A re-spec hands them all back (his skill points too) for RESPEC_COST gold.
export const POINTS_PER_LEVEL = 6;
export const RESPEC_COST = 1000;
// (Free for now, the user 2026-12-19: under the New stats his points mean something else, so everyone re-picks them; back to
// RESPEC_COST when the user says.)
export const RESPEC_FREE = true;
export const respecCost = () => (RESPEC_FREE ? 0 : RESPEC_COST);

const RARITIES: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
const ri = (r: Rarity) => RARITIES.indexOf(r);
type Rng = () => number;
// A copy in a random order.
const shuffled = <T>(xs: T[], rng: Rng): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export type KlutzEncounter = {
  at: number;            // when it happens (ms timestamp)
  creatureId: string;
  rarity: Rarity;
  gearRarity: Rarity;
  won: boolean;
  caught?: boolean;      // (v2) won and caught: false = it got away (or the cage filter let it go)
  rounds: number;
  level?: number;        // (from 2026-11-18) the creature's level
  filtered?: boolean;    // (from 2026-11-18) beaten and caught, but under the cage filter's rarity: he let it go
  hpAfter: number;       // Klutz's HP after the fight
  xp?: number;           // XP he got for it (a win)
  loot: Drop[];          // won: the creature (if caught), then any gear it dropped
  find?: Drop;           // (before v2) a piece of gear he picked up on the walk there
};
// (v2) Something he found, and when; `skill`: an extra find one of his skills brought.
export type FindSkill = Exclude<SkillKey, "trapping">;
const FIND_SKILLS: FindSkill[] = ["armourer", "scavenger", "scholar"];
export type KlutzFind = { at: number; drop: Drop; skill?: FindSkill };

export type Expedition = {
  v?: 2;                 // planned by the v2 rules (missing: an older trip)
  dest?: KlutzDest;      // (v2) where he went…
  cost?: number;         // …what it cost
  startHp?: number;      // …his HP setting off
  finds?: KlutzFind[];   // …what he found
  left?: number;         // …things he left behind (Selective)
  passed?: { at: number; name: string; rarity: Rarity; qty?: number }[]; // …and which, when (from 2026-11-18, for the trip's story)
  empty?: number[];      // when a window brought nothing (from 2026-11-20, for the trip's story)
  home?: "pack" | "hurt" | "ko" | "limit"; // …why he came home (recalled: `recalled`)
  letGo?: boolean; // he caught something but the cage was full, so he let it go
  caged?: number;  // how many of his catches went in the cage (the first ones; the rest he let go)
  startedAt: number;
  endsAt: number;        // when the last fight is over (or you called him back) and he's home
  maxHp: number;
  encounters: KlutzEncounter[];
  find?: Drop;           // (older saves' trips: one find for the whole trip)
  recalled?: boolean;    // you called him back before anything beat him
  collected: boolean;    // its loot has been handed over
  kit?: TripKit;         // what he set off with (his stats and gear; missing: a trip from before 2026-11-18)
};

export type KlutzState = {
  level?: number;        // his level (missing = 1)
  xp?: number;           // …and XP towards the next
  hp?: number;           // HP when he got back (missing = full)
  hpAt?: number;         // when that was
  expedition?: Expedition;
  points?: Partial<CreatureProficiency>; // the % points you've spent on him (missing = none)
  learned?: string[];    // moves he's learned from codexes (missing = none)
  soulStone?: SoulStoneKey; // the soul stone you've given him (missing = none)
  skills?: Partial<Record<SkillKey, number>>; // (v2) his skill levels (missing = none)
  traits?: KlutzTraits;  // (v2) his traits (missing = none)
  packs?: number;        // (v2) pack upgrades sewn on (+1 slot each; missing = none)
  chestUps?: number;     // (v2) his chest's upgrades (missing = none)
  shack?: boolean;       // still the broken-down shack, not yet repaired (missing: the cabin, as every save before it)
  dest?: KlutzDest;      // (v2) where you last sent him (the picker remembers it)
  trips?: KlutzTrip[];   // his trips, newest first, TRIP_LOG at most (missing: none recorded yet: tripLog reads the last one)
};

// ── His trips, remembered (the user, 2026-11-18: Klutz's Den) ──
// Each trip, once it's handed over, is kept as a short record: where, how it
// ended, what he set off with (his kit), each fight and each find, and his XP.
// Kept small (names and rarities, not the drops themselves): the save holds
// TRIP_LOG of them.
export const TRIP_LOG = 20;
export type TripKit = { level: number; maxHp: number; proficiency: CreatureProficiency; moves: string[]; soulStone?: SoulStoneKey; gear: { name: string; rarity: Rarity }[] };
// A find's look: just enough of the drop for its picture (components/PixelSprite.tsx itemSprite), from 2026-11-24
// (the user: the trips log shows finds as small icons, as his pack does). Older trips have none: lookByName finds theirs.
export type TripLook = Pick<CreatureOrItemDrop, "potion" | "tool" | "material" | "stone" | "codexMove" | "scroll" | "schematic" | "itemKey" | "armorKey" | "armorSlot" | "enchant">;
export type KlutzTrip = {
  startedAt: number; endsAt: number; dest?: KlutzDest;
  home?: Expedition["home"]; recalled?: boolean;
  kit?: TripKit; // (recorded, not shown since 2026-11-24: the log is simpler)
  xp: number; startHp?: number; hpEnd: number; maxHp: number;
  fights: { creatureId: string; rarity: Rarity; won: boolean; caught?: boolean; hpLost?: number }[]; // hpLost: what the fight cost him (from 2026-11-24)
  finds: ({ name: string; rarity: Rarity; qty?: number } & TripLook)[]; // what he brought home that isn't a creature (gold: a "gold" line)
  caged?: number; letGo?: boolean;
};
const LOOK_KEYS: (keyof TripLook)[] = ["potion", "tool", "material", "stone", "codexMove", "scroll", "schematic", "itemKey", "armorKey", "armorSlot", "enchant"];
const lookOf = (d: CreatureOrItemDrop): TripLook => Object.fromEntries(LOOK_KEYS.filter((k) => d[k] !== undefined).map((k) => [k, d[k]])) as TripLook;
// A finished trip's record.
export function tripOf(ex: Expedition, xp: number, loot: Drop[]): KlutzTrip {
  return {
    startedAt: ex.startedAt, endsAt: ex.endsAt,
    ...(ex.dest !== undefined ? { dest: ex.dest } : {}), ...(ex.home ? { home: ex.home } : {}), ...(ex.recalled ? { recalled: true } : {}),
    ...(ex.kit ? { kit: ex.kit } : {}),
    xp, ...(ex.startHp !== undefined ? { startHp: ex.startHp } : {}), hpEnd: hpBy(ex, ex.endsAt), maxHp: ex.maxHp,
    // (Each fight's cost: his HP before it, less after. The first starts from what he set off with.)
    fights: ex.encounters.map((e, i) => ({ creatureId: e.creatureId, rarity: e.rarity, won: e.won, ...(e.caught !== undefined ? { caught: e.caught } : {}),
      hpLost: Math.max(0, (i ? ex.encounters[i - 1].hpAfter : ex.startHp ?? ex.maxHp) - e.hpAfter) })),
    finds: loot.filter((d) => !isCreatureDrop(d)).map((d) => d.dropType === "reward" ? { name: "gold", rarity: "common" as Rarity, qty: d.amount }
      : { name: d.name, rarity: d.rarity, ...(d.material ? { qty: d.qty ?? 1 } : {}), ...lookOf(d as CreatureOrItemDrop) }),
    ...(ex.caged !== undefined ? { caged: ex.caged } : {}), ...(ex.letGo ? { letGo: true } : {}),
  };
}
// The trips to show: those recorded, or (a save from before the log) the last one he made.
export function tripLog(k: KlutzState): KlutzTrip[] {
  if (k.trips) return k.trips;
  const ex = k.expedition;
  return ex?.collected ? [tripOf(ex, tripXp(ex), lootOf(ex))] : [];
}
// A find's look from its name alone, for trips logged before looks were kept (the user, 2026-11-24:
// those showed their names in boxes). Undefined for a name it can't place.
let lookNames: Map<string, TripLook> | undefined;
export function lookByName(name: string): TripLook | undefined {
  if (name.startsWith("Codex: ")) return { codexMove: name.slice(7) };
  if (!lookNames) {
    const m = new Map<string, TripLook>();
    for (const k of Object.keys(ITEM_META) as ItemKey[]) m.set(ITEM_META[k].name, { itemKey: k });
    for (const k of ARMOR_KEYS) for (const slot of ARMOR_SLOTS) m.set(pieceName(k, slot), { armorKey: k, armorSlot: slot });
    for (const [k, v] of Object.entries(MATERIALS)) m.set(v.name, { material: k as MaterialKey });
    for (const [k, v] of Object.entries(TOOLS)) m.set(v.name, { tool: k as ToolKey });
    for (const [k, v] of Object.entries(SCHEMATICS)) m.set(v.name, { schematic: k as SchematicKey });
    for (const [k, v] of Object.entries(POTIONS)) m.set(v.name, { potion: k as PotionKey });
    for (const [k, v] of Object.entries(SOUL_STONES)) m.set(`Soul Stone: ${v.name}`, { stone: k as SoulStoneKey });
    m.set("Tattered XP Scroll", { scroll: "xp" });
    lookNames = m;
  }
  return lookNames.get(name);
}
const addTrip = (k: KlutzState, t: KlutzTrip): KlutzTrip[] => [t, ...tripLog(k)].slice(0, TRIP_LOG);

// ── His soul stone (the user, 2026-10-25; given, not chosen: 2026-10-31) ──
// You give him one of your loose soul stones from his Equip window, on the
// same terms as your creatures: free into an empty slot, SOUL_STONE_REPLACE_COST
// gold to replace his (the old one is destroyed), and the stone is used up.
// Not while he's out hunting. Only the ones that do something for him: he hunts
// alone (so never swaps out: no Revitalise), has no utility move (no Trickster) and drinks
// no potions on his trips (no Absorbent Skin: hardly anything heals him there).
// A stone he got back when you could pick one for free, he keeps.
export const KLUTZ_STONES: SoulStoneKey[] = ["toxic_skin", "haunting_presence", "unstoppable_force", "perfectionist",
  "spiked_plating", "inner_fire", "reckless", "energized"];
export function giveKlutzStone(k: KlutzState, inventory: Drop[], stoneId: string, gold: number, now = Date.now()): { klutz: KlutzState; inventory: Drop[]; cost: number } | null {
  if (k.expedition && !k.expedition.collected && now < k.expedition.endsAt) return null; // he's out hunting
  const stone = inventory.find((d) => d.id === stoneId);
  const key = stone?.dropType === "item" ? stone.stone : undefined;
  if (!key || !KLUTZ_STONES.includes(key)) return null;
  const cost = setStoneCost(k.soulStone);
  if (gold < cost) return null;
  return { cost, klutz: { ...k, soulStone: key }, inventory: inventory.filter((d) => d.id !== stoneId) };
}

// ── His points ──
const PROF_KEYS: (keyof CreatureProficiency)[] = ["atk", "rng", "mag", "agil", "mdef", "rdef", "magdef"];
export const pointsEarned = (level?: number) => (clampLevel(level) - 1) * POINTS_PER_LEVEL;
export const pointsSpent = (p: Partial<CreatureProficiency> = {}) => PROF_KEYS.reduce((s, k) => s + (p[k] ?? 0), 0);
export const pointsFree = (k: KlutzState) => Math.max(0, pointsEarned(k.level) - pointsSpent(k.points));
// His %s: just the points spent (every stat 0 to start with).
export const klutzProficiency = (p: Partial<CreatureProficiency> = {}): CreatureProficiency =>
  Object.fromEntries(PROF_KEYS.map((k) => [k, p[k] ?? 0])) as CreatureProficiency;

// Spend points (whole ones, no more than he has free).
export function spendPoints(k: KlutzState, add: Partial<CreatureProficiency>): KlutzState {
  const n = pointsSpent(add);
  if (n <= 0 || n > pointsFree(k) || PROF_KEYS.some((s) => (add[s] ?? 0) < 0 || !Number.isInteger(add[s] ?? 0))) return k;
  const now = klutzProficiency(k.points);
  return { ...k, points: Object.fromEntries(PROF_KEYS.map((s) => [s, now[s] + (add[s] ?? 0)])) };
}

// A re-spec: every point back to spend again, % and skill points (the gold is paid by the caller).
export const respecKlutz = (k: KlutzState): KlutzState => ({ ...k, points: {}, skills: {} });

// ── His skills (v2): a point a level over 1, each skill up to SKILL_MAX ──
export const skillLevel = (k: KlutzState, s: SkillKey) => Math.min(SKILL_MAX, k.skills?.[s] ?? 0);
export const skillPointsEarned = (level?: number) => clampLevel(level) - 1;
export const skillPointsFree = (k: KlutzState) => Math.max(0, skillPointsEarned(k.level) - SKILL_KEYS.reduce((n, s) => n + skillLevel(k, s), 0));
export function spendSkill(k: KlutzState, s: SkillKey): KlutzState {
  if (skillPointsFree(k) <= 0 || skillLevel(k, s) >= SKILL_MAX) return k;
  return { ...k, skills: { ...k.skills, [s]: skillLevel(k, s) + 1 } };
}
// What a skill does at a level: Trapping adds to his catch chances; the rest are an extra find's chance each window.
export const skillChance = (s: SkillKey, level: number) => (s === "trapping" ? TRAP_STEP : SKILL_STEP) * Math.min(SKILL_MAX, level);
export const catchChance = (r: Rarity, trapping = 0) => Math.min(1, CATCH_CHANCE[r] + skillChance("trapping", trapping));

// ── His pack and chest (v2) ──
export const packSize = (k: KlutzState) => Math.min(PACK_MAX, PACK_START + (k.traits?.pack ? PACK_TRAIT.slots : 0) + (k.packs ?? 0));

export const chestSize = (k: KlutzState) => (k.shack ? SHACK_CHEST : CHEST_START + CHEST_STEP * (k.chestUps ?? 0));
export const chestUpgradePrice = (k: KlutzState) => (k.shack ? undefined : CHEST_PRICES[k.chestUps ?? 0]); // undefined: fully built (or still the shack)
// A new game's Klutz: in his shack.
export const NEW_KLUTZ: KlutzState = { shack: true };
// The shack repaired: his cabin.
export function repairShack(k: KlutzState): KlutzState {
  const rest = { ...k };
  delete rest.shack;
  return rest;
}
// His traits: what he's picked, the picks his level has given him, and picking one.
export const traitsPicked = (k: KlutzState): TraitKey[] => TRAIT_KEYS.filter((t) => k.traits?.picked?.includes(t) || (t === "pack" && !!k.traits?.pack));
export const traitPicks = (k: KlutzState) => TRAIT_LEVELS.filter((l) => clampLevel(k.level) >= l).length;
export const nextTraitLevel = (k: KlutzState) => TRAIT_LEVELS.find((l) => l > clampLevel(k.level)); // undefined: he's had them all
export const canPickTrait = (k: KlutzState, t: TraitKey) => !traitsPicked(k).includes(t) && traitsPicked(k).length < traitPicks(k);
export function pickTrait(k: KlutzState, t: TraitKey): KlutzState {
  if (!canPickTrait(k, t)) return k;
  return { ...k, traits: { ...k.traits, picked: [...traitsPicked(k), t], ...(t === "pack" ? { pack: true } : {}) } };
}
export const selectiveOpen = (k: KlutzState) => traitsPicked(k).includes("selective");
export const cageFilterOpen = (k: KlutzState) => traitsPicked(k).includes("cageFilter");

export type KlutzStatus =
  | { kind: "away"; expedition: Expedition; seen: KlutzEncounter[]; hp: number } // in the Labyrinth (hp: after his last fight)
  | { kind: "healing"; hp: number; maxHp: number; fullAt: number }     // soaking in the pool
  | { kind: "home" };                                                  // wandering the Den

function rollRarity(rng: Rng): Rarity {
  const total = RARITIES.reduce((s, r) => s + RARITY_WEIGHTS[r], 0);
  let x = rng() * total;
  for (const r of RARITIES) { x -= RARITY_WEIGHTS[r]; if (x <= 0) return r; }
  return "common";
}
const oneLower = (r: Rarity): Rarity => RARITIES[Math.max(0, ri(r) - 1)];

// (v2) A roll capped by where he is, his level and your explorer level.
export function capRarity(rolled: Rarity, dest: KlutzDest, level: number, explorer: number): Rarity {
  let r = ri(rolled) > ri(KLUTZ_DESTS[dest].best) ? KLUTZ_DESTS[dest].best : rolled;
  while (ri(r) > 0 && (!canFind(clampLevel(level), r) || !canFind(clampLevel(explorer), r))) r = oneLower(r);
  return r;
}
// The best rarity he can bring back from there now (for the picker).
export const bestRarity = (dest: KlutzDest, level: number, explorer: number) => capRarity("legendary", dest, level, explorer);

// A caught creature (it comes home at its level, but no higher than CATCH_MAX_LEVEL), with the foe's moves and soul stone
// but a birth roll of its own: the foe's is the old roll (lib/dungeon/run.ts makeEnemy). Seeded on its id, so the trip's
// dice stay as they were.
function creatureFrom(e: Enemy): Drop {
  const t = CREATURE_BY_ID[e.creatureId];
  const d = makeCreatureDrop(t, "creature", "", { proficiency: e.proficiency, moves: e.moves, soulStone: e.soulStone ?? null });
  return { ...d, proficiency: rollProficiency(t.proficiency, seeded(`klutz-roll|${d.id}`)), level: Math.min(e.level ?? 1, CATCH_MAX_LEVEL) };
}
// A piece of a creature's gear: its weapon, or one armour piece.
function gearFrom(e: Enemy, rng: Rng): Drop {
  const pieces = e.gear.flatMap((p) => (p.slot === "weapon" ? [{ p }] : ARMOR_SLOTS.map((slot) => ({ p, slot }))));
  const { p, slot } = pieces[Math.floor(rng() * pieces.length)] as { p: Enemy["gear"][number]; slot?: ArmorSlot };
  return p.slot === "weapon" ? weaponDrop(p.key as ItemKey, p.rarity, "", p.stats) : armorDrop(p.key as ArmorKey, p.rarity, "", droppedPieceStats(p, slot ?? randomArmorSlot()), slot);
}
// A weapon or armour piece found lying about.
function gearPiece(rarity: Rarity, rng: Rng): Drop {
  if (rng() < 0.25) {
    const key = ITEM_KEYS[Math.floor(rng() * ITEM_KEYS.length)];
    return weaponDrop(key, rarity, "", rollItemStats(key, rarity, rng).stats);
  }
  const key = ARMOR_KEYS[Math.floor(rng() * ARMOR_KEYS.length)];
  const slot = ARMOR_SLOTS[Math.floor(rng() * ARMOR_SLOTS.length)];
  return armorDrop(key, rarity, "", rollArmorPiece(key, rarity, rng), slot);
}
// A material bundle or a potion.
function goods(rarity: Rarity, rng: Rng): Drop {
  return rng() < GOODS_MATERIAL ? materialBundle(rarity, rng) : potionDrop("", rng() < HEALING_POTION ? "potion" : "lesser");
}
// A codex: Common, Uncommon or Rare at the usual odds between them (as a scan's consumables), within the caps.
function codex(rng: Rng, cap: (r: Rarity) => Rarity): Drop {
  const w = RARITY_WEIGHTS.common + RARITY_WEIGHTS.uncommon + RARITY_WEIGHTS.rare;
  const x = rng() * w, r: Rarity = x < RARITY_WEIGHTS.common ? "common" : x < RARITY_WEIGHTS.common + RARITY_WEIGHTS.uncommon ? "uncommon" : "rare";
  return codexDrop(randomCodexOfRarity(cap(r), rng));
}
const rarityOf = (d: Drop): Rarity => (d.dropType === "reward" ? "common" : d.rarity);

// One fight, Klutz (starting on hp) against a wild creature. Both sides play the simple AI.
function fight(klutz: Fighter, hp: number, foe: Fighter): { won: boolean; hpAfter: number; rounds: number } {
  const s = createBattle([klutz], [foe], { A: [hp] });
  while (!s.winner) {
    resolveRound(s, { A: chooseAiAction(s, "A", "easy"), B: chooseAiAction(s, "B", "easy") });
    for (let k = s.needsReplacement[0]; k && !s.winner; k = s.needsReplacement[0]) sendInReplacement(s, k, chooseAiReplacement(s, k, "easy"));
  }
  return { won: s.winner === "A", hpAfter: Math.max(0, s.sides.A.team[0].hp), rounds: s.round };
}
// A creature that fights dirty: its style's first-strike move, and its light hit while that's on cooldown.
const firstStriker = (f: Fighter): Fighter => ({ ...f, skills: [coreMove(f.cls, "first"), coreMove(f.cls, "light")] });

export type TripPlan = {
  dest: KlutzDest; explorer: number; level?: number; startHp?: number;
  skills?: KlutzState["skills"]; traits?: KlutzTraits; pack?: number;
};
// Plan a whole expedition the moment he sets off.
export function planExpedition(klutz: Fighter, now = Date.now(), rng: Rng = Math.random, plan: TripPlan = { dest: 0, explorer: 30 }): Expedition {
  const L = clampLevel(plan.level), where = KLUTZ_DESTS[plan.dest];
  const sk = (s: SkillKey) => Math.min(SKILL_MAX, plan.skills?.[s] ?? 0);
  // (A setting counts only once its trait's picked: a trip plan with no `picked` list is a test's, taken as it is.)
  const has = (t: TraitKey) => !plan.traits?.picked || plan.traits.picked.includes(t);
  const pack = plan.pack ?? PACK_START, leave = has("selective") ? plan.traits?.selective ?? null : null, cageFrom = has("cageFilter") ? plan.traits?.cageFilter ?? null : null;
  const cap = (r: Rarity) => capRarity(r, plan.dest, L, plan.explorer);
  const roll = () => cap(where.lift && rng() < where.lift ? RARITIES[Math.min(4, ri(rollRarity(rng)) + 1)] : rollRarity(rng));
  const startHp = Math.min(klutz.maxHp, plan.startHp ?? klutz.maxHp);
  const encounters: KlutzEncounter[] = [], finds: KlutzFind[] = [];
  let hp = startHp, used = 0, left = 0, at = now, home: Expedition["home"] = "limit";
  const passed: NonNullable<Expedition["passed"]> = [];
  const empty: number[] = [];
  // Into his pack, unless Selective leaves it; true when the pack's full.
  const take = (d: Drop, skill?: KlutzFind["skill"]) => {
    if (leave && ri(rarityOf(d)) < ri(leave)) {
      left++;
      if (d.dropType !== "reward") passed.push({ at, name: d.name, rarity: d.rarity, ...(d.material ? { qty: d.qty ?? 1 } : {}) });
      return false;
    }
    finds.push({ at, drop: d, ...(skill ? { skill } : {}) });
    return ++used >= pack;
  };
  // The trip's moments, all decided first: an encounter somewhere in each window, and each find skill he has
  // (in a random order) at random moments in each of its own windows. Then they play out in time order.
  const span = MAX_WINDOWS * FIND_EVERY_MS;
  const moments: { at: number; skill?: FindSkill }[] = [];
  for (let w = 0; w < MAX_WINDOWS; w++) moments.push({ at: now + w * FIND_EVERY_MS + Math.floor(rng() * FIND_EVERY_MS) });
  const finders = FIND_SKILLS.filter((s) => sk(s) > 0);
  for (let t = 0; finders.length && t < span; t += SKILL_EVERY_MS) {
    const order = shuffled(finders, rng);
    const times = order.map(() => now + t + Math.floor(rng() * SKILL_EVERY_MS)).sort((a, b) => a - b);
    order.forEach((skill, i) => { if (times[i] < now + span) moments.push({ at: times[i], skill }); });
  }
  moments.sort((a, b) => a.at - b.at);
  let ended = false;
  for (const m of moments) {
    at = m.at;
    let full = false;
    const something = !m.skill && rng() < findChance(L);
    const x = something ? rng() * (FIND_MIX.creature + FIND_MIX.codex + FIND_MIX.goods + FIND_MIX.gear) : 0;
    if (m.skill) {
      // A skill's roll: an extra find, at its chance.
      if (rng() < skillChance(m.skill, sk(m.skill))) full = take(m.skill === "armourer" ? gearPiece(roll(), rng) : m.skill === "scavenger" ? goods(roll(), rng) : codex(rng, cap), m.skill);
    } else if (!something) empty.push(at); // nothing this window
    else if (x < FIND_MIX.creature) {
      const rarity = roll(), gearRarity = oneLower(rarity);
      const lo = Math.max(1, L - HUNT_BELOW), hi = clampLevel(L + HUNT_ABOVE);
      const foeLevel = clampLevel(lo + Math.floor(rng() * (hi - lo + 1)) + where.levelsUp);
      const enemy = makeEnemy(rarity, gearRarity, [], rng, foeLevel);
      const foe = rng() < where.firstStrike ? firstStriker(enemyFighter(enemy)) : enemyFighter(enemy);
      const r = fight(klutz, hp, foe);
      hp = r.hpAfter;
      const netted = r.won && rng() < catchChance(rarity, sk("trapping"));
      const filtered = netted && !!cageFrom && ri(rarity) < ri(cageFrom);
      const caught = netted && !filtered;
      const loot: Drop[] = caught ? [creatureFrom(enemy)] : [];
      let dropped: Drop | undefined;
      if (r.won && rng() < GEAR_DROP_CHANCE) dropped = gearFrom(enemy, rng);
      encounters.push({ at, creatureId: enemy.creatureId, rarity, gearRarity, won: r.won, ...(r.won ? { caught } : {}), ...(filtered ? { filtered: true } : {}), rounds: r.rounds, level: foeLevel, hpAfter: r.hpAfter, loot,
        ...(r.won ? { xp: Math.round((xpForEnemy(foeLevel, rarity) + CAPTURE_XP) * XP_SHARE) } : {}) });
      if (!r.won) { home = "ko"; break; }
      if (dropped) full = take(dropped);
    } else if (x < FIND_MIX.creature + FIND_MIX.codex) full = take(codex(rng, cap));
    else if (x < FIND_MIX.creature + FIND_MIX.codex + FIND_MIX.goods) full = take(goods(roll(), rng));
    else full = take(gearPiece(roll(), rng));
    if (full) { home = "pack"; ended = true; break; }
    if (hp <= HOME_AT * klutz.maxHp) { home = "hurt"; ended = true; break; }
  }
  if (!ended && home !== "ko") at = now + span; // the safety stop: the end of his last window
  return { v: 2, dest: plan.dest, cost: destCost(plan.dest), startHp, finds, ...(left ? { left, passed } : {}), ...(empty.length ? { empty } : {}), home,
    startedAt: now, endsAt: at, maxHp: klutz.maxHp, encounters, collected: false };
}

// Call him back early: he comes home now with what he's found so far (what's still ahead never happens).
export function recallKlutz(k: KlutzState, now = Date.now()): KlutzState {
  const ex = k.expedition;
  if (!ex || ex.collected || now >= ex.endsAt) return k;
  return { ...k, expedition: { ...ex, endsAt: now, encounters: ex.encounters.filter((e) => e.at <= now), ...(ex.finds ? { finds: ex.finds.filter((f) => f.at <= now) } : {}),
    ...(ex.passed ? { passed: ex.passed.filter((p) => p.at <= now) } : {}), ...(ex.empty ? { empty: ex.empty.filter((t) => t <= now) } : {}), recalled: true } };
}

// His HP after what he's done by `upTo` (v2 trips start on startHp).
const hpBy = (ex: Expedition, upTo: number) => {
  const seen = ex.encounters.filter((e) => e.at <= upTo);
  return seen.length ? seen[seen.length - 1].hpAfter : ex.startHp ?? ex.maxHp;
};

// Where Klutz is right now.
export function klutzStatus(k: KlutzState, maxHp: number, now = Date.now()): KlutzStatus {
  const ex = k.expedition;
  if (ex && now < ex.endsAt) {
    const seen = ex.encounters.filter((e) => e.at <= now);
    return { kind: "away", expedition: ex, seen, hp: hpBy(ex, now) };
  }
  const hp = currentHp(k, maxHp, now);
  if (hp < maxHp) return { kind: "healing", hp, maxHp, fullAt: (k.hpAt ?? now) + (maxHp - (k.hp ?? maxHp)) * HEAL_MS_PER_HP };
  return { kind: "home" };
}

export function currentHp(k: KlutzState, maxHp: number, now = Date.now()): number {
  if (k.hp === undefined) return maxHp;
  const healed = k.hp + Math.floor(Math.max(0, now - (k.hpAt ?? now)) / HEAL_MS_PER_HP); // (a clock a moment behind: nothing yet)
  return Math.min(maxHp, healed);
}
// A potion from your Inventory, drunk in the pool (the user, 2026-11-20: to get him out again
// sooner): its HP at once, and he heals on from there. Full, he's just home.
export function drinkPotion(k: KlutzState, maxHp: number, heal: number, now = Date.now()): KlutzState {
  const hp = currentHp(k, maxHp, now) + heal;
  if (hp < maxHp) return { ...k, hp, hpAt: now };
  const rest = { ...k };
  delete rest.hp; delete rest.hpAt;
  return rest;
}
// When he could set off again (SEND_AT of his HP), and whether he can now.
export const sendHp = (maxHp: number) => Math.ceil(SEND_AT * maxHp);
export const readyAt = (k: KlutzState, maxHp: number, now = Date.now()) =>
  currentHp(k, maxHp, now) >= sendHp(maxHp) ? now : (k.hpAt ?? now) + (sendHp(maxHp) - (k.hp ?? maxHp)) * HEAL_MS_PER_HP;
export type SendBlock = "away" | "hurt" | "chest" | "closed" | "gold";
// Why he can't go (or null): out already, below SEND_AT, his chest full, the dungeon not open, or you can't pay.
export function sendBlock(k: KlutzState, maxHp: number, chestCount: number, dest: KlutzDest, clears: BossClears, gold: number, now = Date.now()): SendBlock | null {
  if (klutzStatus(k, maxHp, now).kind === "away") return "away";
  if (!destOpen(dest, clears)) return "closed";
  if (currentHp(k, maxHp, now) < sendHp(maxHp)) return "hurt";
  if (chestCount >= chestSize(k)) return "chest";
  if (gold < destCost(dest)) return "gold";
  return null;
}

// Send him off (the caller checks sendBlock and takes the cost).
// kit: his stats and gear as he sets off, for the trip's record.
export function sendKlutz(k: KlutzState, klutz: Fighter, now = Date.now(), rng: Rng = Math.random, dest: KlutzDest = 0, explorer = 30, kit?: TripKit): KlutzState {
  if (klutzStatus(k, klutz.maxHp, now).kind === "away") return k;
  const ex = planExpedition(klutz, now, rng, { dest, explorer, level: k.level, startHp: currentHp(k, klutz.maxHp, now), skills: k.skills, traits: k.traits, pack: packSize(k) });
  const rest = { ...k };
  delete rest.hp; delete rest.hpAt; // (his HP now runs through the trip)
  return { ...rest, dest, expedition: kit ? { ...ex, kit } : ex };
}

// XP for Klutz (a hunt, or a scroll). Returns the new state and his level before.
// He stops at KLUTZ_MAX_LEVEL: creatures go on to 50 since 2026-11-23, but his trips, his points and
// the campaign's last quest were all set for 30, so he stays there till the user says otherwise.
export const KLUTZ_MAX_LEVEL = 30;
export function klutzGainXp(k: KlutzState, gained: number): { state: KlutzState; from: number; to: number } {
  const from = Math.min(KLUTZ_MAX_LEVEL, clampLevel(k.level));
  const p = from >= KLUTZ_MAX_LEVEL ? { level: from, xp: 0 } : addXp({ level: from, xp: k.xp ?? 0 }, gained);
  const top = p.level >= KLUTZ_MAX_LEVEL;
  return { state: { ...k, level: top ? KLUTZ_MAX_LEVEL : p.level, xp: top ? 0 : p.xp }, from, to: top ? KLUTZ_MAX_LEVEL : p.level };
}

// Every thing he carries home earns XP: older trips FIND_XP a piece of gear
// (a catch's or a find); v2 trips FIND_XP × XP_SHARE for everything he finds.
export const gearCount = (loot: Drop[]) => loot.filter((d) => !isCreatureDrop(d)).length;
const findXp = (ex: Expedition, loot: Drop[]) => (ex.v === 2 ? Math.round(FIND_XP * XP_SHARE) : FIND_XP) * gearCount(loot);
// Everything a trip brings home, and the XP it earns him.
const lootOf = (ex: Expedition): Drop[] => [...ex.encounters.flatMap((e) => [...e.loot, ...(e.find ? [e.find] : [])]), ...(ex.finds ?? []).map((f) => f.drop), ...(ex.find ? [ex.find] : [])];
const tripXp = (ex: Expedition) => ex.encounters.reduce((s, e) => s + (e.xp ?? 0), 0) + findXp(ex, lootOf(ex));

// After an expedition ends: his HP when he got back, his XP, and the loot
// to hand over (once). Returns the new state, the loot and any level-up.
export function collectKlutz(k: KlutzState, now = Date.now()): { state: KlutzState; loot: Drop[]; levelUp?: { from: number; to: number } } {
  const ex = k.expedition;
  if (!ex || ex.collected || now < ex.endsAt) return { state: k, loot: [] };
  const hp = hpBy(ex, ex.endsAt);
  const loot = lootOf(ex);
  const xp = tripXp(ex);
  const { state, from, to } = klutzGainXp(k, xp);
  return {
    state: { ...state, hp: hp < ex.maxHp ? hp : undefined, hpAt: ex.endsAt, expedition: { ...ex, collected: true }, trips: addTrip(k, tripOf(ex, xp, loot)) },
    loot,
    ...(to > from ? { levelUp: { from, to } } : {}),
  };
}
