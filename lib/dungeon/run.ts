// lib/dungeon/run.ts
// Dungeon runs (dungeon 1). The rules, kept separate from the screen:
//
// - Entering costs gold (entryFee); your very first run's first
//   room is a treasure with FIRST_TREASURE_GOLD in it.
// - At the entrance you pick who goes in: up to teamSize creatures (at
//   least 1), freely or from a saved team (lib/teams.ts; a team holds up to
//   PARTY_SIZE). Once inside there's no swapping (only who leads).
// - HP carries over from room to room (energy is full at each fight).
// - The dungeon is a labyrinth (lib/dungeon/map.ts): rooms joined by
//   corridors, the entrance at the bottom and the boss's lair at the top.
//   Corridors only lead onward (never back), and there are no dead ends:
//   every way on reaches the lair. You study your map scroll at the
//   entrance; once you step inside it's too dark to read, and you find your
//   way by the tunnels leading out of each room.
// - Finish a room (win its fight, take its loot) before moving on. Pools,
//   stashes, merchants and librarians can be walked past.
// - Losing a fight ends the run: you wake up at home and keep all your loot.
//   Creatures come home hurt and are healed at the pool (instant for now).

import type { Drop, PotionKind, Rarity } from "../types";
import type { ItemKey } from "../items/ceilings";
import type { ArmorKey, ArmorSlot } from "../items/armor";
import { ITEM_META } from "../items/metadata";
import { ARMOR_META, wornArmor } from "../items/armor";
import { CREATURES_BY_RARITY, CREATURE_BY_ID, MOVE_BY_NAME, MOVE_SLOTS, canLearnFromCodex, isRetiredMove, type CreatureProficiency, type CreatureTemplate, type Skill } from "../creatures/creatureData";
import { raceOfMove } from "../combat/raceChart";
import { RARITY_WEIGHTS } from "../items/budgets";
import { coreMove } from "../creatures/raceKitsV2";
import { SPECIES_RACES, type RaceV2 } from "../creatures/racesV2";
import { rollCreature } from "../creatures/creatureRoll";
import { randomSoulStone, seeded, type SoulStoneKey } from "../creatures/soulStones";
import { buildFighter } from "../combat/loadout";
import { combatRules, type Fighter } from "../combat/engine";
import { foeToStatModel, FOE_V2, OPENER_V2 } from "../combat/statModel";
import { codexTooLow } from "../creatures/codexLevel";
import type { AiLevel } from "../combat/thinkingAi";
import type { TrialLoss } from "../trials/lesson";
import { rollGear, RARITIES } from "../items/gear";
import type { BossKind } from "../combat/bossAi";
import { rollMap, routeLength, waysOn, type DungeonMap, type MapSpec } from "./map";
import { newWitchGame, type WitchGame } from "./witch";
import { BOSS_XP, REF_LEVEL, SCROLLS, scrollKind, type ScrollKind } from "../creatures/levels";
import { readSave, writeSaveField } from "../save";
import { ITEM_KEYS } from "../items/ceilings";
import { ARMOR_KEYS, ARMOR_SLOTS, ARMOR_V2 } from "../items/armor";
import { rollArmorPiece } from "../items/rollArmorStats";
import { pickRarity, pickCreatureId } from "../items/gameHelpers";
import { weaponDrop, armorDrop, codexDrop, scrollDrop, soulStoneDrop, randomCodexMove, randomLearnableMove, randomCodexOfRarity, retiredCodexMove, RACE_CODEX_MOVES, codexRarityOf } from "../drops";
import { LEARNABLE_MOVES } from "../creatures/creatureData";
import type { WalkRun } from "./walkRun";
import { unsupportedRun } from "../world/version";
import { enchanted, CHEST_ENCHANT } from "../items/enchantments";
import { PACK_SHARE, packsAt, packMembers } from "./packs";
import { LADDERS, PLAN_PRICES, ladderOf, type Ladder } from "../items/plans";
import { TOOLS, MATERIALS, SCHEMATICS, materialBundle, materialDrop, toolDrop, schematicDrop, type MaterialKey, type ToolKey, type SchematicKey } from "../items/materials";
import { dropTrinkets, trinketOffer, type Vend, type VendEffects } from "./vend";
import type { Pocket } from "./pocket";
import type { Alcove } from "./alcove";

export const PARTY_SIZE = 5;
export const TEAM_SIZE = 3;
// Entry fees by dungeon, a gold sink that grows with the loot (the user,
// 2026-10-31): the Encampment, the Labyrinth (Cyclops), the Deep Labyrinth
// (Hydra), the Abyss, the Minotaur. Only the Encampment has free runs.
export const ENTRY_FEES: Record<DungeonId, number> = { 0: 50, 1: 100, 2: 200, 3: 500, 4: 300 }; // (the Brood Mother's 500: the user, 2026-12-09, after a few hours at 750)
export const FREE_RUNS = 10; // your first Encampment runs cost nothing
export const freeRunsLeft = (meta: DungeonMeta) => Math.max(0, FREE_RUNS - (meta.campRuns ?? 0));
// What entering costs now: nothing while the Encampment's free runs last, or
// for Klutz's quest run (a short tutorial run in the Labyrinth).
export const entryFee = (dungeon: DungeonId, meta: DungeonMeta, quest = false) =>
  quest || (dungeon === 0 && freeRunsLeft(meta) > 0) ? 0 : ENTRY_FEES[dungeon];
export const FIRST_TREASURE_GOLD = 50;
// The Scroll button (looking at your map again) works this many times a run;
// a flare still shows it on top.
export const SCROLL_LOOKS = 2;
export const scrollLooksLeft = (run: { scrollLooks?: number }) => Math.max(0, SCROLL_LOOKS - (run.scrollLooks ?? 0));

export type RoomKind = "entrance" | "treasure" | "easy" | "pool" | "hard" | "chest" | "stash" | "librarian" | "merchant" | "cards" | "miniboss" | "witch" | "boss" | "campfire" /* the walkable Labyrinth: half the pools share (campfire.ts) */
  | "encampment" | "library" | "storehouse" // (the large rooms: LARGE_MIX)
  | "empty" | "bookcase" // (the walkable Labyrinth from world version 9, decision 39: a small room with nothing in it; a library's broken bookcase)
  | "stockroom"; // (the walkable Labyrinth from world version 18: a small storehouse, STOCKROOM_*)

// ── The dungeons ─────────────────────────────────────────────────────
// 0: the Encampment, a new player's first labyrinth (the user, 2026-10-27):
// CAMP_ROUTE rooms to the top, where a camp's chief guards the cages (see
// campCages). The Labyrinth opens once you've beaten it (labyrinthOpen).
// 1: the Labyrinth (the Cyclops at the top). 2: the Deep Labyrinth, open
// once you've beaten the Cyclops: a longer climb (DEEP_ROUTE rooms to the
// lair), tougher and higher-level creatures, and the Hydra waiting at the
// top (the Warden's pack until 2026-10-30). 3: the Abyss, open once you've
// beaten the Deep Labyrinth: the same climb with the Warden's pack at the
// top, and higher-level creatures in rarer gear (the user, 2026-10-26). 4: the
// Minotaur (the user, 2026-11-21), between the Hydra and the Abyss: open once
// you've beaten the Hydra, the first fought 5 against 5, the Minotaur at the top;
// the Abyss opens once it's beaten. (Its number is 4 because saves already hold
// 0–3; DUNGEON_ORDER is the order you meet them.) Enemy levels rise with depth
// (enemyLevel).
export type DungeonId = 0 | 1 | 2 | 3 | 4;
export const DUNGEON_IDS: DungeonId[] = [0, 1, 2, 3, 4];
export const DUNGEON_ORDER: DungeonId[] = [0, 1, 2, 4, 3];
export const DEEP_ROUTE = 15;
export type DungeonInfo = {
  name: string;
  spec: MapSpec;
  foes: FoeBand[];     // how rare its creatures and their gear are, by depth (foeAt)
  levels: LevelBand[]; // how strong its creatures are, by depth (enemyLevel)
  maxLevel: number;    // no creature here (bar the boss) is stronger than this
  goldScale: number;
  pack?: [warden: Rarity, guards: Rarity]; // the Warden's pack's gear (the deeper dungeons' boss)
};
// How rare a room's creatures are (the user, 2026-10-19). Each kind of
// fight has a creature rarity and a gear rarity, by depth, and each enemy
// has its chance to step up one rarity, creature and gear together (a
// little surprise, never a big jump). Dens: creature dens; hard: lurking
// brutes; camp: encampments; miniboss: mini bosses (and a storehouse's guard).
export const STEP_UP = 0.2;
export type Foe = [creature: Rarity, gear: Rarity, stepUp: number];
export type FoeBand = { upTo: number; easy: Foe; hard: Foe; camp: Foe; miniboss: Foe };
export const DUNGEONS: Record<DungeonId, DungeonInfo> = {
  // Rooms 1–6 are dens and stashes (campRoomKind) and one chest, the camp's chief at the top.
  0: { name: "The Encampment", spec: { h: 240, rooms: 15, minRoute: 7, maxRoute: 7, large: 0 },
       foes: [{ upTo: Infinity, easy: ["common", "common", 0], hard: ["common", "common", 0], camp: ["uncommon", "common", 0], miniboss: ["uncommon", "common", 0] }],
       levels: [[Infinity, 1, 4]], maxLevel: 5, goldScale: 1 },
  1: { name: "The Cyclops", spec: { h: 500, rooms: 36, minRoute: 15, maxRoute: 15, large: 1 },
       foes: [
         { upTo: 3,        easy: ["common", "common", 0],       hard: ["uncommon", "uncommon", STEP_UP], camp: ["uncommon", "uncommon", 0], miniboss: ["rare", "rare", 0] },
         { upTo: 6,        easy: ["common", "common", STEP_UP], hard: ["uncommon", "uncommon", STEP_UP], camp: ["uncommon", "uncommon", 0], miniboss: ["rare", "rare", 0] },
         { upTo: Infinity, easy: ["common", "common", STEP_UP], hard: ["rare", "rare", STEP_UP],         camp: ["rare", "uncommon", 0],     miniboss: ["rare", "rare", 0] },
       ],
       levels: [[3, 1, 4], [6, 1, 7], [Infinity, 3, 7]], maxLevel: 7, goldScale: 1 },
  2: { name: "The Hydra", spec: { h: 500, rooms: 40, minRoute: DEEP_ROUTE, maxRoute: DEEP_ROUTE, large: 2 },
       foes: [
         { upTo: Infinity, easy: ["uncommon", "uncommon", STEP_UP], hard: ["epic", "rare", STEP_UP], camp: ["epic", "rare", 0], miniboss: ["rare", "rare", 0.3] },
       ],
       levels: [[5, 7, 11], [10, 9, 14], [Infinity, 11, 15]], maxLevel: 17, goldScale: 2, pack: ["rare", "uncommon"] },
  // Every fight a level band higher than the Deep Labyrinth, and every piece of gear a rarity up.
  3: { name: "The Brood Mother", spec: { h: 500, rooms: 40, minRoute: DEEP_ROUTE, maxRoute: DEEP_ROUTE, large: 2 },
       foes: [
         { upTo: Infinity, easy: ["uncommon", "rare", STEP_UP], hard: ["epic", "epic", STEP_UP], camp: ["epic", "epic", 0], miniboss: ["rare", "epic", 0.3] },
       ],
       levels: [[5, 18, 22], [10, 20, 25], [Infinity, 22, 26]], maxLevel: 28, goldScale: 3, pack: ["epic", "rare"] }, // (Lv 18–28 since 2026-12-09, above the Minotaur's 15–26: 🧪)
  // Between the Hydra and the Abyss: its foes Lv 15–26 (the user, 2026-12-02; Lv 11–21 till then: dens
  // 15–23 by depth, brutes 2 and mini bosses 3 above, up to 26), their gear halfway to the Abyss's, and
  // in fives (squadsOf). 🧪 Claude's numbers, bar the levels.
  4: { name: "The Minotaur", spec: { h: 500, rooms: 40, minRoute: DEEP_ROUTE, maxRoute: DEEP_ROUTE, large: 2 },
       foes: [
         { upTo: Infinity, easy: ["uncommon", "uncommon", STEP_UP], hard: ["epic", "rare", STEP_UP], camp: ["epic", "rare", 0], miniboss: ["rare", "epic", 0.3] },
       ],
       levels: [[5, 15, 18], [10, 17, 21], [Infinity, 19, 23]], maxLevel: 26, goldScale: 2.5 },
};
// The creature and gear rarity for one enemy of this kind at this depth (its step-up rolled).
export function foeAt(dungeon: DungeonId, kind: "easy" | "hard" | "camp" | "miniboss", depth: number, rng: Rng = Math.random): [Rarity, Rarity] {
  const bands = DUNGEONS[dungeon].foes;
  const [creature, gear, stepUp] = (bands.find((b) => depth <= b.upTo) ?? bands[bands.length - 1])[kind];
  if (rng() >= stepUp) return [creature, gear];
  const up = (r: Rarity) => RARITIES[Math.min(RARITIES.length - 1, RARITIES.indexOf(r) + 1)];
  return [up(creature), up(gear)];
}
export const dungeonOf = (run: { dungeon?: DungeonId }): DungeonId => run.dungeon ?? 1;

// How strong (what level) a room's creatures are. Each dungeon has bands by
// depth (rooms walked into on the shortest way from the entrance):
// [up to this depth, lowest level, highest level], any level in between
// equally likely. The Labyrinth: rooms 1–3 hold Lv 1–4, rooms 4–6 Lv 1–7,
// and the rest Lv 3–7 — nothing over 7 until the Deep Labyrinth. (Bar its
// first FIRST_ROOMS rooms: Lv 1–3, weighted to Lv 1 — FIRST_ROOM_LEVELS.)
// Lurking brutes are HARD_LEVELS above a den, mini bosses MINIBOSS_LEVELS
// (both still capped at the dungeon's maxLevel).
export type LevelBand = [upTo: number, min: number, max: number];
export const HARD_LEVELS = 2;
export const MINIBOSS_LEVELS = 3;
// (A boss's strength is mostly its gear and its tricks; its level trims its HP and %s.)
export const CYCLOPS_LEVEL = 6;  // the Labyrinth's boss
export const WARDEN_LEVEL = 16;  // the Deep Labyrinth's boss, the Hydra (the Warden's pack's level when it was the boss here)
export const ABYSS_WARDEN_LEVEL = 25; // the Abyss's boss till 2026-12-09 (the same pack, stronger): runs from before keep it
export const MINOTAUR_LEVEL = 20; // the Minotaur's
export const BROOD_LEVEL = 26;    // 🧪 the Abyss's boss since 2026-12-09, the Brood Mother (lib/combat/bossAi.ts BROOD)
// Her brood patrols the Abyss (the user, 2026-12-09): each bite a spiderling lands on your creatures in its rooms adds
// BROOD_GROWTH to her max HP for the boss fight, up to BROOD_GROWTH_MAX (DungeonRun.broodBites). 🧪 The cap is Claude's.
export const BROOD_GROWTH = 0.01;
export const BROOD_GROWTH_MAX = 0.5;
export const broodGrowth = (run: { broodBites?: number }) => Math.min(BROOD_GROWTH_MAX, (run.broodBites ?? 0) * BROOD_GROWTH);
export const bossLevel = (dungeon: DungeonId) => (dungeon === 1 ? CYCLOPS_LEVEL : dungeon === 2 ? WARDEN_LEVEL : dungeon === 4 ? MINOTAUR_LEVEL : BROOD_LEVEL);
export function enemyLevel(dungeon: DungeonId, kind: RoomKind, depth: number, rng: Rng = Math.random): number {
  const D = DUNGEONS[dungeon];
  if (kind === "boss") return bossLevel(dungeon);
  const d = Number.isFinite(depth) ? depth : Infinity;
  const [, min, max] = D.levels.find(([upTo]) => d <= upTo) ?? D.levels[D.levels.length - 1];
  const den = dungeon <= 1 && d <= FIRST_ROOMS ? weighted(FIRST_ROOM_LEVELS, rng) : min + Math.floor(rng() * (max - min + 1));
  const bump = kind === "hard" ? HARD_LEVELS : kind === "miniboss" || kind === "storehouse" ? MINIBOSS_LEVELS : 0;
  return Math.min(D.maxLevel, den + bump);
}

// The Labyrinth eases you in (the Cyclops' Labyrinth only; the user, 2026-10-19):
// - no mini boss (nor a mini boss's lair, a guarded storehouse) before room MINIBOSS_FROM;
// - the first FIRST_ROOMS rooms are creature dens FIRST_ROOM_DENS of the time
//   (otherwise a room with no fight), and their creatures are Lv 1–3 at the
//   FIRST_ROOM_LEVELS odds (a level, its weight).
export const MINIBOSS_FROM = 7;
export const FIRST_ROOM_DENS = 0.9;
export const FIRST_ROOM_LEVELS: [number, number][] = [[1, 60], [2, 25], [3, 15]];
export const minibossAllowed = (dungeon: DungeonId, depth: number) => dungeon > 1 || depth >= MINIBOSS_FROM;

// The Encampment (dungeon 0; the user, 2026-10-27).
// - Its first rooms ease you in like the Labyrinth's (FIRST_ROOMS, FIRST_ROOM_LEVELS, LIGHT_GEAR).
// - Rooms 1–6 are creature dens (1–2 creatures however deep: EASY_SIZE_EARLY), or a stash
//   CAMP_STASH of the time, never two stashes in a row.
//   Every map has one chest (a den turned into it) and at least one stash, all always marked on
//   the scroll (even on the blind first step), so finding potions and loot is a choice of route. It should be a struggle to reach
//   the chief without them (the user, 2026-10-27).
// - At the top, the camp's chief: the Baby Cyclops (the user, 2026-11-20: the first quest's thief, back
//   with a club and lots of HP), Lv CAMP_CHIEF_LEVEL: campChief. Its chest is a mini boss's, bar the
//   Iron Cage Schematic (that's for the Labyrinth's mini bosses).
// - Beaten the first time, it guards CAMP_CAGES cages, each a Common or Uncommon (even odds) at
//   Lv CAMP_CAGE_LEVELS, of no race your party has, so you've a team of 3. After that, one cage
//   with a creature in it CAMP_REPEAT_CHANCE of the time.
// - The Labyrinth opens once you've beaten it (labyrinthOpen).
export const CAMP_ROUTE = 7;
export const CAMP_STASH = 0.3;
export const CAMP_CHIEF_LEVEL = 5;
export const CAMP_CAGES = 2;
// The chief (campChief): a Baby Cyclops swinging a club (a Common maul of CAMP_CHIEF_CLUB, an average Common
// weapon's roll, the same every time; it may drop, as any foe's gear does: rollEnemyDrops), with no armour
// but CAMP_CHIEF_HP times its HP, and %s of Claude's (a slow brute: CAMP_CHIEF_PROF). 🧪 Sim (a lone Lv 5
// Rare starter, Klutz's club and Common armour, Normal AI, vs the chief's Hard): it wins 46% of the time
// (194 HP) where the Uncommon chief before it lost 52% (123 HP).
export const CAMP_CHIEF_HP = 2;
export const CAMP_CHIEF_PROF: CreatureProficiency = { atk: 14, rng: 0, mag: 0, agil: 4, mdef: 12, rdef: 8, magdef: 8, hp: 0 };
export const CAMP_CHIEF_CLUB = { melee: 15, ranged: 11, magic: 5, agility: 12, hp: 17 };
export function campChief(): Enemy {
  return {
    creatureId: "baby_cyclops", proficiency: { ...CAMP_CHIEF_PROF }, moves: ["Club Smash", "Backhand"], level: CAMP_CHIEF_LEVEL, hpMult: CAMP_CHIEF_HP,
    gear: [{ slot: "weapon", key: "temporal_maul", rarity: "common", stats: { ...CAMP_CHIEF_CLUB }, drops: false }],
  };
}
export const CAMP_CAGE_LEVELS: [number, number] = [2, 4];
export const CAMP_REPEAT_CHANCE = 0.2;
// Only beating the chief opens it (the user, 2026-12-03: scanning 25 barcodes used to as well). Anyone who'd
// beaten the Cyclops keeps the way in. (Not "anyone who's been in": the first quest's run counts as a Labyrinth run.)
export const labyrinthOpen = (meta: DungeonMeta) =>
  (meta.campClears ?? 0) > 0 || meta.clears > 0;
// The Soul Altar works once the Encampment's chief has been beaten: he drops the gem that mends it (the user,
// 2026-11-20). Till then, no summoning from cards and no ascension. (Anyone past him already has it.)
export const altarMended = (meta: DungeonMeta) =>
  (meta.campClears ?? 0) > 0 || meta.clears > 0 || (meta.deepClears ?? 0) > 0 || (meta.abyssClears ?? 0) > 0 || (meta.minoClears ?? 0) > 0;
// The Minotaur opens once you've beaten the Hydra; the Abyss once you've beaten the Minotaur (the
// user, 2026-11-21; before, the Hydra opened it). Anyone who's been into the Abyss keeps the way in.
export const minotaurOpen = (meta: DungeonMeta) => (meta.deepClears ?? 0) > 0 || (meta.minoClears ?? 0) > 0;
export const abyssOpen = (meta: DungeonMeta) => (meta.minoClears ?? 0) > 0 || (meta.abyssRuns ?? 0) > 0 || (meta.abyssClears ?? 0) > 0;
// A room on the way up: no two stashes in a row (lastStash: the room before was one).
export const campRoomKind = (lastStash: boolean, rng: Rng = Math.random): RoomKind => (!lastStash && rng() < CAMP_STASH ? "stash" : "easy");

// The chief's cages (rolled as the run starts). first: you've never beaten it. avoid: your party's races.
export function campCages(first: boolean, avoid: readonly string[], rng: Rng = Math.random): Cage[] {
  if (!first) return [rng() < CAMP_REPEAT_CHANCE ? campCreature(avoid, [], rng) : {}];
  const cages: Cage[] = [];
  for (let i = 0; i < CAMP_CAGES; i++) cages.push(campCreature(avoid, cages.flatMap((c) => (c.creatureId ? [c.creatureId] : [])), rng));
  return cages;
}
function campCreature(avoid: readonly string[], taken: string[], rng: Rng): Cage {
  const rarity: Rarity = rng() < 0.5 ? "common" : "uncommon";
  const fits = (t: CreatureTemplate) => !t.boss && !taken.includes(t.id) && !(SPECIES_RACES[t.id] ?? []).some((r) => avoid.includes(r));
  // (Should every race be taken, any creature of the rarity.)
  const pool = CREATURES_BY_RARITY[rarity].filter(fits);
  const t = pick(pool.length > 0 ? pool : CREATURES_BY_RARITY[rarity], rng);
  return { creatureId: t.id, level: randInt(...CAMP_CAGE_LEVELS, rng) };
}

// How often each kind of room appears on the map (every row but the boss's), in %.
export const ROOM_MIX: [RoomKind, number][] = [
  ["easy", 40], ["pool", 20], ["hard", 10], ["chest", 10], ["stash", 10], ["merchant", 5], ["witch", 5],
];

// Mystery rooms ("?" on the map) have their own mix: a gamble. Half are a
// mini boss; 15% are something good (a librarian — only ever found here —
// a deck of cards, or a merchant); the rest are ordinary rooms.
// The large rooms (lib/dungeon/map.ts: placeLarge): a run has one in the
// Labyrinth, two in the Deep Labyrinth. Mini objectives off the main route.
// - Encampment: 2–3 Rares (Epics in the Deep) and 1–3 cages, each of which
//   may hold a creature you can take home. One of three kinds
//   (ENCAMP_VARIANTS, equally likely): plain; ambush (it
//   looks empty, until you open a cage: two jump you at once); rigged
//   (barrels of blackpowder: beat them in ENCAMP_FUSE rounds or the room
//   comes down on you, and the run is over). (The drunk kind, foes on
//   ENCAMP_DRUNK_HP × HP, was taken out on 2026-10-26: without damage types
//   nothing answered it. A run saved with one still plays it.)
// - Library: LIBRARY_FIND of the time 1–3 codexes lying about; otherwise a
//   wandering librarian with LIBRARY_BOOKS books for sale.
// - Storehouse: materials mostly, some potions, now and then a weapon, a
//   flare or a clairvoyance scroll. STOREHOUSE_GUARD of the
//   time a mini boss has made it its lair.
export const LARGE_MIX: [RoomKind, number][] = [["encampment", 34], ["library", 33], ["storehouse", 33]];

export const MYSTERY_MIX: [RoomKind, number][] = [
  ["miniboss", 45], ["witch", 8], ["librarian", 5], ["cards", 5], ["merchant", 5],
  ["easy", 7], ["pool", 7], ["hard", 6], ["chest", 6], ["stash", 6],
];

// The walkable Labyrinth's mixes (decision 39, the user, 2026-11-10): its
// witches, merchant and librarian wander (lib/dungeon/people.ts) instead of
// having rooms. Their shares went to dens (40 → 45) and a campfire share of 5
// (on top of the half of pools drawn as campfires: layout.ts CAMPFIRE_SHARE);
// a "?"'s witch, librarian and merchant (18) to dens, brutes and campfires, +6 each.
// A stockroom now and then (the user, 2026-11-20: "a room with odds to spawn as a mini storehouse", for more
// materials): 6 of the 100, from dens (45 → 41) and stashes (10 → 8). 🧪
export const WALK_ROOM_MIX: [RoomKind, number][] = [
  ["easy", 41], ["pool", 20], ["hard", 10], ["chest", 10], ["stash", 8], ["campfire", 5], ["stockroom", 6],
];
// (No cards rooms since 2026-11-13, the user: a deck of cards lies on a table now and then instead,
// place.ts TABLE_DECK. Their 5 went to chests.)
export const WALK_MYSTERY_MIX: [RoomKind, number][] = [
  ["miniboss", 45], ["campfire", 6],
  ["easy", 13], ["pool", 7], ["hard", 12], ["chest", 11], ["stash", 6],
];

export const ROOM_INFO: Record<RoomKind, { name: string; icon: string }> = {
  entrance:  { name: "Entrance",           icon: "🚪" },
  treasure:  { name: "Treasure",           icon: "💰" },
  easy:      { name: "Creature den",       icon: "⚔️" },
  pool:      { name: "Healing pool",       icon: "⛲" },
  campfire:  { name: "Campfire",           icon: "🔥" },
  hard:      { name: "Lurking brute",      icon: "⚔️" },
  chest:     { name: "Chest",              icon: "🧰" },
  stash:     { name: "Stash",              icon: "💰" },
  librarian: { name: "Wandering librarian", icon: "📚" },
  merchant:  { name: "Wandering merchant", icon: "💰" },
  cards:     { name: "Deck of cards",      icon: "🃏" },
  miniboss:  { name: "Mini boss",          icon: "👹" },
  witch:     { name: "The card witch",     icon: "🧙" },
  boss:      { name: "The boss",           icon: "👁️" },
  encampment: { name: "Encampment",        icon: "⛺" },
  library:   { name: "Library",            icon: "🏛️" },
  storehouse: { name: "Storehouse",        icon: "🏚️" },
  stockroom: { name: "Stockroom",          icon: "📦" },
  empty:     { name: "Empty room",         icon: "🕸️" },
  bookcase:  { name: "Broken bookcase",    icon: "📚" },
};

// Fights.
// Creature dens grow with depth (a room's depth: rooms walked into on the
// shortest way to it from the entrance). Up to EARLY_DEPTH deep they hold
// 1–2 creatures; deeper, 2–3. Picked from the end of EASY_PACK, so one is
// an Uncommon, two a Common and an Uncommon, three adds another Common.
// (Hard rooms and mini bosses are a single creature at any depth.)
export const EARLY_DEPTH = 4;
export const FIRST_ROOMS = 2; // …and the first FIRST_ROOMS deep hold just one (a new player may have one creature)
export const EASY_SIZE_EARLY: [number, number] = [1, 2];
export const EASY_SIZE_DEEP: [number, number] = [2, 3];
export const EASY_PACK: Rarity[] = ["common", "common", "uncommon"];
export const EASY_GOLD: [number, number] = [10, 20];
export const HARD_GOLD: [number, number] = [30, 50];
export const BOSS_GOLD: [number, number] = [80, 120];
export const MINIBOSS_GOLD: [number, number] = [50, 80];
export const DECK_CARDS = 5;           // a deck of cards: 5 creature-card rolls
// The card witch's prizes: a creature card each, rolled like a scan.
export const witchPrize = () => pickCreatureId(pickRarity("", "random"));

// ── The battle bag ───────────────────────────────────────────────────
// Your bag: what you carry in the Labyrinth, one thing per slot (they
// don't stack), kept between runs. You start with a BINDLE (3 slots); a
// RUGGED BACKPACK (5) is in your first Cyclops's chest, on every wandering
// merchant's cart (BACKPACK_PRICE) and in STOREHOUSE_BACKPACK of storehouses,
// until you've got one.
// A slot holds:
// - a potion (heals one creature; in a fight it costs your turn);
// - gear: a weapon or armour piece of yours (packed at home, or swapped
//   out). Between rooms you can put it on a creature; a weapon can also be
//   swapped in mid-fight (costs your turn). What it replaces takes the slot;
// - loot: something found this run (gear or a codex). It comes home with
//   you: it goes into storage (codexes onto the bookcase) when the run ends.
// Gold and creature cards take no space. When you're full you choose what
// to leave on the floor; what's left there is lost — unless you beat the
// boss, and collect it in the haul.
export const BINDLE = 3;
export const BACKPACK = 5;
export const BACKPACK_PRICE = 1000;
export const STOREHOUSE_BACKPACK = 0.5;
export type BagEntry = PotionKey | `gear:${string}` | `loot:${string}`;
export const bagSize = (meta: { bagSize?: number }) => meta.bagSize ?? BINDLE;
export const onBindle = (meta: { bagSize?: number }) => bagSize(meta) < BACKPACK; // the backpack's still to find
export const bagName = (meta: { bagSize?: number }) => (bagSize(meta) > BINDLE ? "Rugged backpack" : "Bindle");
export const isPotionEntry = (e: BagEntry): e is PotionKey => e === "potion" || e === "lesser" || e === "greater";
// At the Encampment's entrance with no potion packed but some in storage, the bag's tab glows (the user, 2026-11-20: the
// new Den empties the bag after every run, so it's easy to walk in with none). Only a nudge: you can go in without.
export const bagWantsPotions = (dungeon: DungeonId, bag: BagEntry[], stored: number) => dungeon === 0 && stored > 0 && !bag.some(isPotionEntry);
export const gearEntry = (dropId: string): BagEntry => `gear:${dropId}`;
export const gearIdOf = (e: BagEntry): string | undefined => (e.startsWith("gear:") ? e.slice(5) : undefined);
export const lootEntry = (dropId: string): BagEntry => `loot:${dropId}`;
export const lootIdOf = (e: BagEntry): string | undefined => (e.startsWith("loot:") ? e.slice(5) : undefined);

// Something left on a room's floor (by name, for the haul).
export type FloorItem = { room: string; potion?: PotionKey; drop?: Drop };
// Something you picked up this run (for the haul at the end).
export type GotItem = { potion: PotionKey } | { drop: Drop };
// Something found this run was used up (a potion drunk, a flare lit): it
// doesn't come home, so it leaves the haul. One of that potion, or that drop.
export function usedUp(got: GotItem[] = [], what: { potion: PotionKey } | { dropId: string }): GotItem[] {
  const i = got.findIndex((g) => ("potion" in what ? "potion" in g && g.potion === what.potion : "drop" in g && g.drop.id === what.dropId));
  return i < 0 ? got : [...got.slice(0, i), ...got.slice(i + 1)];
}

// heal: HP restored; share: a share of the creature's max HP instead (the Greater). Doubled 2026-12-18 (the user: "we've
// increased HP a ton and now they feel pretty redundant"; Big moves raised HP ×1.5): Healing 100 → 200, Lesser 50 → 100.
export type PotionKey = PotionKind;
export const POTIONS: Record<PotionKey, { name: string; heal: number; share?: number; price: number; icon: string }> = {
  potion: { name: "Healing Potion", heal: 200, price: 100, icon: "⚗️" }, // (a round flask: the art is a red bottle)
  lesser: { name: "Lesser Potion",  heal: 100, price: 50,  icon: "🧪" }, // (a little vial)
  // The Epic one (the user, 2026-12-18): half the creature's max HP, however big it is.
  greater: { name: "Greater Healing Potion", heal: 0, share: 0.5, price: 600, icon: "⚗️" },
};
// What a potion restores to a creature of this max HP.
export const potionHeal = (key: PotionKey, maxHp: number) => { const p = POTIONS[key]; return p.share ? Math.round(maxHp * p.share) : p.heal; };
// The same in words: "200 HP", or "half its HP".
export const potionHealText = (key: PotionKey) => { const p = POTIONS[key]; return p.share ? (p.share === 0.5 ? "half its HP" : `${Math.round(p.share * 100)}% of its HP`) : `${p.heal} HP`; };

// The potions in the bag, one entry per kind (for the battle screen).
export function bagItems(bag: PotionKey[]) {
  return (Object.keys(POTIONS) as PotionKey[])
    .map((k) => ({ key: k, ...POTIONS[k], potion: k, count: bag.filter((b) => b === k).length }))
    .filter((it) => it.count > 0);
}
// A stash: a burlap sack of STASH_ITEMS things. Open it and take what you
// want (one slot each, gold takes none); what you leave stays on the floor.
// - STASH_POTIONS potions (each a Healing Potion STASH_POTION_CHANCE of the
//   time, else a Lesser one);
// - the last thing is rolled: STASH_LAST_ROLL — another potion, nothing, or a
//   weapon or armour piece rolled like a scan. (The nothing was STASH_GOLD gold
//   until 2026-11-23: the gold is in money stashes now, below);
// - now and then a flare or a clairvoyance scroll as well (STASH_TOOLS).
export const STASH_ITEMS = 3; // (at most: 2 when the last roll comes up nothing)
export const STASH_POTIONS = 2;
export const STASH_POTION_CHANCE = 0.3;
// The Greater Healing Potion's finds (the user, 2026-12-18: merchants, boss and mini-boss chests, scans, corner crates). 🧪
// Claude's numbers. Each rolled on its own dice, after everything else, so no run already made changes.
export const GREATER_POTION = { merchant: 0.1, boss: 0.25, miniboss: 0.1, corner: 5 };
export const STASH_LAST_ROLL = { potion: 0.25, none: 0.5, gear: 0.25 };
// (What the roll that's now nothing used to hold. Still rolled, and set aside, so the rolls after it,
// and so every run made from a seed, come out as they did.)
export const STASH_GOLD: [number, number] = [100, 250];
// Money stashes (the user, 2026-11-23): a stash's gold didn't grow with the dungeon, so it was half the
// Cyclops' gold and a quarter of the Minotaur's. Now an ordinary stash holds none, and MONEY_STASH of
// stashes (a campfire's too) are money stashes: MONEY_GOLD on top of what they hold, the same in every
// dungeon (the user, 2026-11-26: it was times the dungeon's goldScale, but one stash already pays back
// the entry fee and more). 🧪 Claude's numbers, the user's yes.
export const MONEY_STASH = 0.25;
export const MONEY_GOLD: [number, number] = [300, 450];
// (dungeon: kept for the callers; every dungeon's the same since 2026-11-26.)
export const moneyGold = (_dungeon: DungeonId, roll: number) => Math.round(MONEY_GOLD[0] + roll * (MONEY_GOLD[1] - MONEY_GOLD[0]));
// A stash, made a money stash or left as it is. rng: one of its own (seeded by the run and the room),
// so nothing else a run rolls moves.
export function withMoney(room: Room, dungeon: DungeonId, rng: Rng): Room {
  if (!room.sack || rng() >= MONEY_STASH) return room;
  return { ...room, money: true, sack: [{ gold: moneyGold(dungeon, rng()) }, ...room.sack] };
}
// The odds of a flare, and of a clairvoyance scroll, on top of what's in a
// stash or a chest (the user, 2026-10-20).
export const STASH_TOOLS = { flare: 0.1, clairvoyance: 0.05 };
// (A chest also holds a Gold Key now and then: the user, 2026-11-13, GOLDEN_CHEST below.)
export const CHEST_TOOLS = { flare: 0.2, clairvoyance: 0.1, gold_key: 0.1, klutz_pack: 0.05 };
export const toolFinds = (odds: { flare: number; clairvoyance: number; gold_key?: number; klutz_pack?: number }, rng: Rng = Math.random): SackItem[] => [
  ...(rng() < odds.flare ? [{ gear: toolDrop("flare") }] : []),
  ...(rng() < odds.clairvoyance ? [{ gear: toolDrop("clairvoyance") }] : []),
  ...(odds.gold_key && rng() < odds.gold_key ? [{ gear: toolDrop("gold_key") }] : []),
  ...(odds.klutz_pack && rng() < odds.klutz_pack ? [{ gear: toolDrop("klutz_pack") }] : []),
];
// The Cyclops' chest: CYCLOPS_GEAR rolls on the weapon & armour table,
// CYCLOPS_ITEMS on the item table and CYCLOPS_POTIONS on the potion table,
// at most CYCLOPS_CHEST_MAX rolls in all (its gold and the backpack come on
// top). Gear is rolled last, so it's what gets cut if the rolls run over.
// - weapon & armour: like a scan (any rarity at the usual odds; armour twice
//   as likely as a weapon), as in a stash;
// - items: a codex (CYCLOPS_RACE_CODEX of the time a race codex, else one any
//   creature can learn). Battle items join this table when they exist;
// - potions: a Healing Potion STASH_POTION_CHANCE of the time, else a Lesser one.
export const CYCLOPS_GEAR: [number, number] = [3, 5];
export const CYCLOPS_ITEMS: [number, number] = [1, 2];
export const CYCLOPS_POTIONS: [number, number] = [1, 2];
export const CYCLOPS_CHEST_MAX = 10;
export const CYCLOPS_RACE_CODEX = 0.25;
// A chest's gear (a stash's, a boss's): enchanted CHEST_ENCHANT of the time,
// like a chest room's (rolled apart from rng, as its stats are).
export function rollGearPiece(rng: Rng = Math.random): Drop {
  const rarity = pickRarity("", "random");
  return enchanted(rng() < 1 / 3 ? weaponDrop(pick(ITEM_KEYS, rng), rarity) : armorDrop(pick(ARMOR_KEYS, rng), rarity), CHEST_ENCHANT);
}
// The bosses' chests (the user, 2026-11-23). Until then every boss opened the Cyclops' chest, so the
// Hydra and the Minotaur paid no better than it did. Now each has its own, by dungeon:
// - gear: how many weapons and armour pieces; rarity: their odds (missing: a scan's, as the Cyclops' has
//   always been; the Hydra's are a golden chest's); sure: one of them is at least this;
// - enchant: the chance each Rare or better one is enchanted;
// - gold: the fight's own gold (as it is: not times goldScale);
// - essence: essence crystals (a whole number, or the chance of one);
// - partXp: XP for each part of it beaten (the Minotaur is one fighter: three parts' worth, as the
//   Hydra's three heads give). The Warden's pack gives each of its foes' own XP.
// Its codexes, potions, XP scroll, elixir, plans and soul stone are as they were (the Cyclops' tables).
// 🧪 Claude's numbers, the user's yes ("as long as the increased challenge is in line with the loot").
export type BossLoot = { gear: [number, number]; rarity?: [Rarity, number][]; sure?: Rarity; enchant: number; gold: [number, number]; essence: number; partXp: number };
export const BOSS_LOOT: Record<Exclude<DungeonId, 0>, BossLoot> = {
  1: { gear: CYCLOPS_GEAR, enchant: CHEST_ENCHANT, gold: BOSS_GOLD, essence: 0, partXp: BOSS_XP },
  2: { gear: [4, 5], rarity: [["rare", 65], ["epic", 30], ["legendary", 5]], sure: "epic", enchant: 0.25, gold: [500, 700], essence: 0.5, partXp: BOSS_XP },
  4: { gear: [5, 5], rarity: [["epic", 85], ["legendary", 15]], enchant: 0.5, gold: [800, 1100], essence: 1, partXp: BOSS_XP * 3 },
  3: { gear: [5, 5], rarity: [["epic", 60], ["legendary", 40]], sure: "legendary", enchant: 1, gold: [1200, 1600], essence: 2, partXp: BOSS_XP },
};
export const bossLoot = (dungeon: DungeonId): BossLoot => BOSS_LOOT[dungeon === 0 ? 1 : dungeon];
export function bossChest(dungeon: DungeonId, rng: Rng = Math.random, extra: Rng = Math.random): SackItem[] {
  const loot = bossLoot(dungeon);
  const times = (range: [number, number], roll: () => SackItem) => Array.from({ length: randInt(...range, rng) }, roll);
  const chest = [
    ...times(CYCLOPS_ITEMS, () => ({ gear: codexDrop(rng() < CYCLOPS_RACE_CODEX ? randomCodexMove() : randomLearnableMove()) })),
    ...times(CYCLOPS_POTIONS, (): SackItem => ({ potion: rng() < STASH_POTION_CHANCE ? "potion" : "lesser" })),
    ...(extra() < GREATER_POTION.boss ? [{ potion: "greater" as const }] : []), // (in the chest's count: gear is cut first)
  ];
  const gear = Math.min(randInt(...loot.gear, rng), CYCLOPS_CHEST_MAX - chest.length);
  const piece = (i: number): Drop => {
    if (!loot.rarity) return rollGearPiece(rng);
    const rolled = weighted(loot.rarity, rng);
    const rarity = i === 0 && loot.sure && RARITIES.indexOf(rolled) < RARITIES.indexOf(loot.sure) ? loot.sure : rolled;
    return enchanted(rng() < 1 / 3 ? weaponDrop(pick(ITEM_KEYS, rng), rarity) : armorDrop(pick(ARMOR_KEYS, rng), rarity), loot.enchant, rng);
  };
  const essence = Math.floor(loot.essence) + (loot.essence % 1 > 0 && rng() < loot.essence % 1 ? 1 : 0);
  return [...chest, ...Array.from({ length: gear }, (_, i): SackItem => ({ gear: piece(i) })), ...(essence > 0 ? [{ gear: materialDrop("essence", essence) }] : [])];
}
// (World version 17, the user, 2026-11-17) A crate in a room's corner, searched once: CORNER_FIND of the time it
// holds one thing, a material bundle (Common, sometimes Uncommon) or a consumable (CORNER_CONSUMABLES: a
// Lesser or Healing Potion, a torch, a clairvoyance scroll); the rest of the time it's empty. 🧪
export const CORNER_FIND = 0.5;
export const CORNER_MATERIAL = 0.5;          // …of the finds, a material bundle (else a consumable)
export const CORNER_UNCOMMON = 0.25;         // …a bundle Uncommon this often
export const CORNER_CONSUMABLES: [string, number][] = [["lesser", 40], ["potion", 15], ["flare", 30], ["clairvoyance", 15], ["tattered", 15], ["greater", GREATER_POTION.corner]]; // (the Tattered XP Scroll since 2026-12-16, the Greater Healing Potion since 2026-12-18)
export function cornerCrateFind(rng: Rng = Math.random): SackItem[] {
  if (rng() >= CORNER_FIND) return [];
  if (rng() < CORNER_MATERIAL) return [{ gear: materialBundle(rng() < CORNER_UNCOMMON ? "uncommon" : "common", rng) }];
  const total = CORNER_CONSUMABLES.reduce((n, [, w]) => n + w, 0);
  let x = rng() * total, k = CORNER_CONSUMABLES[0][0];
  for (const [key, w] of CORNER_CONSUMABLES) { if (x < w) { k = key; break; } x -= w; }
  return [k === "lesser" || k === "potion" || k === "greater" ? { potion: k as PotionKey } : k === "tattered" ? { gear: scrollDrop("", "tattered") } : { gear: toolDrop(k as ToolKey) }];
}

// backpack: the rugged backpack (in the Cyclops' chest, the first time you beat it).
// `find`: it came out of a corner crate or a bookcase against the wall (walked runs), not the room's own chest or
// sack: the crate's window shows just those, and the room's container stays shut till it's opened itself (the
// user, 2026-12-06: a crate searched by a chest opened the chest too, and the two shared one loot window).
export type SackItem = ({ potion: PotionKey } | { gold: number } | { gear: Drop } | { backpack: true }) & { find?: "box" | "shelf" | "alcove" };

// Room for more in the bag? Adds what fits; returns the new bag.
export function addToBag(bag: BagEntry[], items: BagEntry[], size: number): BagEntry[] {
  return [...bag, ...items].slice(0, Math.max(bag.length, size));
}

// "Take all", one thing at a time: whatever takes no room first, then the
// rarest thing that needs a slot (a tie goes to the first one). -1 when
// nothing more can be taken. rank: higher is rarer.
export function nextToTake<T>(items: T[], free: (x: T) => boolean, rank: (x: T) => number, full: boolean): number {
  const f = items.findIndex(free);
  if (f >= 0 || full) return f;
  let best = -1;
  items.forEach((x, i) => { if (best < 0 || rank(x) > rank(items[best])) best = i; });
  return best;
}
// How rare a thing in a chest is, for "Take all": potions come after Commons, a Healing Potion before a
// Lesser one (the user, 2026-11-20: it took whichever came first).
export const dropRank = (d?: Drop) => (d && "rarity" in d ? RARITIES.indexOf(d.rarity) : -1);
export const potionRank = (p: PotionKey) => (p === "potion" ? -0.4 : -0.6);
export const sackRank = (x: SackItem) => ("gear" in x ? dropRank(x.gear) : "potion" in x ? potionRank(x.potion) : -1);
export const floorRank = (f: FloorItem) => (f.drop ? dropRank(f.drop) : f.potion ? potionRank(f.potion) : -1);
// A chest holds at most CHEST_SLOTS things: rolled more, the least rare fall
// out (gold and potions first, then Commons, Uncommons…; a tie, the last one).
export const CHEST_SLOTS = 5;
export function capSack(sack: SackItem[], max = CHEST_SLOTS): SackItem[] {
  const out = [...sack];
  while (out.length > max) {
    let worst = 0;
    out.forEach((x, i) => { if (sackRank(x) <= sackRank(out[worst])) worst = i; });
    out.splice(worst, 1);
  }
  return out;
}

// Materials found down here are a stack in one bag slot; more of the same
// material joins it. They only join your tally at home (once you're back).
export function materialStackIn(meta: { bag: BagEntry[]; loot?: Record<string, Drop> }, d: Drop): string | undefined {
  if (d.dropType !== "item" || !d.material) return undefined;
  return meta.bag.map(lootIdOf).find((id) => {
    const x = id ? meta.loot?.[id] : undefined;
    return !!x && x.dropType === "item" && x.material === d.material;
  });
}
// Does it need a free slot? Gold and creature cards never do; a material
// doesn't if a stack of it is already in the bag.
export const needsSlot = (meta: DungeonMeta, d: Drop) =>
  d.dropType !== "reward" && d.dropType !== "card" && d.dropType !== "creature" && !materialStackIn(meta, d);
// Put a found thing (a potion, gear, a codex, a material…) in the bag: the
// new meta, or null if there's no room. (Gold and cards are handled by the screen.)
export function stowDrop(meta: DungeonMeta, d: Drop): DungeonMeta | null {
  const stack = materialStackIn(meta, d);
  if (stack) {
    const had = meta.loot![stack];
    return { ...meta, loot: { ...meta.loot, [stack]: { ...had, qty: (had.dropType === "item" ? had.qty ?? 1 : 1) + (d.dropType === "item" ? d.qty ?? 1 : 1) } as Drop } };
  }
  if (meta.bag.length >= bagSize(meta)) return null;
  const potion = d.dropType === "item" ? d.potion : undefined;
  if (potion) return { ...meta, bag: [...meta.bag, potion] };
  return { ...meta, bag: [...meta.bag, lootEntry(d.id)], loot: { ...(meta.loot ?? {}), [d.id]: d } };
}

// Rare or better: worth a word before you walk off and leave it.
const RARE_UP: Rarity[] = ["rare", "epic", "legendary"];
export const isRareFind = (d: Drop) => d.dropType !== "reward" && RARE_UP.includes(d.rarity);
// What you'd leave behind by moving on: rare-or-better things still in an
// opened chest or sack here, or waiting for room in your bag.
export function rareLeftBehind(run: DungeonRun): Drop[] {
  const sack = run.current?.opened ? run.current.sack ?? [] : [];
  return [...sack.flatMap((x) => ("gear" in x ? [x.gear] : [])), ...(run.pending ?? [])].filter(isRareFind);
}
export const UPGRADE_CHANCE = 0.05;   // easy fight: one enemy item is a tier higher, and drops if you win
export const ENEMY_DROP_CHANCE = 0.2;  // any enemy: one of its items (at random) drops if you win
export const CHEST_DROPS = 3;
export const CHEST_CODEX_CHANCE = 0.1; // a chest holds a codex (instead of one of its drops)
export const LIBRARIAN_OFFERS = 3;
// A wandering merchant's XP scrolls, each kind on this share of carts (the user, 2026-12-16: he sells all of them; the 400 XP one
// was on 0.2 of carts before).
export const MERCHANT_SCROLL_CHANCES: Record<ScrollKind, number> = { tattered: 0.5, xp: 0.3, greater: 0.1 };
// …and, since the same day, a codex (Common or Uncommon) on this share, and a second offer of one of his materials on this share.
export const MERCHANT_CODEX_CHANCE = 0.3;
export const MERCHANT_SECOND_MATERIAL = 0.35;
export const SCROLL_PRICE = SCROLLS.xp.price; // (the Experience Scroll's; each kind's price: SCROLLS)
export const MINIBOSS_SCROLL_CHANCE = 0.25; // a beaten mini boss's chest holds an XP scroll
export const BOSS_SCROLL_CHANCE = 0.5;      // …and a boss's
// A mini boss's chest: potions instead of the heal it used to give, now and
// then a clairvoyance scroll or a Revival Elixir (MINIBOSS_REVIVAL), and the Iron Cage Schematic until you've found
// it. (The bookcase schematic used to drop here,
// from bosses and storehouses too; now only the tavern's bounty gives it:
// lib/tavern.ts.)
export const MINIBOSS_POTIONS: [number, number] = [1, 2];
// A golden chest (the user, 2026-11-13): GOLDEN_CHEST of mini bosses guard one instead. It opens only
// with a Gold Key in your bag (used up), and holds GOLDEN_DROPS weapons and armour at GOLDEN_RARITY
// (walkRooms.ts goldenDrops; Legendary only from GOLDEN_LEGENDARY_FROM, the Hydra, on) and GOLDEN_GOLD
// gold, in place of the mini boss's gold, potions and extras (the foe's dropped gear as ever).
// (The user, 2026-11-14: keys are meant to be carried into runs, waiting for a golden chest.)
export const GOLDEN_CHEST = 0.1;
// …and in a dungeon of its own (the Abyss: the user, 2026-12-09 "increased gold chest rates"; 🧪 Claude's number).
export const GOLDEN_CHEST_IN: Partial<Record<DungeonId, number>> = { 3: 0.2 };
// Ordinary chest rooms can be golden too (the user, 2026-11-21: "people seeing them and getting excited
// to get a golden key"): never before room GOLDEN_FROM, then by dungeon, commoner the deeper the
// Labyrinth (none in the Encampment). Same key, same finds (in place of the chest's own).
export const GOLDEN_FROM = MINIBOSS_FROM;
export const GOLDEN_CHEST_ROOM: Partial<Record<DungeonId, number>> = { 1: 0.05, 2: 0.1, 3: 0.3, 4: 0.15 }; // (the Abyss 0.3 since 2026-12-09, 0.15 before: 🧪)
// Is a chest room this deep golden, for a roll in [0, 1)? (Walkable runs roll it from their seed: walkRun.ts.)
export const goldenChestRoom = (dungeon: DungeonId, depth: number, roll: number) => depth >= GOLDEN_FROM && roll < (GOLDEN_CHEST_ROOM[dungeon] ?? 0);
export const GOLDEN_DROPS = 5;
export const GOLDEN_RARITY = { rare: 65, epic: 30, legendary: 5 };
export const GOLDEN_LEGENDARY_FROM: DungeonId = 2;
export const GOLDEN_GOLD: [number, number] = [500, 1000];
export const MINIBOSS_CLAIRVOYANCE = 0.1;
// (The Den's schematics, the cage's among them, are rolled on top: lib/items/plans.ts planFinds.)
export function minibossExtras(rng: Rng = Math.random, extra: Rng = Math.random): SackItem[] {
  const potion = (): SackItem => ({ potion: rng() < STASH_POTION_CHANCE ? "potion" : "lesser" });
  return [
    ...Array.from({ length: randInt(...MINIBOSS_POTIONS, rng) }, potion),
    ...(rng() < MINIBOSS_CLAIRVOYANCE ? [{ gear: toolDrop("clairvoyance") }] : []),
    ...(rng() < MINIBOSS_REVIVAL ? [{ gear: toolDrop("revival") }] : []),
    ...(extra() < GREATER_POTION.miniboss ? [{ potion: "greater" as const }] : []),
  ];
}

// ── The large rooms ─────────────────────────────────────────────────
export type EncampVariant = "plain" | "drunk" | "ambush" | "rigged";
export const ENCAMP_VARIANTS: EncampVariant[] = ["plain", "ambush", "rigged"];
export const ENCAMP_SIZE: [number, number] = [2, 3];
export const ENCAMP_AMBUSHERS = 2;
export const ENCAMP_DRUNK_HP = 3;
export const ENCAMP_FUSE = 20;
export const ENCAMP_GOLD: [number, number] = [60, 100];
export const ENCAMP_CAGES: [number, number] = [1, 3];
// The big ⛺ rooms pay more the deeper they are (the user, 2026-12-14: "you barely get anything for the huge risk of
// taking one on"): their gold and cages by dungeon, and the rarity a caged creature comes in at: never below `floor`,
// a rarity up `lift` of the time, never above `cap` (Rare in the Cyclops, Epic from the Hydra down), so Rares and
// Epics get commoner the deeper you go; no Commons anywhere, nothing below Rare from the Minotaur down. Each cage holds a
// creature ENCAMP_CAGE_CHANCE of the time (as it always has: the user, 2026-12-14).
// The gold is as listed, not times the dungeon's goldScale. (Dungeon 0's top room is its chief's, with no cages.)
export const ENCAMP_CAGE_CHANCE = 0.5;
export const ENCAMP_BY_DUNGEON: Record<DungeonId, { gold: [number, number]; cages: [number, number]; floor: Rarity; lift: number; cap: Rarity }> = {
  0: { gold: ENCAMP_GOLD, cages: ENCAMP_CAGES, floor: "common", lift: 0, cap: "rare" },
  1: { gold: [100, 150], cages: [1, 3], floor: "uncommon", lift: 0.15, cap: "rare" },
  2: { gold: [150, 250], cages: [2, 3], floor: "uncommon", lift: 0.25, cap: "epic" },
  4: { gold: [200, 300], cages: [2, 4], floor: "rare", lift: 0.25, cap: "epic" },
  3: { gold: [300, 450], cages: [2, 4], floor: "rare", lift: 0.35, cap: "epic" },
};
// A caged creature's rarity in this dungeon's encampment: the scan odds, then its floor, lift and cap.
export function encampCageRarity(dungeon: DungeonId, rand: Rng = Math.random): Rarity {
  const e = ENCAMP_BY_DUNGEON[dungeon];
  let i = Math.max(RARITIES.indexOf(pickRarity("", "random")), RARITIES.indexOf(e.floor));
  if (rand() < e.lift) i++;
  return RARITIES[Math.min(i, RARITIES.indexOf(e.cap))];
}

// ── How many fight ──────────────────────────────────────────────────
// Your team, and the creatures you face in each kind of fight. The Minotaur
// and the Abyss after it are fought 5 against 5 (the Minotaur the first, the user, 2026-11-21) (the user, 2026-10-27: 5v5 is the
// level PvP should be), and its foes come in matching numbers, about 5/3 of
// the usual. 🧪 The Abyss's counts are Claude's numbers.
// first: dens in the first FIRST_ROOMS rooms; early: up to EARLY_DEPTH;
// deep: beyond. hard: lurking brutes. miniboss: mini bosses (and a
// storehouse's guard). camp/ambush: an encampment's foes (an ambush's
// fixed number). guards: the Warden's. fuse: a rigged encampment's rounds.
export type Squads = {
  team: number; first: [number, number]; early: [number, number]; deep: [number, number];
  hard: number; miniboss: number; camp: [number, number]; ambush: number; guards: number; fuse: number;
};
export const SQUADS: Squads = {
  team: TEAM_SIZE, first: [1, 1], early: EASY_SIZE_EARLY, deep: EASY_SIZE_DEEP,
  hard: 1, miniboss: 1, camp: ENCAMP_SIZE, ambush: ENCAMP_AMBUSHERS, guards: 2, fuse: ENCAMP_FUSE,
};
export const ABYSS_TEAM = 5;
export const ABYSS_SQUADS: Squads = {
  team: ABYSS_TEAM, first: [2, 2], early: [2, 3], deep: [3, 5],
  hard: 2, miniboss: 2, camp: [3, 5], ambush: 3, guards: 4, fuse: 30,
};
export const squadsOf = (dungeon: DungeonId): Squads => (dungeon === 3 || dungeon === 4 ? ABYSS_SQUADS : SQUADS);
// How many of your party go in and fight (the rest wait in the Den).
export const teamSize = (run: { dungeon?: DungeonId }) => squadsOf(dungeonOf(run)).team;
// A cage in an encampment: maybe a creature (rolled like a scan), until you open it.
// level: the creature's level (missing = 1).
export type Cage = { creatureId?: string; level?: number; opened?: boolean };
export const LIBRARY_FIND = 0.75;
export const LIBRARY_CODEXES: [number, number] = [1, 3];
export const LIBRARY_BOOKS = 5;
// A walkable library's broken bookcases (decision 39, the user, 2026-11-10;
// world version 9): BOOKCASES of them, each a loot box holding only codexes
// and clairvoyance scrolls, rolled apart. BOOKCASE_EMPTY of them hold no
// codex, the rest BOOKCASE_CODEXES, each at CODEX_ODDS (Legendary codexes since
// the user's v2 codex review, 2026-11-16: Choking Smog, Haunting Scream); each has
// BOOKCASE_SCROLL of a clairvoyance scroll, BOOKCASE_SCROLLS at most a library.
export const BOOKCASES: [number, number] = [3, 5];
export const BOOKCASE_EMPTY = 0.3;
export const BOOKCASE_CODEXES: [number, number] = [1, 2];
export const CODEX_ODDS: [Rarity, number][] = [["common", 40], ["uncommon", 30], ["rare", 20], ["epic", 9], ["legendary", 1]];
export const BOOKCASE_SCROLL = 0.2;
export const BOOKCASE_SCROLLS = 2;
export function rollBookcases(rng: Rng = Math.random): Room[] {
  let scrolls = 0;
  return Array.from({ length: randInt(...BOOKCASES, rng) }, (): Room => {
    const sack: SackItem[] = rng() < BOOKCASE_EMPTY ? []
      : Array.from({ length: randInt(...BOOKCASE_CODEXES, rng) }, () => ({ gear: codexDrop(randomCodexOfRarity(weighted(CODEX_ODDS, rng), rng)) }));
    if (rng() < BOOKCASE_SCROLL && scrolls < BOOKCASE_SCROLLS) { scrolls++; sack.push({ gear: toolDrop("clairvoyance") }); }
    return { kind: "bookcase", sack, done: false };
  });
}
// (World version 14) The codex tucked in a bookcase against a wall (place.ts SHELF_CODEX of them): one, at CODEX_ODDS.
export const shelfCodex = (rng: Rng = Math.random) => codexDrop(randomCodexOfRarity(weighted(CODEX_ODDS, rng), rng));
// A librarian's codex, by its rarity (the user, 2026-11-21: up from 200, or 500 for a race, Epic or
// Legendary one, as quests brought in a lot of gold). A race codex counts as Epic (codexRarityOf).
export const CODEX_PRICES: Record<Rarity, number> = { common: 100, uncommon: 250, rare: 500, epic: 750, legendary: 2500 };
export const codexPrice = (move: string) => CODEX_PRICES[codexRarityOf(move)];
export const STOREHOUSE_GUARD = 0.35;
export const STOREHOUSE_MATERIALS: [number, number] = [3, 5];
export const STOREHOUSE_POTIONS: [number, number] = [1, 2];
export const STOREHOUSE_FINDS = { weapon: 0.15, flare: 0.3, clairvoyance: 0.08 };
// A stockroom (the user, 2026-11-20): a small storehouse in an ordinary room, never guarded. Its material stacks
// in stacked crates and barrels, and a small chest with a potion and now and then a find (world version 18:
// lib/world/place.ts STOCK_CRATES; migrate.ts withCrates). Its materials as rare as a storehouse's. 🧪
export const STOCKROOM_MATERIALS: [number, number] = [2, 3];
export const STOCKROOM_FINDS = { weapon: 0.05, flare: 0.25, clairvoyance: 0.05 };
// How rare a storehouse's materials are (out of 100).
const STORE_RARITY: [Rarity, number][] = [["common", 50], ["uncommon", 30], ["rare", 15], ["epic", 5]];

// ── The wandering merchant ───────────────────────────────────────────
// Up to MERCHANT_SLOTS things on the cart, one of each (the user, 2026-10-23):
// 1. always both potions and a flare;
// 2. rare wares, each rolled on its own: the rugged backpack until you've got
//    it (always), or once you have, a backpack upgrade (BAG_UPGRADE_CHANCE);
//    a schematic for each of the Den's ladders (STORAGE_PLAN_CHANCE each: the
//    one you need next, at its PLAN_PRICES, lib/items/plans.ts: waresFor); a Revival Elixir (REVIVAL_CHANCE); an XP scroll
//    (MERCHANT_SCROLL_CHANCES, each kind), a codex (MERCHANT_CODEX_CHANCE) and a clairvoyance scroll (MERCHANT_CLAIRVOYANCE);
// then materials fill what's left (one stack of each kind, and sometimes a second of one: MERCHANT_SECOND_MATERIAL).
// (Gear on the cart, the plan's step 3, isn't in yet.)
export const MERCHANT_SLOTS = 15; // (three rows of five: 10, two rows, till 2026-12-16, the user: "an extra row of potential items")
export const MERCHANT_FIRST_ROWS = 10; // the first two rows, rolled as they always were
export const MERCHANT_CLAIRVOYANCE = 0.4;
// Backpack upgrades: one more slot each, from the backpack's 5 up to
// BAG_MAX, at BAG_UPGRADE_PRICES (the first is for a 6th slot).
export const BAG_MAX = 10;
export const BAG_UPGRADE_PRICES = [1000, 1500, 2000, 2500, 3000];
export const BAG_UPGRADE_CHANCE = 0.2;
export const bagUpgradePrice = (size: number) => BAG_UPGRADE_PRICES[size - BACKPACK];
export const STORAGE_PLAN_CHANCE = 0.2;
// A Pack Upgrade for Klutz on the cart (the user, 2026-11-14), priced by how many he has (waresFor).
export const KLUTZ_PACK_CHANCE = 0.2;
export const KLUTZ_PACK_PRICES = [500, 750, 1000, 1500, 2000, 2500, 3000, 4000]; // (lib/klutz.ts PACK_UPGRADE_PRICES: the same)
export const REVIVAL_CHANCE = 0.25;
// The Revival Elixir brings a knocked-out creature back with this share of
// its HP, between rooms. Also in mini-boss and boss chests.
export const REVIVE_HP = 0.5;
export const MINIBOSS_REVIVAL = 0.2;
export const BOSS_REVIVAL = 0.5;
// A boss's chest sometimes holds a soul stone (the user, 2026-10-25): the
// Cyclops' CYCLOPS_SOUL_STONE of the time, the strongbox (the Hydra's, the Warden's) WARDEN_SOUL_STONE.
export const CYCLOPS_SOUL_STONE = 0.02;
export const WARDEN_SOUL_STONE = 0.05;
export function bossSoulStone(cyclops: boolean, rng: Rng = Math.random): SackItem[] {
  return rng() < (cyclops ? CYCLOPS_SOUL_STONE : WARDEN_SOUL_STONE) ? [{ gear: soulStoneDrop(randomSoulStone(rng)) }] : [];
}
// chance: on only that share of carts (the rest are on every cart, room allowing).
export const MERCHANT_MATERIALS: { material: MaterialKey; qty: number; price: number; chance?: number }[] = [
  { material: "planks", qty: 5, price: 40 },
  { material: "nails", qty: 5, price: 30 },
  { material: "metal_bars", qty: 2, price: 90 },
  { material: "essence_stones", qty: 1, price: 150 }, // stone
  { material: "essence", qty: 1, price: 500, chance: 1 / 3 }, // essence stones (the user, 2026-11-03)
];
// bagUp: a backpack upgrade (its price is set by your bag's size when you see it).
export type Ware = { key: string; price: number } & (
  | { potion: PotionKey } | { scroll: ScrollKind | true } | { codex: string } | { tool: ToolKey } | { material: MaterialKey; qty: number } | { backpack: true }
  | { bagUp: true } | { schematic: SchematicKey });
// backpack: you're still on the bindle (the backpack's on the cart; once
// you've got it, an upgrade may be instead).
// extra: the dice for the third row (Math.random in the game; a test's own to pin it).
export function rollWares(rng: Rng = Math.random, backpack = false, extra: Rng = Math.random): Ware[] {
  const wares: Ware[] = [
    ...(backpack ? [{ key: "backpack", backpack: true as const, price: BACKPACK_PRICE }] : []), // (first, on the bindle)
    { key: "potion", potion: "potion", price: POTIONS.potion.price },
    { key: "lesser", potion: "lesser", price: POTIONS.lesser.price },
    { key: "flare", tool: "flare", price: TOOLS.flare.price },
  ];
  if (!backpack && rng() < BAG_UPGRADE_CHANCE) wares.push({ key: "bag_up", bagUp: true, price: BAG_UPGRADE_PRICES[0] });
  // A schematic for each ladder (lib/items/plans.ts), its first plan standing for it: waresFor offers the one you need next.
  for (const l of Object.keys(LADDERS) as Ladder[])
    if (rng() < STORAGE_PLAN_CHANCE) wares.push({ key: LADDERS[l][0], schematic: LADDERS[l][0], price: PLAN_PRICES[LADDERS[l][0]] ?? 0 });
  if (rng() < REVIVAL_CHANCE) wares.push({ key: "revival", tool: "revival", price: TOOLS.revival.price });
  if (rng() < KLUTZ_PACK_CHANCE) wares.push({ key: "klutz_pack", tool: "klutz_pack", price: KLUTZ_PACK_PRICES[0] });
  // (The Experience Scroll keeps the one roll the XP scroll always had, so a run's world rolls exactly as before.)
  if (rng() < MERCHANT_SCROLL_CHANCES.xp) wares.push({ key: "scroll_xp", scroll: "xp", price: SCROLLS.xp.price });
  if (rng() < MERCHANT_CLAIRVOYANCE) wares.push({ key: "clairvoyance", tool: "clairvoyance", price: TOOLS.clairvoyance.price });
  const mats = MERCHANT_MATERIALS.filter((m) => m.chance === undefined || rng() < m.chance);
  // (The schematics don't count: one you don't want isn't offered, so takes no space. waresFor cuts the cart to
  // MERCHANT_SLOTS once they're gone, a wanted one pushing the last material off.)
  const offered: (typeof MERCHANT_MATERIALS)[number][] = [];
  const goods = () => wares.filter((w) => !("schematic" in w)).length;
  while (goods() < MERCHANT_FIRST_ROWS && mats.length > 0) {
    const m = mats.splice(Math.floor(rng() * mats.length), 1)[0];
    wares.push({ key: m.material, material: m.material, qty: m.qty, price: m.price });
    offered.push(m);
  }
  // The third row (the user, 2026-12-16): the other scrolls, a codex, a second lot of one of his materials, then the materials
  // left. Rolled with extra (not the run's own dice): a cart is rolled as its run's world is made, and that has to roll as before.
  for (const k of ["tattered", "greater"] as const) if (extra() < MERCHANT_SCROLL_CHANCES[k]) wares.push({ key: `scroll_${k}`, scroll: k, price: SCROLLS[k].price });
  if (extra() < GREATER_POTION.merchant) wares.push({ key: "greater", potion: "greater", price: POTIONS.greater.price });
  if (extra() < MERCHANT_CODEX_CHANCE) { const mv = randomCodexOfRarity(extra() < 0.5 ? "common" : "uncommon", extra); wares.push({ key: `codex_${mv}`, codex: mv, price: codexPrice(mv) }); }
  if (offered.length && extra() < MERCHANT_SECOND_MATERIAL) { const m = offered[Math.floor(extra() * offered.length)]; wares.push({ key: `${m.material}_2`, material: m.material, qty: m.qty, price: m.price }); }
  while (goods() < MERCHANT_SLOTS && mats.length > 0) {
    const m = mats.splice(Math.floor(extra() * mats.length), 1)[0];
    wares.push({ key: m.material, material: m.material, qty: m.qty, price: m.price });
  }
  return wares;
}
// What's on a cart for you: not the backpack once you've got one (a cart
// rolled before you found it elsewhere); an upgrade only while the backpack
// can grow, priced for your bag's size; a schematic only as the next one you
// want on its ladder (wanted: lib/items/plans.ts wantedPlans), at its price.
// klutzPacks: the Pack Upgrades Klutz has had (a cart's is priced by them; none once his pack's full).
// bought: what's been bought off this cart. Those stay put, as sold, so the cart is fixed once rolled: buying a
// plan doesn't put its ladder's next one up, nor buying the backpack let a cut material back on (the user, 2026-11-21).
export function waresFor(wares: Ware[], meta: { bagSize?: number }, wanted: readonly SchematicKey[] = [], klutzPacks?: number, bought: readonly string[] = []): Ware[] {
  const size = bagSize(meta);
  return wares.flatMap((w): Ware[] => {
    if ("schematic" in w) {
      const l = ladderOf(w.schematic), had = bought.find((k) => k in SCHEMATICS && ladderOf(k as SchematicKey) === l);
      if (had) return [{ key: had, schematic: had as SchematicKey, price: PLAN_PRICES[had as SchematicKey] ?? w.price }];
    } else if (bought.includes(w.key)) return [w];
    if ("tool" in w && w.tool === "klutz_pack") return klutzPacks === undefined ? [w] : klutzPacks >= KLUTZ_PACK_PRICES.length ? [] : [{ ...w, price: KLUTZ_PACK_PRICES[klutzPacks] }];
    if ("backpack" in w) return onBindle(meta) ? [w] : [];
    if ("bagUp" in w) return size >= BACKPACK && size < BAG_MAX ? [{ ...w, price: bagUpgradePrice(size) }] : [];
    if ("schematic" in w) {
      const l = ladderOf(w.schematic), next = wanted.find((k) => ladderOf(k) === l), price = next && PLAN_PRICES[next];
      return next && price ? [{ key: next, schematic: next, price }] : [];
    }
    return [w];
  }).slice(0, MERCHANT_SLOTS);
}
// The thing a ware becomes once it's yours (undefined: it isn't a thing —
// a potion goes in the bag as itself; the backpack and an upgrade make your
// bag bigger).
export function wareDrop(w: Ware): Drop | undefined {
  return "scroll" in w ? scrollDrop("", w.scroll === true ? "xp" : w.scroll) : "codex" in w ? codexDrop(w.codex) : "tool" in w ? toolDrop(w.tool) : "material" in w ? materialDrop(w.material, w.qty)
    : "schematic" in w ? schematicDrop(w.schematic) : undefined;
}
// The things picked off the cart, priced up: their total, the bag slots they
// need (a material joins a stack you already carry), and what's stopping you
// buying them all ("gold", "room"), if anything.
export function priceUp(wares: Ware[], picked: string[], gold: number, bagFree: number, stacks: string[]) {
  const chosen = wares.filter((w) => picked.includes(w.key));
  const total = chosen.reduce((s, w) => s + w.price, 0);
  const slots = chosen.filter((w) => !("backpack" in w) && !("bagUp" in w) && !("material" in w && stacks.includes(w.material))).length;
  const short: "gold" | "room" | null = total > gold ? "gold" : slots > bagFree ? "room" : null;
  return { chosen, total, slots, short };
}
export const wareName = (w: Ware) => ("backpack" in w ? "Rugged backpack" : "bagUp" in w ? "Backpack upgrade" : "potion" in w ? POTIONS[w.potion].name
  : "scroll" in w ? SCROLLS[w.scroll === true ? "xp" : w.scroll].name : "codex" in w ? `Codex: ${w.codex}` : "tool" in w ? TOOLS[w.tool].name : "schematic" in w ? SCHEMATICS[w.schematic].name
  : MATERIALS[w.material].name + " ×" + w.qty);

// Selling to the merchant, to make room in your bag. Weapons and armour go
// for what the crate at home pays (gearValue); the rest for MERCHANT_BUYBACK
// of what he (or a librarian, for a codex) would charge. 0: he won't take it
// (Klutz's club, a schematic).
export const MERCHANT_BUYBACK = 0.5;
// Where you can sell from your bag: the merchant's room, and a librarian's
// (at the same prices), so you can make room for what they sell.
export const buysHere = (room: Room | null | undefined) =>
  !!room && (room.kind === "merchant" || room.kind === "librarian" || (room.kind === "library" && !!room.librarian));
export function merchantOffer(entry: BagEntry, item: Drop | undefined, gearValue: (d: Drop) => number): number {
  const half = (price: number) => Math.floor(price * MERCHANT_BUYBACK);
  if (isPotionEntry(entry)) return half(POTIONS[entry].price);
  if (!item || item.dropType !== "item") return 0;
  if (item.itemKey === "klutz_club") return 0;
  if (item.trinket) return trinketOffer(item.trinket); // (a vending machine's trinket: the nugget sells, the rest don't)
  if (item.potion) return half(POTIONS[item.potion].price); // a potion in your Inventory (the tavern)
  if (item.itemCategory === "weapon" || item.itemCategory === "armor") return gearValue(item);
  if (item.material) {
    const m = MERCHANT_MATERIALS.find((x) => x.material === item.material);
    return m ? half((m.price / m.qty) * (item.qty ?? 1)) : 0;
  }
  if (item.scroll) return half(SCROLLS[scrollKind(item)].price);
  if (item.tool) return half(TOOLS[item.tool].price);
  if (item.codexMove) return codexSellPrice(item.codexMove);
  return 0;
}
// A codex sold (to a merchant, or from your bookcase: the user, 2026-11-12): half what a librarian asks.
export const codexSellPrice = (move: string) => Math.floor(codexPrice(move) * MERCHANT_BUYBACK);

type Rng = () => number;
// A weighted pick from [thing, weight] pairs.
function weighted<T>(mix: [T, number][], rng: Rng): T {
  let r = rng() * mix.reduce((s, [, w]) => s + w, 0);
  for (const [t, w] of mix) { if (r < w) return t; r -= w; }
  return mix[0][0];
}
const randInt = (min: number, max: number, rng: Rng) => min + Math.floor(rng() * (max - min + 1));
const pick = <T,>(arr: readonly T[], rng: Rng) => arr[Math.floor(rng() * arr.length)];

// ── Enemies ──────────────────────────────────────────────────────────
// Armour is a set: stats is what it adds up to, pieces the helmet, chest
// and legs it wears (one of those is what drops). Some wear only part of a
// set (LIGHT_GEAR).
// dropSlot: a dropping armour set, which piece of it drops (missing = one at random, as old saves had).
// armorV: ARMOR_V2 = on the full-roll scale (older saves are upgraded on load, lib/save.ts).
export type GearPiece = {
  slot: "weapon" | "armor"; key: string; rarity: Rarity; stats: Record<string, number>; drops: boolean; dropSlot?: ArmorSlot;
  pieces?: Partial<Record<ArmorSlot, Record<string, number>>>; armorV?: number;
};

// The Labyrinth's first rooms send out lighter-armed creatures (the user,
// 2026-10-26): up to room 3 no weapon but all their armour (1–2 pieces was
// too easy to one-shot), up to room 7 a weapon and only 1–2 pieces of
// armour. Mini bosses and the Cyclops are armed as ever.
export const LIGHT_GEAR: { upTo: number; weapon: boolean; armorPieces: [number, number] }[] = [
  { upTo: 3, weapon: false, armorPieces: [ARMOR_SLOTS.length, ARMOR_SLOTS.length] },
  { upTo: 7, weapon: true,  armorPieces: [1, 2] },
];

// An armour set cut down to some of its pieces, its stats summed again.
function wornPieces(p: GearPiece, slots: ArmorSlot[]): GearPiece {
  const pieces = Object.fromEntries(slots.flatMap((s) => (p.pieces?.[s] ? [[s, p.pieces[s]]] : []))) as GearPiece["pieces"];
  return { ...p, pieces, stats: wornArmor(Object.values(pieces!).map((stats) => ({ stats }))).stats };
}
const piecesOf = (p: GearPiece): ArmorSlot[] => (p.pieces ? ARMOR_SLOTS.filter((s) => p.pieces![s]) : ARMOR_SLOTS);

// An enemy's gear at this depth of the Labyrinth (LIGHT_GEAR; deeper: as rolled).
export function lightenGear(e: Enemy, depth: number, rng: Rng = Math.random): Enemy {
  const band = LIGHT_GEAR.find((b) => depth <= b.upTo);
  if (!band) return e;
  const gear = e.gear.flatMap((p): GearPiece[] => {
    if (p.slot === "weapon") return band.weapon ? [p] : [];
    const slots = [...piecesOf(p)];
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    return [wornPieces(p, slots.slice(0, randInt(...band.armorPieces, rng)))];
  });
  return { ...e, gear };
}
// level: missing = REF_LEVEL (the species' listed %s).
// hpMult: its HP is multiplied (an encampment's potion-drunk foes).
// soulStone: rolled like anyone's (lib/creatures/soulStones.ts); missing = none (and runs saved before enemies had them).
// gentle: its hits never knock anyone out (the guided first fight's thief).
// offRace: a codex move of another race it carries, which it doesn't always think to use (foeCodexes).
// fixed: a Trials foe (lib/trials): its level and moves exactly as written, under the model too (no spread, no extra codex move).
// name: what the fight calls it, in place of its species' name (a Trials guardian's title).
export type Enemy = { creatureId: string; proficiency: CreatureProficiency; moves: string[]; gear: GearPiece[]; level?: number; hpMult?: number; soulStone?: SoulStoneKey; gentle?: boolean; races?: RaceV2[] /* in place of its species' (the first quest's thief) */; offRace?: string; fixed?: true; name?: string };

// Enemies start with their core moves, as yours do (light, heavy, first:
// the user, 2026-11-12). From ENEMY_MOVE_LEVELS.heavy, a hybrid's empty fourth
// slot gets its second style's heavy move, so deeper hybrids fight in both.
// (Until 2026-11-12 they drew more of their race kits as they levelled; the
// kits are retired.) 🧪 The level is Claude's draft.
export const ENEMY_MOVE_LEVELS = { heavy: 5 };
export function enemyMoves(t: CreatureTemplate, moves: string[], level: number): string[] {
  if (!SPECIES_RACES[t.id]?.length) return moves; // the older species (tests) and bosses
  const second = t.skills.find((m) => m.type !== t.cls)?.type;
  if (!second || level < ENEMY_MOVE_LEVELS.heavy || moves.length >= MOVE_SLOTS) return moves;
  const heavy = coreMove(second, "heavy").name;
  return moves.includes(heavy) ? moves : [...moves, heavy];
}

// species: this one (a creature pack's member, packs.ts) instead of a random one of the rarity.
export function makeEnemy(rarity: Rarity, gearRarity: Rarity, exclude: string[], rng: Rng = Math.random, level?: number, species?: string): Enemy {
  const pool = CREATURES_BY_RARITY[rarity].filter((c) => !exclude.includes(c.id));
  const t = (species && CREATURE_BY_ID[species]) || pick(pool.length > 0 ? pool : CREATURES_BY_RARITY[rarity], rng);
  const roll = rollCreature(t, rng, true); // (the old roll: a new one would reshuffle every map built after it)
  const g = rollGear(gearRarity, t);
  return {
    creatureId: t.id, proficiency: roll.proficiency, moves: enemyMoves(t, roll.moves, level ?? REF_LEVEL), ...(level ? { level } : {}), ...(roll.soulStone ? { soulStone: roll.soulStone } : {}),
    gear: [
      { slot: "weapon", key: g.weaponKey, rarity: gearRarity, stats: g.weapon, drops: false },
      { slot: "armor",  key: g.armorKey,  rarity: gearRarity, stats: g.armor,  drops: false, pieces: g.armorPieces, armorV: ARMOR_V2 },
    ],
  };
}

// The stats of the piece an enemy's armour drops: the one it wore (older
// saves didn't keep the pieces, so it rolls a fresh one).
export function droppedPieceStats(p: GearPiece, slot: ArmorSlot): Record<string, number> {
  return p.pieces?.[slot] ?? rollArmorPiece(p.key as ArmorKey, p.rarity);
}

// Which of an enemy's items could drop: its weapon or one of the armour
// pieces it wears, all equally likely. The gear index, and for armour which
// piece of the set.
function pickDropItem(e: Enemy, rng: Rng): { i: number; dropSlot?: ArmorSlot } {
  const items = e.gear.flatMap((p, i) => (p.slot === "weapon" ? [{ i }] : piecesOf(p).map((dropSlot) => ({ i, dropSlot }))));
  return items[Math.floor(rng() * items.length)];
}

// Re-rolls a piece one rarity tier higher and marks it as loot.
function upgradeAndDrop(enemies: Enemy[], rng: Rng) {
  const e = pick(enemies, rng);
  const { i, dropSlot } = pickDropItem(e, rng);
  const old = e.gear[i];
  const rarity = RARITIES[Math.min(RARITIES.length - 1, RARITIES.indexOf(old.rarity) + 1)];
  const t = CREATURE_BY_ID[e.creatureId];
  const g = rollGear(rarity, t);
  e.gear[i] = old.slot === "weapon"
    ? { slot: "weapon", key: g.weaponKey, rarity, stats: g.weapon, drops: true }
    : wornPieces({ slot: "armor", key: g.armorKey, rarity, stats: g.armor, drops: true, dropSlot, pieces: g.armorPieces, armorV: ARMOR_V2 }, piecesOf(old));
}

// The deeper dungeons' boss: the Warden, a Legendary, with Epic guards (the Deep
// Labyrinth: two, in Rare and Uncommon gear; the Abyss: four (squadsOf), in Epic and
// Rare, and higher level).
export function wardenPack(rng: Rng = Math.random, dungeon: DungeonId = 2): Enemy[] {
  const [wardenGear, guardGear] = DUNGEONS[dungeon].pack ?? DUNGEONS[2].pack!;
  const level = bossLevel(dungeon);
  const warden = makeEnemy("legendary", wardenGear, [], rng, level);
  // (No two the same species.)
  const pack = [warden];
  for (let i = 0; i < squadsOf(dungeon).guards; i++) pack.push(makeEnemy("epic", guardGear, pack.map((e) => e.creatureId), rng, level - 1));
  return pack;
}

// The Brood Mother's patrolling spiderlings are quick (the user, 2026-12-10: "high agility but not huge": sometimes you'll
// kill one before it bites): this much agility on top of their gear's, taking them from about 84 on average to about 150
// (your Epics and Legendaries at Lv 20–26: about 128, the quickest 200+). Added in the fight only: their gear and loot
// are as rolled. (The boss fight's spiderlings have their own build: lib/creatures/bosses.ts.)
export const BROOD_PATROL_AGILITY = 65;
// A room foe under the model (FOE_V2): no gear in the fight, its own stats scaled up in its place, its level and a codex
// move or two varied, the same every time it's built (seeded on the foe itself, so a saved run's foe stays the same foe).
function foeMoves(t: CreatureTemplate, known: string[], level: number, r: () => number): string[] {
  const moves = [...known];
  const ok = (m: Skill) => !isRetiredMove(m.name) && !moves.includes(m.name) && canLearnFromCodex(t, m.name) && !codexTooLow(level, m.name) && m.damage <= FOE_V2.codexMaxPower;
  const pool = [...RACE_CODEX_MOVES, ...LEARNABLE_MOVES].filter((m, i, all) => all.findIndex((x) => x.name === m.name) === i);
  for (let n = 0; n < FOE_V2.codexMoves; n++) {
    const can = pool.filter(ok);
    if (!can.length) break;
    const m = can[Math.floor(r() * can.length)].name;
    // (A free slot, else in place of one past its first: its main attack stays.)
    if (moves.length < MOVE_SLOTS) moves.push(m); else moves[1 + Math.floor(r() * (moves.length - 1))] = m;
  }
  return moves;
}
function foeUnderModel(e: Enemy, t: CreatureTemplate): Fighter {
  const r = seeded(`${e.creatureId}|${JSON.stringify(e.proficiency ?? {})}|${e.level ?? REF_LEVEL}`), spread = e.fixed ? 0 : FOE_V2.levelSpread;
  const level = Math.max(1, (e.level ?? REF_LEVEL) + Math.round(r() * 2 * spread) - spread);
  const moves = e.fixed ? e.moves : foeMoves(t, e.moves, level, r);
  const f = foeToStatModel(buildFighter(t, undefined, undefined, moves, e.proficiency, undefined, undefined, level), t, level, e.proficiency);
  const s = FOE_V2.stat, hp = Math.max(1, Math.round(f.maxHp * FOE_V2.hp));
  return { ...f, level, hp, maxHp: hp,
    weapon: { ...f.weapon, atk: f.weapon.atk * s, rng: f.weapon.rng * s, mag: f.weapon.mag * s, agil: f.weapon.agil * s },
    armor: { ...f.armor, mdef: f.armor.mdef * s, rdef: f.armor.rdef * s, magdef: f.armor.magdef * s, agil: f.armor.agil * s } };
}

// 🧪 V2, the Minotaur's run (OPENER_V2): most of its foes open with their style's priority move, learning it if they must (in
// place of a move past their first). The same foe decides the same way every time (seeded on the foe).
export function withOpener(f: Fighter, e: Enemy, dungeon: DungeonId): Fighter {
  if (!combatRules().divideK || dungeon !== OPENER_V2.dungeon) return f;
  const r = seeded(`opener|${e.creatureId}|${JSON.stringify(e.proficiency ?? {})}|${e.level ?? REF_LEVEL}`);
  if (r() >= OPENER_V2.chance) return f;
  const quick = coreMove(f.cls, "first");
  const skills = f.skills.some((s) => s.name === quick.name) ? f.skills
    : f.skills.length < MOVE_SLOTS ? [...f.skills, quick] : f.skills.map((s, i) => (i === f.skills.length - 1 ? quick : s));
  return { ...f, skills, opener: quick.name };
}

// A room's foe as a fight builds it: under the model, its run's level-up (FOE_V2.levelUp) and opener (withOpener) too.
export function roomFoe(e: Enemy, dungeon: DungeonId): Fighter {
  const up = combatRules().divideK ? FOE_V2.levelUp[dungeon] ?? 0 : 0;
  return withOpener(enemyFighter(up ? { ...e, level: (e.level ?? REF_LEVEL) + up } : e), e, dungeon);
}

export function enemyFighter(e: Enemy): Fighter {
  const t = CREATURE_BY_ID[e.creatureId];
  const w = e.gear.find((p) => p.slot === "weapon");
  const a = e.gear.find((p) => p.slot === "armor");
  const built0 = buildFighter(t, w?.stats, a?.stats, e.moves, e.proficiency, undefined, w?.key as ItemKey | undefined, e.level ?? REF_LEVEL);
  // (🧪 New stats, lib/statModelSwitch.ts: the foe under the locked-identity model too, with no gear: FOE_V2.)
  const built = combatRules().divideK ? foeUnderModel(e, t) : built0;
  const quick = e.creatureId === "brood_spiderling" ? { armor: { ...built.armor, agil: built.armor.agil + BROOD_PATROL_AGILITY } } : {};
  const f = { ...built, ...quick, ...(e.soulStone ? { soulStone: e.soulStone } : {}), ...(e.gentle ? { gentle: true } : {}), ...(e.races ? { races: e.races } : {}), ...(e.offRace ? { offRace: e.offRace } : {}), ...(e.name ? { name: e.name } : {}) };
  if (!e.hpMult) return f;
  const maxHp = Math.round(f.maxHp * e.hpMult);
  return { ...f, maxHp, hp: maxHp, hpMult: e.hpMult };
}

// An enemy's weapon or armour (some go without).
export const gearOf = (e: Enemy, slot: GearPiece["slot"]) => e.gear.find((p) => p.slot === slot);

export function gearName(p: GearPiece): string {
  const name = p.slot === "weapon" ? ITEM_META[p.key as ItemKey]?.name : ARMOR_META[p.key as ArmorKey]?.name;
  return `${name ?? p.key} (${p.rarity})`;
}

// ── Rooms ────────────────────────────────────────────────────────────
export type Room = {
  kind: RoomKind;
  enemies?: Enemy[];
  pack?: string;    // a creature pack's room (lib/dungeon/packs.ts, by its id): its foes start huddled and move about as one
  level?: AiLevel;  // how well the enemies play
  gold?: number;    // gold for winning (fights) or finding (treasure)
  fighters?: string[]; // your creatures in the fight, in battle order
  foeOrder?: number[]; // walked runs: the enemies (by index) in the order they reached you, their order in the fight (missing: as rolled)
  boss?: BossKind;     // the boss in this room (instead of enemies)
  offers?: string[];   // a librarian: the codexes for sale
  bought?: string[];   // …and the ones you bought (librarian codexes; merchant wares, by key)
  wares?: Ware[];      // a merchant's cart
  librarian?: boolean; // a library: a wandering librarian is in (otherwise there are codexes to find)
  lectern?: boolean;   // a walkable library (world version 9): its locator lectern finds the librarian (its codexes are in its bookcases)
  variant?: EncampVariant; // an encampment: which kind
  cages?: Cage[];      // …its cages
  sprung?: boolean;    // …an ambush: you opened a cage and they jumped you
  guarded?: boolean;   // a storehouse: a mini boss guards it
  dynamite?: boolean;  // …Klutz's dynamite is among its crates, still to take (lib/tavern.ts)
  sack?: SackItem[];   // a stash, or a beaten fight's loot: what's (still) inside
  opened?: boolean;    // …and you've opened it
  golden?: boolean;    // a mini boss's golden chest (GOLDEN_CHEST): locked till a Gold Key opens it
  lever?: string;      // (World version 20) a lever on this room's wall, opening this sealed room (vault.ts)
  pulled?: true;       // …and you've pulled it
  vault?: true;        // (World version 20) the sealed room a lever opens: a mini boss and a better chest (vault.ts)
  brood?: true;        // (the Abyss) a den holding the Brood Mother's spiderlings: they patrol, and their bites grow her (brood.ts)
  unsealed?: true;     // …and its lever has been pulled: its doorways are open
  pocket?: Pocket;     // (World version 25) a barred pocket in this room, holding a chest; its lever opens the gate (pocket.ts)
  pocketOpen?: true;   // …and its lever has been pulled: the gate stands open (its chest: this room's sack, once opened)
  alcove?: Alcove;     // (World version 26) an open alcove in this room: crates, its vending machine or a small chest (alcove.ts)
  alcoveOpened?: true; // …its chest opened (what it held: this room's sack, SackItem.find "alcove")
  money?: boolean;     // a money stash (MONEY_STASH): its gold is in its sack
  container?: "sack" | "chest" | "strongbox"; // a beaten fight's loot: a sack (ordinary fights), a rickety chest (mini bosses, the Cyclops) or a strongbox (the Hydra, the Warden)
  quest?: "club" | "thief"; // part of the first quest (lib/quest.ts)
  boxTaken?: boolean;  // the thief's room: you've picked up Klutz's box
  witch?: WitchGame;   // the card witch's game (lib/dungeon/witch.ts)
  deckTaken?: boolean; // (world version 13) the deck of cards on this room's table has been turned over
  shelfSearched?: boolean; // (world version 14) the bookcase against this room's wall has been searched
  vend?: Vend;         // (world version 24) a vending machine in this room: its prices, its potion, its box's prize, and whether it's on or sold out (lib/dungeon/vend.ts)
  packOnFloor?: boolean;   // (world version 14) a storehouse: the rugged backpack lies on its floor, to pick up
  crates?: SackItem[][];   // (world version 16) a storehouse: what's in each of its crates and barrels (`crate:<room>:<n>`; v18 a stockroom's too, its chest first)
  searched?: number[];     // …the ones searched
  boxesSearched?: string[]; // (world version 17) the crates in its corners searched (their ids, `decor:<room>:<g>:<k>`)
  deck?: string[];     // a deck of cards (a cards room's, or one on a table: world version 13): its DECK_CARDS creatures, rolled with the room so its glow shows the rarest (missing: rolled as you turn them over)
  done: boolean;
};

// What a beaten fight's loot comes in: a strongbox (the Hydra, the Warden), a
// rickety chest (mini bosses, a guarded storehouse, the Encampment's chief, the
// Cyclops) or a sack (any other fight).
export function fightContainer(room: Room, dungeon: DungeonId): "sack" | "chest" | "strongbox" {
  if (room.kind === "boss") return room.boss !== "cyclops" ? "strongbox" : "chest";
  const miniboss = room.kind === "miniboss" || (room.kind === "storehouse" && !!room.guarded) || (dungeon === 0 && room.kind === "encampment");
  return miniboss ? "chest" : "sack";
}

export const isFight = (k: RoomKind) => k === "easy" || k === "hard" || k === "miniboss" || k === "boss";
// The room's enemies in their fight order (foeOrder; any it doesn't name after, as rolled). The
// room keeps its own order: each foe in the walkable room is drawn as the enemy at its index.
export function fightEnemies(r: Room): Enemy[] {
  const all = r.enemies ?? [], order = r.foeOrder ?? [];
  const named = order.filter((i, k) => i >= 0 && i < all.length && order.indexOf(i) === k);
  return [...named.map((i) => all[i]), ...all.filter((_, i) => !named.includes(i))];
}
// Is there a fight in this room (now)? Fight rooms, an encampment (an
// ambush only once it's sprung), a guarded storehouse.
export const hasFight = (r: Room) => isFight(r.kind)
  || (r.kind === "encampment" && (r.variant !== "ambush" || !!r.sprung))
  || (r.kind === "storehouse" && !!r.guarded);

// A room from a mix, leaving out the given kinds (their share goes to the rest).
export function rollRoomKind(rng: Rng = Math.random, exclude: RoomKind[] = [], from: [RoomKind, number][] = ROOM_MIX): RoomKind {
  const mix = from.filter(([k]) => !exclude.includes(k));
  let r = rng() * mix.reduce((sum, [, pct]) => sum + pct, 0);
  for (const [kind, pct] of mix) {
    if (r < pct) return kind;
    r -= pct;
  }
  return mix[0][0];
}

// Each enemy has ENEMY_DROP_CHANCE of dropping one of its 4 items when you
// win, each item equally likely. One at most: an upgraded piece already drops.
export function rollEnemyDrops(enemies: Enemy[], rng: Rng = Math.random) {
  for (const e of enemies) {
    if (e.gear.length === 0 || e.gear.some((p) => p.drops)) continue;
    if (rng() >= ENEMY_DROP_CHANCE) continue;
    const { i, dropSlot } = pickDropItem(e, rng);
    e.gear[i] = { ...e.gear[i], drops: true, ...(dropSlot ? { dropSlot } : {}) };
  }
}

// What's inside a room, rolled as you walk in. depth: how deep it is (see
// EARLY_DEPTH); left out = deep. backpack: you're still on the bindle (a
// merchant has the backpack, and a storehouse may).
export function makeRoom(kind: RoomKind, rng: Rng = Math.random, depth = Infinity, dungeon: DungeonId = 1, backpack = false): Room {
  const room = rollRoom(kind, rng, depth, dungeon, backpack);
  if (room.enemies) rollEnemyDrops(room.enemies, rng);
  if (room.enemies) foeCodexes(room.enemies, dungeon);
  if (kind === "miniboss" && rng() < (GOLDEN_CHEST_IN[dungeon] ?? GOLDEN_CHEST)) room.golden = true; // (rolled last, so nothing else in the room moves)
  return room;
}

// A creature pack's room (lib/dungeon/packs.ts; the user, 2026-11-29 and 2026-12-02): PACK_SHARE of the
// dens and brutes' rooms with two or more foes, by `rng` (walkRun.ts: from the run's seed and the room's
// id, once the run is rolled, so nothing else the run rolls moves). Its pack is one with a member at
// the first foe's rarity; each foe is then made again as a member at the rarity it rolled (the same
// species twice is fine) in gear of the rarity it rolled, at its level, with the room's gear
// lightened, upgraded piece and drops rolled again as a den's are. Any other room comes back as it is.
export function withPack(r: Room, dungeon: DungeonId, depth: number, rng: Rng): Room {
  if ((r.kind !== "easy" && r.kind !== "hard") || !r.enemies || r.enemies.length < 2 || rng() >= PACK_SHARE[dungeon]) return r;
  const able = packsAt(CREATURE_BY_ID[r.enemies[0].creatureId].rarity);
  if (able.length === 0) return r;
  const pack = pick(able, rng);
  // (The gear rarity it rolled: its lowest piece's; an upgraded piece, upgradeAndDrop, is a rarity above.)
  const gearRarity = (e: Enemy) => e.gear.map((p) => p.rarity).sort((a, b) => RARITIES.indexOf(a) - RARITIES.indexOf(b))[0];
  const enemies = r.enemies.map((e) => {
    const rarity = CREATURE_BY_ID[e.creatureId].rarity, members = packMembers(pack, rarity);
    const made = makeEnemy(rarity, gearRarity(e) ?? rarity, [], rng, e.level, members.length > 0 ? pick(members, rng) : undefined);
    return dungeon <= 1 ? lightenGear(made, depth, rng) : made;
  });
  if (r.enemies.some((e) => e.gear.some((p) => p.drops))) upgradeAndDrop(enemies, rng);
  rollEnemyDrops(enemies, rng);
  foeCodexes(enemies, dungeon);
  return { ...r, enemies, pack: pack.id };
}

// ── Foes' codex moves (the user, 2026-11-13) ─────────────────────────
// From the Labyrinth on, every foe carries a codex move of its own race (in
// its fourth slot), up to FOE_CODEX's rarity for the dungeon; rarer ones
// are rarer (RARITY_WEIGHTS). Some also carry one of another race in place
// of their first-strike move (offRace), which they don't always think to use
// (OFF_RACE_USE), so they don't play too sharply. A species with no codex of
// its own race at that rarity carries none of its own. Healing Blessing and
// Blood Sacrifice are never on foes; Choking Smog, at most one a room.
// The picks are seeded by the foe's own rolls, so they don't shift the run's
// other rolls (and the same room always rolls the same).
export const FOE_CODEX: Record<DungeonId, { upTo: Rarity; offRace: number } | null> = {
  0: null,                                 // the Encampment: none
  1: { upTo: "uncommon", offRace: 1 / 3 }, // the Labyrinth
  2: { upTo: "rare", offRace: 1 / 2 },     // the Deep Labyrinth
  3: { upTo: "epic", offRace: 2 / 3 },     // the Abyss
  4: { upTo: "epic", offRace: 1 / 2 },     // the Minotaur (🧪)
};
export const NOT_ON_FOES = ["Healing Blessing", "Blood Sacrifice"];
export const ONE_A_ROOM = ["Choking Smog"];
const CODEX_RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"]; // (Legendary codexes, from 2026-11-16: never on foes, as no dungeon goes past Epic)
const FOE_CODEXES = (): Skill[] => [...RACE_CODEX_MOVES, ...LEARNABLE_MOVES].filter((m) => !NOT_ON_FOES.includes(m.name));
// A seed from what was rolled for it (its species, level and %s; not its gear, which is rolled unseeded): the same foe, the same picks.
function foeSeed(e: Enemy): number {
  const text = JSON.stringify([e.creatureId, e.level, e.proficiency]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function seededRng(seed: number): Rng {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
function weightedMove(list: Skill[], rng: Rng): Skill | undefined {
  const total = list.reduce((n, m) => n + RARITY_WEIGHTS[codexRarityOf(m.name)], 0);
  let roll = rng() * total;
  for (const m of list) if ((roll -= RARITY_WEIGHTS[codexRarityOf(m.name)]) < 0) return m;
  return list[list.length - 1];
}
export function foeCodexes(enemies: Enemy[], dungeon: DungeonId) {
  const rule = FOE_CODEX[dungeon];
  if (!rule) return;
  const cap = CODEX_RARITY_ORDER.indexOf(rule.upTo);
  const taken: string[] = [];
  for (const e of enemies) {
    const t = CREATURE_BY_ID[e.creatureId];
    const races = e.races ?? SPECIES_RACES[e.creatureId] ?? [];
    if (!t || !races.length) continue; // (bosses, the thief)
    const rng = seededRng(foeSeed(e));
    const can = FOE_CODEXES().filter((m) => CODEX_RARITY_ORDER.indexOf(codexRarityOf(m.name)) <= cap && canLearnFromCodex(t, m.name)
      && !e.moves.includes(m.name) && !(ONE_A_ROOM.includes(m.name) && taken.includes(m.name)));
    const ownRace = (m: Skill) => { const r = raceOfMove(m); return !!r && races.includes(r); };
    const own = weightedMove(can.filter(ownRace), rng);
    const off = rng() < rule.offRace ? weightedMove(can.filter((m) => !ownRace(m) && m !== own), rng) : undefined;
    const moves = [...e.moves];
    if (own) {
      if (moves.length >= MOVE_SLOTS) moves[MOVE_SLOTS - 1] = own.name;
      else moves.push(own.name);
    }
    if (off) {
      // In place of its first-strike move (never its light one: it must keep a move it can always afford).
      const quick = moves.findIndex((n) => MOVE_BY_NAME[n]?.effect?.kind === "quick");
      if (quick >= 0) moves[quick] = off.name; else if (moves.length < MOVE_SLOTS) moves.push(off.name);
      if (moves.includes(off.name)) e.offRace = off.name;
    }
    e.moves = moves;
    taken.push(...moves);
  }
}

function rollRoom(kind: RoomKind, rng: Rng, depth: number, dungeon: DungeonId, backpack: boolean): Room {
  const D = DUNGEONS[dungeon];
  const gold = (range: [number, number]) => Math.round(randInt(...range, rng) * D.goldScale);
  const bossGold = () => randInt(...bossLoot(dungeon).gold, rng); // (a boss's own: BOSS_LOOT)
  const level = enemyLevel(dungeon, kind, depth, rng);
  const N = squadsOf(dungeon);
  // One enemy of this kind, at this depth (foeAt), not the same species as those in `others`.
  // (Lighter-armed early in the Labyrinth, bar mini bosses: LIGHT_GEAR.)
  const foe = (k: "easy" | "hard" | "camp" | "miniboss", others: Enemy[] = []) => {
    const e = makeEnemy(...foeAt(dungeon, k, depth, rng), others.map((e) => e.creatureId), rng, level);
    return dungeon <= 1 && k !== "miniboss" && !(dungeon === 0 && k === "camp") ? lightenGear(e, depth, rng) : e;
  };
  // n of them, no two the same species. (A creature pack's room is made from one of these after the
  // run is rolled: withPack.)
  const foes = (k: "easy" | "hard" | "camp" | "miniboss", n: number) => {
    const enemies: Enemy[] = [];
    for (let i = 0; i < n; i++) enemies.push(foe(k, enemies));
    return enemies;
  };
  switch (kind) {
    case "treasure":
      return { kind, gold: FIRST_TREASURE_GOLD, done: false };
    case "easy": {
      // 1–3 creatures (by depth; more in the Abyss: squadsOf): Commons in Common gear (Uncommons deeper).
      const [lo, hi] = depth <= FIRST_ROOMS ? N.first : depth <= EARLY_DEPTH || dungeon === 0 ? N.early : N.deep;
      const size = lo === hi ? lo : randInt(lo, hi, rng);
      const enemies = foes("easy", size);
      if (rng() < UPGRADE_CHANCE) upgradeAndDrop(enemies, rng);
      return { kind, enemies, level: dungeon <= 1 ? "easy" : "normal", gold: gold(EASY_GOLD), done: false };
    }
    case "hard": {
      // A single brute (two in the Abyss): Uncommon early on, then a Rare in Rare gear (an Epic in the Deep Labyrinth).
      const enemies = foes("hard", N.hard);
      return { kind, enemies, level: "normal", gold: gold(HARD_GOLD), done: false };
    }
    case "stash": {
      const potion = (): SackItem => ({ potion: rng() < STASH_POTION_CHANCE ? "potion" : "lesser" });
      const sack: SackItem[] = Array.from({ length: STASH_POTIONS }, potion);
      const last = rng();
      if (last < STASH_LAST_ROLL.potion) sack.push(potion());
      else if (last < STASH_LAST_ROLL.potion + STASH_LAST_ROLL.none) randInt(...STASH_GOLD, rng); // (nothing: its gold is in money stashes now. Rolled all the same: STASH_GOLD)
      else {
        // Like a scan: any rarity at the usual odds; armour twice as likely as a weapon.
        sack.push({ gear: rollGearPiece(rng) });
      }
      sack.push(...toolFinds(STASH_TOOLS, rng));
      return { kind, sack, done: false };
    }
    case "miniboss": {
      // One tough creature (two in the Abyss): a Rare in Rare gear, played by the Hard AI.
      // Beat it and you can heal or revive one of your party.
      const enemies = foes("miniboss", N.miniboss);
      return { kind, enemies, level: "hard", gold: gold(MINIBOSS_GOLD), done: false };
    }
    case "merchant":
      return { kind, wares: rollWares(rng, backpack), bought: [], done: false };
    case "encampment": {
      // The Encampment's top room: its chief, alone, guarding the cages (put in as you walk in: enterRoom).
      if (dungeon === 0) {
        // (The Uncommon it used to be is still rolled, and set aside, so the rolls after it, and so every
        // run made from a seed, come out as they did.)
        makeEnemy(...foeAt(0, "camp", depth, rng), [], rng, CAMP_CHIEF_LEVEL);
        const chief = campChief();
        return { kind, variant: "plain", enemies: [chief], cages: [], level: "hard", gold: gold(MINIBOSS_GOLD), done: false };
      }
      const variant = pick(ENCAMP_VARIANTS, rng);
      const enemies = foes("camp", variant === "ambush" ? N.ambush : randInt(...N.camp, rng));
      if (variant === "drunk") for (const e of enemies) e.hpMult = ENCAMP_DRUNK_HP;
      const camp = ENCAMP_BY_DUNGEON[dungeon];
      const cages: Cage[] = Array.from({ length: randInt(...camp.cages, rng) }, () =>
        (rng() < ENCAMP_CAGE_CHANCE ? { creatureId: pickCreatureId(encampCageRarity(dungeon)) } : {}));
      return { kind, variant, enemies, cages, level: "normal", gold: randInt(...camp.gold, rng), done: false };
    }
    case "library": {
      if (rng() < LIBRARY_FIND) {
        const sack: SackItem[] = Array.from({ length: randInt(...LIBRARY_CODEXES, rng) }, () =>
          ({ gear: codexDrop(rng() < CYCLOPS_RACE_CODEX ? randomCodexMove() : randomLearnableMove()) }));
        return { kind, sack, done: false };
      }
      const books = [...RACE_CODEX_MOVES, ...LEARNABLE_MOVES].map((m) => m.name);
      const offers: string[] = [];
      while (offers.length < Math.min(LIBRARY_BOOKS, books.length)) offers.push(books.splice(Math.floor(rng() * books.length), 1)[0]);
      return { kind, librarian: true, offers, bought: [], done: false };
    }
    case "stockroom": {
      const sack: SackItem[] = [
        ...Array.from({ length: randInt(...STOCKROOM_MATERIALS, rng) }, () => ({ gear: materialBundle(weighted(STORE_RARITY, rng), rng) })),
        { potion: rng() < STASH_POTION_CHANCE ? "potion" : "lesser" },
        ...(rng() < STOCKROOM_FINDS.weapon ? [{ gear: enchanted(weaponDrop(pick(ITEM_KEYS, rng), pickRarity("", "random")), CHEST_ENCHANT) }] : []),
        ...(rng() < STOCKROOM_FINDS.flare ? [{ gear: toolDrop("flare") }] : []),
        ...(rng() < STOCKROOM_FINDS.clairvoyance ? [{ gear: toolDrop("clairvoyance") }] : []),
      ];
      return { kind, sack, done: false };
    }
    case "storehouse": {
      const sack: SackItem[] = [
        ...Array.from({ length: randInt(...STOREHOUSE_MATERIALS, rng) }, () => ({ gear: materialBundle(weighted(STORE_RARITY, rng), rng) })),
        ...Array.from({ length: randInt(...STOREHOUSE_POTIONS, rng) }, (): SackItem => ({ potion: rng() < STASH_POTION_CHANCE ? "potion" : "lesser" })),
        ...(rng() < STOREHOUSE_FINDS.weapon ? [{ gear: enchanted(weaponDrop(pick(ITEM_KEYS, rng), pickRarity("", "random")), CHEST_ENCHANT) }] : []),
        ...(rng() < STOREHOUSE_FINDS.flare ? [{ gear: toolDrop("flare") }] : []),
        ...(rng() < STOREHOUSE_FINDS.clairvoyance ? [{ gear: toolDrop("clairvoyance") }] : []),
        ...(backpack && rng() < STOREHOUSE_BACKPACK ? [{ backpack: true as const }] : []),
      ];
      if (rng() >= STOREHOUSE_GUARD || !minibossAllowed(dungeon, depth)) return { kind, sack, done: false };
      const enemies = foes("miniboss", N.miniboss);
      return { kind, guarded: true, sack, enemies, level: "hard", gold: gold(MINIBOSS_GOLD), done: false };
    }
    case "witch":
      return { kind, witch: newWitchGame(rng, witchPrize), done: false };
    case "empty":
      return { kind, done: true };
    case "boss":
      // Dungeon 1: the Cyclops; the Deep Labyrinth: the Hydra (lib/creatures/bosses.ts, lib/combat/bossAi.ts).
      if (dungeon === 1) return { kind, boss: "cyclops", gold: bossGold(), done: false };
      if (dungeon === 2) return { kind, boss: "hydra", gold: bossGold(), done: false };
      if (dungeon === 4) return { kind, boss: "minotaur", gold: bossGold(), done: false };
      // The Abyss: the Brood Mother (the user, 2026-12-09; the Warden's pack retired: a run rolled before keeps it).
      return { kind, boss: "broodmother", gold: bossGold(), done: false };
    case "librarian": {
      // A few different codexes, each for a different race.
      const offers: string[] = [];
      while (offers.length < Math.min(LIBRARIAN_OFFERS, RACE_CODEX_MOVES.length)) {
        const m = pick(RACE_CODEX_MOVES, rng).name;
        if (!offers.includes(m)) offers.push(m);
      }
      return { kind, offers, bought: [], done: false };
    }
    case "cards":
      return { kind, deck: rollDeck(), done: false };
    default:
      return { kind, done: false };
  }
}

// A deck of cards: DECK_CARDS creature cards, each rolled like a scan (rarity at the usual odds, then
// one of its creatures), as turning the deck over always rolled them.
export const rollDeck = (): string[] => Array.from({ length: DECK_CARDS }, () => pickCreatureId(pickRarity("", "random")));
// The rarest card in a deck (its glow on the table: the user, 2026-11-11).
export function deckRarity(deck: string[] | undefined): Rarity | undefined {
  const ranks = (deck ?? []).map((id) => RARITIES.indexOf(CREATURE_BY_ID[id]?.rarity)).filter((n) => n >= 0);
  return ranks.length ? RARITIES[Math.max(...ranks)] : undefined;
}

// ── A run ────────────────────────────────────────────────────────────
export type RunStatus = "exploring" | "dead" | "cleared" | "retreated";

// The witch's curse: a creature loses ILLNESS_DAMAGE of its max HP for each
// of the next ILLNESS_ACTIONS actions (each room you walk into, each round
// of a fight). Illnesses stack (decision 39, the user, 2026-11-10): each
// counts down on its own, so two on one creature hurt twice as much.
export const ILLNESS_DAMAGE = 0.15;
export const ILLNESS_ACTIONS = 3;
export type Illness = { id: string; left: number };

export type DungeonRun = {
  id: string;
  statModel?: boolean;         // 🧪 started with New stats on (lib/statModelSwitch.ts): its fights use the model, whatever the switch says now
  broodBites?: number;         // (the Abyss) bites her spiderlings have landed on your creatures this run: her max HP grows (broodGrowth)
  dungeon?: DungeonId;         // which dungeon (missing = 1)
  lastOnField?: string;        // the creature on the field when the last fight ended
  illness?: Illness;           // a creature the witch stabbed (a run saved before illnesses stacked: read by illnessesOf)
  illnesses?: Illness[];       // …the illnesses going on, each counting down on its own (decision 39)
  runNumber: number;           // 1 = your first ever run
  startedAt: string;
  wonAt?: string;              // when its boss fell (ISO time, stamped by saveDungeon): where its clear time stops
  party: string[];             // creature drop ids (1 to PARTY_SIZE)
  team: string[];              // the ones that fight (up to teamSize)
  hp: Record<string, number>;  // share of max HP left, 0–1 (0 = knocked out)
  room: number;                // rooms explored so far (each new room you walk into)
  map: DungeonMap;
  path: string[];              // every room you've stood in, in order (starts at the entrance)
  cleared: string[];           // rooms finished: walking back through them is free
  current: Room | null;        // the room you're in, still to finish; null = choosing a corridor
  inside?: boolean;            // stepped in past the entrance (the map is put away)
  battle?: unknown;            // the fight in progress (saved by the screen)
  loot: string[];              // what you've found, for the summary
  pending?: Drop[];            // found, but the bag's full: take it or leave it
  floor?: FloorItem[];         // left behind on the floors of this run
  got?: GotItem[];             // everything picked up this run (gold, cards, gear, codexes, potions)
  lit?: string[];              // rooms a flare or a clairvoyance scroll lit up (see knownRooms)
  seen?: string[];             // rooms a clairvoyance scroll looked into
  scrollLooks?: number;        // times the Scroll button was used (missing = 0; see SCROLL_LOOKS)
  status: RunStatus;
  bindle?: boolean;            // you set out on the bindle: merchants and storehouses have the backpack
  campCages?: Cage[];          // the Encampment: its chief's cages (campCages)
  walk?: WalkRun;               // the walkable Encampment (the Labyrinth's "New"): walkRun.ts
  spent?: number;              // gold spent in it (merchants, librarians; not the entry fee): for its RunRecord
  sold?: number;               // gold from selling to them
  vend?: VendEffects;          // what this run's vending machine buys did: reanimated creatures (weaker), Frenzy, Prejuice, the nugget's last reading (lib/dungeon/vend.ts)
  trialLoss?: TrialLoss;       // a Trials stage lost: what did the damage (lib/trials/lesson.ts), for its defeat screen
};

// The room at the top: the boss's lair, or the Encampment's camp. Finishing it ends the run, cleared.
export const atTheTop = (run: DungeonRun) => run.current?.kind === "boss" || (dungeonOf(run) === 0 && run.current?.kind === "encampment");
// You've beaten the boss at the top of a walk (or the chief), and stayed to
// open the cages and the chest: the run's won, even if you leave by the Den
// or Retreat rather than heading home (run.ts endRun counts it).
// (Walked out of the boss's room since, sideways: still won.)
export const wonAtTop = (run: DungeonRun) => !!run.walk && run.status !== "dead" && !run.map.quest // (the first quest's thief isn't a boss: no clear)
  && !!(runPosition(run) === run.map.boss ? run.current : run.walk.rooms[run.map.boss])?.done;

// dynamite: Klutz's dynamite quest wants its storehouse (lib/tavern.ts: wantsStorehouse).
// bindle: you're still on the bindle (see onBindle).
// cages: the Encampment's (campCages).
export function startRun(party: string[], team: string[], hp: Record<string, number>, runNumber: number, rng: Rng = Math.random, dungeon: DungeonId = 1, dynamite = false, bindle = false, cages?: Cage[]): DungeonRun {
  // The very first run opens in a treasure room; otherwise at an empty entrance.
  const first = runNumber === 1 && dungeon === 1;
  const map = rollMap(first, rng, DUNGEONS[dungeon].spec, dungeon, dynamite);
  return {
    id: crypto.randomUUID(), runNumber, startedAt: new Date().toISOString(), ...(dungeon !== 1 ? { dungeon } : {}),
    party: [...party], team: [...team], hp: Object.fromEntries(party.map((id) => [id, hp[id] ?? 1])),
    room: first ? 1 : 0, map,
    path: [map.start],
    cleared: first ? [] : [map.start],
    current: first ? makeRoom("treasure", rng) : null,
    loot: [], status: "exploring", inside: false, ...(bindle ? { bindle } : {}), ...(cages ? { campCages: cages } : {}),
  };
}

// Put the map away and step into the first room. Only the team goes in (the
// rest of the party waits in the Den): no swapping creatures in after this.
export function stepInside(run: DungeonRun): DungeonRun {
  const team = fightingTeam(run);
  return { ...run, inside: true, party: team, team, hp: Object.fromEntries(team.map((id) => [id, run.hp[id]])) };
}

export const isAlive = (run: DungeonRun, id: string) => (run.hp[id] ?? 0) > 0;

// Where you stand on the map.
export const runPosition = (run: DungeonRun): string => run.path[run.path.length - 1];

// The rooms you can walk to: none until you've finished the room you're in,
// then any corridor leading on (never back).
export const nextRooms = (run: DungeonRun) => (run.current ? [] : waysOn(run.map, runPosition(run)));

// Walk down a corridor into a new room; its contents are rolled as you walk in.
export function enterRoom(run: DungeonRun, nodeId: string, rng: Rng = Math.random): DungeonRun {
  if (run.status !== "exploring") return run;
  const node = nextRooms(run).find((n) => n.id === nodeId);
  if (!node) return run;
  const made = makeRoom(node.kind, rng, routeLength(run.map, node.id), dungeonOf(run), !!run.bindle);
  const rolled = made.kind === "stash" ? withMoney(made, dungeonOf(run), seeded(`money:${run.id}:${node.id}`)) : made;
  const room = dungeonOf(run) === 0 && node.id === run.map.boss ? { ...rolled, cages: run.campCages ?? [] } : rolled;
  return { ...run, path: [...run.path, node.id], current: node.dynamite ? { ...room, dynamite: true } : room, room: run.room + 1 };
}

// Klutz's dynamite, in its storehouse: there to take once any guard is beaten.
export const dynamiteHere = (r: Room | null) => !!r?.dynamite && (!hasFight(r) || r.done);
export function takeDynamite(run: DungeonRun): DungeonRun {
  if (!dynamiteHere(run.current)) return run;
  return { ...run, current: { ...run.current!, dynamite: false } };
}

// Rooms you can walk out of without doing anything (and the large rooms
// with no fight waiting: a library, an unguarded storehouse, an encampment
// that looks empty).
const SKIPPABLE: RoomKind[] = ["pool", "campfire", "stash", "merchant", "librarian", "witch", "library", "storehouse", "stockroom", "encampment"];

// Can you take a tunnel out of here yet? Not until the room is dealt with.
export const canMoveOn = (run: DungeonRun) =>
  run.status === "exploring" && (!run.current || run.current.done || (SKIPPABLE.includes(run.current.kind) && !hasFight(run.current)));

// Take a tunnel: finish this room and walk into the next.
export function moveOn(run: DungeonRun, nodeId: string, rng: Rng = Math.random): DungeonRun {
  if (!canMoveOn(run) || atTheTop(run)) return run;
  const next = enterRoom(leaveRoom(run), nodeId, rng);
  return next.path.length > run.path.length ? next : run;
}

// Leaving a room: whatever you left in a sack or chest you opened stays on the
// floor (`at`, to pick up in the haul once the boss is beaten). One you never
// opened gives you nothing: on the scroll it's gone with the room. Walking, you
// can come back to it, so it keeps what's in it (left emptied, a passing walk
// through its room made later stashes and chests empty).
export function leaveSack(r: DungeonRun, at: string, gold: (amount: number) => Drop): DungeonRun {
  const sack = (r.current?.opened ? r.current.sack : undefined) ?? [];
  if (sack.length === 0) return r.current?.sack?.length && !r.walk ? { ...r, current: { ...r.current, sack: [] } } : r;
  const floor: FloorItem[] = sack.filter((x) => !("backpack" in x)).map((x) => ("potion" in x ? { room: at, potion: x.potion } : { room: at, drop: "gold" in x ? gold(x.gold) : (x as { gear: Drop }).gear }));
  return { ...r, floor: [...(r.floor ?? []), ...floor], current: r.current ? { ...r.current, sack: [] } : r.current };
}

// The current room is finished: it's cleared, and you choose where to go.
export function leaveRoom(run: DungeonRun): DungeonRun {
  if (!run.current) return run;
  if (atTheTop(run)) return { ...run, current: { ...run.current, done: true }, status: "cleared", battle: undefined };
  return { ...run, current: null, battle: undefined, cleared: [...new Set([...run.cleared, runPosition(run)])] };
}

// Any time you're not mid-fight (between rooms, or after seeing who's in a
// room but before you start the fight). Only creatures still standing can
// fight. Order matters: the first one leads.
export function setTeam(run: DungeonRun, team: string[]): DungeonRun {
  if (run.battle || run.status !== "exploring") return run;
  const valid = team.filter((id) => run.party.includes(id) && isAlive(run, id)).slice(0, teamSize(run));
  // Anyone knocked out keeps their place (behind the rest, if there's room),
  // so a healing pool can bring them back into the fight.
  const downed = run.team.filter((id) => !valid.includes(id) && run.party.includes(id) && !isAlive(run, id));
  return { ...run, team: [...valid, ...downed].slice(0, teamSize(run)) };
}

// A healing pool restores one creature fully. One that had dropped out of
// the team (knocked out) rejoins it if there's a free place.
export function healInPool(run: DungeonRun, id: string): DungeonRun {
  if (!run.party.includes(id)) return run;
  const team = run.team.includes(id) || run.team.length >= teamSize(run) ? run.team : [...run.team, id];
  return { ...run, hp: { ...run.hp, [id]: 1 }, team };
}

// The fighting team, minus anyone knocked out.
export const fightingTeam = (run: DungeonRun) => run.team.filter((id) => isAlive(run, id));

// Nobody left standing (outside a fight: a lost fight ends the run itself):
// the run is over, and you wake up in the Den.
export const wipedOut = (run: DungeonRun) =>
  run.status === "exploring" && !run.battle && run.party.length > 0 && run.party.every((id) => !isAlive(run, id));

// ── The witch's curse ────────────────────────────────────────────────
// Who she stabs: whoever was last on the field in a fight this run, or (no
// fight yet, or it's down) the first of your team.
export function stabTarget(run: DungeonRun): string | undefined {
  const last = run.lastOnField;
  if (last && run.party.includes(last) && isAlive(run, last)) return last;
  return fightingTeam(run)[0];
}
// The illnesses going on (an older run's one illness, or none).
export const illnessesOf = (run: Pick<DungeonRun, "illness" | "illnesses">): Illness[] => run.illnesses ?? (run.illness ? [run.illness] : []);
// The run with these illnesses (none left: no field at all).
export const withIllnesses = (run: DungeonRun, list: Illness[]): DungeonRun => {
  const rest = { ...run };
  delete rest.illness;
  delete rest.illnesses;
  return list.length > 0 ? { ...rest, illnesses: list } : rest;
};
export function curse(run: DungeonRun): DungeonRun {
  const id = stabTarget(run);
  return id ? withIllnesses(run, [...illnessesOf(run), { id, left: ILLNESS_ACTIONS }]) : run;
}
// One action passes (a room walked into): each illness takes its share from
// its creature. Returns the run and who was hurt (if anyone; a creature with
// two illnesses is named once, hurt twice).
export function illnessTick(run: DungeonRun): { run: DungeonRun; hurt?: string } {
  const list = illnessesOf(run);
  if (list.length === 0) return { run: withIllnesses(run, []) };
  const hp = { ...run.hp };
  let hurt: string | undefined;
  for (const ill of list) {
    if (ill.left <= 0 || !isAlive({ ...run, hp }, ill.id)) continue;
    hp[ill.id] = Math.max(0, (hp[ill.id] ?? 1) - ILLNESS_DAMAGE);
    hurt ??= ill.id;
  }
  const left = list.map((ill) => ({ ...ill, left: ill.left - 1 })).filter((ill) => ill.left > 0);
  return { run: { ...withIllnesses(run, left), hp }, ...(hurt ? { hurt } : {}) };
}

// ── Saved progress (separate from the main save) ─────────────────────
export type DungeonMeta = {
  runs: number;                      // runs started
  clears: number;
  firstClearRun?: number;            // the run you first beat the boss on (for the trophy)
  injuries: Record<string, number>;  // creature id → share of HP left after a run (missing = full)
  woundsKept?: true;                 // (2026-12-09) old wounds cleared once: from now on the Abyss's are kept (WOUNDS_HOME)
  bag: BagEntry[];                   // your bindle / backpack (kept between runs)
  bagSize?: number;                  // slots (missing = BINDLE)
  loot?: Record<string, Drop>;       // loot in the bag (by drop id), not yet home
  poolLevel?: number;                // the Den's healing pool (1 = a soggy cave pool)
  deepRuns?: number;                 // the Deep Labyrinth: runs started…
  deepClears?: number;               // …and its Warden beaten
  abyssRuns?: number;                // the Abyss: runs started…
  abyssClears?: number;              // …and its Warden beaten
  minoRuns?: number;                 // the Minotaur: runs started…
  minoClears?: number;               // …and the Minotaur beaten
  soakedAt?: string;                 // when the pool last healed the injured (ISO time)
  campRuns?: number;                 // the Encampment: runs started…
  campClears?: number;               // …and its chief beaten
  teamPick?: number;                 // the entrance: the team last picked (lib/teams.ts; missing = free pick)
  walkClears?: DungeonId[];          // the dungeons you've beaten by Dungeon Crawling (missing = none): scrollOpen
  history?: RunRecord[];             // the last RUN_HISTORY runs, newest last (missing = none recorded yet)
  best?: Partial<Record<DungeonId, number>>; // each dungeon's fastest clear, in seconds (missing = none yet): the Wins leaderboards
};

// ── Run history (the user, 2026-11-21) ─────────────────────────────
// A line for each run as it ends, kept in the save (and so in cloud saves), to see how people really
// play: how far they go, how much they clear, what gold they bring home. Only the last RUN_HISTORY
// are kept (about 150 bytes each).
export const RUN_HISTORY = 100;
export type RunRecord = {
  d: DungeonId;
  walk?: true;                 // walked (Dungeon Crawling), not the Speed Scroll
  end: string;                 // when it ended (ISO time)
  mins: number;                // how long it lasted, start to end (a run left waiting counts its wait)
  out: "won" | "dead" | "retreated";
  rooms: number;               // rooms stood in (the entrance included)
  cleared: number;             // rooms finished
  route: number;               // the shortest way to the top, in rooms (to set rooms against)
  at?: RoomKind;               // the kind of room it ended in (where runs are lost; missing: between rooms, or a record from before 2026-11-23)
  gold: number;                // gold picked up (fights, chests, sacks: run.got)
  spent?: number;              // gold spent inside, and from selling (missing = none)
  sold?: number;
};
export function runRecord(run: DungeonRun, now = Date.now()): RunRecord {
  const won = run.status === "cleared" || wonAtTop(run);
  const gold = (run.got ?? []).reduce((n, g) => n + ("drop" in g && g.drop.dropType === "reward" && g.drop.rewardKind === "resource" ? g.drop.amount ?? 0 : 0), 0);
  return {
    d: dungeonOf(run), ...(run.walk ? { walk: true as const } : {}), end: new Date(now).toISOString(),
    mins: Math.max(0, Math.round((now - Date.parse(run.startedAt)) / 60000)) || 0,
    out: won ? "won" : run.status === "dead" ? "dead" : "retreated",
    rooms: new Set(run.path).size, cleared: run.cleared.length, route: run.map?.start && Number.isFinite(routeLength(run.map)) ? routeLength(run.map) : 0, gold,
    ...(run.current ? { at: run.current.kind } : {}), ...(run.spent ? { spent: run.spent } : {}), ...(run.sold ? { sold: run.sold } : {}),
  };
}

// Dungeon Crawling (walking it yourself: walkRun.ts) is built for these so far; the rest are Speed Scroll only.
export const CRAWLABLE: DungeonId[] = [0, 1, 2, 4, 3]; // (the Abyss since 2026-12-09)
// Speed Scroll opens for a dungeon once you've beaten it crawling (the user, 2026-11-14), at the same
// fee. Those that can't be crawled yet are Speed Scroll only, so always open.
export const scrollOpen = (d: DungeonId, meta: DungeonMeta) => !CRAWLABLE.includes(d) || !!meta.walkClears?.includes(d);
// The Speed Scroll is shut for now (the user, 2026-12-02: "I'll make it a mini game or something, but
// don't make it possible to play"): the entrance has no toggle, so every run is walked. Its code stays,
// so a scroll run already under way in a save still plays to its end.
export const SPEED_SCROLL_OPEN = false;

// ── The healing pool (in the Den) ──────────────────────────────────
// Hurt creatures heal slowly in real time, on one clock for everyone: it
// keeps ticking whatever you're doing (a run in progress included). The
// creatures out on a run come home with their wounds from the run instead
// (endRun). Upgrades will come later; each level heals faster.
export const POOL_LEVELS = [
  { name: "Soggy cave pool", healPerHour: 0.25, desc: "A murky puddle in the rock. It heals, slowly." },
];
// Testing shortcut: everyone's back to full health as soon as you're home,
// instead of waiting on the pool. Turn off to bring the pool's slow healing back.
export const HEAL_AT_HOME = true;
// …except these dungeons, whose wounds come home with you to heal in the pool (the user, 2026-12-09: the Abyss, decision 15's
// plan). A creature hurt there stays hurt till the pool or a potion mends it; one that goes on another dungeon's run comes
// home from that at full health, as everyone does.
export const WOUNDS_HOME: DungeonId[] = [3];
export const poolLevel = (meta: DungeonMeta) => POOL_LEVELS[Math.min(POOL_LEVELS.length, Math.max(1, meta.poolLevel ?? 1)) - 1];

// Heal the injured for the time since the pool last ran. A creature at
// full health leaves the list.
export function soak(meta: DungeonMeta, now = Date.now()): DungeonMeta {
  const last = meta.soakedAt ? Date.parse(meta.soakedAt) : now;
  const hours = Math.max(0, (now - last) / 3_600_000);
  const rate = poolLevel(meta).healPerHour;
  const injuries: Record<string, number> = {};
  for (const [id, hp] of Object.entries(meta.injuries)) {
    const healed = hp + rate * hours;
    if (healed < 1) injuries[id] = healed;
  }
  return { ...meta, injuries, soakedAt: new Date(now).toISOString() };
}

// How long until a creature at this share of HP is back to full.
export const hoursToFull = (meta: DungeonMeta, hp: number) => Math.max(0, (1 - hp) / poolLevel(meta).healPerHour);

// held: the run can't be played here, so it's kept exactly as stored (docs/world-spec.md §7, forward
// compatibility): "newer", saved by a newer world version (lib/world/version.ts); "damaged", its
// placements can't be made (lib/world/migrate.ts). Never saved itself.
export type DungeonSave = { meta: DungeonMeta; run: DungeonRun | null; held?: "newer" | "damaged" };

// Part of the player's one save (lib/save.ts), in its own field. On the Trials' page (/trials), the Trials' stage run
// instead (lib/trials/progress.ts TRIAL_RUN_FIELD): the same shape, so the Labyrinth's screen plays it unchanged and
// never touches the Labyrinth's own run, bag or injuries.
const LAB_FIELD = "labyrinth";
export const TRIAL_RUN_FIELD = "trialRun";
export const onTrialsPage = () => typeof window !== "undefined" && /^\/trials(\.html|\/index\.html)?\/?$/.test(window.location?.pathname ?? "");
const fieldNow = () => (onTrialsPage() ? TRIAL_RUN_FIELD : LAB_FIELD);
const EMPTY: DungeonSave = { meta: { runs: 0, clears: 0, injuries: {}, bag: [] }, run: null };

export function loadDungeon(): DungeonSave {
  if (typeof window === "undefined") return EMPTY;
  try {
    const parsed = readSave()[fieldNow()] as Partial<DungeonSave> | undefined;
    if (!parsed || typeof parsed !== "object" || !parsed.meta) return EMPTY;
    const loaded: DungeonSave = { meta: { ...EMPTY.meta, ...parsed.meta }, run: parsed.run ?? null };
    const soaked = soak(loaded.meta);
    // (Wounds were cleared on every load while everyone came home at full health; now the Abyss's come home and are kept.
    // Once, on a save from before, any old ones are cleared: woundsKept.)
    const save: DungeonSave = { ...loaded, meta: HEAL_AT_HOME && !soaked.woundsKept ? { ...soaked, injuries: {}, woundsKept: true } : soaked };
    // A run from a newer version of the game: handed back as stored, not to be played or ended here.
    if (unsupportedRun(save.run)) return { ...save, held: "newer" };
    // A run from before the map (hidden doors) can't carry on: the party comes home.
    if (save.run && !save.run.map?.start) return endRun({ ...save, run: { ...save.run, status: "retreated" } });
    return save.run ? { ...save, run: retireRunCodexes(save.run) } : save;
  } catch {
    return EMPTY;
  }
}

// A run under way when the plain moves were retired (2026-11-12, decision 40): a librarian's
// codexes for sale, and codexes lying in its rooms' chests and sacks, of a retired move become
// codexes of the same rarity (the same ones every time: seeded by the run and the move), as the
// ones in your storage do. Unchanged if there are none.
export function retireRunCodexes(run: DungeonRun): DungeonRun {
  const now = (n: string) => (isRetiredMove(n) ? retiredCodexMove(n, `${run.id}:${n}`) : n);
  const fixRoom = (r: Room | null | undefined): Room | null | undefined => {
    if (!r) return r;
    const offers = r.offers?.some(isRetiredMove) ? [...new Set(r.offers.map(now))] : r.offers;
    const bought = r.bought?.some(isRetiredMove) ? r.bought.map(now) : r.bought;
    const old = (x: SackItem) => { const m = "gear" in x ? (x.gear as { codexMove?: string }).codexMove : undefined; return m && isRetiredMove(m) ? m : undefined; };
    const sack = r.sack?.some(old)
      ? r.sack.map((x) => { const m = old(x); return m && "gear" in x ? { gear: { ...codexDrop(now(m)), id: x.gear.id } } : x; })
      : r.sack;
    return offers === r.offers && bought === r.bought && sack === r.sack ? r : { ...r, offers, bought, sack };
  };
  const current = fixRoom(run.current) ?? null;
  const rooms = run.walk && Object.fromEntries(Object.entries(run.walk.rooms).map(([id, r]) => [id, fixRoom(r)!]));
  const walkChanged = !!run.walk && Object.entries(rooms!).some(([id, r]) => r !== run.walk!.rooms[id]);
  if (current === run.current && !walkChanged) return run;
  return { ...run, current, ...(walkChanged ? { walk: { ...run.walk!, rooms: rooms! } } : {}) };
}

// Never over a run from a newer version of the game: whatever this copy of the game
// does, the stored run is kept exactly as it is, and only the rest is written.
export function saveDungeon(save: DungeonSave) {
  const next: DungeonSave = { ...save, run: stampWon(save.run) };
  delete next.held;
  const field = fieldNow(), stored = (readSave()[field] as Partial<DungeonSave> | undefined)?.run;
  writeSaveField(field, unsupportedRun(stored) ? { ...next, run: stored } : next);
}

// Until you first beat the Cyclops, everyone comes home from a run at full
// health (Klutz patches them up). After that, wounds come home with you and
// heal at the pool.
export const freeHealing = (meta: DungeonMeta, dungeon: DungeonId = 1) => (HEAL_AT_HOME && !WOUNDS_HOME.includes(dungeon)) || meta.clears === 0;

// A potion from the bag given to a creature soaking in the pool (the user, 2026-12-09): its heal (HP) on top of what it has,
// as a share of its max HP; mended to full, it leaves the pool. Nothing if it isn't hurt or the bag hasn't one.
export function drinkInPool(meta: DungeonMeta, id: string, key: PotionKey, maxHp: number): DungeonMeta {
  const hp = meta.injuries[id], bag = meta.bag ?? [], at = bag.indexOf(key);
  if (hp === undefined || at < 0 || maxHp <= 0) return meta;
  const mended = Math.min(1, hp + potionHeal(key, maxHp) / maxHp), injuries = { ...meta.injuries };
  if (mended >= 1) delete injuries[id];
  else injuries[id] = mended;
  return { ...meta, injuries, bag: bag.filter((_, i) => i !== at) };
}

// A clear's time runs from going in to the boss falling (the user, 2026-12-02: the Wins leaderboards show
// each player's record), so the haul and the walk home don't count. Every save after the boss falls
// goes through saveDungeon, which stamps the moment it first sees the run won.
export const stampWon = (run: DungeonRun | null, now = Date.now()): DungeonRun | null =>
  run && !run.wonAt && (run.status === "cleared" || wonAtTop(run)) ? { ...run, wonAt: new Date(now).toISOString() } : run;
// The clear's time in seconds (a run won without a stamp: to its end).
export const clearSeconds = (run: DungeonRun, now = Date.now()) =>
  Math.max(1, Math.round(((run.wonAt ? Date.parse(run.wonAt) : now) - Date.parse(run.startedAt)) / 1000) || 1);
function bestClear(meta: DungeonMeta, run: DungeonRun, now: number): DungeonMeta {
  const d = dungeonOf(run), secs = clearSeconds(run, now), was = meta.best?.[d];
  return was !== undefined && was <= secs ? meta : { ...meta, best: { ...meta.best, [d]: secs } };
}

// The run is over (any way): bring the hurt creatures home.
export function endRun(save0: DungeonSave, now = Date.now()): DungeonSave {
  const run = save0.run;
  if (!run) return save0;
  // The pool catches up first (everyone left at home has been healing all along). A vending machine's
  // trinkets were this run's only: out of the bag they go (lib/dungeon/vend.ts).
  const meta = dropTrinkets(soak(save0.meta, now));
  const save: DungeonSave = { ...save0, meta: { ...meta, history: [...(meta.history ?? []), runRecord(run, now)].slice(-RUN_HISTORY) } };
  const injuries = { ...save.meta.injuries };
  const healed = freeHealing(save.meta, dungeonOf(run));
  for (const id of run.party) {
    if (!healed && (run.hp[id] ?? 1) < 1) injuries[id] = run.hp[id];
    else delete injuries[id];
  }
  const cleared = run.status === "cleared" || wonAtTop(run);
  // (Beaten walking: Speed Scroll opens for it, scrollOpen.)
  if (cleared && run.walk && !save.meta.walkClears?.includes(dungeonOf(run))) save.meta = { ...save.meta, walkClears: [...(save.meta.walkClears ?? []), dungeonOf(run)] };
  if (cleared) save.meta = bestClear(save.meta, run, now);
  if (dungeonOf(run) === 0) {
    return { meta: { ...save.meta, injuries, campClears: (save.meta.campClears ?? 0) + (cleared ? 1 : 0) }, run: null };
  }
  if (dungeonOf(run) === 2) {
    return { meta: { ...save.meta, injuries, deepClears: (save.meta.deepClears ?? 0) + (cleared ? 1 : 0) }, run: null };
  }
  if (dungeonOf(run) === 4) {
    return { meta: { ...save.meta, injuries, minoClears: (save.meta.minoClears ?? 0) + (cleared ? 1 : 0) }, run: null };
  }
  if (dungeonOf(run) === 3) {
    return { meta: { ...save.meta, injuries, abyssClears: (save.meta.abyssClears ?? 0) + (cleared ? 1 : 0) }, run: null };
  }
  return {
    meta: {
      ...save.meta, injuries,
      clears: save.meta.clears + (cleared ? 1 : 0),
      firstClearRun: save.meta.firstClearRun ?? (cleared ? run.runNumber : undefined),
    },
    run: null,
  };
}

// "Reset Player": dungeon progress goes too (runs, clears, injuries, any run in progress).
export function clearDungeon() {
  writeSaveField(LAB_FIELD, undefined);
  writeSaveField(TRIAL_RUN_FIELD, undefined);
  writeSaveField("trials", undefined); // (the Trials' progress: lib/trials/progress.ts)
}
