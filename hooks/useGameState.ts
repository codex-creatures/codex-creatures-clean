// hooks/useGameState.ts
import { useEffect, useMemo, useRef, useState } from "react";
import { codexTooLow } from "@/lib/creatures/codexLevel";
import { gearTooLow } from "@/lib/items/gearLevel";
import type { Drop } from "@/lib/types";
import { ARMOR_SLOTS, type ArmorSlot } from "@/lib/items/armor";
import { isRewardDrop, isItemDrop, isCreatureDrop, isCardDrop, isSellableItem } from "@/lib/types";
import type { CreatureOrItemDrop } from "@/lib/types";
import { canSellWorn, computeSellGold } from "@/lib/items/economy/sell";
import { ownedSpecies, ownedCreatureSpecies, getStatCapForDrop } from "@/lib/items/gameHelpers";
import { clearBattles } from "@/lib/battleHistory";
import { defaultMoveNames, findCreatureTemplate, isRetiredMove, KLUTZ, renamedMove, replaceRetired, REUSED_NAMES, REUSED_NAMES_2026_11, MOVE_SET, RENAMED_ONCE, type CreatureProficiency, type CreatureTemplate } from "@/lib/creatures/creatureData";
import { summonFromCards, CARD_ROLL_V, ROLL_V2_FROM } from "@/lib/creatures/summon";
import { evenRollLike, isEvenRoll, rollProficiency } from "@/lib/creatures/creatureRoll";
import { findPrice, isSellableConsumable } from "@/lib/scanReveal";
import { clearDungeon, loadDungeon, saveDungeon, altarMended, gearEntry, gearIdOf, lootIdOf, codexPrice, codexSellPrice, onBindle, bagSize, wareDrop, BACKPACK, BAG_MAX, POTIONS, potionHeal, type Ware } from "@/lib/dungeon/run";
import { codexDrop, potionDrop, retiredCodexMove, scrollDesc } from "@/lib/drops";
import type { Rarity } from "@/lib/items/budgets";
import { collectKlutz, klutzGainXp, klutzProficiency, recallKlutz, respecKlutz, giveKlutzStone, spendPoints, respecCost, sendKlutz as sendKlutzOut, sendBlock, klutzStatus, drinkPotion, destCost, spendSkill, canPickTrait, pickTrait, selectiveOpen, cageFilterOpen, chestUpgradePrice, repairShack, NEW_KLUTZ, SHACK_REPAIR, packSize, PACK_TRAIT, PACK_MAX, type KlutzState, type KlutzDest, type SkillKey, type TraitKey, type BossClears, type SendBlock } from "@/lib/klutz";
import { NEW_QUEST, klutzHelping, skipTutorial, type QuestState } from "@/lib/quest";
import { endTour } from "@/lib/tour";
import { canReroll, reroll, rerollCost, REROLL_ESSENCE } from "@/lib/enchantress";
import { setGem, tradeGems } from "@/lib/items/gems";
import type { EnchantKey } from "@/lib/items/enchantments";
import { VISITORS, tavernVisitors, guestOf, tavernNow, upgradeVisitor, blast, forceOpen, callVisitor, buyFromVisitor, clearTavern, loadTavern, materialOffer, merchantCalls, summonVisitor, SUMMON_PRICE, type Visitor, repair, tavernPlan, tavernQuestDue, tavernSellables, updateTavern, type TavernQuest } from "@/lib/tavern";
import { clearDaily, countDaily } from "@/lib/daily";
import { clearChallenge } from "@/lib/challenge";
import { clearCampaign, countCampaign, loadCampaign } from "@/lib/campaign";
import { fighterFor, pruneMoves, retireLearned, retireMoves, upgradeMoveSet, upgradePcts, upgradeStyle, wipeReusedNames } from "@/lib/creatures/instance";
import { cleanNick } from "@/lib/creatures/nickname";
import { addXp, addPlayerXp, clampLevel, scrollXp, scrollKind, SCROLLS, type Progress } from "@/lib/creatures/levels";
import { rarityAfter, stepsOf } from "@/lib/creatures/ascendStats";
import { ascend, ritualProblem } from "@/lib/creatures/ascend";
import { collectorCreatures, creaturePrice, tradeUpCard } from "@/lib/collector";
import { buildPit, buildSlots, claimPlans, hasPit, logTrained, pitRate, pitSlots, restartTraining, startTraining, stopTraining, traineeOf, trainees, training, trainingIds } from "@/lib/trainingPit";
import { starterCreature } from "@/lib/creatures/starter";
import { builtFrom, wantedPlans as wantedOf } from "@/lib/items/plans";
import { SCHEMATICS, STORAGE_PLANS, STORAGE_TIER, MATERIAL_KEYS, BOOKCASE_CROOKED_COST, isStoragePlan, shelfFromOld, bookcaseSize, cageSize, canAfford, addMaterials, countMaterial, materialDrop, type MaterialKey, type Materials, type SchematicKey } from "@/lib/items/materials";

// Klutz is your helper, not one of your creatures (lib/klutz.ts). This
// stand-in drop is what his gear and moves are stored under (equipment
// keyed by KLUTZ_DROP_ID) and what the creature window shows for him.
export const KLUTZ_DROP_ID = "klutz-companion";
export type LevelUp = { id: string; name: string; from: number; to: number };
// His level, XP and spent % points live in KlutzState (lib/klutz.ts); he starts at level 1.
export function klutzDrop(level = 1, xp = 0, points?: KlutzState["points"], learned?: string[], soulStone?: KlutzState["soulStone"]): CreatureOrItemDrop {
  return {
    id: KLUTZ_DROP_ID, barcode: "", dropType: "creature", creatureId: KLUTZ.id,
    rarity: KLUTZ.rarity, roll: 0, name: KLUTZ.name, desc: KLUTZ.flavour, level, xp,
    proficiency: klutzProficiency(points), learned, soulStone: soulStone ?? null,
    createdAt: new Date().toISOString(),
  };
}
const isKlutz = (d: Drop) => isCreatureDrop(d) && d.creatureId === KLUTZ.id;

import { readSave, writeMainSave } from "@/lib/save";
import { clearPlayTime } from "@/lib/playTime";
import { discoveredItemKeys, itemDiscoveryKey } from "@/lib/items/discovery";
import { fitInBoxes, forFullBox, boxTier, buildBox, roomFor, storageFromOld, STORAGE_V, type CappedBox } from "@/lib/items/storage";
import { setStoneIn, soulStoneOf, seeded } from "@/lib/creatures/soulStones";
import { readTeams, toggleInTeam, keepOwned, type Teams } from "@/lib/teams";
import { readPvpTeams, togglePvpTeam, type PvpTeams } from "@/lib/pvp/teams";
import { scanCharges, spendScan, type ScanCharges } from "@/lib/scanCharges";
import { countSeasonScan, readSeason, turnSeason, type SeasonState } from "@/lib/registrySeason";
import { NEW_FIRST_SCANS, calibrating, firstScansLeft, readFirstScans, spendFirstScan, type FirstScans } from "@/lib/firstScans";
export const RECENT_SCANS = 10; // how many recent scan drops the altar remembers
export const CACHE_LIMIT = 9;   // Code Caches the altar can hold (Storage mode): its 3×3 window
// Scanning: "loot" opens each scan's Code Cache straight away; "store"
// keeps them at the altar to open when you like.
export type ScanMode = "loot" | "store";
// A new player loots, unless they start offline (then their scans keep for later).
export const defaultScanMode = (): ScanMode => (typeof navigator !== "undefined" && navigator.onLine === false ? "store" : "loot");
// How often the tavern checks its clock (a new half hour, a stay ending) while a page is open.
export const TAVERN_TICK_MS = 30_000;
export const SCAN_TIP_DEATHS = 3; // Labyrinth deaths in a row, without a scan, before Klutz suggests scanning

// What a creature has equipped — inventory drop ids — plus its 4 move slots
// (move names; missing = the creature's default moves).
export type Loadout = { weaponId?: string; helmetId?: string; chestId?: string; legsId?: string; moves?: string[] };
export type EquipSlot = "weapon" | ArmorSlot;

// Where each slot's item id lives in a loadout.
export const SLOT_FIELD: Record<EquipSlot, "weaponId" | "helmetId" | "chestId" | "legsId"> = {
  weapon: "weaponId", helmet: "helmetId", chest: "chestId", legs: "legsId",
};
export const EQUIP_SLOTS: EquipSlot[] = ["weapon", ...ARMOR_SLOTS];

// The armour pieces in a loadout (helmet, chest, legs), looked up by id.
export function armorPieces<T>(l: Loadout | undefined, find: (id: string) => T | undefined): (T | undefined)[] {
  return ARMOR_SLOTS.map((s) => { const id = l?.[SLOT_FIELD[s]]; return id ? find(id) : undefined; });
}

type SaveState = {
  gold: number;
  moveSet?: number;                    // MOVE_SET once the one-time move renames have been read (Barrage → Bombard, 2026-12-05: RENAMED_ONCE)
  inventory: Drop[];
  scanCounts: Record<string, number>;
  favoriteIds?: string[];
  equipment?: Record<string, Loadout>; // creature drop id → loadout
  recentScans?: string[];              // drop ids of your last scans, newest first
  caged?: Drop[];                      // creatures waiting in the Den's cage (tap to free them)
  klutz?: KlutzState;                  // your helper: his health and any expedition
  quest?: QuestState;                  // the first quest (lib/quest.ts)
  seen?: string[];                     // creature ids you've come across (the Bestiary fills in as you explore)
  deathsSinceScan?: number;            // Labyrinth runs lost in a row without scanning a barcode
  scanMode?: ScanMode;                 // Looting or Storage
  caches?: Drop[];                     // Code Caches waiting at the altar (Storage mode): what each holds
  sealed?: string[];                   // barcodes scanned with the global registry out of reach: sealed Code Caches, opened once online
  crate?: Drop[];                      // Klutz's crate: gear he brought home, to keep or sell
  scanTipRead?: boolean;               // …and you've heard Klutz's tip about it
  nameTipRead?: boolean;               // Klutz's tip to name your first creature has been seen (or one's been named)
  player?: Progress;                   // your own level and XP (it decides what you can find when you scan)
  bookcase?: number;                   // (before 2026-11-20) the bookcase's level: read once into shelf (shelfFromOld)
  shelf?: number;                      // the bookcase's stage (1: the old shelf; lib/items/materials.ts BOOKCASE_STAGES)
  cage?: number;                       // the cage's level (1: holds one; lib/items/materials.ts CAGE_LEVELS)
  materials?: Materials;               // your materials at home: a tally, like gold
  storage?: CappedBox[];               // chest boxes built bigger (storage schematics; lib/items/storage.ts)
  storageV?: number;                   // STORAGE_V: storage counts the boxes' stages (missing: an older save's, storageFromOld)
  found?: string[];                    // kinds of item you've ever had (lib/items/discovery.ts)
  owned?: string[];                    // creature species you've ever owned, let go or not (ownedSpecies)
  ownedCreatures?: string[];           // …of those, the ones owned as a creature, not just cards (ownedCreatureSpecies)
  teams?: string[][];                  // the Labyrinth's saved line-ups (lib/teams.ts)
  pvpTeams?: string[][];               // line-ups saved at the PvP portal (lib/pvp/teams.ts)
  scanCharges?: ScanCharges;           // new barcodes you can scan, stored (lib/scanCharges.ts; missing: full)
  firstScans?: FirstScans;             // a new game's first scans and calibration (lib/firstScans.ts; missing: none)
  registrySeason?: number;             // the barcode season this save is in (lib/registrySeason.ts; missing: 0)
  seasonScans?: Record<string, number>;// barcodes scanned this season, which decide a rescan (missing: scanCounts)
  seasonNews?: number;                 // a new season's news not yet seen ("The Labyrinth has shifted"; missing: none)
};

// A new player's first creature (a Lv 3 Rare): lib/creatures/starter.ts.
export { starterCreature, STARTER_LEVEL } from "@/lib/creatures/starter";

// Also used read-only by the battle and dungeon screens. raw: another save slot's game, as stored (read, never written:
// /lab/brood fights with a parked slot's team).
export function loadSave(raw?: Record<string, unknown>): SaveState | null {
  if (typeof window === "undefined") return null;
  let parsed: Record<string, unknown> = {};
  try {
    parsed = raw ? structuredClone(raw) : readSave();
  } catch {}
  const obj = (v: unknown) => (v && typeof v === "object" ? v : {});
  // Klutz used to be one of your creatures; older saves drop him (his gear
  // stays on him: it's stored under KLUTZ_DROP_ID).
  const inventory: Drop[] = (Array.isArray(parsed.inventory) ? parsed.inventory : []).filter((d: Drop) => !isKlutz(d));
  const favoriteIds: string[] = (Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : []).filter((id: string) => id !== KLUTZ_DROP_ID);
  // Creatures and cards show their species' current rarity, name and
  // description (some species changed tier when races arrived; the Cave Bat
  // became the Cave Goblin).
  // Soul stones (lib/creatures/soulStones.ts): one from before them gets its
  // roll now (the same one every time: seeded by its id), and the old
  // abilities they replaced are dropped. One from before the 3 starting
  // moves goes back to them (upgradeMoveSet), its move slots cleared.
  const equipment = obj(parsed.equipment) as Record<string, Loadout>;
  const caged: Drop[] = Array.isArray(parsed.caged) ? parsed.caged : [starterCreature()];
  const caches: Drop[] = Array.isArray(parsed.caches) ? parsed.caches : [];
  // A save from before 2026-12-05 has the Humanoid race move as "Barrage": it's Bombard now, and Barrage is a new
  // codex, so the rename is read once (RENAMED_ONCE), in move slots, learned lists, codexes and discoveries.
  const renameOnce = parsed.moveSet === MOVE_SET ? (n: string) => n : (n: string) => RENAMED_ONCE[n] ?? n;
  const renamedList = (names?: string[]) => (names ? [...new Set(names.map(renameOnce))] : names);
  // A scroll named by its kind (the 400 XP one was "Tattered XP Scroll" till 2026-12-16: now an Experience Scroll).
  for (const d of inventory) if (d.dropType === "item" && (d as CreatureOrItemDrop).scroll) {
    const sc = d as CreatureOrItemDrop, k = scrollKind(sc);
    Object.assign(sc, { scroll: k, name: SCROLLS[k].name, rarity: SCROLLS[k].rarity, desc: scrollDesc(k) });
  }
  // A card from before the even birth roll (2026-12-21) is re-rolled with it, once (the user: "no one tracks them"), and so is
  // a creature born with the uneven roll of 2026-12-18 (the user, 2026-12-21: "fix and reroll"). Older creatures are moved
  // onto it below, once their %s are up to date. Seeded on the card or creature, so every device makes the same roll.
  const rerollBirth = (d: Drop) => {
    const c = d as CreatureOrItemDrop;
    if (c.rollV === CARD_ROLL_V) return false;
    return isCardDrop(d) || (isCreatureDrop(d) && !!c.createdAt && c.createdAt >= ROLL_V2_FROM);
  };
  for (const d of [...inventory, ...caged, ...caches]) if (rerollBirth(d)) {
    const c = d as CreatureOrItemDrop, t = findCreatureTemplate(c.creatureId, c.name);
    if (t) Object.assign(c, { proficiency: rollProficiency(t.proficiency, seeded(`card-roll|${c.id}`)), rollV: CARD_ROLL_V });
  }
  // A creature still on the old roll (born before 2026-12-17), or one Klutz brought home with its foe's old roll marked as the
  // even one (till 2026-12-24: no barcode, born since, %s the even roll couldn't have made), gets an even roll in its old
  // roll's image, once (the user, 2026-12-25: option B, evenRollLike).
  const onOldRoll = (c: CreatureOrItemDrop, t: CreatureTemplate) => c.dropType === "creature" && !!c.proficiency && (c.rollV !== CARD_ROLL_V
    || (!c.barcode && !!c.createdAt && c.createdAt >= ROLL_V2_FROM && !isEvenRoll(t.proficiency, c.proficiency)));
  for (const d of [...inventory, ...caged, ...caches]) {
    if (!isCreatureDrop(d) && !isCardDrop(d)) continue;
    const c = d as CreatureOrItemDrop & { ability?: unknown };
    const t = findCreatureTemplate(c.creatureId, c.name);
    // (An ascended creature's rarity is its species' plus its steps: lib/creatures/ascendStats.ts. Cards never climb.)
    if (t) {
      if (c.dropType === "creature" && c.ascended) c.ascended = stepsOf(t, c.ascended) || undefined; else delete c.ascended;
      c.rarity = rarityAfter(t, c.ascended); c.name = (c.dropType === "creature" && c.nick) || t.name; c.desc = t.flavour; // (its own name, if you gave it one)
    }
    c.soulStone = soulStoneOf(c, t);
    delete c.ability;
    if (upgradeMoveSet(c, t) && equipment[c.id]?.moves) equipment[c.id] = { ...equipment[c.id], moves: undefined };
    upgradePcts(c, t); // (before the style move, which sets a restyled one's attack %s outright)
    if (upgradeStyle(c, t) && equipment[c.id]?.moves) equipment[c.id] = { ...equipment[c.id], moves: undefined };
    if (t && onOldRoll(c, t)) Object.assign(c, { proficiency: evenRollLike(t.proficiency, c.proficiency!, seeded(`old-roll|${c.id}`)), rollV: CARD_ROLL_V });
    if (c.learned) c.learned = retireLearned(c.learned);
    c.moves = renamedList(c.moves); c.learned = renamedList(c.learned);
    if (equipment[c.id]?.moves) equipment[c.id] = { ...equipment[c.id], moves: renamedList(equipment[c.id].moves) };
    // The retired plain moves (2026-11-12): each one's closest core move.
    if (t) {
      c.moves = retireMoves(c.moves, t);
      const eq = equipment[c.id];
      if (eq?.moves) equipment[c.id] = { ...eq, moves: retireMoves(eq.moves, t) };
      // An old Smite or Ambush (the names now the 2026-11 codex moves'): wiped once.
      if (wipeReusedNames(c, t) && equipment[c.id]?.moves) equipment[c.id] = { ...equipment[c.id], moves: undefined };
      // Every move it knows is in its slots (the user, 2026-11-24): the rest are cut away.
      if (c.dropType === "creature") pruneMoves(c, equipment[c.id]?.moves, t);
    }
  }
  // Codexes of a renamed move (RENAMED_MOVES) carry its new name, and an old
  // Impale codex (that move was retired, 2026-10-27) is the new Impale's.
  for (const d of [...inventory, ...caches, ...(Array.isArray(parsed.crate) ? parsed.crate as Drop[] : [])]) {
    const x = d as CreatureOrItemDrop;
    if (x.codexMove && renameOnce(x.codexMove) !== x.codexMove) Object.assign(x, codexDrop(renameOnce(x.codexMove), x.barcode), { id: x.id, createdAt: x.createdAt });
    if (x.codexMove && (renamedMove(x.codexMove) !== x.codexMove || (x.codexMove === "Impale" && x.rarity !== "epic"))) Object.assign(x, codexDrop(renamedMove(x.codexMove), x.barcode), { id: x.id, createdAt: x.createdAt });
    // A codex of a retired plain move (2026-11-12) becomes one of the same rarity.
    if (x.codexMove && isRetiredMove(x.codexMove)) Object.assign(x, codexDrop(retiredCodexMove(x.codexMove, x.id), x.barcode), { id: x.id, createdAt: x.createdAt });
  }
  // Klutz can't use the new Blink, so his old one is Quickcast too.
  const klutz = obj(parsed.klutz) as KlutzState;
  if (klutz.learned) klutz.learned = renamedList(retireLearned(klutz.learned));
  const kl = equipment[KLUTZ_DROP_ID];
  if (kl?.moves) equipment[KLUTZ_DROP_ID] = { ...kl, moves: retireMoves(kl.moves.map((n) => renameOnce(renamedMove(n))), KLUTZ) };
  // (Klutz can't learn the new Smite or Ambush, so any he has is an old one.)
  const klutzReused = parsed.moveSet === MOVE_SET ? REUSED_NAMES_2026_11 : REUSED_NAMES; // (the 2026-12 names: wiped from him once, by moveSet)
  if (klutz.learned) klutz.learned = klutz.learned.filter((n) => !(n in klutzReused));
  const kl2 = equipment[KLUTZ_DROP_ID];
  if (kl2?.moves?.some((n) => n in klutzReused)) equipment[KLUTZ_DROP_ID] = { ...kl2, moves: replaceRetired(KLUTZ, kl2.moves, klutzReused) };
  // Klutz too knows only the moves in his slots (2026-11-24).
  const klutzSlots = equipment[KLUTZ_DROP_ID]?.moves ?? defaultMoveNames(KLUTZ);
  if (klutz.learned) klutz.learned = klutz.learned.filter((n) => klutzSlots.includes(n));
  return {
    gold:       typeof parsed.gold === "number" ? parsed.gold : 0,
    inventory,
    scanCounts: obj(parsed.scanCounts) as Record<string, number>,
    favoriteIds,
    equipment,
    recentScans: Array.isArray(parsed.recentScans) ? parsed.recentScans : [],
    // A save from before the cage gets the starter waiting in it once.
    caged,
    klutz,
    quest: parsed.quest && typeof parsed.quest === "object" ? (parsed.quest as QuestState) : { ...NEW_QUEST },
    seen: Array.isArray(parsed.seen) ? parsed.seen : [],
    deathsSinceScan: typeof parsed.deathsSinceScan === "number" ? parsed.deathsSinceScan : 0,
    scanTipRead: parsed.scanTipRead === true,
    nameTipRead: parsed.nameTipRead === true,
    player: parsed.player && typeof parsed.player === "object" ? (parsed.player as Progress) : { level: 1, xp: 0 },
    scanMode: parsed.scanMode === "store" || parsed.scanMode === "loot" ? parsed.scanMode : defaultScanMode(),
    caches,
    sealed: Array.isArray(parsed.sealed) ? parsed.sealed.filter((c: unknown) => typeof c === "string") : [],
    crate: Array.isArray(parsed.crate) ? parsed.crate : [],
    // (A new game starts on the old shelf; a save from before the stages lands on the one at or above its size.)
    shelf: typeof parsed.shelf === "number" ? parsed.shelf : parsed.inventory === undefined && parsed.scanCounts === undefined ? 1 : shelfFromOld(parsed.bookcase),
    cage: typeof parsed.cage === "number" ? parsed.cage : 1,
    materials: obj(parsed.materials) as Materials,
    storage: !Array.isArray(parsed.storage) ? [] : parsed.storageV === STORAGE_V ? parsed.storage : storageFromOld(parsed.storage),
    teams: readTeams(parsed.teams),
    pvpTeams: readPvpTeams(parsed.pvpTeams),
    scanCharges: parsed.scanCharges && typeof parsed.scanCharges === "object" ? (parsed.scanCharges as ScanCharges) : undefined,
    // (No game in the save at all, a new player or Settings → Start new game: a new game's first scans. A save from
    // before them, with a game in it, has none. It read as none for a new game too, till 2026-11-20.)
    firstScans: parsed.inventory === undefined && parsed.scanCounts === undefined ? { ...NEW_FIRST_SCANS } : readFirstScans(parsed.firstScans),
    ...(() => { const se = readSeason(parsed); return { registrySeason: se.season, seasonScans: se.scans, ...(se.news !== undefined ? { seasonNews: se.news } : {}) }; })(),
    owned: Array.isArray(parsed.owned) ? parsed.owned.filter((c: unknown) => typeof c === "string") : [],
    ownedCreatures: Array.isArray(parsed.ownedCreatures) ? parsed.ownedCreatures.filter((c: unknown) => typeof c === "string") : [],
    found: (Array.isArray(parsed.found) ? parsed.found as string[] : []).map((k) => (k.startsWith("c:") ? `c:${renameOnce(renamedMove(k.slice(2)))}` : k)),
    moveSet: MOVE_SET,
  };
}

// The ids of the gear packed in your bag.
const packedGear = () => new Set(loadDungeon().meta.bag.map(gearIdOf).filter((x): x is string => !!x));

function safeSave(state: SaveState) {
  writeMainSave(state); // (keeps the Labyrinth's part of the save)
}

export type TabKey = "all" | "roster" | "creatures" | "cards" | "weapons" | "armor" | "materials" | "consumables" | "codexes";

export function useGameState(initialTab: TabKey = "all") {
  const [gold, setGold]               = useState(0);
  const [inventory, setInventory]     = useState<Drop[]>([]);
  const [scanCounts, setScanCounts]   = useState<Record<string, number>>({});
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [equipment, setEquipment]     = useState<Record<string, Loadout>>({});
  const [recentScanIds, setRecentScanIds] = useState<string[]>([]);
  const [caged, setCaged]             = useState<Drop[]>([]);
  const [klutz, setKlutz]             = useState<KlutzState>({});
  const [quest, setQuest]             = useState<QuestState>({ ...NEW_QUEST });
  const [tavern, setTavern]           = useState<TavernQuest>({}); // (its own save field: lib/tavern.ts)
  const [seen, setSeen]            = useState<string[]>([]);
  const [deathsSinceScan, setDeathsSinceScan] = useState(0);
  const [scanTipRead, setScanTipRead] = useState(false);
  const [nameTipRead, setNameTipRead] = useState(false);
  const [scanMode, setScanMode] = useState<ScanMode>("loot");
  const [caches, setCaches] = useState<Drop[]>([]);
  const [sealed, setSealed] = useState<string[]>([]);
  const [crate, setCrate] = useState<Drop[]>([]);
  const [player, setPlayer] = useState<Progress>({ level: 1, xp: 0 });
  const [bookcase, setBookcase] = useState(1);
  const [cage, setCage] = useState(1);
  const [storage, setStorage] = useState<CappedBox[]>([]);
  const [materials, setMaterials] = useState<Materials>({});
  const [found, setFound] = useState<string[]>([]);
  const [owned, setOwned] = useState<string[]>([]);
  const [ownedCreatures, setOwnedCreatures] = useState<string[]>([]);
  const [teams, setTeams] = useState<Teams>(() => readTeams(undefined));
  const [pvpTeams, setPvpTeams] = useState<PvpTeams>(() => readPvpTeams(undefined));
  const [charges, setCharges] = useState<ScanCharges | undefined>(undefined);
  // A new game starts with its first scans (no save yet); an old save has none.
  const [firstScans, setFirstScans] = useState<FirstScans | undefined>(NEW_FIRST_SCANS);
  const [season, setSeason] = useState<SeasonState>({ season: 0, scans: {} });
  // Gear packed in your bag (lib/dungeon/run.ts): it can't be sold.
  const [packedIds, setPackedIds] = useState<Set<string>>(new Set());
  const [lastDrop, setLastDrop]     = useState<Drop | null>(null);
  const [activeTab, setActiveTab]     = useState<TabKey>(initialTab);

  // Sell mode
  const [sellMode, setSellMode]                 = useState(false);
  const [selectedForSale, setSelectedForSale]   = useState<Set<string>>(new Set());
  const [showSellConfirm, setShowSellConfirm]   = useState(false);

  // ── Persistence ──────────────────────────────────────
  // Don't save until the load has been applied. Otherwise the first save
  // writes the empty initial state, and under StrictMode (dev) the second
  // mount-load then reads that empty save back — wiping progress on refresh.
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = loadSave(); // includes Klutz
    setInventory(saved?.inventory ?? []);
    setFavoriteIds(new Set(saved?.favoriteIds ?? []));
    if (!saved) setKlutz({ ...NEW_KLUTZ }); // (no save at all: a new game, Klutz in his shack)
    if (saved) {
      setGold(saved.gold);
      setScanCounts(saved.scanCounts);
      setEquipment(saved.equipment ?? {});
      setRecentScanIds(saved.recentScans ?? []);
      setCaged(saved.caged ?? []);
      setKlutz(saved.klutz ?? {});
      setQuest(saved.quest ?? { ...NEW_QUEST });
      setSeen(saved.seen ?? []);
      setDeathsSinceScan(saved.deathsSinceScan ?? 0);
      setScanTipRead(saved.scanTipRead ?? false);
      setNameTipRead(saved.nameTipRead ?? false);
      setScanMode(saved.scanMode ?? "loot");
      setCaches(saved.caches ?? []);
      setSealed(saved.sealed ?? []);
      setCrate(saved.crate ?? []);
      setPlayer(saved.player ?? { level: 1, xp: 0 });
      setBookcase(saved.shelf ?? 1);
      setCage(saved.cage ?? 1);
      setStorage(saved.storage ?? []);
      setMaterials(saved.materials ?? {});
      setFound(saved.found ?? []);
      setOwned(saved.owned ?? []);
      setOwnedCreatures(saved.ownedCreatures ?? []);
      setTeams(readTeams(saved.teams));
      setPvpTeams(readPvpTeams(saved.pvpTeams));
      setCharges(saved.scanCharges);
      setFirstScans(saved.firstScans);
      setSeason(readSeason(saved));
    }
    setTavern(tavernNow());
    setPackedIds(packedGear());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    safeSave({ gold, moveSet: MOVE_SET, inventory, scanCounts, favoriteIds: Array.from(favoriteIds), equipment, recentScans: recentScanIds, caged, klutz, quest, seen, deathsSinceScan, scanTipRead, nameTipRead, scanMode, caches, sealed, crate, player, shelf: bookcase, cage, storage, storageV: STORAGE_V, materials, found, owned, ownedCreatures, teams, pvpTeams, scanCharges: charges, firstScans,
      registrySeason: season.season, seasonScans: season.scans, ...(season.news !== undefined ? { seasonNews: season.news } : {}) });
  }, [season, hydrated, gold, inventory, scanCounts, favoriteIds, equipment, recentScanIds, caged, klutz, quest, seen, deathsSinceScan, scanTipRead, nameTipRead, scanMode, caches, sealed, crate, player, bookcase, cage, storage, materials, found, owned, ownedCreatures, teams, pvpTeams, charges, firstScans]);

  // ── Klutz's scanning tip ──────────────────────────────
  // Lose SCAN_TIP_DEATHS Labyrinth runs in a row without scanning a barcode
  // and Klutz has a word (a ❗ over him): go and scan for Code Caches.
  // Scanning anything resets it.
  function noteLabyrinthDeath() { setDeathsSinceScan((n) => n + 1); }
  const scanTipDue = deathsSinceScan >= SCAN_TIP_DEATHS;
  const readScanTip = () => setScanTipRead(true);

  // ── Naming a creature (the user, 2026-11-24) ──────────
  // Tap its name in its window and type one (lib/creatures/nickname.ts): it shows everywhere in place of its
  // species' name. Klutz suggests it once you've a creature and none is named yet, till you've heard him or named one.
  function renameCreature(creatureId: string, raw: string) {
    const nick = cleanNick(raw);
    setInventory((prev) => prev.map((d) => {
      if (d.id !== creatureId || !isCreatureDrop(d)) return d;
      const t = findCreatureTemplate(d.creatureId, d.name);
      const rest: CreatureOrItemDrop = { ...d }; delete rest.nick;      return { ...rest, ...(nick ? { nick } : {}), name: nick ?? t?.name ?? d.name };
    }));
    if (nick) setNameTipRead(true);
  }
  const nameTipDue = klutzHelping(quest) && inventory.some((d) => isCreatureDrop(d)) && !inventory.some((d) => isCreatureDrop(d) && !!(d as CreatureOrItemDrop).nick);
  const readNameTip = () => setNameTipRead(true);

  // ── The Bestiary: creatures you've come across ────────
  // Anything you own (or hold a card of) or have waiting in the cage counts,
  // plus anything you've fought in the Labyrinth. (What beats Klutz stays a
  // mystery: he only tells you about it.)
  // XP for your creatures (drop id → XP). Returns who levelled up.
  function gainXp(gains: Record<string, number>): LevelUp[] {
    const ups: LevelUp[] = [];
    for (const d of inventory) {
      if (!isCreatureDrop(d) || !gains[d.id]) continue;
      const from = d.level ?? 1;
      const p = addXp({ level: from, xp: d.xp ?? 0 }, gains[d.id]);
      if (p.level > from) ups.push({ id: d.id, name: d.name, from, to: p.level });
    }
    setInventory((prev) => prev.map((d) => {
      if (!isCreatureDrop(d) || !gains[d.id]) return d;
      const p = addXp({ level: d.level ?? 1, xp: d.xp ?? 0 }, gains[d.id]);
      return { ...d, level: p.level, xp: p.xp };
    }));
    return ups;
  }

  // XP for you, the explorer. Returns your new level if you went up.
  function gainPlayerXp(n: number): number | null {
    const p = addPlayerXp(player, n);
    setPlayer({ level: p.level, xp: p.xp });
    return p.gained > 0 ? p.level : null;
  }

  // Read an XP scroll on a creature or on Klutz (its scrollXp); the scroll is used up.
  function readScroll(targetId: string, scrollId: string): LevelUp | null {
    const scroll = inventory.find((d) => d.id === scrollId);
    if (!scroll || scroll.dropType !== "item" || !scroll.scroll) return null;
    setInventory((prev) => prev.filter((d) => d.id !== scrollId));
    if (targetId === KLUTZ_DROP_ID) {
      const r = klutzGainXp(klutz, scrollXp(scroll));
      setKlutz((k) => klutzGainXp(k, scrollXp(scroll)).state);
      return r.to > r.from ? { id: KLUTZ_DROP_ID, name: "Klutz", from: r.from, to: r.to } : null;
    }
    return gainXp({ [targetId]: scrollXp(scroll) + bankTraining(targetId) })[0] ?? null;
  }

  // ── The Sparring / Training Pit (lib/trainingPit.ts) ─────────────
  // What a creature in the pit has earned so far (0 for anyone not in it).
  function trainingEarned(id: string): number {
    const t = loadTavern(), in_ = hasPit(t) ? traineeOf(t, id) : undefined;
    const d = inventory.find((x) => x.id === id);
    if (!in_ || !d || !isCreatureDrop(d)) return 0;
    return training({ level: d.level ?? 1, xp: d.xp ?? 0 }, in_.since, Date.now(), pitRate(t)).earned;
  }
  // Bank it (it starts again from now): for an XP scroll read on it, so the
  // pit doesn't count the scroll's XP as room it filled.
  function bankTraining(id: string): number {
    const earned = trainingEarned(id);
    if (traineeOf(loadTavern(), id)) setTavern(updateTavern((t) => logTrained(restartTraining(t, Date.now(), id), earned)));
    return earned;
  }
  // Who's in the pit and how each is going, at a time (one you've since released is left out).
  function trainingStatuses(now = Date.now()) {
    if (!hasPit(tavern)) return [];
    return trainees(tavern).flatMap((x) => {
      const d = inventory.find((y) => y.id === x.id);
      if (!d || !isCreatureDrop(d)) return [];
      const p = { level: d.level ?? 1, xp: d.xp ?? 0 };
      return [{ creature: d as CreatureOrItemDrop, since: x.since, rate: pitRate(tavern), ...p, ...training(p, x.since, now, pitRate(tavern)) }];
    });
  }
  // The Hydra quest's reward, claimed at the quest board: the Training Pit's plans.
  function claimHydraPlans() {
    const meta = loadDungeon().meta;
    setTavern(updateTavern((t) => claimPlans(t, meta.clears, meta.deepClears ?? 0)));
  }
  // Build the Training Pit over the Sparring Pit. Whoever's training keeps
  // what they earned at the sparring rate, and trains on at the new one.
  function buildTrainingPit(): boolean {
    const t = loadTavern();
    const done = buildPit(t, materials);
    if (!done) return false;
    const earned = Object.fromEntries(trainingIds(t).map((id) => [id, trainingEarned(id)]));
    setTavern(updateTavern(() => logTrained(restartTraining(done.tavern), Object.values(earned).reduce((a, n) => a + n, 0))));
    setMaterials(done.materials);
    if (Object.values(earned).some((n) => n > 0)) gainXp(earned);
    return true;
  }
  // Put a creature in, while a slot's free (not one out on a run). Ones gone (released) leave their slots.
  function trainCreature(id: string): boolean {
    if (!inventory.some((d) => d.id === id && isCreatureDrop(d)) || loadDungeon().run?.party.includes(id)) return false;
    setTavern(updateTavern((t) => {
      const stale = trainees(t).filter((x) => !inventory.some((d) => d.id === x.id)).reduce((u, x) => stopTraining(u, x.id), t);
      return startTraining(stale, id);
    }));
    return true;
  }
  // Level up: only with its bar full. One level, then it trains on from empty.
  function levelUpTraining(id: string): LevelUp | null {
    const t = loadTavern(), in_ = traineeOf(t, id);
    const d = inventory.find((x) => x.id === id);
    if (!in_ || !d || !isCreatureDrop(d) || !training({ level: d.level ?? 1, xp: d.xp ?? 0 }, in_.since, Date.now(), pitRate(t)).full) return null;
    const up = gainXp({ [id]: bankTraining(id) })[0] ?? null;
    if (up) countCampaign("spar", up.to - up.from);
    return up;
  }
  // Take it out, with what it's earned (a full bar levels it up).
  function takeOutOfTraining(id: string): LevelUp | null {
    if (!traineeOf(loadTavern(), id)) return null;
    const earned = trainingEarned(id);
    const up = gainXp({ [id]: earned })[0] ?? null;
    setTavern(updateTavern((t) => logTrained(stopTraining(t, id), earned)));
    if (up) countCampaign("spar", up.to - up.from);
    return up;
  }

  function markSeen(ids: string[]) {
    setSeen((prev) => (ids.every((id) => prev.includes(id)) ? prev : [...new Set([...prev, ...ids])]));
  }
  const seenIds = useMemo(() => new Set<string>([
    ...seen,
    ...[...inventory, ...caged].flatMap((d) => (d.dropType === "creature" || d.dropType === "card") && (d as CreatureOrItemDrop).creatureId ? [(d as CreatureOrItemDrop).creatureId!] : []),
  ]), [seen, inventory, caged]);

  // ── The first quest (Klutz's box) ─────────────────────
  const acceptQuest = () => setQuest((q) => (q.stage === "start" ? { ...q, stage: "hunt" } : q));
  const questFoundClub = () => setQuest((q) => ({ ...q, stage: q.stage === "start" ? "hunt" : q.stage, clubFound: true }));
  const questBoxFound = (box: Drop[]) => setQuest((q) => ({ ...q, stage: "boxFound", box }));
  // Klutz puts what was in the box into your storage (and sends you to look).
  function handOverBox() {
    const box = quest.box ?? [];
    if (quest.stage !== "boxFound") return;
    setInventory((prev) => [...box, ...prev]);
    setQuest({ stage: "stash", clubFound: true });
  }
  // You've opened your storage: Klutz has something to ask.
  const questSawStorage = () => setQuest((q) => (q.stage === "stash" ? { ...q, stage: "lend" } : q));
  // …and you've agreed to lend him gear: he'll hunt for you.
  const questLend = () => setQuest((q) => (q.stage === "lend" ? { ...q, stage: "done" } : q));
  // …or skipped the walk-through altogether.
  const questSkipTutorial = () => setQuest(skipTutorial);

  // ── Klutz ─────────────────────────────────────────────
  // What he fights as: his template with the gear and moves set on him.
  const klutzFighter = useMemo(() => {
    const l = equipment[KLUTZ_DROP_ID];
    const byId = new Map(inventory.map((d) => [d.id, d as CreatureOrItemDrop]));
    const w = l?.weaponId ? byId.get(l.weaponId) : undefined;
    return fighterFor(klutzDrop(klutz.level, 0, klutz.points, undefined, klutz.soulStone), KLUTZ, w?.stats, armorPieces(l, (id) => byId.get(id)), l?.moves, w?.itemKey, w);
  }, [equipment, inventory, klutz.level, klutz.points, klutz.soulStone]);

  // While Klutz is out, the gear he's wearing goes with him: nobody can take
  // it off him (or put anything on him) until he's back.
  const klutzAwayItems = useMemo(() => {
    const ex = klutz.expedition;
    if (!ex || ex.collected) return new Set<string>(); // (collected within seconds of him getting back)
    const l = equipment[KLUTZ_DROP_ID];
    return new Set([l?.weaponId, l?.helmetId, l?.chestId, l?.legsId].filter((x): x is string => !!x));
  }, [klutz, equipment]);
  const klutzIsAway = () => { const ex = klutz.expedition; return !!ex && !ex.collected && Date.now() < ex.endsAt; };

  // ── The tavern questline (lib/tavern.ts) ──────────────
  // Klutz's quest is yours once a creature's Lv 6 and he's Lv 2, whether he's
  // home or out: it goes straight on (his page and the board say what to do).
  const tavernDue = hydrated && tavernQuestDue(tavern, klutzHelping(quest),
    inventory.filter(isCreatureDrop).map((d) => clampLevel((d as CreatureOrItemDrop).level)), clampLevel(klutz.level));
  // (Saved, not just derived: the Labyrinth reads it for the storehouse. Once only: then it's accepted.)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (tavernDue) setTavern(updateTavern((t) => ({ ...t, accepted: true }))); }, [tavernDue]);
  const blastRubble = () => setTavern(updateTavern(blast));
  const openRubbleForTesting = () => setTavern(updateTavern(forceOpen)); // the altar's testing tools
  // …and a visitor now: the merchant, the librarian, the collector and the Enchantress, in turn.
  const callVisitorForTesting = () => setTavern(updateTavern((t) => callVisitor(t, VISITORS.find((v) => !guestOf(t, v)) ?? "merchant", Math.random, onBindle(loadDungeon().meta))));
  const seeTavern = () => setTavern(updateTavern((t) => ({ ...t, seen: true })));
  // The repair takes its materials once: the tavern's marked repaired as
  // they're taken, and a second go finds it already done.
  function repairTavern(): boolean {
    const done = repair(loadTavern(), materials);
    if (!done) return false;
    setTavern(updateTavern(() => done.tavern));
    setMaterials(done.materials);
    return true;
  }
  // The campaign's reward for blowing open the rubble: the bookcase schematic, found in the broken tavern.
  const findBookPlans = () => setTavern(updateTavern((t) => ({ ...t, bookPlans: true })));
  // The daily quest's merchant (lib/daily.ts): he calls at the tavern now.
  const merchantVisits = () => setTavern(updateTavern((t) => merchantCalls(t, Math.random, onBindle(loadDungeon().meta))));
  // Paying SUMMON_PRICE at the tavern for a merchant or librarian now (a new one, if one's in).
  function summonTavernVisitor(who: Visitor): boolean {
    if (!loadTavern().repaired || !spendGold(SUMMON_PRICE)) return false;
    setTavern(updateTavern((t) => summonVisitor(t, who, Math.random, onBindle(loadDungeon().meta))));
    return true;
  }
  // Buying from whoever's calling at the tavern, one of each. You're home, so
  // it goes straight where it lives: potions, scrolls, flares and
  // clairvoyance scrolls to your Inventory (pack them in the bag from there),
  // materials to your tally.
  function buyTavernWare(w: Ware): boolean {
    const t = loadTavern();
    const g = guestOf(t, "merchant");
    if (!g || !g.wares?.some((x) => x.key === w.key) || g.bought?.includes(w.key)) return false;
    if ("backpack" in w) {
      // The rugged backpack: your bag's bigger from your next run on.
      const lab = loadDungeon();
      if (!onBindle(lab.meta) || !spendGold(w.price)) return false;
      saveDungeon({ ...lab, meta: { ...lab.meta, bagSize: BACKPACK } });
      setTavern(updateTavern((x) => buyFromVisitor(x, "merchant", w.key)));
      countCampaign("buy");
      return true;
    }
    if ("bagUp" in w) {
      // A backpack upgrade: one more slot from your next run on.
      const lab = loadDungeon();
      const size = bagSize(lab.meta);
      if (onBindle(lab.meta) || size >= BAG_MAX || !spendGold(w.price)) return false;
      saveDungeon({ ...lab, meta: { ...lab.meta, bagSize: size + 1 } });
      setTavern(updateTavern((x) => buyFromVisitor(x, "merchant", w.key)));
      countCampaign("buy");
      return true;
    }
    if (!spendGold(w.price)) return false;
    addDrop("potion" in w ? potionDrop("", w.potion) : wareDrop(w)!);
    setTavern(updateTavern((x) => buyFromVisitor(x, "merchant", w.key)));
    countCampaign("buy");
    return true;
  }
  // A codex from the librarian goes on the bookcase, if there's room.
  const shelfFree = bookcaseSize(bookcase) - inventory.filter((x) => x.dropType === "item" && x.codexMove).length;
  function buyTavernCodex(move: string): boolean {
    const t = loadTavern();
    const g = guestOf(t, "librarian");
    if (!g || !g.offers?.includes(move) || g.bought?.includes(move) || shelfFree <= 0 || !spendGold(codexPrice(move))) return false;
    addDrop(codexDrop(move));
    setTavern(updateTavern((x) => buyFromVisitor(x, "librarian", move)));
    return true;
  }

  // A potion from your Inventory for Klutz while he rests (lib/klutz.ts drinkPotion); it's used up.
  function healKlutz(potionId: string): boolean {
    const d = inventory.find((x) => x.id === potionId);
    if (!d || d.dropType !== "item" || !d.potion || klutzStatus(klutz, klutzFighter.maxHp).kind !== "healing") return false;
    const heal = potionHeal(d.potion, klutzFighter.maxHp);
    setInventory((prev) => prev.filter((x) => x.id !== potionId));
    setKlutz((k) => drinkPotion(k, klutzFighter.maxHp, heal));
    return true;
  }

  // (v2) Which dungeons he can go to: the bosses you've beaten (lib/klutz.ts destOpen).
  const klutzClears = (): BossClears => {
    const m = loadDungeon().meta;
    return { cyclops: m.clears ?? 0, hydra: m.deepClears ?? 0, abyss: m.abyssClears ?? 0, minotaur: m.minoClears ?? 0 };
  };
  // Why he can't go there now (or null).
  const klutzSendBlock = (dest: KlutzDest, now = Date.now()): SendBlock | null =>
    sendBlock(klutz, klutzFighter.maxHp, crate.length, dest, klutzClears(), gold, now);
  // Send him to a dungeon: its cost paid, the trip planned with your explorer level. Returns why not, or null.
  function sendKlutzOff(dest: KlutzDest = 0): SendBlock | null {
    const block = klutzSendBlock(dest);
    if (block) return block;
    if (destCost(dest) > 0 && !spendGold(destCost(dest))) return "gold";
    // (His stats and gear as he sets off, for the trip's record: lib/klutz.ts TripKit.)
    const l = equipment[KLUTZ_DROP_ID];
    const gear = [l?.weaponId, l?.helmetId, l?.chestId, l?.legsId].flatMap((id) => { const d = id ? inventory.find((x) => x.id === id) as CreatureOrItemDrop | undefined : undefined; return d ? [{ name: d.name, rarity: d.rarity }] : []; });
    const kit = { level: clampLevel(klutz.level), maxHp: klutzFighter.maxHp, proficiency: klutzFighter.proficiency, moves: klutzFighter.skills.map((m) => m.name),
      ...(klutz.soulStone ? { soulStone: klutz.soulStone } : {}), gear };
    setKlutz((k) => sendKlutzOut(k, klutzFighter, Date.now(), Math.random, dest, clampLevel(player.level), kit));
    countDaily("klutz");
    countCampaign("klutz");
    return null;
  }
  // His skills and traits (v2, his Skills tab).
  const spendKlutzSkill = (s: SkillKey) => setKlutz((k) => spendSkill(k, s));
  // A trait pick (one at each of TRAIT_LEVELS): the Bigger Pack costs PACK_TRAIT.cost.
  function pickKlutzTrait(t: TraitKey): boolean {
    if (!canPickTrait(klutz, t) || (t === "pack" && PACK_TRAIT.cost > 0 && !spendGold(PACK_TRAIT.cost))) return false;
    setKlutz((k) => pickTrait(k, t));
    return true;
  }
  // Selective: leave things below this rarity (null: take everything). The cage filter: only cage creatures of this rarity or better.
  const setKlutzSelective = (r: Rarity | null) => { if (selectiveOpen(klutz)) setKlutz((k) => ({ ...k, traits: { ...k.traits, selective: r } })); };
  const setKlutzCageFilter = (r: Rarity | null) => { if (cageFilterOpen(klutz)) setKlutz((k) => ({ ...k, traits: { ...k.traits, cageFilter: r } })); };
  // His chest: bigger for gold (CHEST_PRICES).
  function upgradeKlutzChest(): boolean {
    const price = chestUpgradePrice(klutz);
    if (price === undefined || !spendGold(price)) return false;
    setKlutz((k) => ({ ...k, chestUps: (k.chestUps ?? 0) + 1 }));
    return true;
  }
  // His shack repaired into his cabin, from your materials (SHACK_REPAIR): his crate grows to CHEST_START.
  function repairKlutzShack(): boolean {
    if (!klutz.shack || !canAfford(materials, SHACK_REPAIR)) return false;
    setMaterials((m) => addMaterials(m, Object.fromEntries(Object.entries(SHACK_REPAIR).map(([k, n]) => [k, -n]))));
    setKlutz(repairShack);
    return true;
  }
  // A Pack Upgrade (a merchant's, or a chest's find) sewn onto his pack: +1 slot. From your Inventory or your bag.
  const packUpgradesHeld = (): { id: string; inBag: boolean }[] => {
    const lab = loadDungeon().meta;
    const inBag = lab.bag.map(lootIdOf).flatMap((id) => (id && lab.loot?.[id]?.dropType === "item" && (lab.loot[id] as CreatureOrItemDrop).tool === "klutz_pack" ? [{ id, inBag: true }] : []));
    return [...inventory.filter((d) => d.dropType === "item" && d.tool === "klutz_pack").map((d) => ({ id: d.id, inBag: false })), ...inBag];
  };
  function sewKlutzPack(): boolean {
    const held = packUpgradesHeld()[0];
    if (!held || packSize(klutz) >= PACK_MAX) return false;
    if (held.inBag) {
      const lab = loadDungeon();
      const loot = { ...(lab.meta.loot ?? {}) };
      delete loot[held.id];
      saveDungeon({ ...lab, meta: { ...lab.meta, loot, bag: lab.meta.bag.filter((e) => lootIdOf(e) !== held.id) } });
    } else setInventory((prev) => prev.filter((d) => d.id !== held.id));
    setKlutz((k) => ({ ...k, packs: (k.packs ?? 0) + 1 }));
    return true;
  }

  // Spend % points on him (from his stats window).
  function spendKlutzPoints(add: Partial<CreatureProficiency>) {
    setKlutz((k) => spendPoints(k, add));
  }
  // A re-spec: all his points back, for respecCost() gold (RESPEC_COST; free under the New stats test). Returns whether it happened.
  function respecKlutzPoints(): boolean {
    const spent = Object.values(klutz.points ?? {}).some((v) => v) || Object.values(klutz.skills ?? {}).some((v) => v);
    if (!spent || (respecCost() > 0 && !spendGold(respecCost()))) return false;
    setKlutz((k) => respecKlutz(k));
    return true;
  }

  // Give him one of your loose soul stones, from his Equip window (lib/klutz.ts
  // giveKlutzStone: as for a creature). False if he can't take it or you can't afford it.
  function giveKlutzSoulStone(stoneId: string): boolean {
    const done = giveKlutzStone(klutz, inventory, stoneId, gold);
    if (!done || !spendGold(done.cost)) return false;
    setInventory(done.inventory);
    setKlutz(done.klutz);
    return true;
  }

  // Call him back from the Labyrinth now, with what he's won so far.
  function callKlutzBack() {
    setKlutz((k) => recallKlutz(k));
  }

  // The campaign: each visitor the first time they're in at the tavern (lib/campaign.ts).
  useEffect(() => {
    if (!hydrated) return;
    const counted = loadCampaign().tally ?? {};
    for (const v of tavernVisitors(tavern)) if (!counted[`visit:${v}`]) countCampaign(`visit:${v}`);
  }, [hydrated, tavern]);

  // When an expedition is over, hand over what he caught: creatures to the
  // cage, their gear to your inventory. Checked every few seconds.
  const klutzRef = useRef(klutz);
  useEffect(() => { klutzRef.current = klutz; }, [klutz]);
  const cagedRef = useRef(caged);
  useEffect(() => { cagedRef.current = caged; }, [caged]);
  const cageSizeRef = useRef(cageSize(cage));
  useEffect(() => { cageSizeRef.current = cageSize(cage); }, [cage]);
  useEffect(() => {
    if (!hydrated) return;
    const check = () => {
      const { state: collected, loot } = collectKlutz(klutzRef.current);
      if (collected === klutzRef.current) return;
      // The cage only holds so many (cageSize): anything that won't fit, he lets go.
      const size = cageSizeRef.current;
      const room = size - cagedRef.current.length;
      const caught = loot.filter(isCreatureDrop);
      const caging = { caged: Math.min(caught.length, Math.max(0, room)), ...(caught.length > room ? { letGo: true } : {}) };
      const state = collected.expedition
        ? { ...collected, expedition: { ...collected.expedition, ...caging }, ...(collected.trips?.length ? { trips: [{ ...collected.trips[0], ...caging }, ...collected.trips.slice(1)] } : {}) }
        : collected;
      klutzRef.current = state; // so a second check before the re-render can't collect twice
      setKlutz(state);
      setCaged((prev) => [...prev, ...caught.slice(0, Math.max(0, size - prev.length))]);
      // Materials join your tally; everything else goes in his chest (it may go over its size: lib/klutz.ts chestSize).
      const isMaterial = (d: Drop) => d.dropType === "item" && !!d.material;
      const more: Materials = {};
      for (const d of loot) if (d.dropType === "item" && d.material) more[d.material] = (more[d.material] ?? 0) + (d.qty ?? 1);
      if (Object.keys(more).length) setMaterials((m) => addMaterials(m, more));
      setCrate((prev) => [...loot.filter((d) => !isCreatureDrop(d) && !isMaterial(d)), ...prev]);
      // The campaign counts the gear he brings home, by rarity.
      for (const d of loot) if (d.dropType === "item" && (d.itemCategory === "weapon" || d.itemCategory === "armor")) countCampaign(`kfind:${d.rarity}`);
    };
    check();
    const timer = window.setInterval(check, 5000);
    return () => window.clearInterval(timer);
  }, [hydrated]);

  // ── The tavern's clock (lib/tavern.ts onTheClock) ─────
  // A new half hour may bring visitors, and a stay may end, while you watch.
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setInterval(() => {
      const next = tavernNow();
      setTavern((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }, TAVERN_TICK_MS);
    return () => window.clearInterval(timer);
  }, [hydrated]);

  // ── The cage ──────────────────────────────────────────
  // Capture: the creature in the cage becomes yours. It joins your creatures,
  // not your roster (★ it yourself), unless your roster is empty: a new
  // game's first creature, which the Labyrinth's party picks from the roster.
  function captureCaged(id: string) {
    const d = caged.find((c) => c.id === id);
    if (!d) return;
    setCaged((prev) => prev.filter((c) => c.id !== id));
    setInventory((prev) => [d, ...prev]);
    setFavoriteIds((prev) => (prev.size === 0 ? new Set([d.id]) : prev));
  }
  // Release: let it go back to the wild. It's gone for good (but stays in the Bestiary).
  function releaseCaged(id: string) {
    const d = caged.find((c) => c.id === id) as CreatureOrItemDrop | undefined;
    if (!d) return;
    if (d.creatureId) markSeen([d.creatureId]);
    setCaged((prev) => prev.filter((c) => c.id !== id));
  }

  // ── Equipment ─────────────────────────────────────────
  // item drop id → creature drop id it's equipped on
  const equippedOn = useMemo(() => {
    const map = new Map<string, string>();
    for (const [creatureId, l] of Object.entries(equipment)) {
      for (const s of EQUIP_SLOTS) { const id = l[SLOT_FIELD[s]]; if (id) map.set(id, creatureId); }
    }
    return map;
  }, [equipment]);

  // Creatures in a team (teams replaced the ★ roster; a creature's old star no longer shows).
  const teamIds = useMemo(() => new Set(teams.flat()), [teams]);
  // The creatures you have, and your teams shown without any you've since let go.
  const creatureIds = useMemo(() => new Set(inventory.filter(isCreatureDrop).map((d) => d.id)), [inventory]);
  const ownTeams = useMemo(() => keepOwned(teams, creatureIds), [teams, creatureIds]);
  // What shows a ★: favourited items, and creatures in a team.
  const shownFavorites = useMemo(() => {
    const creatures = new Set(inventory.filter((d) => !isRewardDrop(d) && d.dropType === "creature").map((d) => d.id));
    return new Set([...[...favoriteIds].filter((id) => !creatures.has(id)), ...teamIds]);
  }, [favoriteIds, teamIds, inventory]);
  // Items that can't be sold: favourited, packed in your bag, out with Klutz, or worn and above Rare (a worn piece of
  // Rare or less can be sold, behind a second confirmation: the user, 2026-11-24; lib/items/economy/sell.ts canSellWorn).
  const lockedIds = useMemo(() => {
    const rarityOf = new Map(inventory.map((d) => [d.id, (d as CreatureOrItemDrop).rarity]));
    const wornLocked = [...equippedOn.keys()].filter((id) => { const r = rarityOf.get(id); return !r || !canSellWorn(r); });
    return new Set([...shownFavorites, ...wornLocked, ...packedIds, ...klutzAwayItems]);
  }, [shownFavorites, equippedOn, packedIds, klutzAwayItems, inventory]);
  // Who wears each worn item (by name), for the second "take it off and sell?" confirmation.
  const wornBy = useMemo(() => {
    const names = new Map(inventory.filter(isCreatureDrop).map((c) => [c.id, c.name]));
    return new Map([...equippedOn].map(([itemId, cid]) => [itemId, cid === KLUTZ_DROP_ID ? "Klutz" : names.get(cid) ?? "a creature"]));
  }, [equippedOn, inventory]);
  // Sold (or otherwise gone): off whoever wore it.
  const unequipIds = (ids: Set<string>) => setEquipment((prev) => {
    let changed = false;
    const next: Record<string, Loadout> = {};
    for (const [cid, l] of Object.entries(prev)) {
      const hit = EQUIP_SLOTS.filter((s) => { const id = l[SLOT_FIELD[s]]; return !!id && ids.has(id); });
      if (hit.length) { changed = true; next[cid] = { ...l }; for (const s of hit) next[cid][SLOT_FIELD[s]] = undefined; } else next[cid] = l;
    }
    return changed ? next : prev;
  });

  // ── Inventory filters ─────────────────────────────────
  const creaturesOnly   = useMemo(() => inventory.filter((d) => !isRewardDrop(d) && d.dropType === "creature"), [inventory]);
  const weaponsOnly     = useMemo(() => inventory.filter((d) => isItemDrop(d) && d.itemCategory === "weapon"), [inventory]);
  const armorOnly       = useMemo(() => inventory.filter((d) => isItemDrop(d) && d.itemCategory === "armor"), [inventory]);
  // Materials are a tally (like gold): shown as one stack each, with a stable id.
  const materialsOnly   = useMemo(() => MATERIAL_KEYS.filter((k) => (materials[k] ?? 0) > 0)
    .map((k): Drop => ({ ...materialDrop(k, materials[k]!), id: `material:${k}`, createdAt: "" })), [materials]);
  const consumablesOnly = useMemo(() => inventory.filter((d) => isItemDrop(d) && d.itemCategory === "consumable" && !d.codexMove), [inventory]);
  const codexesOnly     = useMemo(() => inventory.filter((d) => isItemDrop(d) && d.codexMove), [inventory]);
  const cardsOnly       = useMemo(() => inventory.filter(isCardDrop), [inventory]);
  // The "roster" tab: creatures in a team.
  const rosterOnly      = useMemo(() => creaturesOnly.filter((d) => teamIds.has(d.id)), [creaturesOnly, teamIds]);

  const tabCounts = useMemo(() => ({
    all:         inventory.length + materialsOnly.length,
    roster:      rosterOnly.length,
    creatures:   creaturesOnly.length,
    cards:       cardsOnly.length,
    weapons:     weaponsOnly.length,
    armor:       armorOnly.length,
    materials:   materialsOnly.length,
    consumables: consumablesOnly.length,
    codexes:     codexesOnly.length,
  }), [inventory, rosterOnly, creaturesOnly, cardsOnly, weaponsOnly, armorOnly, materialsOnly, consumablesOnly, codexesOnly]);

  const filteredInventory = useMemo(() => {
    switch (activeTab) {
      case "roster":      return rosterOnly;
      case "creatures":   return creaturesOnly;
      case "cards":       return cardsOnly;
      case "weapons":     return weaponsOnly;
      case "armor":       return armorOnly;
      case "materials":   return materialsOnly;
      case "consumables": return consumablesOnly;
      case "codexes":     return codexesOnly;
      default:            return [...inventory, ...materialsOnly];
    }
  }, [activeTab, inventory, rosterOnly, creaturesOnly, cardsOnly, weaponsOnly, armorOnly, materialsOnly, consumablesOnly, codexesOnly]);

  // Your last scans that you still have (sold or summoned ones drop out).
  const recentScans = useMemo(() => {
    const byId = new Map(inventory.map((d) => [d.id, d]));
    return recentScanIds.map((id) => byId.get(id)).filter((d): d is Drop => !!d);
  }, [inventory, recentScanIds]);

  // Every barcode scan you've made (repeats of the same barcode included).
  const totalScans = useMemo(() => Object.values(scanCounts).reduce((n, c) => n + c, 0), [scanCounts]);

  // ── Discovery progress ────────────────────────────────
  // Every species you've owned: a new one is remembered as soon as it's in
  // your things, so letting it go later doesn't take it off the count.
  const speciesOwned = useMemo(() => ownedSpecies(owned, inventory), [owned, inventory]);
  if (hydrated && [...speciesOwned].some((id) => !owned.includes(id))) setOwned([...speciesOwned]);
  // …and as creatures (cards don't count): the leaderboard's species (lib/leaderboard.ts).
  const creaturesOwned = useMemo(() => ownedCreatureSpecies(ownedCreatures, [...inventory, ...caged]), [ownedCreatures, inventory, caged]);
  if (hydrated && [...creaturesOwned].some((id) => !ownedCreatures.includes(id))) setOwnedCreatures([...creaturesOwned]);
  const discoveredCreatures = speciesOwned.size;
  // A species you'd never owned counts towards the daily quest (lib/daily.ts).
  // (Two of these hooks on one page would count it twice: its goal is 1, so no harm.)
  const ownedBefore = useRef<number | null>(null);
  useEffect(() => {
    if (!hydrated) { ownedBefore.current = null; return; }
    if (ownedBefore.current !== null && discoveredCreatures > ownedBefore.current) countDaily("species", discoveredCreatures - ownedBefore.current);
    ownedBefore.current = discoveredCreatures;
  }, [hydrated, discoveredCreatures]);
  // Every kind of item (lib/items/discovery.ts), used-up ones included.
  const itemKinds = useMemo(() => discoveredItemKeys(found, inventory, materials), [found, inventory, materials]);
  const discoveredItems = itemKinds.size;
  // Remember the kinds of item in these drops, for "Items discovered".
  function noteFound(drops: Drop[]) {
    const keys = drops.map(itemDiscoveryKey).filter((k): k is string => !!k);
    if (keys.length) setFound((prev) => (keys.every((k) => prev.includes(k)) ? prev : [...new Set([...prev, ...keys])]));
  }

  // ── Sell helpers ──────────────────────────────────────
  const sellableInView = useMemo(
    () => filteredInventory.filter((d) => (isSellableItem(d) || isSellableConsumable(d)) && !lockedIds.has(d.id)),
    [filteredInventory, lockedIds]
  );

  const sellTotal = useMemo(() => {
    let total = 0;
    for (const id of selectedForSale) {
      const d = inventory.find((x) => x.id === id);
      if (d && isSellableConsumable(d)) { total += findPrice(d, () => 0); continue; } // (potions, scrolls, tools: what a merchant pays)
      if (!d || !isSellableItem(d)) continue;
      total += computeSellGold({
        drop: d as any,
        getStatCapForDrop: (drop: any, statKey: string) => getStatCapForDrop(drop, statKey) ?? 0,
      });
    }
    return total;
  }, [selectedForSale, inventory]);

  const selectedItemsForModal = useMemo(
    () => inventory.filter((d) => selectedForSale.has(d.id)),
    [selectedForSale, inventory]
  );

  // ── Actions ───────────────────────────────────────────
  function addDrop(drop: Drop) {
    setLastDrop(drop);
    noteFound([drop]);
    if (isCardDrop(drop)) countCampaign("card");
    // Materials join your tally.
    if (drop.dropType === "item" && drop.material) {
      depositMaterials([drop]);
      return;
    }
    setInventory((prev) => [drop, ...prev]);
    if (isRewardDrop(drop)) setGold((g) => g + drop.amount);
  }

  // Materials (stacks brought home, or found at home) join your tally.
  function depositMaterials(drops: Drop[]) {
    const more: Materials = {};
    for (const d of drops) if (d.dropType === "item" && d.material) more[d.material] = (more[d.material] ?? 0) + (d.qty ?? 1);
    if (Object.keys(more).length) setMaterials((m) => addMaterials(m, more));
  }

  // A drop from scanning a barcode — a Code Cache. Looting: opened at once
  // (added, and remembered in your recent scans). Storage, or a find for a
  // full chest box (lib/items/storage.ts): kept at the altar. Returns whether
  // it was kept. (The altar refuses scans once CACHE_LIMIT are kept; if one
  // slips past, it goes in over the cap rather than being lost.)
  function addScan(drop: Drop): boolean {
    setDeathsSinceScan(0);
    setScanTipRead(false);
    if ((scanMode === "store" || forFullBox(inventory, drop, storage)) && caches.length + sealed.length < CACHE_LIMIT) {
      setCaches((prev) => [...prev, drop]);
      return true;
    }
    addDrop(drop);
    setRecentScanIds((prev) => [drop.id, ...prev.filter((id) => id !== drop.id)].slice(0, RECENT_SCANS));
    return false;
  }

  // A Code Cache from somewhere other than a scan (a daily quest's reward):
  // it waits at the altar. False if the altar's full.
  function addCache(drop: Drop): boolean {
    if (caches.length + sealed.length >= CACHE_LIMIT) return false;
    setCaches((prev) => [...prev, drop]);
    return true;
  }

  // A new barcode scanned with the global registry out of reach: a sealed
  // Code Cache, opened once back online (it takes one of the altar's spaces).
  // New barcodes you can scan (lib/scanCharges.ts): where you stand now, and
  // using one (false: none left). Rescans and too-rare finds are free.
  // A new game's first scans (lib/firstScans.ts) come first, with no clock;
  // code: the barcode, remembered while calibrating.
  const scansNow = (now = Date.now()) => scanCharges(charges, now);
  const firstLeft = firstScansLeft(firstScans);
  const canScanNew = () => firstLeft > 0 || scansNow().left > 0;
  function takeScanCharge(code?: string): boolean {
    if (firstScans && firstLeft > 0) {
      setFirstScans((f) => f && spendFirstScan(f, code));
      // The last one: the stored scans start empty, their clock from now.
      if (firstLeft === 1) setCharges({ left: 0, at: Date.now() });
      return true;
    }
    const next = spendScan(charges, Date.now());
    if (!next) return false;
    setCharges(next);
    return true;
  }

  function sealScan(code: string) {
    setDeathsSinceScan(0);
    setScanTipRead(false);
    setSealed((prev) => (prev.includes(code) ? prev : [...prev, code]));
  }
  // …and once the registry has answered: what's inside becomes an ordinary
  // Code Cache, and the scan counts. null: someone else's find too rare for
  // you yet, so it's gone (scan it again once your level can find it).
  function unsealScan(code: string, drops: Drop[] | null) {
    setSealed((prev) => prev.filter((c) => c !== code));
    if (!drops) return;
    setScanCounts((prev) => ({ ...prev, [code]: (prev[code] ?? 0) + 1 }));
    setSeason((s) => countSeasonScan(s, code, (s.scans[code] ?? 0) + 1));
    setCaches((prev) => [...prev, ...drops]);
  }

  // Klutz's crate: keep a piece (it joins your storage) or sell it.
  // (Gear for what the Inventory pays; a codex or potion from his chest for what the merchant would pay.)
  const gearSellValue = (d: Drop) => (isSellableItem(d)
    ? computeSellGold({ drop: d as any, getStatCapForDrop: (drop: any, statKey: string) => getStatCapForDrop(drop, statKey) ?? 0 })
    : 0);
  const crateSellValue = (d: Drop) => (d.dropType === "item" && (d.itemCategory === "weapon" || d.itemCategory === "armor") ? gearSellValue(d) : findPrice(d, gearSellValue));
  // Keep things from the crate: only what has room (lib/items/storage.ts roomFor); the rest stay in it.
  function keepFromCrate(ids: string[]): ReturnType<typeof roomFor> {
    const room = roomFor(inventory, crate.filter((d) => ids.includes(d.id)), storage, shelfFree);
    const kept = new Set(room.fit.map((d) => d.id));
    setCrate((prev) => prev.filter((d) => !kept.has(d.id)));
    setInventory((prev) => [...room.fit, ...prev]);
    return room;
  }
  function sellFromCrate(ids: string[]) {
    const sold = crate.filter((d) => ids.includes(d.id));
    setCrate((prev) => prev.filter((d) => !ids.includes(d.id)));
    const price = sold.reduce((s, d) => s + crateSellValue(d), 0);
    setGold((gl) => gl + price);
    countDaily("sell", price);
  }
  // Selling to the tavern's merchant: anything he'll take from your Inventory
  // (lib/tavern.ts tavernSellables), or materials one at a time.
  const tavernSells = () => tavernSellables(inventory, lockedIds, crateSellValue);
  // A codex sold from your bookcase (the user, 2026-11-12): what a merchant would pay.
  function sellCodex(id: string): number {
    const d = inventory.find((x) => x.id === id);
    if (!d || d.dropType !== "item" || !d.codexMove) return 0;
    const price = codexSellPrice(d.codexMove);
    removeDrop(id);
    setGold((g) => g + price);
    countDaily("sell", price);
    return price;
  }
  function sellToTavern(id: string): boolean {
    const offer = !!guestOf(loadTavern(), "merchant") && tavernSells().find((x) => x.drop.id === id);
    if (!offer) return false;
    removeDrop(id);
    setGold((g) => g + offer.price);
    countDaily("sell", offer.price);
    return true;
  }
  function sellMaterialToTavern(key: MaterialKey): boolean {
    if (!guestOf(loadTavern(), "merchant") || countMaterial(materials, key) < 1 || materialOffer(key) <= 0) return false;
    setMaterials((m) => addMaterials(m, { [key]: -1 }));
    setGold((g) => g + materialOffer(key));
    countDaily("sell", materialOffer(key));
    return true;
  }
  // The creature collector (lib/collector.ts): he buys creatures and trades 3
  // of a rarity for a card one up. Not a creature in a team (a PvP one too), the pit or on a run.
  function collectorBusy(): Set<string> {
    const pit = trainingIds(loadTavern());
    return new Set([...teamIds, ...pvpTeams.flat(), ...(loadDungeon().run?.party ?? []), ...pit]);
  }
  const collectorOffers = () => collectorCreatures(inventory, collectorBusy());
  // A creature gone to him: its gear comes off (and stays yours).
  function partWithCreatures(ids: string[]) {
    ids.forEach(removeDrop);
    setEquipment((prev) => (ids.some((id) => id in prev) ? Object.fromEntries(Object.entries(prev).filter(([id]) => !ids.includes(id))) : prev));
  }
  function sellToCollector(id: string): boolean {
    const d = !!guestOf(loadTavern(), "collector") && collectorOffers().find((x) => x.id === id);
    if (!d) return false;
    const price = creaturePrice(d);
    partWithCreatures([id]);
    setGold((g) => g + price);
    countDaily("sell", price);
    return true;
  }
  // A tavern upgrade (lib/tavern.ts UPGRADE_COSTS): one level more for that visitor, paid in materials.
  function upgradeTavernVisitor(who: Visitor): boolean {
    const done = upgradeVisitor(loadTavern(), who, materials);
    if (!done) return false;
    setTavern(updateTavern((t) => ({ ...t, upgrades: done.tavern.upgrades })));
    setMaterials(done.materials);
    return true;
  }
  // The Enchantress (lib/enchantress.ts): a new enchantment on one of your
  // items, for an essence stone and gold by its rarity. Returns the item as it is now (null: not done).
  function rerollEnchantment(id: string): CreatureOrItemDrop | null {
    if (!guestOf(loadTavern(), "enchantress")) return null;
    const d = inventory.find((x) => x.id === id) as CreatureOrItemDrop | undefined;
    const cost = d && rerollCost(d);
    if (!d || !cost || !canReroll(d, gold, materials) || !spendGold(cost.gold)) return null;
    const next = reroll(d);
    setMaterials((m) => addMaterials(m, { essence: -REROLL_ESSENCE }));
    setInventory((prev) => prev.map((x) => (x.id === id ? next : x)));
    return next;
  }
  // An Enchantment gem set into an item from its window (lib/items/gems.ts), for the gem and an
  // Essence crystal. Returns the item as it is now (null: not done).
  function setGemIn(id: string, k: EnchantKey): CreatureOrItemDrop | null {
    const d = inventory.find((x) => x.id === id) as CreatureOrItemDrop | undefined;
    const done = d && setGem(d, k, materials);
    if (!done) return null;
    setMaterials(done.materials);
    setInventory((prev) => prev.map((x) => (x.id === id ? done.item : x)));
    return done.item;
  }
  // The Enchantress takes GEM_TRADE spare gems for an Essence crystal (false: not done).
  function tradeGemsWithEnchantress(): boolean {
    if (!guestOf(loadTavern(), "enchantress")) return false;
    const next = tradeGems(materials);
    if (!next) return false;
    setMaterials(next);
    return true;
  }
  // Returns the card he gives (null: no trade).
  function tradeUpWithCollector(ids: string[]): CreatureOrItemDrop | null {
    if (!guestOf(loadTavern(), "collector")) return null;
    const offers = collectorOffers();
    const card = tradeUpCard(ids.map((id) => offers.find((x) => x.id === id)!).filter(Boolean));
    if (!card) return null;
    partWithCreatures(ids);
    addDrop(card);
    return card;
  }

  // Open stored Code Caches (by drop id): what's inside joins your things.
  // Ones for a full chest box stay shut.
  function openCaches(ids: string[]) {
    const opened = fitInBoxes(inventory, caches.filter((c) => ids.includes(c.id)), storage).fit;
    if (opened.length === 0) return;
    const gone = new Set(opened.map((d) => d.id));
    setCaches((prev) => prev.filter((c) => !gone.has(c.id)));
    noteFound(opened);
    depositMaterials(opened);
    setInventory((prev) => [...opened.filter((d) => !(d.dropType === "item" && d.material)), ...prev]);
    setGold((g) => g + opened.reduce((s, d) => s + (isRewardDrop(d) ? d.amount : 0), 0));
    setRecentScanIds((prev) => [...opened.map((d) => d.id), ...prev].slice(0, RECENT_SCANS));
  }

  // Gold that isn't a drop (dungeon rewards, entry fees). spendGold
  // returns false (and spends nothing) if you can't afford it.
  function addGold(amount: number) {
    setGold((g) => g + amount);
  }
  function spendGold(amount: number): boolean {
    if (gold < amount) return false;
    setGold((g) => g - amount);
    return true;
  }

  // A scan counted: count is its scans this season (lib/registrySeason.ts); every scan ever adds one to scanCounts.
  function updateScanCount(code: string, count: number) {
    setSeason((s) => countSeasonScan(s, code, count));
    setScanCounts((prev) => ({ ...prev, [code]: (prev[code] ?? 0) + 1 }));
  }
  // The registry's season, as the server says (app/scan asks it): a newer one makes every barcode new to you
  // again, its news waiting in seasonNews till read.
  function seeSeason(server: number) {
    setSeason((s) => turnSeason(s, server));
  }
  // The new season's news, read.
  function readSeasonNews() {
    setSeason((s) => ({ season: s.season, scans: s.scans }));
  }

  // Put a creature in a team, or take it out (lib/teams.ts).
  function toggleTeam(team: number, id: string) {
    setTeams((prev) => toggleInTeam(prev, team, id, creatureIds));
  }
  // …or a PvP team (lib/pvp/teams.ts).
  function togglePvp(team: number, id: string) {
    setPvpTeams((prev) => togglePvpTeam(prev, team, id));
  }

  function toggleFavorite(id: string) {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // Put an item on a creature (itemId = null to unequip). An item can only be
  // on one creature, so equipping it here removes it from anyone else.
  // A creature's (or Klutz's) level, and whether it's old enough for a piece (lib/items/gearLevel.ts). The Labyrinth asks first,
  // before it moves a piece out of the bag; equipItem asks again for a piece it can find.
  const levelOf = (creatureId: string) => (creatureId === KLUTZ_DROP_ID ? klutz.level : (inventory.find((d) => d.id === creatureId) as CreatureOrItemDrop | undefined)?.level) ?? 1;
  const canWear = (creatureId: string, item: Pick<CreatureOrItemDrop, "rarity">) => !gearTooLow(levelOf(creatureId), item);
  function equipItem(creatureId: string, slot: EquipSlot, itemId: string | null) {
    const key = SLOT_FIELD[slot];
    const piece = itemId ? (inventory.find((d) => d.id === itemId) as CreatureOrItemDrop | undefined) : undefined;
    if (piece && !canWear(creatureId, piece)) return;
    // Klutz's gear is in the Labyrinth with him.
    if (klutzIsAway() && (creatureId === KLUTZ_DROP_ID || (itemId && klutzAwayItems.has(itemId)))) return;
    setEquipment((prev) => {
      const next: Record<string, Loadout> = {};
      for (const [cid, l] of Object.entries(prev)) {
        next[cid] = itemId && l[key] === itemId ? { ...l, [key]: undefined } : l;
      }
      next[creatureId] = { ...next[creatureId], [key]: itemId ?? undefined };
      return next;
    });
    // Put on at home, a piece packed in your bag comes out of it.
    if (itemId && packedIds.has(itemId)) {
      const lab = loadDungeon();
      if (!lab.run) saveDungeon({ ...lab, meta: { ...lab.meta, bag: lab.meta.bag.filter((e) => e !== gearEntry(itemId)) } });
      setPackedIds(packedGear());
    }
  }

  // The schematics you're holding: at home, or in your bag (the tavern's bookcase plans count too).
  function heldPlans(): SchematicKey[] {
    const lab = loadDungeon().meta;
    const inBag = Object.values(lab.loot ?? {});
    const held = [...inventory, ...inBag].flatMap((d) => (d.dropType === "item" && d.schematic ? [d.schematic as SchematicKey] : []));
    return tavernPlan(tavern, bookcase) ? [...held, "crooked_bookcase"] : held;
  }
  // The next plan on each of the Den's ladders that you'd want (lib/items/plans.ts): what a chest or a merchant
  // can turn up.
  const wantedPlans = (): SchematicKey[] => wantedOf(builtFrom({
    boxes: { weapon: boxTier("weapon", storage), armor: boxTier("armor", storage) }, cage, shelf: bookcase, pit: !!tavern.pit, pitSlots: pitSlots(tavern),
  }), heldPlans());

  // Build what a schematic shows, if you have the materials (and any gold it
  // asks): the schematic, the materials and the gold are used up. Returns
  // whether it was built. schematicId: one in your storage; without it, the
  // campaign's bookcase plans (found in the broken tavern).
  function buildSchematic(schematicId?: string): boolean {
    const plan = schematicId ? inventory.find((d) => d.id === schematicId) : undefined;
    const key = (plan?.dropType === "item" ? plan.schematic : !schematicId && tavernPlan(tavern, bookcase) ? "crooked_bookcase" : undefined) as SchematicKey | undefined;
    if (!key) return false;
    const { cost, gold: price = 0 } = SCHEMATICS[key];
    if (!canAfford(materials, cost) || gold < price) return false;
    if ((key === "pit_slot_2" || key === "pit_slot_3") && !loadTavern().pit) return false; // (the Training Pit first)
    if (plan) setInventory((prev) => prev.filter((d) => d.id !== schematicId));
    setMaterials((m) => addMaterials(m, Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, -(n ?? 0)]))));
    if (price > 0) setGold((g) => g - price);
    if (key === "crooked_bookcase") setBookcase((b) => Math.max(b, 3));
    if (key === "carved_bookcase") setBookcase((b) => Math.max(b, 4));
    if (key === "iron_cage") setCage((c) => Math.max(c, 2));
    if (key === "reinforced_cage") setCage((c) => Math.max(c, 3));
    if (key === "pit_slot_2" || key === "pit_slot_3") setTavern(updateTavern((t) => buildSlots(t, key === "pit_slot_2" ? 2 : 3)));
    if (isStoragePlan(key)) setStorage((s) => buildBox(s, STORAGE_PLANS[key], STORAGE_TIER[key]));
    return true;
  }

  // The old shelf built up into the crooked bookcase: materials only, no schematic.
  function upgradeBookcase(): boolean {
    if (bookcase !== 1 || !canAfford(materials, BOOKCASE_CROOKED_COST)) return false;
    setMaterials((m) => addMaterials(m, Object.fromEntries(Object.entries(BOOKCASE_CROOKED_COST).map(([k, n]) => [k, -(n ?? 0)]))));
    setBookcase(2);
    return true;
  }

  // An item leaves your storage (e.g. left behind on a Labyrinth floor).
  function removeDrop(id: string) {
    setInventory((prev) => prev.filter((d) => d.id !== id));
    setFavoriteIds((prev) => { if (!prev.has(id)) return prev; const n = new Set(prev); n.delete(id); return n; });
    // …and off whoever was wearing it.
    setEquipment((prev) => {
      if (!Object.values(prev).some((l) => EQUIP_SLOTS.some((s) => l[SLOT_FIELD[s]] === id))) return prev;
      return Object.fromEntries(Object.entries(prev).map(([cid, l]) =>
        [cid, Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v === id ? undefined : v])) as Loadout]));
    });
  }

  // Its move slots. A creature knows only what's in them (2026-11-24): its own list follows, and its codex
  // moves are those of them that came from codexes (lib/creatures/instance.ts pruneMoves). Klutz's the same.
  function setMoves(creatureId: string, moves: string[]) {
    setEquipment((prev) => ({ ...prev, [creatureId]: { ...prev[creatureId], moves } }));
    if (creatureId === KLUTZ_DROP_ID) { setKlutz((k) => (k.learned ? { ...k, learned: k.learned.filter((n) => moves.includes(n)) } : k)); return; }
    setInventory((prev) => prev.map((d) => {
      if (d.id !== creatureId || !isCreatureDrop(d)) return d;
      const t = findCreatureTemplate(d.creatureId, d.name);
      if (!t) return d;
      const c = { ...d };
      return pruneMoves(c, moves, t) ? c : d;
    }));
  }

  // Read a codex: the creature learns its race move for good, and the codex is used up.
  // (found: a codex not in your Inventory, one picked up in the Labyrinth and read there.)
  function learnCodex(creatureId: string, codexId: string, found?: CreatureOrItemDrop) {
    const codex = found ?? inventory.find((d) => d.id === codexId) as CreatureOrItemDrop | undefined;
    const move = codex?.codexMove;
    if (!move) return;
    // (Too young for it: a Rare, Epic or Legendary codex waits for Lv 10, 20 or 30: lib/creatures/codexLevel.ts.)
    const lvl = creatureId === KLUTZ_DROP_ID ? klutz.level : (inventory.find((d) => d.id === creatureId) as CreatureOrItemDrop | undefined)?.level;
    if (codexTooLow(lvl, move)) return;
    if (creatureId === KLUTZ_DROP_ID) setKlutz((k) => ({ ...k, learned: [...new Set([...(k.learned ?? []), move])] }));
    setInventory((prev) => prev.filter((d) => d.id !== codexId).map((d) =>
      d.id === creatureId ? { ...d, learned: [...new Set([...((d as CreatureOrItemDrop).learned ?? []), move])] } : d));
  }

  // Set a loose soul stone in a creature: free into an empty slot, or
  // SOUL_STONE_REPLACE_COST gold to replace its stone (the old one is
  // destroyed). The stone is used up. False if you can't afford it.
  function setSoulStone(creatureId: string, stoneId: string): boolean {
    const done = setStoneIn(inventory, creatureId, stoneId, gold);
    if (!done || !spendGold(done.cost)) return false;
    setInventory(done.inventory);
    return true;
  }

  // Three cards of one creature → that creature. keepId = the card to keep
  // ("choose"), or null for a fresh random roll. Returns the new creature.
  function summon(cardIds: string[], keepId: string | null): CreatureOrItemDrop {
    const cards = inventory.filter((d) => cardIds.includes(d.id)) as CreatureOrItemDrop[];
    const creature = summonFromCards(cards, keepId);
    setInventory((prev) => [creature, ...prev.filter((d) => !cardIds.includes(d.id))]);
    setLastDrop(creature);
    countDaily("summon");
    countCampaign(`summon:${creature.rarity}`);
    return creature;
  }

  // The ascension ritual (lib/creatures/ascend.ts). Away: on a run or in the
  // pit (can't take part); busy: away or in a team (can't be given up).
  function ascendAway(): Set<string> {
    const pit = trainingIds(loadTavern());
    return new Set([...(loadDungeon().run?.party ?? []), ...pit]);
  }
  const ascendBusy = () => new Set([...ascendAway(), ...teamIds, ...pvpTeams.flat()]);
  // Raise keptId a rarity, giving up the others (their gear comes off and stays
  // yours). Returns the creature as it is now (null: the ritual can't be done).
  function ascendCreature(keptId: string, otherIds: string[]): CreatureOrItemDrop | null {
    const find = (id: string) => inventory.find((d) => d.id === id) as CreatureOrItemDrop | undefined;
    const kept = find(keptId), others = otherIds.map(find);
    if (!kept || others.some((o) => !o) || !altarMended(loadDungeon().meta)) return null; // (the altar's broken: lib/dungeon/run.ts)
    const away = ascendAway(), busy = ascendBusy();
    if (ritualProblem(kept, others as CreatureOrItemDrop[], away, busy)) return null;
    const up = ascend(kept, others as CreatureOrItemDrop[], away, busy);
    partWithCreatures(otherIds);
    setInventory((prev) => prev.map((d) => (d.id === keptId ? up : d)));
    return up;
  }

  function toggleSellMode() {
    setSellMode((v) => !v);
    setSelectedForSale(new Set());
  }

  function toggleSelectItem(id: string) {
    setSelectedForSale((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function selectAllInView() {
    setSelectedForSale((prev) => {
      const next = new Set(prev);
      sellableInView.forEach((d) => next.add(d.id));
      return next;
    });
  }

  function deselectAll() {
    setSelectedForSale(new Set());
  }

  function confirmSell() {
    setGold((g) => g + sellTotal);
    countDaily("sell", sellTotal);
    setInventory((prev) => prev.filter((d) => !selectedForSale.has(d.id)));
    unequipIds(selectedForSale);
    setSelectedForSale(new Set());
    setShowSellConfirm(false);
    setSellMode(false);
  }

  // One piece sold from its detail window (the same price as Sell mode).
  // Favourited, worn or packed pieces aren't for sale.
  // Selling a find as it's unveiled at the altar (lib/scanReveal.ts findPrice).
  const findValue = (d: Drop) => findPrice(d, crateSellValue);
  function sellFind(id: string) {
    const d = inventory.find((x) => x.id === id);
    const price = d && !lockedIds.has(id) ? findValue(d) : 0;
    if (!price) return;
    removeDrop(id);
    unequipIds(new Set([id]));
    setGold((g) => g + price);
    countDaily("sell", price);
  }

  function sellOne(id: string) {
    const d = inventory.find((x) => x.id === id);
    if (!d || !(isSellableItem(d) || isSellableConsumable(d)) || lockedIds.has(id)) return;
    setGold((g) => g + crateSellValue(d));
    countDaily("sell", crateSellValue(d));
    setInventory((prev) => prev.filter((x) => x.id !== id));
    unequipIds(new Set([id]));
    setSelectedForSale((prev) => { if (!prev.has(id)) return prev; const n = new Set(prev); n.delete(id); return n; });
  }

  // "New player": wipes this player's progress but keeps the barcode
  // registry — rescanning a known barcode acts like a friend scanning it.
  function resetAll() {
    clearDungeon();
    clearTavern();
    clearDaily();
    clearCampaign();
    clearChallenge();
    clearPlayTime();
    endTour();
    setTavern({});
    setInventory([]);
    setGold(0);
    setScanCounts({});
    setSeason((s) => ({ season: s.season, scans: {} }));
    setFavoriteIds(new Set());
    setKlutz({ ...NEW_KLUTZ });
    setQuest({ ...NEW_QUEST });
    setSeen([]);
    setDeathsSinceScan(0);
    setScanTipRead(false);
    setCaches([]);
    setSealed([]);
    setCrate([]);
    setPlayer({ level: 1, xp: 0 });
    setBookcase(1);
    setCage(1);
    setStorage([]);
    setMaterials({});
    setFound([]);
    setOwned([]);
    setOwnedCreatures([]);
    setScanMode(defaultScanMode());
    setPackedIds(new Set());
    setEquipment({});
    setRecentScanIds([]);
    setCaged([starterCreature()]);
    setCharges(undefined);
    setFirstScans(NEW_FIRST_SCANS);
    setLastDrop(null);
    setSellMode(false);
    setSelectedForSale(new Set());
  }

  // A brand-new game, as if you'd never played: your progress, the
  // Labyrinth, Klutz, the quest, your battle history, and the barcodes
  // you've scanned (so each is new to you again).
  function startNew() {
    resetAll();
    setScanCounts({});
    setSeason((s) => ({ season: s.season, scans: {} }));
    clearBattles();
  }

  return {
    // State
    gold, inventory, scanCounts, totalScans, seasonScans: season.scans, seasonNews: season.news, seeSeason, readSeasonNews, favoriteIds: shownFavorites, teams: ownTeams, toggleTeam, pvpTeams, togglePvp, equipment, lastDrop, recentScans, caged, klutz, klutzFighter, klutzAwayItems, quest, tavern, blastRubble, openRubbleForTesting, callVisitorForTesting, seeTavern, repairTavern, buildTrainingPit, claimHydraPlans, trainingStatuses, trainCreature, levelUpTraining, takeOutOfTraining, findBookPlans, merchantVisits, summonTavernVisitor, buyTavernWare, buyTavernCodex, tavernSells, sellToTavern, sellCodex, sellMaterialToTavern, collectorOffers, sellToCollector, tradeUpWithCollector, rerollEnchantment, setGemIn, tradeGemsWithEnchantress, upgradeTavernVisitor, shelfFree, seenIds, scanTipDue, scanTipRead, noteLabyrinthDeath, readScanTip, nameTipDue, nameTipRead, readNameTip, renameCreature, wornBy, scanMode, setScanMode, caches, openCaches, addCache, sealed, sealScan, unsealScan, scanCharges: charges, scansNow, takeScanCharge, canScanNew, firstScans, firstLeft, creaturesOwned, calibrating: calibrating(firstScans), crate, crateSellValue, keepFromCrate, sellFromCrate,
    activeTab, setActiveTab,
    sellMode, selectedForSale, showSellConfirm, setShowSellConfirm,
    // Derived
    filteredInventory, tabCounts, equippedOn, lockedIds,
    weaponsOnly, armorOnly,
    discoveredCreatures, discoveredItems, speciesOwned, itemKinds,
    sellableInView, sellTotal, selectedItemsForModal,
    // Actions
    addDrop, addScan, addGold, spendGold, updateScanCount, hydrated, bookcase, bookcaseSize: bookcaseSize(bookcase), buildSchematic, upgradeBookcase, storage, wantedPlans, cage, cageSize: cageSize(cage),
    toggleFavorite, equipItem, canWear, levelOf, setMoves, learnCodex, summon, ascendCreature, ascendAway, ascendBusy, toggleSellMode, toggleSelectItem,
    selectAllInView, deselectAll, confirmSell, sellOne, findValue, sellFind,resetAll, startNew, captureCaged, releaseCaged, sendKlutzOff, klutzSendBlock, klutzClears, spendKlutzSkill, pickKlutzTrait, setKlutzSelective, setKlutzCageFilter, upgradeKlutzChest, repairKlutzShack, packUpgradesHeld, sewKlutzPack, callKlutzBack, spendKlutzPoints, respecKlutzPoints, giveKlutzSoulStone, acceptQuest, questFoundClub, questBoxFound, handOverBox, questSawStorage, questLend, questSkipTutorial, removeDrop, markSeen, gainXp, readScroll, healKlutz, setSoulStone, player, gainPlayerXp, materials, depositMaterials, refreshPacked: () => setPackedIds(packedGear()),
  };
}