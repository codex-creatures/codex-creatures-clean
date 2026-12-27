"use client";
// app/dungeon/page.tsx
// A run through dungeon 1: pick a party of up to 5, study the map scroll at
// the entrance, then step inside — from there you see only the room you're
// in and the tunnels leading on. Fight, heal and loot, and face the boss.
// The rules live in lib/dungeon/run.ts; the run is saved after every step,
// so a refresh never loses it. Going back to the Den ends it (you keep your
// bag), so a run can't be paused and picked up later.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { slotLook } from "@/components/BagSlots";
import LootWindow from "@/components/LootWindow";
import EquipPreview from "@/components/EquipPreview";
import { WEAPON_SPRITES } from "@/lib/sprites/items";
import LevelUpShow, { type LevelUpInfo } from "@/components/LevelUpShow";
import FightWon, { type WonRow } from "@/components/FightWon";
import CageReveal, { type CageFind } from "@/components/CageReveal";
import Triumph from "@/components/Triumph";
import { RICKETY_CHEST_OPEN, BURLAP_SACK_OPEN, MONEY_SACK_OPEN, TREASURE_CHEST_OPEN, STRONGBOX_OPEN, TREASURE_PILE, BOOKCASE_LOOT, CRATES_LOOT } from "@/lib/sprites/props";
import LootGrid, { stackCards } from "@/components/LootGrid";
import { useGameState, SLOT_FIELD } from "@/hooks/useGameState";
import { bagHome } from "@/lib/den3d/bag";
import type { Drop } from "@/lib/types";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { makeCreatureDrop } from "@/lib/creatures/summon";
import { creatureTypeLabel } from "@/lib/creatures/creatureType";
import { CHEST_ODDS, rollBarcodeOutcome } from "@/lib/barcodeRegistry";
import { itemToCombatStats } from "@/lib/combat/loadout";
import { WEAPON_AFFINITY } from "@/lib/items/ceilings";
import { DAMAGE_TYPE_INFO, movesAvailableTo, resolveMoves } from "@/lib/creatures/creatureData";
import { damageTypesOn, setCombatRules } from "@/lib/combat/engine";
import { STAT_MODEL_RULES } from "@/lib/combat/statModel";
import type { CreatureOrItemDrop } from "@/lib/types";
import { dropFromOutcome, weaponDrop, armorDrop, codexDrop, randomCodexMove, randomArmorSlot, scrollDrop, potionDrop } from "@/lib/drops";
import { goldenDrops, roomDepth } from "@/lib/dungeon/walkRooms";
import { bountiful, scholarly, enchanted, CHEST_ENCHANT } from "@/lib/items/enchantments";
import { dealtDamage } from "@/lib/combat/battle";
import { clubRoom, klutzClub, isClub, thiefRoom, rollBox, wantsClub, wantsThief } from "@/lib/quest";
import { startTutorialRun, TUTORIAL_HELLO, TUTORIAL_POTIONS } from "@/lib/dungeon/tutorialRun";
import { guess as witchGuess, walkAway, sitDown, type Guess, type WitchGame } from "@/lib/dungeon/witch";
import { xpForEnemy, MAX_LEVEL, shareXp, impactsFromLog, xpShown, scrollXp } from "@/lib/creatures/levels";
import { KLUTZ_DROP_ID } from "@/hooks/useGameState";
import { SECOND_WIND_HEAL, SET_BONUS } from "@/lib/items/armor";
import type { ItemKey } from "@/lib/items/ceilings";
import type { ArmorKey } from "@/lib/items/armor";
import { planFinds } from "@/lib/items/plans";
import { vaultDrops, vaultSide } from "@/lib/dungeon/vault";
import { pocketLoot } from "@/lib/dungeon/pocket";
import { VEND_ON, TRINKETS, VEND_POTIONS, vendLit, vendSell, ritual, drinkVend, trinketDrop, trinketOf, canLeave, hasTrinket, sackGold, torchDim, partyHats, nuggetDistance, nuggetLine, vendMods, ritualFallen, ritualDonors } from "@/lib/dungeon/vend";
import VendingWindow from "@/components/dungeon/VendingWindow";
import { cornerCrateFind, squadsOf, entryFee, CHEST_DROPS, CHEST_CODEX_CHANCE, CHEST_TOOLS, toolFinds, capSack, bossChest, bossLoot, MINIBOSS_SCROLL_CHANCE, BOSS_SCROLL_CHANCE, rollDeck, ROOM_INFO, POTIONS, addToBag, bagItems, type PotionKey, hasFight, fightEnemies, minibossExtras, bossSoulStone, codexPrice, wareName, wareDrop, BOSS_REVIVAL, GOLDEN_GOLD, REVIVE_HP, BAG_MAX, type Ware, BACKPACK, BINDLE, onBindle, bagSize, bagName, isPotionEntry, gearEntry, gearIdOf, lootEntry, lootIdOf, type BagEntry, type FloorItem, startRun, stepInside, canMoveOn, moveOn, runPosition, leaveRoom, atTheTop, wonAtTop, setTeam, healInPool, fightingTeam, gearName, endRun, loadDungeon, saveDungeon, fightContainer, usedUp, type SackItem, type GotItem, type DungeonRun, type Room, curse, illnessTick, illnessesOf, withIllnesses, dungeonOf, gearOf, DUNGEONS, witchPrize, ILLNESS_DAMAGE, bossLevel, roomFoe, potionHeal, type DungeonId, campCages, needsSlot, nextToTake, floorRank, sackRank, stowDrop, rareLeftBehind, merchantOffer, buysHere, droppedPieceStats, dynamiteHere, takeDynamite, shelfCodex, SCROLL_LOOKS, scrollLooksLeft, leaveSack as leaveRunSack, broodGrowth } from "@/lib/dungeon/run";
import { countDaily } from "@/lib/daily";
import { noteItemUsed, noteWin, updateChallenge, usedItemOn } from "@/lib/challenge";
import { isCreatureDrop } from "@/lib/types";
import { SPECIES_RACES } from "@/lib/creatures/racesV2";
import { rarityOfCreature } from "@/lib/creatures/ascend";
import { teamSize } from "@/lib/dungeon/run";
import { countCampaign, drankOn, noteDrank, onlyEffective } from "@/lib/campaign";
import { comeHome, loadTavern, updateTavern, wantsStorehouse } from "@/lib/tavern";
import DenFrame from "@/components/DenFrame";
import { testLevelCap } from "@/lib/statModelSwitch";
import { BattleView, loadOwnedCreatures, usePlayableBattle, MUTED, type Match, type MemberInfo, type OwnedCreature, type BagItem } from "@/components/BattleScreen";
import { BOSS_PARTS_OF, bossTeam, broodGrown } from "@/lib/creatures/bosses";
import { broodBitesIn } from "@/lib/dungeon/brood";
import DungeonMapView from "@/components/DungeonMapView";
import DungeonRoomView from "@/components/DungeonRoomView";
import dynamic from "next/dynamic";
import { WalkMap, type WalkState } from "@/components/WalkParts";
import { startWalkRun, walkInto, walkKeep, walkRoom, headHome } from "@/lib/dungeon/walkRun";
import { shelfHasCodex, dynamiteOnFloor } from "@/lib/world/walkWorld";
import { openWalkSave, recoverWalkSave, canRecover, newWalkRun } from "@/lib/world/migrate";
import { FLARE_WALK, shutPlan } from "@/lib/dungeon/torch";
import { layoutFloorplan, type Progress } from "@/lib/dungeon/layout";
import { locate, locateRoom, locatorFinds } from "@/lib/dungeon/people";
import EncounterCards from "@/components/EncounterCards";
// The walk, drawn in 3D (decision 38): Three.js loads only once you're walking, not for the classic dungeons.
const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <div style={{ flex: 1, background: "#000" }} /> });
import { CardsFan } from "@/components/CardStack";
import GearViewModal from "@/components/GearViewModal";
import Sheet from "@/components/Sheet";
import { TOOLS, toolDrop, isLocator, type LocatorKey } from "@/lib/items/materials";
import { fullBoxes } from "@/lib/items/storage";
import Entrance from "@/components/dungeon/Entrance";
import MapFirst from "@/components/dungeon/MapFirst";
import AtEntrance from "@/components/dungeon/AtEntrance";
import RoomScreen from "@/components/dungeon/RoomScreen";
import Party from "@/components/dungeon/Party";
import RunOver from "@/components/dungeon/RunOver";
import Haul from "@/components/dungeon/Haul";
import Bag from "@/components/dungeon/Bag";
import Shaker from "@/components/dungeon/Shaker";
import { useDungeonSave } from "@/hooks/useDungeonSave";
import { forgetDenView } from "@/lib/den3d/view";
import { beatenTitle, clearedLine, chestName, dropLabel } from "@/lib/dungeon/runText";
import { useLeftHanded } from "@/lib/handedness";
import { onTrialsPage } from "@/lib/dungeon/run";
import { readSave } from "@/lib/save";
import { useTrialsAccess } from "@/hooks/useTrialsAccess";
import TrialsHall from "@/components/trials/TrialsHall";
import TrialDefeat from "@/components/trials/TrialDefeat";
import { CHAPTERS, chapterById, chapterOf, dungeonById, stageAfter, stageById } from "@/lib/trials/chapters";
import { loadTrials, saveTrials, updateTrials, noteOpened, noteSeen, rewardDelivered, stillToGive, pendingRewards, type TrialReward, type TrialsSave } from "@/lib/trials/progress";
import { enterDungeon, descend, retryStage, finishDungeon, abandonDungeon, reconcile, checkLoadout, loadoutOf, type Both } from "@/lib/trials/play";
import { containerId, trialOf } from "@/lib/trials/stage";
import { lossOf } from "@/lib/trials/lesson";
import { TRIALS_NAME } from "@/lib/trials/access";
import { EQUIP_SLOTS } from "@/hooks/useGameState";

export default function DungeonPage() {
  const game = useGameState();
  const router = useRouter();
  const { lab, setLab, update, updateRun, updateBag, takeOne, itemsById, itemOf, slotOf, carry, here } = useDungeonSave(game);
  // The Trials (docs/design/trials.md): this same screen on /trials plays a Trials stage (its run in its own save field:
  // lib/dungeon/run.ts loadDungeon), with the hall (components/trials/TrialsHall.tsx) in place of the entrance.
  // Everything Trials-only below is behind `trial`; the Labyrinth plays as it always has.
  const trial = onTrialsPage();
  const trialsAccess = useTrialsAccess(); // (the Labyrinth's entrance shows the Trials' button to the Testing account)
  const [trials, setTrials] = useState<TrialsSave | null>(null);
  const [entered, setEntered] = useState(false); // in the stage (else the hall), on /trials
  const [ending, setEnding] = useState<string[] | null>(null); // a chapter's closing lines, as its last dungeon's cleared
  const [owned, setOwned] = useState<OwnedCreature[]>([]);
  const [lootOpen, setLootOpen] = useState(false); // an opened chest or sack, in its window with your bag
  // …a bookcase's or a corner crate's finds (SackItem.find), titled as it and showing just them (till the window shuts).
  const [lootFrom, setLootFrom] = useState<"bookcase" | "box" | "alcove" | null>(null);
  // (A crate's, the bookcase's or an alcove's chest's window: just their own finds, SackItem.find.)
  const findOf = (from: typeof lootFrom) => (from === "bookcase" ? "shelf" as const : from);
  const closeLoot = () => { setLootOpen(false); setLootFrom(null); };
  const [notes, setNotes] = useState<string[]>([]);
  // Creatures that just levelled up: their show plays over the room (LevelUpShow).
  const [levelUps, setLevelUps] = useState<LevelUpInfo[]>([]);
  // A fight just won: the XP each creature got (FightWon), then Loot or Leave; its level-ups play after.
  const [won, setWon] = useState<{ rows: WonRow[]; ups: LevelUpInfo[]; loot: boolean } | null>(null);
  // A cage just opened: what came out of it, shown over the room (CageReveal; null: it was empty).
  const [cageShow, setCageShow] = useState<CageFind | undefined>(undefined);
  // Leaving for the Den: keep showing what's on screen until the Den loads
  // (otherwise the entrance flashes up for a moment on the way out).
  const [leaving, setLeaving] = useState(false);          // anything else that just happened (e.g. Second Wind)
  // The creature cards for the fight you've walked into (tap the creatures; see EncounterCards).
  const [cardsOpen, setCardsOpen] = useState(false);
  // (World version 24) A room's vending machine, opened up (lib/dungeon/vend.ts); and the Party Hats' confetti over the next level-up show.
  const [vendOpen, setVendOpen] = useState(false);
  const [confetti, setConfetti] = useState(false);
  // A weapon or armour piece you just found, opened up (to compare and swap).
  const [viewGear, setViewGear] = useState<CreatureOrItemDrop | null>(null);
  // Gear about to go on a creature: compare first (EquipPreview), then equip.
  // From your bag (entry), or still in the open chest (sackId: its drop id).
  const [equipAsk, setEquipAsk] = useState<{ entry?: BagEntry; sackId?: string; creatureId: string } | null>(null);
  // (A Trials team's gear is locked till its dungeon ends: docs/design/trials.md §4.)
  const TRIAL_GEAR_LOCKED = "🔒 Your team's gear is locked till this dungeon ends.";
  const askEquip = (entry: BagEntry, creatureId: string) => (trial ? setNotes([TRIAL_GEAR_LOCKED]) : setEquipAsk({ entry, creatureId }));
  // The roster or the bag, open over the screen (see Sheet).
  const [sheet, setSheet] = useState<"roster" | "bag" | null>(null);
  const [bagStart, setBagStart] = useState<number | undefined>(undefined); // the bag opened on this slot (the merchant's Use)
  // Foes have seen you and are coming (the walk's "!"): no bag till the fight (opening it would stop them while you
  // drank or swapped gear); the party can still be reordered (the user, 2026-11-21).
  const [alarmed, setAlarmed] = useState(false);
  const [retreatArmed, setRetreatArmed] = useState(false);
  // Left-handed mode (Settings): the dock mirrored, Bag and Retreat on the left by the stick (lib/handedness.ts).
  const leftHanded = useLeftHanded();
  const side = (right: boolean) => (leftHanded ? { order: right ? 0 : 1 } : undefined);
  const [giveUpArmed, setGiveUpArmed] = useState(false); // a run that can't be opened: tap twice to give it up
  const [leaveAsk, setLeaveAsk] = useState(false); // tapped back to the Den mid-run: it ends the run, so a word first
  // Bumped to shake the screen (the witch's stab, and the illness after it).
  const [shake, setShake] = useState(0);

  // Put a weapon or armour piece from the bag on a creature. Loot joins your
  // storage first; whatever it replaces takes its place in the bag.
  function equipFromBag(entry: BagEntry, creatureId: string) {
    const cur = loadDungeon();
    const it = itemOf(entry, cur.meta);
    const slot = it && slotOf(it);
    if (!it || !slot || !game.canWear(creatureId, it)) return; // (too young for it: lib/items/gearLevel.ts; the bag stays as it was)
    const loot = { ...(cur.meta.loot ?? {}) };
    if (lootIdOf(entry)) { game.addDrop(it); delete loot[it.id]; }
    const old = game.equipment[creatureId]?.[SLOT_FIELD[slot]];
    const bag = cur.meta.bag.map((e) => (e === entry ? (old ? gearEntry(old) : null) : e)).filter((e): e is BagEntry => e !== null);
    update({ ...cur, meta: { ...cur.meta, bag, loot } });
    game.equipItem(creatureId, slot, it.id);
  }

  // A potion drunk: this run's boss won't count for the campaign's "without a potion" quests.
  const drankHere = () => { const id = loadDungeon().run?.id; if (id) { noteDrank(id); updateChallenge((s) => noteItemUsed(s, id)); } };
  // A Revival Elixir used: with a potion, what the Challenge's "without a potion or an elixir" rules out (lib/challenge.ts).
  const elixirHere = () => { const id = loadDungeon().run?.id; if (id) updateChallenge((s) => noteItemUsed(s, id)); };

  // Used from the bag mid-fight: a potion, a weapon for the creature on the
  // field, or a Revival Elixir (on a knocked-out teammate: the fight brings it back).
  function useFromBag(key: string, activeIndex: number) {
    const e = key as BagEntry;
    if (isPotionEntry(e)) { takeOne(e); drankHere(); return; }
    if (itemOf(e)?.tool === "revival") { spendTool(e); elixirHere(); return; }
    const creatureId = loadDungeon().run?.current?.fighters?.[activeIndex];
    if (creatureId) equipFromBag(e, creatureId);
  }

  // The bag's contents as the battle screen shows them.
  const bagForBattle = (bag: BagEntry[]): BagItem[] => [
    ...bagItems(bag.filter(isPotionEntry)),
    ...bag.flatMap((e) => (itemOf(e)?.tool === "revival" ? [{ key: e, name: TOOLS.revival.name, icon: TOOLS.revival.icon, count: 1, revive: REVIVE_HP }] : [])),
    ...bag.flatMap((e) => {
      const w = itemOf(e);
      if (!w || w.itemCategory !== "weapon" || !w.itemKey) return [];
      const aff = DAMAGE_TYPE_INFO[WEAPON_AFFINITY[w.itemKey]];
      return [{ key: e, name: w.name, icon: "🗡️", count: 1, weapon: { ...itemToCombatStats(w.stats), affinity: WEAPON_AFFINITY[w.itemKey] },
        detail: damageTypesOn() ? `${aff.icon} ${aff.name} · ${w.rarity}` : w.rarity }];
    }),
  ];

  // Leave something from the bag on the floor, to make room. (Your own gear
  // leaves your storage too: it's down here now.)
  function leaveOnFloor(entry: BagEntry) {
    const cur = loadDungeon();
    if (!cur.run) return;
    const loot = { ...(cur.meta.loot ?? {}) };
    let item: FloorItem | null = null;
    if (isPotionEntry(entry)) item = { room: here(cur.run), potion: entry };
    else {
      const it = itemOf(entry, cur.meta);
      // (A vending machine's trinket: the rock can't be put down; the rest vanish rather than lie on the floor.)
      if (!canLeave(trinketOf(it))) return;
      if (it && !trinketOf(it)) item = { room: here(cur.run), drop: it };
      if (it && gearIdOf(entry)) game.removeDrop(it.id);
      const l = lootIdOf(entry);
      if (l) delete loot[l];
    }
    const i = cur.meta.bag.indexOf(entry);
    const bag = i < 0 ? cur.meta.bag : [...cur.meta.bag.slice(0, i), ...cur.meta.bag.slice(i + 1)];
    // (If you picked it up this run, it's not part of your haul any more.)
    const got = [...(cur.run.got ?? [])];
    const gi = got.findIndex((g) => (item?.potion ? "potion" in g && g.potion === item.potion : "drop" in g && g.drop.id === item?.drop?.id));
    if (gi >= 0) got.splice(gi, 1);
    update({ meta: { ...cur.meta, bag, loot }, run: { ...cur.run, got, floor: [...(cur.run.floor ?? []), ...(item ? [item] : [])] } });
  }

  // Take something that was waiting for room.
  function takePending(id: string) {
    const cur = loadDungeon();
    const x = cur.run?.pending?.find((p) => p.id === id);
    const meta = x && stowDrop(cur.meta, x);
    if (!cur.run || !meta) return;
    update({ meta, run: { ...cur.run, pending: (cur.run.pending ?? []).filter((p) => p.id !== id) } });
  }

  // Whatever's still waiting stays on the floor.
  const leavePending = (r: DungeonRun): DungeonRun =>
    r.pending?.length ? { ...r, floor: [...(r.floor ?? []), ...r.pending.map((x) => ({ room: here(r), drop: x }))], pending: [] } : r;

  // ── The haul (the boss is beaten) ───────────────────────────────
  // One screen: the boss's chest, then everything you left on the floors (and
  // anything that was waiting for room), yours to take — but only as much as
  // your bag holds (the user, 2026-10-26: most of what's left is junk you
  // don't want; 2026-11-02: one looting screen, then home). Heading home picks
  // up whatever takes no room (gold, creature cards) on the way out.
  const [cheered, setCheered] = useState(false);          // the celebration's been seen
  const [haulOpen, setHaulOpen] = useState<"boss" | "floor" | null>(null);
  function sweepFree() {
    const cur = loadDungeon();
    if (!cur.run || cur.run.status !== "cleared") return;
    const roomless = (d: Drop) => d.dropType === "reward" || d.dropType === "card" || d.dropType === "creature";
    const all: FloorItem[] = [...(cur.run.floor ?? []), ...(cur.run.pending ?? []).map((x) => ({ room: "", drop: x }))];
    const sack = cur.run.current?.sack ?? [];
    const free = [...all.flatMap((f) => (f.drop && roomless(f.drop) ? [f.drop] : [])),
      ...sack.flatMap((x) => ("gold" in x ? [goldOnly(sackGold(cur.meta, x.gold))] : "gear" in x && roomless(x.gear) ? [x.gear] : []))];
    for (const d of free) {
      if (d.dropType === "reward") game.addGold(d.amount);
      else game.addDrop({ ...d, dropType: "card" } as Drop);
    }
    const current = cur.run.current && { ...cur.run.current, sack: sack.filter((x) => !("gold" in x) && !("gear" in x && roomless(x.gear))) };
    update({ ...cur, run: { ...cur.run, current, floor: all.filter((f) => !(f.drop && roomless(f.drop))), pending: [], got: [...(cur.run.got ?? []), ...free.map((drop) => ({ drop }))] } });
  }
  // A thing on the floor: what it is (a potion as a stored-potion drop, for the bag).
  const floorDrop = (f: FloorItem): Drop => f.drop ?? potionDrop("", f.potion!);
  // Pick up something from the floor into your bag (if it fits).
  function floorTake(i: number) {
    const cur = loadDungeon();
    const f = cur.run?.floor?.[i];
    const meta = f && stowDrop(cur.meta, floorDrop(f));
    if (!cur.run || !f || !meta) return;
    const got: GotItem = f.drop ? { drop: f.drop } : { potion: f.potion! };
    update({ meta, run: { ...cur.run, floor: (cur.run.floor ?? []).filter((_, j) => j !== i), got: [...(cur.run.got ?? []), got] } });
  }
  // Put something from your bag down, to make room.
  function floorPut(bagIndex: number) {
    const e = loadDungeon().meta.bag[bagIndex];
    if (e) leaveOnFloor(e);
  }
  // Onto a bag slot: a full slot swaps (its thing goes on the floor, at the end, so i still points at the same thing).
  function floorSwap(i: number, bagIndex: number) {
    const cur = loadDungeon();
    const f = cur.run?.floor?.[i];
    if (!f) return;
    if (needsSlot(cur.meta, floorDrop(f)) && cur.meta.bag[bagIndex]) floorPut(bagIndex);
    floorTake(i);
  }
  function floorTakeAll() {
    for (let guard = 0; guard < 100; guard++) {
      const cur = loadDungeon();
      const full = cur.meta.bag.length >= bagSize(cur.meta);
      const floor = cur.run?.floor ?? [];
      const i = nextToTake(floor, (f) => !needsSlot(cur.meta, floorDrop(f)), floorRank, full);
      if (i < 0) break;
      floorTake(i);
      if ((loadDungeon().run?.floor ?? []).length === floor.length) break;
    }
  }

  const battle = usePlayableBattle((m) => updateRun((r) => ({ ...r, battle: m })));

  useEffect(() => {
    // A run from before phase 2a is given its placements and saved; a damaged one is held (lib/world/migrate.ts).
    let saved = openWalkSave(loadDungeon(), saveDungeon);
    // (The Trials: the stage run and its expedition put right together, lib/trials/play.ts reconcile; mid-fight, straight
    // back into it, otherwise the hall with Resume.)
    if (trial) {
      const t0 = loadTrials(), b = reconcile(t0, saved);
      if (b.save !== saved) saveDungeon(b.save);
      if (b.trials !== t0) saveTrials(b.trials);
      saved = b.save;
      setTrials(b.trials);
      setEntered(!!saved.run?.battle);
    }
    setLab(saved);
    forgetDenView(); // (back in the Den after a run, you're in its middle again)
    setOwned(loadOwnedCreatures());
    // Back in the middle of a fight? Carry on where you left off.
    if (saved.run?.battle && saved.run.current && !saved.run.current.done) battle.resume(saved.run.battle as Match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gear put on mid-run (Klutz's Club) shows up in the fight.
  useEffect(() => {
    if (game.hydrated) setOwned(loadOwnedCreatures());
  }, [game.hydrated, game.equipment, game.inventory]);

  // ── The Trials (on /trials only: docs/design/trials.md) ─────────────
  // Their progress and the stage run, written together (lib/trials/play.ts gives both).
  function writeBoth(b: Both) {
    saveTrials(b.trials);
    update(b.save);
    setTrials(b.trials);
  }
  // A Trials bag's finds come home (into storage, as the Labyrinth's bag does: lib/den3d/bag.ts).
  function bringHome(bag: BagEntry[], loot: Record<string, Drop> | undefined) {
    const shelf = game.bookcaseSize - game.inventory.filter((x) => x.dropType === "item" && x.codexMove).length;
    const { home, potions } = bagHome(bag, loot ?? {}, shelf);
    for (const x of home) game.addDrop(x);
    for (const p of potions) game.addDrop(potionDrop("", p));
  }
  // A room's line the first time you walk in (then never again: a retry or a replay doesn't repeat it).
  function trialLine(stageId: string, room: string): string | undefined {
    const line = stageById(stageId)?.lines?.[room], key = `line:${stageId}:${room}`;
    if (!line || loadTrials().seen.includes(key)) return undefined;
    setTrials(updateTrials((t) => noteSeen(t, key)));
    return line;
  }
  const stageStart = (save: { run: DungeonRun | null }) => {
    const mark = trialOf(save.run), line = mark && trialLine(mark.stage, save.run!.map.start);
    setNotes(line ? [line] : []);
  };
  function enterTrial(dungeon: string, team: string[]) {
    const t = loadTrials(), cur = loadDungeon();
    if (t.expedition) return;
    if ((cur.meta.bag ?? []).length) bringHome(cur.meta.bag, cur.meta.loot); // (a stray stage run's finds: play.ts reconcile)
    const labMeta = (readSave().labyrinth as { meta?: Parameters<typeof bagSize>[0] } | undefined)?.meta;
    const b = enterDungeon(t, dungeon, team, lockNow(team), labMeta ? bagSize(labMeta) : BINDLE);
    if (!b) return;
    writeBoth(b);
    battle.clear();
    setEntered(true);
    stageStart(b.save);
  }
  function resumeTrial() {
    setEntered(true);
    const r = loadDungeon().run;
    if (r?.battle && r.current && !r.current.done) battle.resume(r.battle as Match);
  }
  function abandonTrial() {
    const b = abandonDungeon(loadTrials(), loadDungeon());
    bringHome(b.home.bag, b.home.loot);
    battle.clear();
    writeBoth(b);
    setEntered(false);
  }
  function retryTrial() {
    const b = retryStage(loadTrials(), loadDungeon());
    if (!b) return;
    battle.clear();
    closeLoot();
    writeBoth(b);
    stageStart(b.save);
  }
  // The guardian's beaten: down to the next stage, or (the last) the dungeon's cleared and its reward kept to hand over.
  function trialNext() {
    const t = loadTrials(), cur = loadDungeon(), e = t.expedition;
    if (!e || !cur.run) return;
    closeLoot();
    setWalkPanel(false);
    if (stageAfter(e.dungeon, e.stage)) {
      const b = descend(t, { ...cur, run: leavePending(cur.run) });
      if (!b) return;
      writeBoth(b);
      stageStart(b.save);
      return;
    }
    const b = finishDungeon(t, cur);
    if (!b) return;
    bringHome(b.home.bag, b.home.loot);
    writeBoth(b);
    setEntered(false);
    setNotes([]);
    const ch = chapterOf(e.dungeon);
    if (ch && !e.replay && ch.dungeons[ch.dungeons.length - 1].id === e.dungeon) setEnding(ch.ending);
  }
  // A reward into your storage: only what isn't there already (a double tap, a reload part-way: progress.ts stillToGive).
  function takeReward(r: TrialReward) {
    if (fullBoxes(game.inventory, game.storage).length > 0) return;
    const owned = new Set(game.inventory.map((d) => d.id));
    for (const d of stillToGive(r, owned)) game.addDrop(d);
  }
  // …and once all of it's there, it's handed over (so it's never given again).
  useEffect(() => {
    if (!trial || !trials || !game.hydrated) return;
    const owned = new Set(game.inventory.map((d) => d.id));
    const done = pendingRewards(trials).filter((r) => r.drops.every((d) => owned.has(d.id)));
    if (done.length === 0) return;
    const next = done.reduce((t, r) => rewardDelivered(t, r.dungeon), loadTrials());
    saveTrials(next);
    setTrials(next);
  }, [trial, trials, game.hydrated, game.inventory]);
  // What each of a team wears, and the moves it fights with (its fighter's: its chosen moves, or its own), to lock as it
  // goes in and to check against when it comes back (lib/trials/play.ts checkLoadout).
  const movesNow = (id: string) => byId(id)?.fighter.skills.map((s) => s.name);
  const lockNow = (team: string[]) => Object.fromEntries(team.map((id) => [id, { ...loadoutOf([id], game.equipment)[id], moves: movesNow(id) }]));
  // Its moves can be put back only if it still knows every one (a codex move forgotten since stays forgotten: changing
  // slots forgets a learned move, lib/creatures/instance.ts pruneMoves, and putting it back mustn't teach it again).
  function movesBack(id: string, moves: string[] | undefined): boolean {
    const c = byId(id), drop = game.inventory.find((d) => d.id === id) as CreatureOrItemDrop | undefined;
    if (!moves || !c || !drop) return !moves;
    // (What it knows: its own moves and what it's learned, and what the game fills its slots with by itself: resolveMoves.)
    const known = new Set([...movesAvailableTo(c.template, drop.learned, drop.moves), ...resolveMoves(c.template, drop.moves), ...resolveMoves(c.template)].map((m) => m.name));
    return moves.every((m) => known.has(m));
  }
  // The team's gear and moves back as they went in (everything still theirs: the hall offers it only then).
  function restoreLoadout() {
    const e = loadTrials().expedition;
    if (!e) return;
    for (const id of e.team) {
      const l = e.loadout[id] ?? {};
      for (const slot of EQUIP_SLOTS) {
        const want = l[SLOT_FIELD[slot]] ?? null;
        if ((game.equipment[id]?.[SLOT_FIELD[slot]] ?? null) !== want) game.equipItem(id, slot, want);
      }
      if (l.moves && (movesNow(id) ?? []).join("|") !== l.moves.join("|") && movesBack(id, l.moves)) game.setMoves(id, l.moves);
    }
  }

  const byId = (id: string) => owned.find((c) => c.id === id);
  const run = lab?.run ?? null;
  // (The game's rules, the New stats, for every run, one started before 2026-12-19 too: lib/statModelSwitch.ts. Set as the
  // page draws, so every fighter built on it follows them.)
  setCombatRules(STAT_MODEL_RULES);
  // No going back to the Den mid-fight, or from a room you haven't dealt with
  // yet (the same rule as taking a tunnel on).
  const denLocked = !!run && run.status === "exploring" && ((!canMoveOn(run) && !run.walk) || (!!battle.match && !battle.match.state.winner));
  const inRun = !!run;
  useEffect(() => {
    if (!inRun) return;
    // Esc would go back a page (EscapeBack), skipping the run's ending: the Den button does that.
    const stop = (e: KeyboardEvent) => { if (e.key === "Escape") e.preventDefault(); };
    window.addEventListener("keydown", stop);
    return () => window.removeEventListener("keydown", stop);
  }, [inRun]);

  // ── Starting and ending runs ──────────────────────────────────────
  // Rolling a walkable layout takes a moment (up to ~2 s for the Labyrinth's):
  // the screen says so first, rather than freezing on the Enter button.
  const [lighting, setLighting] = useState(false);
  function begin(party: string[], dungeon: DungeonId = 1, walk = false) {
    if (!lab || fullBoxes(game.inventory, game.storage).length > 0) return;
    if (walk && !lighting) {
      setLighting(true);
      setTimeout(() => { try { startBegun(party, dungeon, walk); } finally { setLighting(false); } }, 60);
      return;
    }
    startBegun(party, dungeon, walk);
  }
  function startBegun(party: string[], dungeon: DungeonId, walk: boolean) {
    if (!lab || fullBoxes(game.inventory, game.storage).length > 0) return;
    const meta = lab.meta;
    const deep = dungeon > 1;
    const quest = dungeon === 1 && (wantsClub(game.quest) || wantsThief(game.quest));
    const fee = entryFee(dungeon, lab.meta, quest);
    if (fee > 0 && !game.spendGold(fee)) return;
    const hp = Object.fromEntries(party.map((id) => [id, lab.meta.injuries[id] ?? 1]));
    const team = party.slice(0, squadsOf(dungeon).team).filter((id) => hp[id] > 0);
    // Klutz's dynamite quest: the large room is its storehouse (lib/tavern.ts).
    const dynamite = wantsStorehouse(loadTavern());
    if (dungeon === 0) {
      const n = (lab.meta.campRuns ?? 0) + 1;
      // Its chief's cages: two creatures of races your party hasn't got, the first time.
      const races = party.flatMap((id) => byId(id)?.template.races ?? []);
      const cages = campCages((lab.meta.campClears ?? 0) === 0, races);
      // "New": the same Encampment, walked round by torchlight (lib/dungeon/walkRun.ts).
      const run = walk ? newWalkRun(startWalkRun(party, team, hp, n, cages, onBindle(lab.meta))) : startRun(party, team, hp, n, Math.random, 0, false, onBindle(lab.meta), cages);
      update({ meta: { ...meta, campRuns: n }, run });
      return;
    }
    if (dungeon === 4) {
      const n = (lab.meta.minoRuns ?? 0) + 1;
      // Dungeon Crawling (the Hydra's layout: walkRun.ts) or Speed Scroll.
      const run = walk ? newWalkRun(startWalkRun(party, team, hp, n, [], onBindle(lab.meta), Math.random, 4, dynamite)) : startRun(party, team, hp, n, Math.random, 4, dynamite, onBindle(lab.meta));
      update({ meta: { ...meta, minoRuns: n }, run });
      return;
    }
    if (dungeon === 3) {
      const n = (lab.meta.abyssRuns ?? 0) + 1;
      // Dungeon Crawling (since 2026-12-09: the Hydra's layout, patrols, the Brood Mother's brood: walkRun.ts) or Speed Scroll.
      const run = walk ? newWalkRun(startWalkRun(party, team, hp, n, [], onBindle(lab.meta), Math.random, 3, dynamite)) : startRun(party, team, hp, n, Math.random, 3, dynamite, onBindle(lab.meta));
      update({ meta: { ...meta, abyssRuns: n }, run });
      return;
    }
    if (deep) {
      const n = (lab.meta.deepRuns ?? 0) + 1;
      // Dungeon Crawling: the Deep Labyrinth walked round by torchlight (lib/dungeon/walkRun.ts).
      const run = walk ? newWalkRun(startWalkRun(party, team, hp, n, [], onBindle(lab.meta), Math.random, 2, dynamite)) : startRun(party, team, hp, n, Math.random, 2, dynamite, onBindle(lab.meta));
      update({ meta: { ...meta, deepRuns: n }, run });
      return;
    }
    // "New": the Labyrinth walked round by torchlight (lib/dungeon/walkRun.ts), its runs the Labyrinth's.
    if (walk && !quest) {
      update({ meta: { ...meta, runs: lab.meta.runs + 1 }, run: newWalkRun(startWalkRun(party, team, hp, lab.meta.runs + 1, [], onBindle(lab.meta), Math.random, 1, dynamite)) });
      return;
    }
    // Klutz's box: until it's back, runs are the quest's short run, walked by torchlight (lib/dungeon/tutorialRun.ts):
    // the club in the corridor, then the thief.
    if (quest) {
      game.acceptQuest();
      // (Straight in, no scroll first: there's only the one way, and Klutz shows you it. His potions top your bag
      // up to two Lesser Potions, so leaving and coming back doesn't hand out more.)
      update({ meta: { ...meta, runs: lab.meta.runs + 1, bag: addToBag(meta.bag ?? [], TUTORIAL_POTIONS.slice((meta.bag ?? []).filter((e) => e === "lesser").length), bagSize(meta)) }, run: stepInside(startTutorialRun(party, team, hp, lab.meta.runs + 1, !wantsClub(game.quest))) });
      setNotes([TUTORIAL_HELLO]);
      return;
    }
    const r = startRun(party, team, hp, lab.meta.runs + 1, Math.random, 1, dynamite, onBindle(lab.meta));
    update({ meta: { ...meta, runs: lab.meta.runs + 1 }, run: r });
  }

  // Klutz's dynamite: yours for good as soon as you pick it up (no bag slot,
  // and it comes home whatever happens next: there isn't another).
  function grabDynamite() {
    if (!dynamiteHere(loadDungeon().run?.current ?? null)) return;
    updateTavern((t) => ({ ...t, dynamite: true }));
    updateRun(takeDynamite);
  }

  function goHome() {
    sweepFree();
    const cur = loadDungeon();
    // What you found goes into storage, and the whole bag empties (lib/den3d/bag.ts).
    const shelf = game.bookcaseSize - game.inventory.filter((x) => x.dropType === "item" && x.codexMove).length;
    const { home, potions, bag, loot } = bagHome(cur.meta.bag ?? [], cur.meta.loot ?? {}, shelf);
    for (const x of home) game.addDrop(x);
    for (const p of potions) game.addDrop(potionDrop("", p));
    // The daily quests (lib/daily.ts): rooms finished this run, and a win.
    if (cur.run) countDaily("room", cur.run.cleared.length);
    if (cur.run && (cur.run.status === "cleared" || wonAtTop(cur.run))) {
      countDaily(`win:${dungeonOf(cur.run)}`);
      if (!drankOn(cur.run.id)) countCampaign(`clean:${dungeonOf(cur.run)}`); // (the campaign: its boss beaten without a potion)
      // The Challenge (lib/challenge.ts): this boss, beaten with its quirk? Who went in, as they are now.
      const run = cur.run, went = run.party.flatMap((id) => { const c = game.inventory.find((d) => d.id === id); return c && isCreatureDrop(c) ? [c as CreatureOrItemDrop] : []; });
      updateChallenge((s) => noteWin(s, { dungeon: dungeonOf(run), teamSize: teamSize(run), usedItem: usedItemOn(s, run.id),
        team: went.map((c) => ({ races: SPECIES_RACES[c.creatureId ?? ""] ?? [], rarity: rarityOfCreature(c) })) }));
    }
    update(endRun({ ...cur, meta: { ...cur.meta, bag, loot } }));
    updateTavern(comeHome); // home: a visitor from before the clock stays a run less
    battle.clear();
    setNotes([]);
  }


  // ── Room rewards ──────────────────────────────────────────────────
  function give(drops: Drop[], also: (r: DungeonRun) => DungeonRun = (r) => r) {
    carry(drops);
    updateRun((r) => also({ ...r, loot: [...r.loot, ...drops.map(dropLabel)], got: [...(r.got ?? []), ...drops.map((drop) => ({ drop }))] }));
  }

  const goldOnly = (amount: number): Drop => ({ id: crypto.randomUUID(), barcode: "", dropType: "reward", rewardKind: "resource", amount, createdAt: new Date().toISOString() });
  const markDone = (r: DungeonRun): DungeonRun => (r.current ? { ...r, current: { ...r.current, done: true } } : r);

  function takeTreasure(room: Room) {
    give([goldOnly(room.gold ?? 0)], markDone);
  }

  function openChest() {
    // A golden chest room (GOLDEN_CHEST_ROOM): only with a Gold Key from your bag, used up; no key, it
    // stays shut till you bring one. Inside: a golden chest's finds and gold, in place of the chest's own.
    const here = loadDungeon().run;
    if (here?.current?.golden) {
      const key = (loadDungeon().meta.bag ?? []).find((e) => itemOf(e)?.tool === "gold_key");
      if (!key) { setNotes(["🔒 The golden chest is locked. You need a Gold Key in your bag."]); return; }
      spendTool(key);
      countCampaign("goldchest");
      setNotes(["🔑 The Gold Key turns, and the golden chest opens."]);
      const gold = GOLDEN_GOLD[0] + Math.floor(Math.random() * (GOLDEN_GOLD[1] - GOLDEN_GOLD[0] + 1));
      const sack: SackItem[] = [{ gold }, ...goldenDrops(dungeonOf(here)).map((d): SackItem => ({ gear: d }))];
      updateRun((r) => (r.current ? { ...r, current: { ...r.current, sack: [...(r.current.sack ?? []), ...sack], opened: true, done: true } } : r));
      setLootOpen(true);
      return;
    }
    const sack = chestFinds();
    // (On top of anything a corner crate or the bookcase in the room gave up and you left: SackItem.find.)
    updateRun((r) => (r.current ? { ...r, current: { ...r.current, sack: [...(r.current.sack ?? []), ...sack], opened: true, done: true } } : r));
    setLootOpen(true);
  }
  // A chest room's chest's finds (an alcove's small chest holds the same: walkAlcove).
  function chestFinds(): SackItem[] {
    // Barcode-style drops. (When the barcode merchant outcome arrives, it must be left out here.)
    const drops: Drop[] = [];
    while (drops.length < CHEST_DROPS) {
      const d = enchanted(dropFromOutcome(rollBarcodeOutcome(CHEST_ODDS)), CHEST_ENCHANT);
      if (d) drops.push(d);
    }
    if (Math.random() < CHEST_CODEX_CHANCE) drops[drops.length - 1] = codexDrop(randomCodexMove());
    // (Where people wander, now and then a locator on top: people.ts LOCATOR_FIND.)
    return [...capSack([...drops.map((d): SackItem => (d.dropType === "reward" ? { gold: d.amount } : { gear: d })), ...toolFinds(CHEST_TOOLS)]),
      ...(loadDungeon().run?.walk?.people ? locatorFinds() : []),
      // …and the Den's schematics you want next, now and then (lib/items/plans.ts; none in the Encampment).
      ...planFinds("chest", dungeonOf(loadDungeon().run ?? {}), game.wantedPlans())];
  }

  // A codex takes a bag slot: no room, no sale (sell something to him first).
  function buyCodex(move: string) {
    const cur = loadDungeon();
    const room = cur.run?.current;
    if (!room?.offers?.includes(move) || room.bought?.includes(move) || (cur.meta.bag ?? []).length >= bagSize(cur.meta) || !game.spendGold(codexPrice(move))) return;
    const codex = codexDrop(move);
    carry([codex]);
    countCampaign("buy");
    updateRun((r) => (r.current ? { ...r, spent: (r.spent ?? 0) + codexPrice(move), loot: [...r.loot, `Codex: ${move}`], got: [...(r.got ?? []), { drop: codex }], current: { ...r.current, bought: [...(r.current.bought ?? []), move] } } : r));
  }

  function healOne(id: string) {
    updateRun((r) => markDone(healInPool(r, id)));
    // Walking, the pool's window goes (the walk waits while it's up): on you go.
    if (loadDungeon().run?.walk) setWalkPanel(false);
  }

  // ── The battle bag ──────────────────────────────────────────────
  // The merchant's cart: one of each thing. Potions, scrolls and tools take
  // a bag slot; materials go in your pouch.
  function buyWare(w: Ware) {
    const cur = loadDungeon();
    if ("backpack" in w) {
      // The rugged backpack, off his cart: more room in your bag from now on.
      if (!onBindle(cur.meta) || cur.run?.current?.bought?.includes(w.key) || !game.spendGold(w.price)) return;
      update({ ...cur, meta: { ...cur.meta, bagSize: BACKPACK } });
      countCampaign("buy");
      setNotes((n) => [...n, `🎒 A rugged backpack! You can carry ${BACKPACK} things now (your bindle held ${BINDLE}).`]);
      updateRun((r) => (r.current ? { ...r, bindle: undefined, spent: (r.spent ?? 0) + w.price, loot: [...r.loot, wareName(w)], current: { ...r.current, bought: [...(r.current.bought ?? []), w.key] } } : r));
      return;
    }
    if ("bagUp" in w) {
      // A backpack upgrade: one more slot, from now on.
      const size = bagSize(cur.meta);
      if (onBindle(cur.meta) || size >= BAG_MAX || cur.run?.current?.bought?.includes(w.key) || !game.spendGold(w.price)) return;
      update({ ...cur, meta: { ...cur.meta, bagSize: size + 1 } });
      countCampaign("buy");
      setNotes((n) => [...n, `🎒 Your backpack holds ${size + 1} things now.`]);
      updateRun((r) => (r.current ? { ...r, spent: (r.spent ?? 0) + w.price, loot: [...r.loot, wareName(w)], current: { ...r.current, bought: [...(r.current.bought ?? []), w.key] } } : r));
      return;
    }
    const d = wareDrop(w);
    const slot = d ? needsSlot(cur.meta, d) : true;
    if (cur.run?.current?.bought?.includes(w.key) || (slot && (cur.meta.bag ?? []).length >= bagSize(cur.meta)) || !game.spendGold(w.price)) return;
    countCampaign("buy");
    let got: GotItem;
    if ("potion" in w) {
      updateBag((bag) => addToBag(bag, [w.potion], bagSize(cur.meta)));
      got = { potion: w.potion };
    } else {
      carry([d!]);
      got = { drop: d! };
    }
    updateRun((r) => (r.current
      ? { ...r, spent: (r.spent ?? 0) + w.price, loot: [...r.loot, wareName(w)], got: [...(r.got ?? []), got], current: { ...r.current, bought: [...(r.current.bought ?? []), w.key] } }
      : r));
  }

  // Sell something from your bag to the merchant (or a librarian), to make
  // room. Your own gear leaves your collection; something found this run
  // leaves the haul.
  const offerFor = (e: BagEntry, meta = lab?.meta) => merchantOffer(e, isPotionEntry(e) ? undefined : itemOf(e, meta), game.crateSellValue);
  function sellToMerchant(bagIndex: number) {
    const cur = loadDungeon();
    const entry = cur.meta.bag[bagIndex];
    if (!cur.run || !buysHere(cur.run.current) || !entry) return;
    const price = offerFor(entry, cur.meta);
    if (price <= 0) return;
    const loot = { ...(cur.meta.loot ?? {}) };
    let got = cur.run.got;
    if (isPotionEntry(entry)) got = usedUp(got, { potion: entry });
    else {
      const it = itemOf(entry, cur.meta);
      if (!it) return;
      if (gearIdOf(entry)) game.removeDrop(it.id);
      const l = lootIdOf(entry);
      if (l) delete loot[l];
      got = usedUp(got, { dropId: it.id });
    }
    game.addGold(price);
    countDaily("sell", price);
    update({ meta: { ...cur.meta, bag: cur.meta.bag.filter((_, i) => i !== bagIndex), loot }, run: { ...cur.run, got, sold: (cur.run.sold ?? 0) + price } });
  }

  // ── Encampments ─────────────────────────────────────────────────
  // Open a cage: if a creature's in it, it's yours (it joins your
  // collection at level 1). In an ambush, opening the first cage springs it:
  // two of them jump you at once.
  function openCage(i: number) {
    const cur = loadDungeon();
    const room = cur.run?.current;
    const cage = room?.cages?.[i];
    if (!cur.run || !room || !cage || cage.opened) return;
    if (room.variant === "ambush" && !room.sprung) {
      const next = { ...cur.run, current: { ...room, sprung: true } };
      update({ ...cur, run: next });
      startFight(next);
      return;
    }
    if (hasFight(room) && !room.done) return; // beat them first
    countCampaign("cage");
    const t = cage.creatureId ? CREATURE_BY_ID[cage.creatureId] : undefined;
    const creature = t ? { ...makeCreatureDrop(t, "creature", ""), ...(cage.level ? { level: cage.level, xp: 0 } : {}) } : undefined;
    if (creature) game.addDrop(creature);
    if (creature) setNotes((n) => [...n, `🔓 A ${t!.name} creeps out of the cage — it's yours!`]);
    else setNotes((n) => [...n, "🔓 The cage is empty."]);
    setCageShow(t && creature ? { name: t.name, creatureId: t.id, rarity: t.rarity, level: (creature as CreatureOrItemDrop).level ?? 1 } : null);
    updateRun((r) => (r.current ? {
      ...r, loot: [...r.loot, ...(creature ? [creature.name] : [])], got: [...(r.got ?? []), ...(creature ? [{ drop: creature }] : [])],
      current: { ...r.current, cages: (r.current.cages ?? []).map((c, j) => (j === i ? { ...c, opened: true } : c)) },
    } : r));
  }

  // ── Flares and clairvoyance scrolls (from the bag) ──────────────
  // A flare lights up where you stand (and shows you the map); a
  // clairvoyance scroll shows you the map to pick a room to look into.
  // ("view": the Scroll button, just looking at your map again)
  const [mapOpen, setMapOpen] = useState<"look" | "pick" | "view" | "found" | null>(null);
  // A Revival Elixir (who: the knocked-out creature): back up with REVIVE_HP of its HP.
  function applyTool(entry: BagEntry, who?: string) {
    const cur = loadDungeon();
    const it = itemOf(entry, cur.meta);
    if (!cur.run || !it?.tool) return;
    if (it.tool === "revival") {
      if (!who || !cur.run.party.includes(who) || (cur.run.hp[who] ?? 1) > 0) return;
      spendTool(entry);
      elixirHere();
      updateRun((r) => ({ ...r, hp: { ...r.hp, [who]: REVIVE_HP } }));
      setNotes((n) => [...n, `💖 ${byId(who)?.name ?? "Your creature"} is back on its feet.`]);
      return;
    }
    if (it.tool === "clairvoyance") { setSeer(null); setSheet(null); setMapOpen("pick"); return; }
    if (isLocator(it.tool)) { if (track(it.tool)) spendTool(entry); return; }
    spendTool(entry);
    updateRun((r) => walkKeep({ ...r, lit: [...new Set([...(r.lit ?? []), runPosition(r)])] }, { flare: FLARE_WALK, flares: (r.walk?.flares ?? 0) + 1 }));
    setSheet(null);
    setMapOpen("look");
  }
  // A locator (or a library's lectern): the scroll opens, showing who it finds (people.ts locate), and
  // does every time it's opened from now on. Who it finds cut off: a word, and it isn't used up.
  // True: it's working now (a second one of a kind you're using isn't spent). Where nobody wanders,
  // it reveals the room they keep (people.ts locateRoom), as a clairvoyance scroll would, and the map opens.
  function track(kind: LocatorKey): boolean {
    const r = loadDungeon().run, walk = r?.walk;
    if (r && !walk?.people) {
      const here = runPosition(r);
      const finished = (id: string) => r.cleared.includes(id) || !!(id === here ? r.current : walkRoom(r, id))?.done;
      const id = locateRoom(kind, r.map, here, finished);
      setSheet(null);
      if (!id) { setNotes(["It appears that they are no longer here…"]); return false; }
      updateRun((x) => ({ ...x, seen: [...new Set([...(x.seen ?? []), id])] }));
      if (walk) { setWalkPanel(false); setWalkScroll(true); } else setMapOpen("found");
      return true;
    }
    const plan = walk && layoutFloorplan(walk.layout), p: Progress | undefined = walk && { room: walk.room, line: walk.line ?? Infinity };
    const found = walk?.people && plan && p && locate(kind, walk.people, walk.at, walk.layout, shutPlan(plan, walk.layout, p), p, (id) => walkRoom(r, id));
    if (!found) {
      setSheet(null);
      setNotes(["It appears that they are no longer here…"]);
      return false;
    }
    const fresh = !(walk.tracking ?? []).includes(kind);
    if (fresh) updateRun((x) => walkKeep(x, { tracking: [...(x.walk?.tracking ?? []), kind] }));
    setSheet(null);
    setWalkPanel(false);
    setWalkScroll(true);
    return fresh;
  }
  function spendTool(entry: BagEntry) {
    const cur = loadDungeon();
    const id = lootIdOf(entry);
    const loot = { ...(cur.meta.loot ?? {}) };
    if (id) delete loot[id];
    const i = cur.meta.bag.indexOf(entry);
    update({ meta: { ...cur.meta, loot, bag: i < 0 ? cur.meta.bag : [...cur.meta.bag.slice(0, i), ...cur.meta.bag.slice(i + 1)] }, run: cur.run && id ? { ...cur.run, got: usedUp(cur.run.got, { dropId: id }) } : cur.run });
  }
  // A clairvoyance scroll read straight out of the open chest (its drop id):
  // that one's used up when you pick a room, not one in your bag.
  const [seer, setSeer] = useState<string | null>(null);
  // The clairvoyance scroll: you picked a room.
  function foresee(nodeId: string) {
    const cur = loadDungeon();
    const sackAt = seer ? (cur.run?.current?.sack ?? []).findIndex((x) => "gear" in x && x.gear.id === seer) : -1;
    const entry = (cur.meta.bag ?? []).find((e) => itemOf(e, cur.meta)?.tool === "clairvoyance");
    if (!cur.run || (sackAt < 0 && !entry)) return;
    if (sackAt >= 0) { setSeer(null); takeOutOfSack(sackAt); } else spendTool(entry!);
    updateRun((r) => ({ ...r, lit: [...new Set([...(r.lit ?? []), nodeId])], seen: [...new Set([...(r.seen ?? []), nodeId])] }));
    setMapOpen("look");
  }

  // A stash: open the sack… (A golden chest only with a Gold Key from your bag, used up.)
  function openSack() {
    // (The Trials: the last guardian's chest is the dungeon's reward, claimed; any other container is opened once, ever.)
    const tr = loadDungeon().run, mark = trialOf(tr);
    if (tr && mark) {
      const at = runPosition(tr);
      if (at === tr.map.boss && !stageAfter(mark.dungeon, mark.stage)) { trialNext(); return; }
      setTrials(updateTrials((t) => noteOpened(t, containerId(mark.stage, at))));
    }
    const c = loadDungeon().run?.current;
    if (c?.golden && !c.opened) {
      const key = (loadDungeon().meta.bag ?? []).find((e) => itemOf(e)?.tool === "gold_key");
      if (!key) { setNotes(["🔒 The golden chest is locked. You need a Gold Key in your bag."]); return; }
      spendTool(key);
      countCampaign("goldchest");
      setNotes(["🔑 The Gold Key turns, and the golden chest opens."]);
    }
    updateRun((r) => (r.current ? { ...r, current: { ...r.current, opened: true, done: true } } : r));
    setLootOpen(true);
  }
  // …and take something out: potions and gear need a slot in your bag, gold doesn't.
  function takeFromSack(index: number) {
    const cur = loadDungeon();
    const item0 = cur.run?.current?.sack?.[index];
    if (!cur.run?.current || !item0) return;
    const item: SackItem = "gold" in item0 ? { gold: sackGold(cur.meta, item0.gold) } : item0; // (the Lucky Horseshoe: more gold out of a sack)
    const full = (cur.meta.bag ?? []).length >= bagSize(cur.meta);
    if ("backpack" in item) {
      // The rugged backpack: more room in your bag from now on.
      update({ ...cur, meta: { ...cur.meta, bagSize: BACKPACK } });
      setNotes((n) => [...n, `🎒 A rugged backpack! You can carry ${BACKPACK} things now (your bindle held ${BINDLE}).`]);
      updateRun((r) => (r.current ? { ...r, bindle: undefined, loot: [...r.loot, "A rugged backpack"], current: { ...r.current, sack: (r.current.sack ?? []).filter((_, i) => i !== index) } } : r));
      return;
    }
    const roomless = "gear" in item && !needsSlot(cur.meta, item.gear);
    if ("gold" in item) game.addGold(item.gold);
    else if (full && !roomless) return;
    else if ("potion" in item) updateBag((bag) => addToBag(bag, [item.potion], bagSize(cur.meta)));
    else carry([item.gear]);
    if ("gear" in item && isClub(item.gear as CreatureOrItemDrop)) game.questFoundClub();
    const label = "gold" in item ? `${item.gold} gold` : "potion" in item ? POTIONS[item.potion].name : dropLabel(item.gear);
    const got: GotItem = "gold" in item ? { drop: goldOnly(item.gold) } : "potion" in item ? { potion: item.potion } : { drop: item.gear };
    updateRun((r) => (r.current ? { ...r, loot: [...r.loot, label], got: [...(r.got ?? []), got], current: { ...r.current, sack: (r.current.sack ?? []).filter((_, i) => i !== index) } } : r));
  }
  // From your bag into the open chest or sack (you can take it back while you're here).
  function putInSack(bagIndex: number) {
    const cur = loadDungeon();
    const entry = cur.meta.bag[bagIndex];
    if (!cur.run?.current || !entry) return;
    const loot = { ...(cur.meta.loot ?? {}) };
    let item: SackItem | null = null;
    // (Put into a crate's or a bookcase's window: it's theirs, shown there again.)
    const find = lootFrom ? { find: findOf(lootFrom)! } : {};
    if (isPotionEntry(entry)) item = { potion: entry, ...find };
    else {
      const it = itemOf(entry, cur.meta);
      if (!it) return;
      item = { gear: it, ...find };
      if (gearIdOf(entry)) game.removeDrop(it.id); // your own gear: it's down here now
      const l = lootIdOf(entry);
      if (l) delete loot[l];
    }
    const bag = cur.meta.bag.filter((_, i) => i !== bagIndex);
    // (If you picked it up this run, it's not part of your haul any more.)
    const got = [...(cur.run.got ?? [])];
    const gi = got.findIndex((g) => ("potion" in item! ? "potion" in g && g.potion === (item as { potion: PotionKey }).potion : "drop" in g && g.drop.id === (item as { gear: Drop }).gear.id));
    if (gi >= 0) got.splice(gi, 1);
    update({ meta: { ...cur.meta, bag, loot }, run: { ...cur.run, got, current: { ...cur.run.current, sack: [...(cur.run.current.sack ?? []), item] } } });
  }
  // Something from the chest into a bag slot: a full slot swaps (its thing goes in the chest).
  function swapFromSack(lootIndex: number, bagIndex: number) {
    const cur = loadDungeon();
    const item = cur.run?.current?.sack?.[lootIndex];
    if (!item) return;
    const roomless = "gold" in item || "backpack" in item || ("gear" in item && !needsSlot(cur.meta, item.gear));
    if (!roomless && cur.meta.bag[bagIndex]) putInSack(bagIndex); // (it goes on the end: lootIndex still points at the same thing)
    takeFromSack(lootIndex);
  }
  // Two bag slots dragged one onto the other swap places (onto an empty slot: it goes to the end) (the user, 2026-11-24).
  function moveInBag(from: number, to: number) {
    const cur = loadDungeon();
    const bag: (BagEntry | undefined)[] = [...cur.meta.bag];
    if (!bag[from] || from === to) return;
    [bag[from], bag[to]] = [bag[to], bag[from]];
    update({ ...cur, meta: { ...cur.meta, bag: bag.filter((e): e is BagEntry => e !== undefined) } });
  }
  // (`only`: just these of the sack's things, a crate's or a bookcase's finds when its window is up.)
  function takeAllFromSack(only?: (x: SackItem) => boolean) {
    // Whatever takes no space first (gold, the backpack, cards, materials
    // that join a stack), then the rarest things, while they fit.
    for (let guard = 0; guard < 100; guard++) {
      const cur = loadDungeon();
      const sack = cur.run?.current?.sack ?? [];
      const idx = sack.map((_, i) => i).filter((i) => !only || only(sack[i]));
      const free = (x: SackItem) => "gold" in x || "backpack" in x || ("gear" in x && !needsSlot(cur.meta, x.gear));
      const full = cur.meta.bag.length >= bagSize(cur.meta);
      const i = nextToTake(idx.map((i) => sack[i]), free, sackRank, full);
      if (i < 0) break;
      takeFromSack(idx[i]);
      if ((loadDungeon().run?.current?.sack ?? []).length === sack.length) break;
    }
  }
  // Leaving a room: an opened sack's leftovers go on the floor (run.ts leaveSack).
  const leaveSack = (r: DungeonRun): DungeonRun => leaveRunSack(r, here(r), goldOnly);

  // Between rooms: drink a potion on anyone still standing.
  function drink(key: PotionKey, id: string) {
    const c = byId(id);
    const hp = run?.hp[id] ?? 1;
    if (!c || hp <= 0 || hp >= 1 || !(lab?.meta.bag ?? []).includes(key)) return;
    takeOne(key);
    drankHere();
    updateRun((r) => ({ ...r, hp: { ...r.hp, [id]: Math.min(1, hp + potionHeal(key, c.fighter.maxHp) / c.fighter.maxHp) } }));
  }
  // …or one straight out of the open chest or sack, without it going in your bag.
  // Gear dragged from the sack straight onto a creature: the usual "equip
  // it?", to compare (cancel and it's still in the chest).
  function equipFromSack(index: number, id: string) {
    if (trial) { setNotes([TRIAL_GEAR_LOCKED]); return; }
    const item = loadDungeon().run?.current?.sack?.[index];
    if (item && "gear" in item) setEquipAsk({ sackId: item.gear.id, creatureId: id });
  }
  // …and equipped: it goes straight on, and what it replaces goes in your bag
  // (or into the chest, if your bag's full).
  function equipStraightFromSack(dropId: string, creatureId: string) {
    const cur = loadDungeon();
    const sack = cur.run?.current?.sack ?? [];
    const index = sack.findIndex((x) => "gear" in x && x.gear.id === dropId);
    const it = index >= 0 ? (sack[index] as { gear: Drop }).gear as CreatureOrItemDrop : undefined;
    const slot = it && slotOf(it);
    if (!cur.run?.current || !it || !slot || !game.canWear(creatureId, it)) return;
    game.addDrop(it);
    const oldId = game.equipment[creatureId]?.[SLOT_FIELD[slot]];
    const old = oldId ? itemsById.get(oldId) : undefined;
    const intoBag = !!old && cur.meta.bag.length < bagSize(cur.meta);
    const intoChest = !!old && !intoBag;
    if (intoChest) game.removeDrop(old.id); // (your own gear: it's down here now, as with putInSack)
    const rest = sack.filter((_, i) => i !== index);
    const got = (cur.run.got ?? []).filter((g) => !(intoChest && "drop" in g && g.drop.id === old!.id));
    update({
      meta: intoBag ? { ...cur.meta, bag: [...cur.meta.bag, gearEntry(old!.id)] } : cur.meta,
      run: { ...cur.run, loot: [...cur.run.loot, dropLabel(it)], got: [...got, { drop: it }],
        current: { ...cur.run.current, sack: intoChest ? [...rest, { gear: old!, ...(lootFrom ? { find: findOf(lootFrom)! } : {}) }] : rest } },
    });
    game.equipItem(creatureId, slot, it.id);
    if (isClub(it)) game.questFoundClub();
  }
  // Something used up straight out of the open chest.
  const takeOutOfSack = (index: number) =>
    updateRun((r) => (r.current ? { ...r, current: { ...r.current, sack: (r.current.sack ?? []).filter((_, i) => i !== index) } } : r));
  // The thing at i: in your bag, or in the open chest.
  function thingAt(from: "loot" | "bag", i: number): CreatureOrItemDrop | undefined {
    const cur = loadDungeon();
    if (from === "bag") { const e = cur.meta.bag[i]; return e && !isPotionEntry(e) ? itemOf(e, cur.meta) : undefined; }
    const x = cur.run?.current?.sack?.[i];
    return x && "gear" in x ? (x.gear as CreatureOrItemDrop) : undefined;
  }
  // An XP scroll read on a creature (SCROLL_XP), or a Revival Elixir on a
  // knocked-out one: from your bag, or straight out of the chest.
  function giveFrom(from: "loot" | "bag", i: number, id: string) {
    const it = thingAt(from, i);
    const r0 = loadDungeon().run;
    if (!it || !r0?.party.includes(id)) return;
    if (it.tool === "revival") {
      if (from === "bag") { applyTool(loadDungeon().meta.bag[i], id); return; }
      if ((r0.hp[id] ?? 1) > 0) return;
      takeOutOfSack(i);
      elixirHere();
      updateRun((r) => ({ ...r, hp: { ...r.hp, [id]: REVIVE_HP } }));
      setNotes((n) => [...n, `💖 ${byId(id)?.name ?? "Your creature"} is back on its feet.`]);
      return;
    }
    if (!it.scroll) return;
    if (from === "bag") {
      const e = loadDungeon().meta.bag[i];
      if (gearIdOf(e)) game.removeDrop(it.id); // (one of yours, packed at home)
      spendTool(e);
    } else takeOutOfSack(i);
    const ups = game.gainXp({ [id]: scrollXp(it) });
    setNotes((n) => [...n, `📜 ${byId(id)?.name ?? "Your creature"} +${scrollXp(it)} XP`, ...ups.map((u) => `⬆️ ${u.name} reached level ${u.to}!`)]);
    setLevelUps(ups.flatMap((u) => {
      const c = byId(u.id);
      const drop = game.inventory.find((d) => d.id === u.id) as CreatureOrItemDrop | undefined;
      return c ? [{ ...u, creatureId: c.creatureId, template: c.template, rolled: drop?.proficiency, steps: drop?.ascended ?? 0 }] : [];
    }));
  }
  // A codex read from your bag (the user, 2026-11-21): the creature learns its move, as at the bookcase, with
  // moves its new slots, and the codex is used up (one found this run, or one of yours packed at home).
  function teachFromBag(e: BagEntry, id: string, moves: string[]) {
    if (trial) { setNotes(["🔒 Your team's moves are locked till this dungeon ends."]); return; }
    const codex = itemOf(e);
    if (!codex?.codexMove || !loadDungeon().run?.party.includes(id)) return;
    game.learnCodex(id, codex.id, codex as CreatureOrItemDrop);
    game.setMoves(id, moves);
    spendTool(e);
    setNotes((n) => [...n, `📖 ${byId(id)?.name ?? "Your creature"} learned ${codex.codexMove}!`]);
  }
  // A flare, a clairvoyance scroll or a locator, used from your bag or straight out of the chest
  // (as from the bag: a locator tracks, and is used up only if it found them; a flare lights the walk too).
  function toolFrom(from: "loot" | "bag", i: number) {
    const it = thingAt(from, i);
    if (!it?.tool || it.tool === "revival") return;
    closeLoot();
    if (from === "bag") { applyTool(loadDungeon().meta.bag[i]); return; }
    if (it.tool === "clairvoyance") { setSeer(it.id); setMapOpen("pick"); return; }
    if (isLocator(it.tool)) { if (track(it.tool)) takeOutOfSack(i); return; }
    takeOutOfSack(i);
    updateRun((r) => walkKeep({ ...r, lit: [...new Set([...(r.lit ?? []), runPosition(r)])] }, { flare: FLARE_WALK, flares: (r.walk?.flares ?? 0) + 1 }));
    setMapOpen("look");
  }
  function drinkFromSack(index: number, id: string) {
    const c = byId(id);
    const r0 = loadDungeon().run;
    const item = r0?.current?.sack?.[index];
    const key = !item ? undefined : "potion" in item ? item.potion : "gear" in item ? (item.gear as CreatureOrItemDrop).potion : undefined;
    const hp = r0?.hp[id] ?? 1;
    if (!c || !key || hp <= 0 || hp >= 1) return;
    drankHere();
    updateRun((r) => (r.current ? { ...r, hp: { ...r.hp, [id]: Math.min(1, hp + potionHeal(key, c.fighter.maxHp) / c.fighter.maxHp) },
      current: { ...r.current, sack: (r.current.sack ?? []).filter((_, i) => i !== index) } } : r));
  }

  // A deck of cards: DECK_CARDS creature cards, each rolled like a scan, when the room was made (its
  // glow on the table shows the rarest; a room from before is rolled now). They're turned over in the
  // card viewer, so you see what you got.
  const [deckShow, setDeckShow] = useState<Drop[] | null>(null);
  // (World version 13) a deck lying on a room's table: turned over the same way, and the room's left as it was.
  function openDeck(onTable = false) {
    const drops = (loadDungeon().run?.current?.deck ?? rollDeck()).map((id) => makeCreatureDrop(CREATURE_BY_ID[id], "card", ""));
    give(drops, onTable ? (r) => (r.current ? { ...r, current: { ...r.current, deckTaken: true } } : r) : markDone);
    setDeckShow(drops);
  }

  // The boss is beaten: the run is over. (A save from before the haul
  // screen can still be standing in the boss's room: its chest comes along.)
  function nextRoom() {
    closeLoot();
    battle.clear();
    updateRun((r) => leaveRoom(leavePending(r.current ? { ...r, current: { ...r.current, opened: true } } : r)));
  }

  // Down a tunnel into the next room. Leaving rare (or better) things behind
  // in a chest or sack you opened? A word first (force: you said leave them).
  const [nudge, setNudge] = useState<{ nodeId: string; items: Drop[] } | null>(null);
  function goTo(nodeId: string, force = false) {
    const standing = loadDungeon().run;
    const rare = standing ? rareLeftBehind(standing) : [];
    if (!force && rare.length > 0) { setNudge({ nodeId, items: rare }); return; }
    setNudge(null);
    // Leaving the witch mid-game: you walk away with what you've won.
    const w = loadDungeon().run?.current?.witch;
    if (w?.state === "playing" && w.correct > 0) witchLeave();
    closeLoot();
    setNotes([]);
    battle.clear();
    // On the quest's run: the club's room (empty once you've got it), then the thief.
    const club = wantsClub(game.quest);
    let hurt: string | undefined;
    updateRun((r) => {
      let n = moveOn(leaveSack(leavePending(r)), nodeId);
      if (n.path.length === r.path.length) return n;
      // The witch's illness: each room walked into is an action.
      const tick = illnessTick(n);
      n = tick.run;
      hurt = tick.hurt;
      if (!r.map.quest) return n;
      if (nodeId === "thief") return { ...n, current: thiefRoom() };
      return { ...n, current: club ? clubRoom() : { kind: "treasure", gold: 0, done: true } };
    });
    if (hurt) {
      setShake((s) => s + 1);
      setNotes([`🤢 Your ${byId(hurt)?.name ?? "creature"} suffers an illness: −${Math.round(ILLNESS_DAMAGE * 100)}% HP.`]);
    }
  }

  // ── The card witch ─────────────────────────────────────────────────
  function witchSit() {
    updateRun((r) => (r.current?.witch ? { ...r, current: { ...r.current, witch: sitDown(r.current.witch) } } : r));
  }
  function witchPlay(g: Guess) {
    let stabbed: string | undefined;
    updateRun((r) => {
      const w = r.current?.witch;
      if (!r.current || !w) return r;
      const next = witchGuess(w, g, Math.random, witchPrize);
      let n: DungeonRun = { ...r, current: { ...r.current, witch: next } };
      if (next.state === "lost") {
        n = markDone(curse(n));
        stabbed = illnessesOf(n).at(-1)?.id;
      }
      return n;
    });
    // (No note: her window says she stabs, and her table how ill it is. Saying it three times was a wall of text, the user, 2026-11-11.)
    if (stabbed) setShake((s) => s + 1);
    // Her deck's spent: you walk away with your winnings.
    const after = loadDungeon().run?.current;
    if (after?.witch?.state === "left" && !after.done) witchPayout(after.witch);
  }
  function witchLeave() {
    const w = loadDungeon().run?.current?.witch;
    if (!w || w.state !== "playing") return;
    updateRun((r) => (r.current?.witch ? { ...r, current: { ...r.current, witch: walkAway(r.current.witch) } } : r));
    witchPayout(w);
  }
  // The cards you won from her (the prizes you saw on the table).
  function witchPayout(w: WitchGame) {
    const ids = w.won ?? Array.from({ length: w.correct }, witchPrize); // (a game from before her prizes showed)
    if (ids.length === 0) { updateRun(markDone); return; }
    give(ids.map((id) => makeCreatureDrop(CREATURE_BY_ID[id], "card", "")), markDone);
  }

  // Klutz's box, picked up off the floor where the thief dropped it.
  function takeBox() {
    game.questBoxFound(rollBox());
    updateRun((r) => (r.current ? { ...r, loot: [...r.loot, "Klutz's box"], current: { ...r.current, boxTaken: true } } : r));
  }
  // …and straight home with it, to Klutz.
  function boxHome() {
    setLeaving(true);
    updateRun((x) => ({ ...x, status: "retreated", battle: undefined }));
    goHome();
    router.push("/");
  }

  // Back to the Den: the run ends there and then, as if you'd retreated (your
  // bag comes home; what's on the floors is lost).
  function leaveRun() {
    const r = loadDungeon().run;
    if (!r) return;
    setLeaveAsk(false);
    setLeaving(true);
    if (r.status === "exploring") {
      witchLeave(); // (mid-game with the witch: you walk away with the cards you've won)
      updateRun((x) => ({ ...leaveSack(x), status: "retreated", battle: undefined }));
    }
    if (r.status === "dead") game.noteLabyrinthDeath();
    goHome();
    router.push("/");
  }

  // Klutz's Club, picked up off the floor (a club room from an older save:
  // now it's in a chest, looted like any other).
  function takeClub() {
    give([klutzClub()], markDone);
    game.questFoundClub();
  }

  // ── The walkable Encampment ("New": lib/dungeon/walkRun.ts, components/WalkView3D.tsx) ──
  // You walk between rooms instead of picking a tunnel; each room then plays
  // out as above. Walking into one leaves the last as you'd leave it down a
  // tunnel (an opened sack's leftovers stay on the floor).
  const [walkPanel, setWalkPanel] = useState(false);   // the room's window (what's here, the cages…)
  const [walkScroll, setWalkScroll] = useState(false); // the scroll, out
  // Foes have seen you: no rummaging in the bag or reading the scroll till the fight (the user, 2026-11-24).
  // Whatever's open is shut, and both buttons stay off while they come at you.
  function walkAlarm(on: boolean) {
    setAlarmed(on);
    if (on) { setWalkScroll(false); setSheet((s) => (s === "bag" ? null : s)); }
  }
  const walkTo =(r: DungeonRun, id: string) => (runPosition(r) === id ? r : walkInto(leaveSack(leavePending(r)), id));
  // Worth opening the room's window as you walk in: treasure to take. (Not a camp: you walk up to its cages, the user, 2026-11-09.)
  const shopHere = (c: Room | null | undefined) => !!c && (c.kind === "merchant" || c.kind === "librarian" || (c.kind === "library" && !!c.librarian));
  // (Not a storehouse with Klutz's dynamite either: you walk up and find it, the user, 2026-11-14.)
  // What a storehouse's crate or barrel with nothing in it says (world version 16).
  const NOTHING_HERE = ["📦 Rotten straw and rat droppings. Nothing useful.", "📦 Empty, but for a few splinters.", "🛢️ Stale water and a dead beetle. Nothing worth taking.", "📦 Mouldy sacking. Someone got here first."];
  const walkWorthPanel = (c: Room | null) => !!c && c.kind === "treasure" && !c.done;
  function walkEnter(id: string, st: WalkState) {
    // Leaving the witch mid-game: you walk away with what you've won.
    const w = loadDungeon().run?.current?.witch;
    if (w?.state === "playing" && w.correct > 0) witchLeave();
    closeLoot();
    setNotes([]);
    battle.clear(); // (the last fight, won: otherwise a room with a fight still in it would show it again)
    let hurt: string | undefined;
    updateRun((r) => {
      const n = walkTo(walkKeep(r, st), id);
      if (n.path.length === r.path.length) return n;
      // The witch's illness: each room walked into is an action.
      const tick = illnessTick(n);
      hurt = tick.hurt;
      return tick.run;
    });
    if (hurt) {
      setShake((s) => s + 1);
      setNotes([`🤢 Your ${byId(hurt)?.name ?? "creature"} suffers an illness: −${Math.round(ILLNESS_DAMAGE * 100)}% HP.`]);
    }
    // (World version 25) A barred pocket still locked: a word on what it is.
    const here0 = loadDungeon().run?.current;
    if (here0?.pocket && !here0.pocketOpen) setNotes((n) => [...n, "🔒 Behind iron bars, a chest. Somewhere a lever opens the gate."]);
    // The Golden Nugget (lib/dungeon/vend.ts): hotter or colder to a golden chest, each room you walk into.
    const after = loadDungeon();
    if (after.run && hasTrinket(after.meta, "nugget")) {
      const d = nuggetDistance(after.run.map, id, (q) => walkRoom(after.run!, q));
      setNotes((n) => [...n, nuggetLine(d, after.run!.vend?.nugget)]);
      updateRun((r) => ({ ...r, vend: { ...(r.vend ?? {}), nugget: d ?? undefined } }));
    }
    // (A Trials room's line, the first time you ever walk in.)
    const tm = trialOf(loadDungeon().run), line = tm && trialLine(tm.stage, id);
    if (line) setNotes((n) => [...n, line]);
    setWalkPanel(walkWorthPanel(loadDungeon().run?.current ?? null));
  }
  // Seen by a room's foes (or into the chief's camp): that room's fight. Its loot will lie where you stood.
  // The foes line up for it in the order they reached you.
  function walkSpotted(id: string, st: WalkState, order?: number[]) {
    setAlarmed(false);
    closeLoot();
    battle.clear();
    setWalkPanel(false);
    updateRun((r) => walkTo(walkKeep(r, { ...st, spots: { ...(r.walk?.spots ?? {}), [id]: st.at } }), id));
    if (order?.length) updateRun((r) => (r.current && runPosition(r) === id ? { ...r, current: { ...r.current, foeOrder: order } } : r));
    const r = loadDungeon().run;
    if (r?.current && hasFight(r.current) && !r.current.done && fightingTeam(r).length > 0) startFight(r);
  }
  // Walked up to a chest, a sack or the treasure: open it, as tapping it in a room does.
  function walkObject(id: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const c = loadDungeon().run?.current;
    if (!c) return;
    // (Klutz's: yours as you reach its crates; from world version 14 it lies on the floor, a find of its own: walkPickup.)
    if (dynamiteHere(c) && !dynamiteOnFloor(loadDungeon().run?.walk, id)) grabDynamite();
    if (c.opened && (c.sack?.length ?? 0) > 0) setLootOpen(true);
    else if (c.kind === "chest" && !c.done) openChest();
    // (World version 25) A barred pocket's chest, its gate open: twice a mini boss's loot (pocket.ts pocketLoot).
    else if (c.pocket && c.pocketOpen && !c.opened) {
      const r = loadDungeon().run!, mark = trialOf(r);
      // (A Trials stage's secret: what was written for it, once ever: lib/trials.)
      if (mark) setTrials(updateTrials((t) => noteOpened(t, containerId(mark.stage, runPosition(r)))));
      const sack = mark ? (c.sack ?? []).filter((i) => !i.find) : pocketLoot(dungeonOf(r), roomDepth(r.map, runPosition(r)), Math.random);
      // (On top of anything a corner crate in the room gave up and you left: SackItem.find. They used to be put out by it.)
      updateRun((x) => (x.current ? { ...x, current: { ...x.current, sack: [...(x.current.sack ?? []).filter((i) => i.find), ...sack], opened: true } } : x));
      setNotes(["🗝️ The chest behind the bars creaks open."]);
      setLootOpen(true);
    }
    else if (c.container && c.done && !c.opened) openSack();
    // (A broken bookcase with nothing in it: a line says so, as a bookcase against a wall does: the user, 2026-11-15.)
    else if (c.kind === "bookcase" && !c.opened && (c.sack?.length ?? 0) === 0) { updateRun((r) => (r.current ? { ...r, current: { ...r.current, opened: true, done: true } } : r)); setNotes(["📚 Dust and crumbling pages. Nothing worth taking."]); }
    else if ((c.kind === "stash" || c.kind === "bookcase" || (c.kind === "campfire" && c.sack)) && !c.opened) openSack(); // (a library's broken bookcase, a campfire's stash: world version 9)
    else if (c.kind === "library" && c.lectern) track("librarian_locator"); // (its lectern finds the librarian)
    else if (c.kind === "treasure" && !c.done) takeTreasure(c);
    else if ((c.kind === "storehouse" || c.kind === "stockroom" || c.kind === "library") && !hasFight(c) && c.sack && !c.opened) openSack();
    // Someone to talk to, or a pool or a deck to use: the room's window, as in a room.
    else if (["pool", "merchant", "witch", "librarian", "cards", "library"].includes(c.kind)) setWalkPanel(true);
  }
  // Walked up to a deck of cards on a table (world version 13): turn it over.
  function walkDeck(id: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const c = loadDungeon().run?.current;
    if (c?.deck && !c.deckTaken) openDeck(true);
  }
  // (World version 14) Walked up to a bookcase against the wall: searched once; now and then a codex is tucked in it.
  // (World version 24) Walked up to a room's vending machine (lib/dungeon/vend.ts): its window opens over the room.
  function walkVend(id: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    if (loadDungeon().run?.current?.vend) setVendOpen(true);
  }
  // Coins in: it lights up (you need a free slot in your bag, and the gold).
  function vendOn() {
    const cur = loadDungeon(), v = cur.run?.current?.vend;
    if (!cur.run?.current || !v || v.on || v.sold || cur.meta.bag.length >= bagSize(cur.meta) || !game.spendGold(VEND_ON)) return;
    updateRun((r) => (r.current?.vend ? { ...r, spent: (r.spent ?? 0) + VEND_ON, current: { ...r.current, vend: { ...r.current.vend, on: true } } } : r));
  }
  // Bought one of its three things: the light goes off. The ritual: `pick` says who comes back and who pays.
  function vendBuy(what: "ritual" | "box" | "potion", pick?: { revive: string; donor: string }) {
    const cur = loadDungeon(), v = cur.run?.current?.vend;
    if (!cur.run?.current || !v || !vendLit(v)) return;
    if (what === "box" && cur.meta.bag.length >= bagSize(cur.meta)) return;
    if (what === "ritual" && (!pick || !ritualFallen(cur.run).includes(pick.revive) || !ritualDonors(cur.run).includes(pick.donor))) return;
    if (!game.spendGold(v[what])) return;
    let note = "";
    if (what === "box") {
      const d = trinketDrop(v.prize), meta = stowDrop(cur.meta, d);
      if (meta) update({ ...loadDungeon(), meta });
      note = `🎁 The box holds… ${TRINKETS[v.prize].icon} ${TRINKETS[v.prize].name}! ${TRINKETS[v.prize].desc}`;
    } else if (what === "ritual" && pick) {
      note = `💀 ${byId(pick.revive)?.name ?? "Your creature"} rises, whole again, but hits softer this run. ${byId(pick.donor)?.name ?? "Another"} pays in blood.`;
    } else {
      const p = VEND_POTIONS[v.kind];
      note = `${p.icon} You drink the ${p.name}. ${p.desc}`;
    }
    updateRun((r) => {
      if (!r.current?.vend) return r;
      let n: DungeonRun = { ...r, spent: (r.spent ?? 0) + v[what], current: { ...r.current, vend: vendSell(r.current.vend, what) } };
      if (what === "ritual" && pick) n = ritual(n, pick.revive, pick.donor, byId(pick.donor)?.fighter.maxHp ?? 1);
      if (what === "potion") n = drinkVend(n, v.kind);
      return n;
    });
    setNotes([note]);
    setVendOpen(false);
  }
  // (World version 25) A pocket's shut bars or gate, tapped or walked up to (the user's words, 2026-12-07).
  const BARS_LINE = "Hmm... Looks like a lever might have opened this.";
  function walkBars(id: string, st: WalkState) {
    updateRun((r) => walkTo(walkKeep(r, st), id));
    setNotes([BARS_LINE]);
  }
  const PULL_SCROLL_MS = 1200;
  // (World version 20) Pulled the lever on a room's wall (lib/dungeon/vault.ts): it stays down, the sealed room it
  // opens is unsealed (its doorways clear) and shown on the scroll, and a line says which way it lies.
  function walkLever(id: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const r = loadDungeon().run, c = r?.current, vault = c?.lever;
    if (!r?.walk || !c || !vault || c.pulled) return;
    // (World version 25) A barred pocket's gate swings open (pocket.ts); before, a sealed room's doorways (vault.ts).
    const pocket = !!r.walk.rooms[vault]?.pocket;
    updateRun((x) => {
      if (!x.current || !x.walk) return x;
      const v = x.walk.rooms[vault];
      return { ...x, current: { ...x.current, pulled: true }, seen: [...new Set([...(x.seen ?? []), vault])],
        walk: { ...x.walk, rooms: v ? { ...x.walk.rooms, [vault]: v.pocket ? { ...v, pocketOpen: true } : { ...v, unsealed: true } } : x.walk.rooms } };
    });
    setNotes([pocket
      ? `⚙️ The lever grinds down. Far off to the ${vaultSide(r.walk.layout, id, vault)}, iron bars clank: a gate swings open. It's on your scroll.`
      : `⚙️ The lever grinds down. Far off to the ${vaultSide(r.walk.layout, id, vault)}, a sealed door rumbles open. It's on your scroll.`]);
    // (A pocket's) the scroll opens by itself at it, ringed in gold (the user, 2026-12-07: "guide me"); it costs no look.
    // After PULL_SCROLL_MS, so you see the lever slam down first.
    if (pocket) setTimeout(() => setWalkScroll(true), PULL_SCROLL_MS);
  }
  // Its finds go in the room's sack marked as its own (SackItem.find), so its window shows just them and the
  // room's own chest or sack stays shut and keeps its own contents (till 2026-12-06 the find set the room
  // `opened`: the chest beside it drew open, and a chest room's contents were never rolled: the user).
  function walkShelf(id: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const r = loadDungeon().run, c = r?.current;
    if (!c) return;
    // Searched already: what you left in it, or put in it, is there to look at again (the user, 2026-12-06: it wouldn't open).
    if (c.shelfSearched) { if ((c.sack ?? []).some((x) => x.find === "shelf")) { setLootFrom("bookcase"); setLootOpen(true); } return; }
    const codex = shelfHasCodex(r.walk, id);
    const searched = (x: DungeonRun) => (x.current ? { ...x, current: { ...x.current, shelfSearched: true } } : x);
    // (A Trials stage's bookcase: what's written in it, every time you look.)
    const mark = trialOf(r);
    if (mark) { setNotes([stageById(mark.stage)?.shelves?.[id] ?? "📚 Dust and crumbling pages. Nothing worth taking."]); setTrials(updateTrials((t) => noteSeen(t, `shelf:${mark.stage}:${id}`))); return; }
    if (!codex) { updateRun(searched); setNotes(["📚 Dust and crumbling pages. Nothing worth taking."]); return; }
    // Found: it comes out to take, in the loot window like any other find (the user, 2026-11-20; it went straight in the bag).
    const drop = shelfCodex();
    updateRun((x) => (x.current ? { ...searched(x), current: { ...x.current, shelfSearched: true, sack: [...(x.current.sack ?? []), { gear: drop, find: "shelf" }] } } : x));
    setLootFrom("bookcase");
    setLootOpen(true);
  }
  // (World version 16) Walked up to one of a storehouse's crates or barrels: searched once; what's in it
  // comes out to take (the loot window), or a line says there's nothing worth having.
  function walkCrate(id: string, i: number, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const c = loadDungeon().run?.current;
    if (!c?.crates || c.searched?.includes(i)) return;
    const found = c.crates[i] ?? [];
    updateRun((r) => (r.current ? { ...r, current: { ...r.current, searched: [...(r.current.searched ?? []), i],
      ...(found.length ? { sack: [...(r.current.sack ?? []), ...found], opened: true, done: true } : {}) } } : r));
    if (found.length) setLootOpen(true);
    else setNotes([NOTHING_HERE[Math.floor(Math.random() * NOTHING_HERE.length)]]);
  }
  // (World version 17) Walked up to a crate in a room's corner: searched once; now and then one thing in it
  // (cornerCrateFind) comes out to take, or a line says there's nothing.
  function walkBox(id: string, key: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const c = loadDungeon().run?.current;
    if (!c) return;
    // Searched already: what the room's crates still hold (left, or put in) is there to look at again.
    if (c.boxesSearched?.includes(key)) { if ((c.sack ?? []).some((x) => x.find === "box")) { setLootFrom("box"); setLootOpen(true); } return; }
    const found = cornerCrateFind().map((x): SackItem => ({ ...x, find: "box" })); // (its own, as a bookcase's: walkShelf)
    updateRun((r) => (r.current ? { ...r, current: { ...r.current, boxesSearched: [...(r.current.boxesSearched ?? []), key],
      ...(found.length ? { sack: [...(r.current.sack ?? []), ...found] } : {}) } } : r));
    if (found.length) { setLootFrom("box"); setLootOpen(true); }
    else setNotes([NOTHING_HERE[Math.floor(Math.random() * NOTHING_HERE.length)]]);
  }
  // (World version 26) Walked up to an open alcove's small chest (lib/dungeon/alcove.ts): a chest room's finds, its own in
  // the room's sack (SackItem.find "alcove"), so the room's own chest or loot stays as it is.
  function walkAlcove(id: string, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const c = loadDungeon().run?.current;
    if (!c?.alcove?.chest) return;
    if (!c.alcoveOpened) {
      const found = chestFinds().map((x): SackItem => ({ ...x, find: "alcove" }));
      updateRun((r) => (r.current ? { ...r, current: { ...r.current, alcoveOpened: true, sack: [...(r.current.sack ?? []), ...found] } } : r));
    }
    if ((loadDungeon().run?.current?.sack ?? []).some((x) => x.find === "alcove")) { setLootFrom("alcove"); setLootOpen(true); }
  }
  // (World version 14) Walked up to a storehouse's find on its floor: Klutz's dynamite, or the rugged backpack.
  function walkPickup(id: string, what: "dynamite" | "backpack" | "club", st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    const cur = loadDungeon(), c = cur.run?.current;
    if (!c) return;
    // (The first quest's run) Klutz's Club: into your bag, and the bag opens under the walk to show you how to
    // put it on (clubTutorial, as in the old quest room), till it's on your creature.
    if (what === "club") {
      if (c.quest !== "club" || c.done) return;
      takeClub();
      setNotes(["🏏 Klutz's old club! The thief dropped it running off. Put it on your creature."]);
      return;
    }
    if (what === "dynamite") {
      if (!dynamiteHere(c)) return;
      grabDynamite();
      setNotes(["🔷 Behind the barrels, glowing teal: the Labyrinth Stone! It's yours."]);
      return;
    }
    if (!c.packOnFloor) return;
    const size = bagSize(cur.meta);
    if (size < BACKPACK) update({ ...cur, meta: { ...cur.meta, bagSize: BACKPACK } });
    setNotes([size < BACKPACK ? `🎒 A rugged backpack! You can carry ${BACKPACK} things now (your bindle held ${BINDLE}).` : "🎒 A rugged backpack, but you've already got one."]);
    updateRun((r) => (r.current ? { ...r, ...(size < BACKPACK ? { bindle: undefined, loot: [...r.loot, "A rugged backpack"] } : {}), current: { ...r.current, packOnFloor: false } } : r));
  }
  // Walked up to a camp's cage: open it (once its guards are beaten; an ambush springs).
  function walkCage(id: string, i: number, st: WalkState) {
    battle.clear();
    updateRun((r) => walkTo(walkKeep(r, st), id));
    openCage(i);
  }
  // Beaten the boss and stayed to open the cages: head home with the haul.
  const walkHome = () => { setWalkPanel(false); updateRun((r) => headHome(leavePending(r))); };
  const walkSave = (st: WalkState) => updateRun((r) => walkKeep(r, st));
  // By a campfire: the health it's given (shares of max HP), and what it has left.
  const walkHeal = (gains: Record<string, number>, st: WalkState) => updateRun((r) => ({
    ...walkKeep(r, st),
    hp: { ...r.hp, ...Object.fromEntries(Object.entries(gains).filter(([id]) => (r.hp[id] ?? 1) > 0).map(([id, g]) => [id, Math.min(1, (r.hp[id] ?? 1) + g)])) },
  }));

  // ── Fights ────────────────────────────────────────────────────────
  function startFight(r: DungeonRun) {
    const room = r.current!;
    const own = fightingTeam(r).filter((id) => byId(id));
    const mine = own.map((id) => byId(id)!);
    // The thief: Klutz talks you through it from the side.
    const tutorial = room.quest === "thief";
    // (The vending machine's run-long effects, lib/dungeon/vend.ts vendMods: a reanimated creature hits softer, Frenzy, the
    // Magnified Glasses; Reverse Predijuice flips the race chart for the foes too.)
    const vendMeta = loadDungeon().meta;
    // (🧪 The test level caps, lib/statModelSwitch.ts: built at no more than the run's cap, if they're on.)
    const cap = testLevelCap(dungeonOf(r)), capped = cap ? loadOwnedCreatures(cap, false) : undefined;
    const fighters = mine.map((c, i) => ({ ...(capped?.find((x) => x.id === c.id) ?? c).fighter, ...vendMods(r, vendMeta, own[i]) }));
    const foeMods = vendMods(r, vendMeta, undefined);
    const ids = own;
    const info: MemberInfo[] = room.boss
      ? BOSS_PARTS_OF[room.boss].map((p) => ({ rarity: CREATURE_BY_ID[p.id].rarity, label: p.label, weaponName: p.weaponName, armorName: p.armorName, creatureId: p.id }))
      : fightEnemies(room).map((e) => ({
          rarity: CREATURE_BY_ID[e.creatureId].rarity,
          label: creatureTypeLabel(e.proficiency), creatureId: e.creatureId,
          weaponName: gearOf(e, "weapon") && gearName(gearOf(e, "weapon")!),
          armorName: gearOf(e, "armor") && gearName(gearOf(e, "armor")!),
        }));
    updateRun((x) => ({ ...x, current: { ...x.current!, fighters: ids } }));
    if (room.enemies) game.markSeen(room.enemies.map((e) => e.creatureId));
    battle.start(
      { A: fighters, B: (room.boss ? broodGrown(bossTeam(room.boss, bossLevel(dungeonOf(r))), room.boss, broodGrowth(r)) : fightEnemies(room).map((e) => roomFoe(e, dungeonOf(r)))).map((f) => ({ ...f, ...foeMods })) },
      { A: mine, B: info },
      room.level ?? "hard",
      {
        startHp: mine.map((c, i) => Math.round((r.hp[own[i]] ?? 1) * c.fighter.maxHp)),
        title: trialOf(r) ? `${stageById(trialOf(r)!.stage)?.name ?? TRIALS_NAME} · ${room.kind === "boss" ? room.enemies?.[0]?.name ?? "its guardian" : room.kind === "miniboss" ? "a guard" : "a fight"}`
          : room.boss === "hydra" ? "The Hydra · its lair" : room.boss === "minotaur" ? "The Minotaur · its den" : room.boss ? "The Cyclops · its lair" : `${DUNGEONS[dungeonOf(r)].name} · ${ROOM_INFO[room.kind].name}`,
        boss: room.boss,
        // (Each illness its own, counting down on its own: decision 39.)
        illnesses: illnessesOf(r).flatMap((ill) => (ids.includes(ill.id) ? [{ index: ids.indexOf(ill.id), rounds: ill.left }] : [])),
        tutorial,
        pair: room.kind === "encampment" && room.variant === "ambush",
        turnLimit: room.kind === "encampment" && room.variant === "rigged" ? squadsOf(dungeonOf(r)).fuse : undefined,
        raceHint: dungeonOf(r) <= 1, // (a move's damage counts the race chart in the Encampment and the Cyclops' Labyrinth: damageRange)
      },
    );
  }

  // The fight is over: HP comes back to the party, and the winner's rewards.
  function finishFight(r: DungeonRun, m: Match) {
    if (trialOf(r)) { finishTrialFight(r, m); return; }
    // (The Abyss) her spiderlings' bites that landed: each grows the Brood Mother for the boss fight (lib/dungeon/brood.ts).
    if (r.current?.brood) { const bites = broodBitesIn(m.state.log); if (bites) updateRun((x) => ({ ...x, broodBites: (x.broodBites ?? 0) + bites })); }
    const ids = r.current?.fighters ?? [];
    const hp = { ...r.hp };
    const A = m.state.sides.A, B = m.state.sides.B;
    A.team.forEach((f, i) => { if (ids[i] && ids[i] !== KLUTZ_DROP_ID) hp[ids[i]] = f.hp / f.maxHp; });
    // Who was on the field at the end (the witch's next target), and what's left of any illness.
    const last = ids[A.active] && ids[A.active] !== KLUTZ_DROP_ID ? ids[A.active] : r.lastOnField;
    // (A creature that fought keeps what's left of each of its illnesses; one that didn't, all of them.)
    const illnesses = [...new Set(illnessesOf(r).map((ill) => ill.id))].flatMap((id) => {
      if ((hp[id] ?? 1) <= 0) return [];
      const at = ids.indexOf(id);
      if (at < 0) return illnessesOf(r).filter((ill) => ill.id === id);
      return A.team[at].statuses.filter((s) => s.id === "illness" && s.rounds > 0).map((s) => ({ id, left: s.rounds }));
    });
    // XP (only for a win: no levelling up by throwing fights): every enemy
    // knocked out. You get all of it; your team shares it by how much each
    // did (at least 10% each, even from the bench).
    const room0 = r.current!;
    const xp = m.state.winner !== "A" ? 0 : B.team.reduce((sum, f, i) => {
      if (f.hp > 0) return sum;
      if (room0.boss) return sum + bossLoot(dungeonOf(r)).partXp; // (the Minotaur, one fighter, gives three parts' worth)
      const e = fightEnemies(room0)[i];
      return sum + (e ? xpForEnemy(e.level ?? 15, CREATURE_BY_ID[e.creatureId].rarity) : 0);
    }, 0);
    const xpNotes: string[] = [];
    // (Shown after the fight in FightWon, unless the run's over at the top: then in the notes, as before.)
    const toHaul = atTheTop(r) && !r.walk;
    const wonRows: WonRow[] = [];
    let wonUps: LevelUpInfo[] = [];
    if (xp > 0) {
      const mineAt = ids.map((id, i) => (id && id !== KLUTZ_DROP_ID ? i : -1)).filter((i) => i >= 0);
      const impacts = impactsFromLog(m.state.log, "A", ids.length);
      const maxed = (id: string) => ((game.inventory.find((d) => d.id === id) as CreatureOrItemDrop | undefined)?.level ?? 1) >= MAX_LEVEL;
      const shares = shareXp(xp, mineAt.map((i) => ({ ...impacts[i], maxed: maxed(ids[i]) })));
      // (A Scholar's weapon: more for its wielder.)
      mineAt.forEach((i, k) => { shares[k] = scholarly(shares[k], m.teams.A[i]); });
      const gains: Record<string, number> = {};
      mineAt.forEach((i, k) => { gains[ids[i]] = shares[k]; });
      for (const [i, k] of mineAt.map((i, k) => [i, k])) {
        const c = byId(ids[i]), drop = game.inventory.find((d) => d.id === ids[i]) as CreatureOrItemDrop | undefined;
        if (c) wonRows.push({ id: ids[i], name: c.name, creatureId: c.creatureId, rarity: c.rarity, xp: xpShown({ level: drop?.level ?? 1, xp: drop?.xp ?? 0 }, shares[k]) });
      }
      const parts = mineAt.map((i, k) => `${byId(ids[i])?.name} +${shares[k]}`);
      if (toHaul) xpNotes.push(`✨ ${xp} XP — ${parts.join(", ")}`);
      // The Party Hats (lib/dungeon/vend.ts partyHats): a level-up sets the rest of the party celebrating with XP of their
      // own, which can set off another; confetti falls over the level-up show.
      let cheer = 0;
      if (hasTrinket(loadDungeon().meta, "hats")) {
        const progress = Object.fromEntries(r.party.flatMap((id) => { const d = game.inventory.find((x) => x.id === id) as CreatureOrItemDrop | undefined; return d ? [[id, { level: d.level ?? 1, xp: d.xp ?? 0 }]] : []; }));
        const hats = partyHats(progress, gains);
        cheer = hats.celebrations;
        if (cheer > 0) { Object.assign(gains, hats.gains); if (toHaul) xpNotes.push(`🎉 Party hats! ${cheer === 1 ? "A celebration" : `${cheer} celebrations`}: the others get XP too.`); }
      }
      setConfetti(cheer > 0);
      const ups = game.gainXp(gains);
      if (toHaul) for (const u of ups) xpNotes.push(`⬆️ ${u.name} reached level ${u.to}!`);
      wonUps = ups.flatMap((u) => {
        const c = byId(u.id);
        const drop = game.inventory.find((d) => d.id === u.id) as CreatureOrItemDrop | undefined;
        return c ? [{ ...u, creatureId: c.creatureId, template: c.template, rolled: drop?.proficiency, steps: drop?.ascended ?? 0 }] : [];
      });
      if (toHaul) setLevelUps(wonUps);
      const you = game.gainPlayerXp(xp);
      if (you) xpNotes.push(`🌟 You reached explorer level ${you}!`);
    }
    const after = (x: DungeonRun): DungeonRun => withIllnesses({ ...x, lastOnField: last }, illnesses);
    // Second Wind (a full Frontier's Mail set): a won fight heals a little.
    const winds: string[] = [];
    if (m.state.winner === "A") {
      for (const id of ids) {
        const c = byId(id);
        if (c?.fighter.armorSet !== "frontiers_mail" || hp[id] <= 0 || hp[id] >= 1) continue;
        hp[id] = Math.min(1, hp[id] + SECOND_WIND_HEAL);
        winds.push(`🛡️ ${SET_BONUS.frontiers_mail.name}: ${c.name} recovers ${Math.round(SECOND_WIND_HEAL * 100)}% HP`);
      }
    }
    if (m.state.winner !== "A") {
      updateRun((x) => ({ ...after(x), hp, status: "dead", battle: undefined }));
      battle.clear();
      return;
    }
    const room = r.current!;
    countDaily("battle"); // (the daily quests: lib/daily.ts)
    countCampaign("battle"); // (the campaign: lib/campaign.ts)
    if (onlyEffective(m.state.log, m.state.sides.B.team.map((f) => f.races))) countCampaign("effective");
    if (room.kind === "miniboss" || (room.kind === "storehouse" && room.guarded)) countDaily("miniboss");
    if (room.quest === "thief") {
      // It runs off, and the box it was carrying drops to the floor (the box is the prize: no gold).
      // Walking: the room's window opens on it, to pick the box up and head home.
      updateRun((x) => markDone({ ...after(x), hp, battle: undefined }));
      if (r.walk) setWalkPanel(true);
      setNotes(xpNotes);
      if (wonRows.length > 0) setWon({ rows: wonRows, ups: wonUps, loot: false });
      else setLevelUps(wonUps);
      return;
    }
    // (A golden chest holds GOLDEN_GOLD in place of the mini boss's own gold.)
    // (Bounty weapons whose wielders dealt damage: more of the fight's own gold, not a chest's.)
    const gold = room.golden ? GOLDEN_GOLD[0] + Math.floor(Math.random() * (GOLDEN_GOLD[1] - GOLDEN_GOLD[0] + 1)) : bountiful(room.gold ?? 0, m.teams.A, dealtDamage(m.state.log, "A", m.teams.A.length));
    const drops: Drop[] = [goldOnly(gold)];
    for (const e of room.enemies ?? []) {
      for (const p of e.gear) {
        if (!p.drops) continue;
        // Enemies wear a whole set; one piece of it drops (chosen with the room; old saves: at random).
        const slot = p.dropSlot ?? randomArmorSlot();
        drops.push(p.slot === "weapon" ? weaponDrop(p.key as ItemKey, p.rarity, "", p.stats) : armorDrop(p.key as ArmorKey, p.rarity, "", droppedPieceStats(p, slot), slot));
      }
    }
    // Its loot lies on the floor: a rickety chest (bosses) or a sack. Open it and take what you want.
    const sack: SackItem[] = drops.map((d) => (d.dropType === "reward" ? { gold: d.amount } : { gear: d }));
    // A boss's chest (the Cyclops', the strongbox of the Hydra or the Warden): gear, codexes and potions as well as its gold.
    if (room.kind === "boss") sack.push(...bossChest(dungeonOf(r)));
    const miniboss = room.kind === "miniboss" || (room.kind === "storehouse" && room.guarded) || (dungeonOf(r) === 0 && room.kind === "encampment");
    // A mini boss's chest: potions (and now and then a clairvoyance scroll, or the cage schematic,
    // though never from the Encampment's chief).
    // (A golden chest: GOLDEN_DROPS weapons and armour, Rare or better, instead.)
    if (room.golden) sack.push(...goldenDrops(dungeonOf(r)).map((d): SackItem => ({ gear: d })));
    else if (miniboss) sack.push(...minibossExtras(Math.random));
    // (World version 20) A sealed room's mini boss guards a better chest: VAULT_DROPS gear a rarity above its own (vault.ts).
    if (room.vault) sack.push(...vaultDrops(dungeonOf(r), r.walk ? roomDepth(r.map, runPosition(r)) : Infinity).map((d): SackItem => ({ gear: d })));
    // The Den's schematics you want next, now and then (lib/items/plans.ts: the cage's, the boxes', the bookcase's, the pit's).
    if (!room.golden && (miniboss || room.kind === "boss")) sack.push(...planFinds(room.kind === "boss" ? "boss" : "miniboss", dungeonOf(r), game.wantedPlans()));
    // Mini boss and boss chests sometimes hold an XP scroll.
    if (!room.golden && Math.random() < (room.kind === "boss" ? BOSS_SCROLL_CHANCE : miniboss ? MINIBOSS_SCROLL_CHANCE : 0)) sack.push({ gear: scrollDrop() });
    // …and a boss's chest sometimes a Revival Elixir (a mini boss's: minibossExtras).
    if (room.kind === "boss" && Math.random() < BOSS_REVIVAL) sack.push({ gear: toolDrop("revival") });
    // …and now and then a soul stone (the Cyclops 2%, the Hydra and the Warden 5%).
    if (room.kind === "boss") sack.push(...bossSoulStone(room.boss === "cyclops"));
    // A guarded storehouse: its stores are yours too, in the same haul.
    if (room.kind === "storehouse") sack.push(...(room.sack ?? []));
    // Until you've got a rugged backpack, the Cyclops' chest holds one.
    if (room.boss === "cyclops" && bagSize(loadDungeon().meta) < BACKPACK) sack.unshift({ backpack: true });
    const container = fightContainer(room, dungeonOf(r));
    // At the top, the run's over: straight to the haul, its chest already open.
    // (Walking, you stay: the chest it guarded is there to open, the cages too,
    // then you head home: walkHome.)
    const top = toHaul;
    if (atTheTop(r) && r.walk) winds.push(r.current?.cages?.length ? "🔓 Open the cages, then head home." : "🏠 Take the chest, then head home.");
    updateRun((x) => {
      // (On top of what a corner crate, the bookcase or an alcove's chest in the room gave up before the fight and you left:
      // SackItem.find. They used to be put out by the fight's loot and lost.)
      const kept = (x.current?.sack ?? []).filter((i) => i.find);
      const done = markDone({ ...after(x), hp, battle: undefined, current: x.current ? { ...x.current, sack: [...kept, ...sack], container, opened: top } : x.current });
      return top ? leaveRoom(leavePending(done)) : done;
    });
    setNotes([...xpNotes, ...winds]);
    // (Walking, a chest stays shut where it's guarded: you walk up and open it. The user, 2026-11-11.)
    if (!top) setWon({ rows: wonRows, ups: wonUps, loot: sack.length > 0 && !(r.walk && container !== "sack") && !room.golden });
    // The rugged backpack (the Cyclops' first chest) goes straight on: more room to sort the haul.
    const pack = top ? sack.findIndex((x) => "backpack" in x) : -1;
    if (pack >= 0) takeFromSack(pack);
  }

  // A Trials fight over (docs/design/trials.md): no XP, no drops, no counts. Lost: the stage's lost (what did the damage,
  // for its defeat screen). Won: the room's done; a guard's chest (or a guardian's) is there to open, once ever.
  function finishTrialFight(r: DungeonRun, m: Match) {
    const ids = r.current?.fighters ?? [];
    const hp = { ...r.hp };
    m.state.sides.A.team.forEach((f, i) => { if (ids[i] && ids[i] !== KLUTZ_DROP_ID) hp[ids[i]] = f.hp / f.maxHp; });
    const lines: string[] = [];
    if (m.state.winner === "A") {
      // Second Wind (a full Frontier's Mail set), as anywhere.
      for (const id of ids) {
        const c = byId(id);
        if (c?.fighter.armorSet !== "frontiers_mail" || hp[id] <= 0 || hp[id] >= 1) continue;
        hp[id] = Math.min(1, hp[id] + SECOND_WIND_HEAL);
        lines.push(`🛡️ ${SET_BONUS.frontiers_mail.name}: ${c.name} recovers ${Math.round(SECOND_WIND_HEAL * 100)}% HP`);
      }
    }
    const mark = trialOf(r)!, here = runPosition(r);
    if (m.state.winner !== "A") {
      updateRun((x) => ({ ...x, hp, status: "dead", battle: undefined, trialLoss: lossOf(m.state.log, here) }));
      battle.clear();
      return;
    }
    const guardian = here === r.map.boss, last = !stageAfter(mark.dungeon, mark.stage);
    const had = loadTrials().opened.includes(containerId(mark.stage, here));
    const sack = had ? [] : r.current?.sack ?? [];
    // (A guardian always has its chest: the last one's is the dungeon's reward, the others' what they kept.)
    const chest = guardian || sack.length > 0;
    updateRun((x) => markDone({ ...x, hp, battle: undefined, current: x.current ? { ...x.current, sack, ...(chest ? { container: "chest" as const, opened: false } : {}) } : x.current }));
    const stage = stageById(mark.stage);
    if (guardian && stage?.guardianLine) lines.push(stage.guardianLine);
    if (guardian) lines.push(last ? "🏆 Open its chest to claim your reward." : sack.length ? "⬇️ Take what it kept, then go on down." : "⬇️ The way down is open.");
    else if (sack.length) lines.push("📦 What it kept is yours: open the chest.");
    setNotes(lines);
  }

  // ── Screens ───────────────────────────────────────────────────────
  if (!lab || !game.hydrated) {
    return <DenFrame title="The Labyrinth" icon="🌀"><p style={{ color: MUTED }}>Loading…</p></DenFrame>;
  }

  // A run this copy of the game can't play (saved by a newer version, or broken): left exactly as it is.
  if (lab.held) {
    return (
      <DenFrame title="The Labyrinth" icon="🌀" gold={game.gold}>
        <p className="pixel-font" style={{ color: "#f1d9a0", textAlign: "center", marginTop: "30cqh", fontSize: 16, padding: "0 16px" }}>
          {lab.held === "newer" ? "This run was saved by a newer version of the game. Update the game to carry on." : "This run can't be opened. It's kept as it is."}
        </p>
        {/* Mending is the player's choice, never done on its own (lib/world/migrate.ts recoverWalkRun). */}
        {lab.held === "damaged" && canRecover(lab.run) && (
          <div style={{ textAlign: "center", marginTop: 16 }}>
            <button className="pixel-btn" style={{ minHeight: 44 }} onClick={() => {
              const next = recoverWalkSave(lab, saveDungeon);
              setLab(next);
              if (next.run?.battle && next.run.current && !next.run.current.done) battle.resume(next.run.battle as Match);
            }}>🔧 Mend its rooms</button>
          </div>
        )}
        {/* Or give it up, as the crash screen lets you (app/error.tsx): the party comes home as if it had
            retreated, so the dungeons can be played again (the user, 2026-11-12). Also the player's choice. A run
            saved by a newer version isn't given up here: reloading brings the update that plays it. */}
        <div style={{ textAlign: "center", marginTop: 16 }}>
          {lab.held === "newer" ? (
            <button className="pixel-btn" style={{ minHeight: 44 }} onClick={() => window.location.reload()}>♻️ Reload</button>
          ) : (
            <button className="pixel-btn" style={{ minHeight: 44, color: giveUpArmed ? "#1a1a1a" : "#ff8a80", background: giveUpArmed ? "#ff8a80" : undefined }} onClick={() => {
              if (!giveUpArmed) { setGiveUpArmed(true); window.setTimeout(() => setGiveUpArmed(false), 4000); return; }
              const cur = loadDungeon();
              try { saveDungeon(endRun({ ...cur, run: cur.run && { ...cur.run, status: "retreated" } })); }
              catch { saveDungeon({ ...cur, run: null }); } // (the run itself is what's broken: drop it, keep the rest)
              setGiveUpArmed(false);
              setLab(loadDungeon());
            }}>{giveUpArmed ? "Tap again: the run ends" : "🏳️ Give up this run"}</button>
          )}
        </div>
      </DenFrame>
    );
  }

  // fill: the content gets the whole screen (a battle); dock: built into the bottom of the screen.
  const frame = (children: React.ReactNode, opts: { fill?: boolean; dock?: React.ReactNode } = {}) => (
    <DenFrame title={trial ? (run && entered ? stageById(trialOf(run)?.stage ?? "")?.name ?? TRIALS_NAME : TRIALS_NAME) : run ? DUNGEONS[dungeonOf(run)].name : "The Labyrinth"} icon="🌀" gold={game.gold} fill={opts.fill} dock={opts.dock}
      backLocked={denLocked ? (battle.match && !battle.match.state.winner ? "Not mid-fight" : "Deal with this room first") : undefined}
      // (The Trials: leaving is never giving up; the stage waits as it is: docs/design/trials.md §4.)
      onBack={trial || !run || leaving ? undefined : run.status === "dead" || run.status === "retreated" ? leaveRun : () => setLeaveAsk(true)}>
      <Shaker shake={shake} fill={opts.fill}>{children}</Shaker>
      {leaveAsk && run && (
        <Sheet title="Leave the labyrinth?" onClose={() => setLeaveAsk(false)}>
          <p style={{ fontSize: 14, color: "#d8d4c8", margin: "0 0 8px" }}>
            {run.status === "cleared" ? "You head home. Anything still on the floors is lost." : "This run ends. Your bag comes home; anything on the floors is lost."}
          </p>
          <div className="dock-tabs">
            <button className="dock-tab" onClick={() => setLeaveAsk(false)}>Stay</button>
            <button className="dock-tab" style={{ color: "#ff8a80" }} onClick={leaveRun}>Leave</button>
          </div>
        </Sheet>
      )}
    </DenFrame>
  );

  if (leaving) return frame(<p className="pixel-font" style={{ color: MUTED, textAlign: "center", marginTop: 40 }}>Back to the Den…</p>);

  if (!run && lighting) {
    return frame(<p className="pixel-font" style={{ color: "#f1d9a0", textAlign: "center", marginTop: "30cqh", fontSize: 18 }}>🔥 Lighting the torches…</p>);
  }
  // The Trials' hall: the chapter's dungeons, the team, the way in (or back in).
  if (trial && (!run || !entered)) {
    const chapter = chapterById(trials?.expedition?.chapter ?? "") ?? CHAPTERS[0];
    const t = trials ?? loadTrials(), e = t.expedition;
    const owns = new Set(game.inventory.map((d) => d.id));
    // (Changed, and a move it went in with forgotten since: only starting again will do.)
    const check = e ? checkLoadout(e.loadout, e.team, lockNow(e.team), owns) : null;
    const loadout = check === "changed" && e!.team.some((id) => !movesBack(id, e!.loadout[id]?.moves)) ? "missing" : check;
    return frame(
      <>
        <TrialsHall game={game} owned={owned} trials={t} chapter={chapter} hp={run && e && trialOf(run)?.expedition === e.id ? run.hp : null}
          loadout={loadout} full={fullBoxes(game.inventory, game.storage).length > 0}
          onEnter={enterTrial} onResume={resumeTrial} onAbandon={abandonTrial} onRestoreLoadout={restoreLoadout} onTake={takeReward}
          onSeen={(id) => setTrials(updateTrials((x) => noteSeen(x, id)))} />
        {ending && (
          <Sheet title={chapter.name} onClose={() => setEnding(null)}>
            {ending.map((l) => <p key={l} style={{ fontSize: 14, color: "#d8d4c8", margin: "0 0 8px" }}>{l}</p>)}
            <div className="dock-tabs"><button className="dock-tab" onClick={() => setEnding(null)}>To be continued…</button></div>
          </Sheet>
        )}
      </>,
      { fill: true },
    );
  }
  if (!run) {
    return frame(<Entrance lab={lab} owned={owned} game={game} full={fullBoxes(game.inventory, game.storage)} quest={wantsClub(game.quest) || wantsThief(game.quest)} onBegin={begin} onSave={update}
      onTrials={trialsAccess === "yes" ? () => router.push("/trials") : undefined} />, { fill: true }); // (fill: its creatures' panel takes what's left of the screen)
  }

  // A fight in progress (or just finished).
  if (battle.match && run.current && hasFight(run.current) && !run.current.done && run.status === "exploring") {
    const m = battle.match;
    const over = !battle.view && m.state.winner;
    return frame(
      <>
        <BattleView
          battle={battle}
          dissolveIn={!!run.walk}
          showEstimates={lab.meta.clears === 0}
          raceChart={dungeonOf(run) <= 1}
          bag={bagForBattle(lab.meta.bag ?? [])}
          onUseItem={useFromBag}
          finishedActions={over && (
            <button className="pixel-btn" onClick={() => finishFight(run, m)}>
              {m.state.winner === "A" ? "Collect your reward" : "Everything goes dark…"}
            </button>
          )}
        />
      </>,
      { fill: true },
    );
  }

  if (run.status === "cleared") {
    const cheering = fightingTeam(run).flatMap((id) => { const c = byId(id); return c ? [{ id, name: c.name, creatureId: c.creatureId }] : []; });
    const bag = lab.meta.bag ?? [];
    const bagLooks = bag.map((e) => slotLook(e, isPotionEntry(e) ? undefined : itemOf(e)));
    const c = run.current;
    const home = () => { setLeaving(true); goHome(); router.push("/"); };
    const haul = (
      <Haul run={run} lab={lab} itemOf={itemOf} notes={notes} onOpen={setHaulOpen} onCage={openCage} onHome={home} />
    );
    return frame(
      <>
        {!cheered ? (
          <Triumph title={beatenTitle(run)} line={clearedLine(run, lab)} team={cheering} onDone={() => setCheered(true)}
            stats={[{ label: "rooms", value: String(run.room) }, { label: "finds", value: String((run.got ?? []).length) }, { label: "run", value: `#${run.runNumber}` }]} />
        ) : levelUps.length > 0 && <LevelUpShow ups={levelUps} confetti={confetti} onDone={() => setLevelUps([])} />}
        {cageShow !== undefined && <CageReveal find={cageShow} onDone={() => setCageShow(undefined)} />}
        {haul}
        {haulOpen === "boss" && c && (
          <LootWindow name={chestName(c)} sprite={c.container === "strongbox" ? STRONGBOX_OPEN : RICKETY_CHEST_OPEN}
            items={c.sack ?? []} bag={bagLooks} slots={bagSize(lab.meta)} bagName={bagName(lab.meta)}
            onTake={takeFromSack} onTakeAll={takeAllFromSack} onSwap={swapFromSack} onPutBack={putInSack} onMove={moveInBag} onClose={() => setHaulOpen(null)} />
        )}
        {haulOpen === "floor" && (
          <LootWindow name="Left on the floors" sprite={TREASURE_PILE}
            items={(run.floor ?? []).map((f): SackItem => (f.drop ? { gear: f.drop } : { potion: f.potion! }))}
            bag={bagLooks} slots={bagSize(lab.meta)} bagName={bagName(lab.meta)}
            onTake={floorTake} onTakeAll={floorTakeAll} onSwap={floorSwap} onPutBack={floorPut} onMove={moveInBag} onClose={() => setHaulOpen(null)} />
        )}
      </>,
    );
  }

  // A Trials stage lost: what did it, and the way back in (components/trials/TrialDefeat.tsx).
  const lostStage = trial && run.status !== "exploring" ? stageById(trialOf(run)?.stage ?? "") : undefined;
  if (lostStage) {
    const d = dungeonById(trialOf(run)!.dungeon);
    return frame(<TrialDefeat stage={lostStage} loss={run.trialLoss} stageNo={(d?.stages.findIndex((s) => s.id === lostStage.id) ?? 0) + 1} stages={d?.stages.length ?? 1}
      onRetry={retryTrial} onLeave={() => setEntered(false)} />);
  }
  if (run.status !== "exploring") {
    return frame(<RunOver run={run} lab={lab} onHome={() => {
      // Knocked out (Klutz dragged you back) or retreated: back to the Den.
      const died = run.status === "dead";
      const toDen = died || run.status === "retreated";
      if (toDen) setLeaving(true);
      if (died) game.noteLabyrinthDeath();
      goHome();
      if (toDen) router.push("/");
    }} />);
  }

  // The club tutorial: it's in your bindle and not on anyone yet.
  const clubEntry = (lab.meta.bag ?? []).find((e) => itemOf(e)?.itemKey === "klutz_club");
  const clubTutorial = run.current?.quest === "club" && run.current.done && clubEntry ? clubEntry : undefined;
  // …or still on the floor: the way on stays shut until it's on someone.
  const clubOnFloor = run.current?.quest === "club" && (run.current.sack ?? []).some((x) => "gear" in x && isClub(x.gear as CreatureOrItemDrop));
  // Your creatures still standing: gear from the bag can be dragged onto them.
  const standingTeam = run.party.filter((id) => byId(id) && (run.hp[id] ?? 1) > 0)
    .map((id) => ({ id, name: byId(id)!.name, creatureId: byId(id)!.creatureId, hp: run.hp[id] ?? 1 }));
  // Everyone, the knocked out at 0 (a Revival Elixir or an XP scroll can go on them).
  const wholeParty = run.party.filter((id) => byId(id))
    .map((id) => ({ id, name: byId(id)!.name, creatureId: byId(id)!.creatureId, hp: Math.max(0, run.hp[id] ?? 1) }));
  // The thief's room: once it's beaten, the way on is home (with the box).
  const boxRoom = run.current?.quest === "thief" && run.current.done;
  // A fight waiting here: the Fight! button sits on the room, and tapping the
  // creatures brings up their cards (with a Fight button of their own).
  const fightHere = !!run.current && hasFight(run.current) && !run.current.done;
  const enemyIds = fightHere && !run.current!.boss ? (run.current!.enemies ?? []).map((e) => e.creatureId) : [];
  const canFight = fightHere && fightingTeam(run).length > 0;
  const showCards = run.inside && enemyIds.length > 0 && cardsOpen;

  // A piece of gear you just found, opened up: compare it with what your
  // creatures (those still standing) wear, and swap it onto one. It can only
  // be swapped while it's in your bag.
  const gearView = (item: CreatureOrItemDrop) => {
    const slot = slotOf(item);
    if (!slot) return null;
    const entry = lootEntry(item.id);
    const inBag = (lab.meta.bag ?? []).includes(entry);
    const standing = run.party.filter((id) => byId(id) && (run.hp[id] ?? 1) > 0);
    return (
      <GearViewModal item={item} slotName={slot} onClose={() => setViewGear(null)}
        creatures={standing.map((id) => ({ id, name: byId(id)!.name, creatureId: byId(id)!.creatureId, worn: itemsById.get(game.equipment[id]?.[SLOT_FIELD[slot]] ?? ""), level: byId(id)!.fighter.level }))}
        onSwap={inBag ? (id) => { askEquip(entry, id); setViewGear(null); } : undefined}
        why={inBag ? undefined
          : (run.pending ?? []).some((d) => d.id === item.id) ? "Your bag's full, so it's still on the floor. Make room to swap it on."
          : "It's not in your bag any more."} />
    );
  };

  const partyView = <Party run={run} byId={byId} onTeam={(team) => updateRun((r) => setTeam(r, team))} />;
  const bagView = (
    <Bag run={run} bag={lab.meta.bag ?? []} slots={bagSize(lab.meta)} name={bagName(lab.meta)} itemOf={itemOf} slotOf={slotOf}
      byId={byId} onDrink={drink} onEquip={askEquip} onLeave={leaveOnFloor} tutorial={clubTutorial} onTool={applyTool}
      onRead={(e, id) => { const i = loadDungeon().meta.bag.indexOf(e); if (i >= 0) giveFrom("bag", i, id); }}
      teach={{ drop: (id) => game.inventory.find((d) => d.id === id) as CreatureOrItemDrop | undefined, movesOf: (id) => game.equipment[id]?.moves, onTeach: teachFromBag }}
      sell={buysHere(run.current) ? { offer: (e) => offerFor(e), onSell: sellToMerchant } : undefined} start={bagStart}
      wornIn={(id, slot) => itemsById.get(game.equipment[id]?.[SLOT_FIELD[slot]] ?? "")} />
  );

  // The room's window: what's in it and what to do (the live Labyrinth's room text and buttons).
  const roomScreen = run.current && (
    <RoomScreen
      run={run} room={run.current} notes={notes} byId={byId}
      gold={game.gold} onTreasure={takeTreasure} onClub={takeClub} onChest={openChest}
      clubEntry={clubEntry} onTakeBox={takeBox} onTakeBoxHome={boxHome} onDeck={() => openDeck()} onOpenSack={openSack} onBuyWares={(ws) => ws.forEach(buyWare)} plans={game.wantedPlans()} klutzPacks={game.klutz.packs ?? 0} onCage={openCage} bagUsed={(lab.meta.bag ?? []).length} bagSlots={bagSize(lab.meta)} stacks={(lab.meta.bag ?? []).flatMap((e) => { const x = itemOf(e); return x?.material ? [x.material] : []; })} onHeal={healOne} onBuy={buyCodex} onNext={nextRoom} onWitch={witchPlay} onWitchSit={witchSit} onWitchLeave={witchLeave} onLook={() => setLootOpen(true)} onDynamite={grabDynamite} onLectern={() => track("librarian_locator")}
      bagLooks={(lab.meta.bag ?? []).map((e) => slotLook(e, isPotionEntry(e) ? undefined : itemOf(e)))} bagOffers={(lab.meta.bag ?? []).map((e) => offerFor(e))} onSell={sellToMerchant}
      onUseBag={(i) => { setBagStart(i); setSheet("bag"); }} bag={bagView}
    />
  );
  const walking = !!run.walk && !!run.inside;
  // (The Trials) this stage's guardian is beaten.
  const trialDone = !!trialOf(run) && run.status === "exploring" && !!walkRoom(run, run.map.boss)?.done;
  // A pocket a pulled lever opened, its chest not yet opened: the scroll rings it in gold till you have (WalkScroll goal).
  const goal = run.walk && Object.keys(run.walk.rooms).find((id) => { const p = walkRoom(run, id); return !!p?.pocket && !!p.pocketOpen && !p.opened; });
  // The walk: the place itself, with the room's window, any news, and a full bag's finds over it.
  const walkView = walking && (
    <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <WalkView3D walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={runPosition(run)} room={(id) => walkRoom(run, id)}
        busy={lootOpen || vendOpen || !!sheet || !!equipAsk || !!viewGear || levelUps.length > 0 || !!won || cageShow !== undefined}
        onTapClose={walkPanel ? () => setWalkPanel(false) : undefined}
        been={run.path} cleared={run.cleared.filter((id) => walkRoom(run, id)?.done)} lit={run.lit} seen={run.seen} goal={goal} scroll={walkScroll} onScrollClose={() => setWalkScroll(false)}
        team={run.team.flatMap((id) => { const c = byId(id); return c ? [{ id, name: c.name, rarity: c.rarity, creatureId: c.creatureId, maxHp: c.fighter.maxHp }] : []; })} hp={run.hp}
        onEnter={walkEnter} onSpotted={walkSpotted} onObject={walkObject} onCage={walkCage} onDeck={walkDeck} onShelf={walkShelf} onLever={walkLever} onBars={walkBars} onVend={walkVend} dim={torchDim(lab.meta)} sparkle={hasTrinket(lab.meta, "sunglasses")} onPickup={walkPickup} onCrate={walkCrate} onBox={walkBox} onAlcove={walkAlcove} onHeal={walkHeal} onKeep={walkSave} onAlarm={walkAlarm} />
      {wonAtTop(run) && run.status === "exploring" && !walkPanel && (
        <button className="pixel-btn" onClick={walkHome} style={{ position: "absolute", bottom: 12, left: "50%", transform: "translateX(-50%)", minHeight: 44, zIndex: 3 }}>🏠 Head home</button>
      )}
      {/* (The Trials) its guardian beaten: on down, or (the last) the dungeon's reward. */}
      {trialDone && !walkPanel && !lootOpen && (
        <button className="pixel-btn" onClick={trialNext} style={{ position: "absolute", bottom: 12, left: "50%", transform: "translateX(-50%)", minHeight: 44, zIndex: 3, whiteSpace: "nowrap" }}>
          {stageAfter(trialOf(run)!.dungeon, trialOf(run)!.stage) ? "⬇️ Go down" : "🏆 Claim your reward"}
        </button>
      )}
      {notes.length > 0 && !walkPanel && (
        <div onPointerDown={() => setNotes([])} className="stone-panel" style={{ position: "absolute", top: 8, left: 8, right: 8, zIndex: 3, fontSize: 13, color: "#f1d9a0", padding: "6px 10px" }}>
          {notes.map((n) => <div key={n}>{n}</div>)}
        </div>
      )}
      {walkPanel && roomScreen && (
        // A shop (the merchant's cart, the librarian's shelf) is taller than the bottom half: it gets the whole view, anchored to the top.
        <div style={{ position: "absolute", left: 6, right: 6, bottom: 6, overflowY: "auto", zIndex: 4,
          ...(shopHere(run.current) ? { top: 6 } : { maxHeight: "55%" }) }}>
          <button className="chip" onClick={() => setWalkPanel(false)} style={{ position: "sticky", top: 0, float: "right", minHeight: 44, minWidth: 44, zIndex: 1 }} aria-label="Close">✕</button>
          {roomScreen}
        </div>
      )}
      {(run.pending?.length ?? 0) > 0 && (
        <div className="stone-panel" style={{ position: "absolute", left: 6, right: 6, bottom: 6, zIndex: 5, borderColor: "#c9a24a", maxHeight: "50%", overflowY: "auto" }}>
          <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>Your {bagName(lab.meta).toLowerCase()} is full</div>
          <p style={{ fontSize: 13, color: "#d8d4c8", margin: "4px 0 8px" }}>Leave something in your bag on the floor to make room — anything you don&apos;t take stays here.</p>
          {run.pending!.map((x) => (
            <div key={x.id} className="card-btn" style={{ cursor: "default", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
              <span>📦 <b style={{ color: x.dropType === "item" ? RARITY_COLORS[x.rarity].text : "white" }}>{dropLabel(x)}</b></span>
              <button className="chip" disabled={(lab.meta.bag ?? []).length >= bagSize(lab.meta)} onClick={() => takePending(x.id)}>Take it</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return frame(
    <>
      {!run.inside ? (
        <MapFirst run={run} byId={byId} onTeam={(team) => updateRun((r) => setTeam(r, team))}
          onStep={() => updateRun(stepInside)} onEnter={run.walk ? undefined : (id) => { updateRun(stepInside); goTo(id); }} />
      ) : walking ? null : (
        <>
          <div className="room-bleed"><DungeonRoomView run={run} open={canMoveOn(run) && fightingTeam(run).length > 0 && !clubTutorial && !clubOnFloor && !boxRoom} onGo={goTo}
            onObject={run.current?.opened && (run.current.sack?.length ?? 0) > 0 ? () => setLootOpen(true)
              : run.current?.quest === "club" && !run.current.done ? (run.current.sack ? openSack : takeClub)
              : run.current?.kind === "chest" && !run.current.done ? openChest
              : run.current?.container && run.current.done && !run.current.opened ? openSack
              : run.current?.quest === "thief" && run.current.done && !run.current.boxTaken ? takeBox
              : run.current?.kind === "stash" && !run.current.opened ? openSack
              : (run.current?.kind === "storehouse" || run.current?.kind === "stockroom" || run.current?.kind === "library") && !hasFight(run.current) && run.current.sack && !run.current.opened ? openSack
              : undefined}
            onFight={canFight ? () => startFight(run) : undefined}
            onEnemies={enemyIds.length > 0 ? () => setCardsOpen(true) : undefined} /></div>
        </>
      )}
      {walkView}
      {run.inside && (
        <>
          {viewGear && gearView(viewGear)}
          {lootOpen && (run.current?.opened || lootFrom) && (() => {
            const c = run.current!;
            const bag = lab.meta.bag ?? [];
            // The club teaches looting: into your bag, then onto a creature.
            // A crate's or the bookcase's window shows just their finds (SackItem.find); `at` maps its rows back to the sack.
            const view = (c.sack ?? []).map((x, i) => ({ x, i })).filter(({ x }) => !lootFrom || x.find === findOf(lootFrom));
            const at = (i: number) => view[i]?.i ?? i;
            const clubAt = (c.sack ?? []).findIndex((x) => "gear" in x && isClub(x.gear as CreatureOrItemDrop));
            const clubInBag = bag.findIndex((e) => isClub(itemOf(e)));
            const teach = c.quest !== "club" ? undefined
              : clubAt >= 0 ? { step: "take" as const, i: clubAt }
              : clubInBag >= 0 ? { step: "equip" as const, i: clubInBag }
              : { step: "done" as const, i: -1 };
            return (
              <LootWindow
                name={lootFrom === "bookcase" ? "The bookcase" : lootFrom === "box" ? "The crates" : lootFrom === "alcove" ? "The chest" : c.quest === "club" ? "On the floor" : c.kind === "chest" ? "The chest" : c.container === "strongbox" ? "The strongbox" : c.container === "chest" ? "The rickety chest" : c.kind === "stash" ? (c.money ? "The money stash" : "The stash")
                  : c.kind === "library" ? "The shelves" : c.kind === "storehouse" || c.kind === "stockroom" ? "The stores" : "The sack"}
                sprite={lootFrom === "bookcase" ? BOOKCASE_LOOT : lootFrom === "box" ? CRATES_LOOT : lootFrom === "alcove" ? TREASURE_CHEST_OPEN : c.quest === "club" ? WEAPON_SPRITES.klutz_club : c.kind === "chest" ? TREASURE_CHEST_OPEN : c.container === "strongbox" ? STRONGBOX_OPEN : c.container === "chest" ? RICKETY_CHEST_OPEN : c.money ? MONEY_SACK_OPEN : BURLAP_SACK_OPEN}
                items={view.map((v) => v.x)} bag={bag.map((e) => slotLook(e, isPotionEntry(e) ? undefined : itemOf(e)))}
                slots={bagSize(lab.meta)} bagName={bagName(lab.meta)}
                onTake={(i) => takeFromSack(at(i))} onTakeAll={() => takeAllFromSack(lootFrom ? (x) => x.find === findOf(lootFrom) : undefined)}
                onSwap={(i, b) => swapFromSack(at(i), b)} onPutBack={putInSack} onMove={moveInBag}
                party={wholeParty} onEquip={(i, id) => { const e = loadDungeon().meta.bag[i]; if (e) askEquip(e, id); }}
                onDrink={(i, id) => { const e = loadDungeon().meta.bag[i]; if (e && isPotionEntry(e)) drink(e, id); }}
                onDrinkLoot={(i, id) => drinkFromSack(at(i), id)} onEquipLoot={(i, id) => equipFromSack(at(i), id)}
                onGive={(from, i, id) => giveFrom(from, from === "loot" ? at(i) : i, id)} onUseTool={(from, i) => toolFrom(from, from === "loot" ? at(i) : i)}
                teach={teach}
                onClose={closeLoot} />
            );
          })()}
          {equipAsk && (() => {
            const fromSack = (run.current?.sack ?? []).find((x) => "gear" in x && x.gear.id === equipAsk.sackId);
            const it = equipAsk.entry ? itemOf(equipAsk.entry) : fromSack && "gear" in fromSack ? (fromSack.gear as CreatureOrItemDrop) : undefined;
            const slot = it && slotOf(it);
            if (!it || !slot) return null;
            const team = standingTeam.flatMap(({ id }) => {
              const drop = game.inventory.find((x) => x.id === id) as CreatureOrItemDrop | undefined;
              return drop ? [{ creature: drop, loadout: game.equipment[id] }] : [];
            });
            return (
              <EquipPreview team={team} start={equipAsk.creatureId} find={(id) => itemsById.get(id)} item={it} slot={slot}
                teach={isClub(it) && run.current?.quest === "club"}
                onCancel={() => setEquipAsk(null)}
                onConfirm={(id) => { if (equipAsk.entry) equipFromBag(equipAsk.entry, id); else equipStraightFromSack(it.id, id); setEquipAsk(null); }} />
            );
          })()}
          {won && <FightWon rows={won.rows}
            onLoot={won.loot ? () => { setWon(null); setLevelUps(won.ups); openSack(); } : undefined}
            onLeave={() => { setWon(null); setLevelUps(won.ups); }} />}
          {levelUps.length > 0 && <LevelUpShow ups={levelUps} confetti={confetti} onDone={() => setLevelUps([])} />}
          {cageShow !== undefined && <CageReveal find={cageShow} onDone={() => setCageShow(undefined)} />}
          {vendOpen && run.current?.vend && (
            <VendingWindow vend={run.current.vend} gold={game.gold} bagFree={(lab.meta.bag ?? []).length < bagSize(lab.meta)}
              fallen={ritualFallen(run).flatMap((id) => { const c = byId(id); return c ? [{ id, name: c.name, hp: run.hp[id] ?? 1 }] : []; })}
              donors={ritualDonors(run).flatMap((id) => { const c = byId(id); return c ? [{ id, name: c.name, hp: run.hp[id] ?? 1 }] : []; })}
              onTurnOn={vendOn} onRitual={(revive, donor) => vendBuy("ritual", { revive, donor })} onBox={() => vendBuy("box")} onPotion={() => vendBuy("potion")} onClose={() => setVendOpen(false)} />
          )}
          {!walking && showCards && <EncounterCards creatureIds={enemyIds} races={(run.current!.enemies ?? []).map((e) => e.races)} onClose={() => setCardsOpen(false)}
            onFight={canFight ? () => { setCardsOpen(false); startFight(run); } : undefined} />}
          {!walking && canMoveOn(run) && fightingTeam(run).length === 0 && (
            <p style={{ fontSize: 13, color: "#ff8a80", textAlign: "center" }}>Nobody in your team can still fight.</p>
          )}
          {!walking && <div style={{ marginTop: 12 }}>{roomScreen || <AtEntrance run={run} />}</div>}
        </>
      )}

      {/* Your roster and your bag: two buttons that open over the screen.
          (During the club tutorial the bag stays open under the room, to teach it.) */}
      {clubTutorial ? (
        <>
          {bagView}
          {partyView}
        </>
      ) : null}
      {sheet === "roster" && !clubTutorial && <Sheet title="Your party" onClose={() => setSheet(null)}>{partyView}</Sheet>}
      {deckShow && <CardsFan piles={stackCards(deckShow.map((drop) => ({ drop })))} title="🃏 The deck, turned over" onClose={() => setDeckShow(null)} />}
      {nudge && (
        <Sheet title="Leave these behind?" onClose={() => setNudge(null)}>
          <p style={{ fontSize: 14, color: "#d8d4c8", margin: "0 0 8px" }}>
            {nudge.items.length === 1 ? "Something rare is" : "Some rare things are"} still here. Once you move on, {nudge.items.length === 1 ? "it stays" : "they stay"} on the floor — unless you beat the boss and come back for {nudge.items.length === 1 ? "it" : "them"}.
          </p>
          <LootGrid items={nudge.items.map((drop) => ({ drop }))} />
          <div className="dock-tabs" style={{ marginTop: 10 }}>
            <button className="dock-tab" onClick={() => { setNudge(null); if (run.current?.opened && (run.current.sack?.length ?? 0) > 0) setLootOpen(true); }}>Go back</button>
            <button className="dock-tab" style={{ color: "#ff8a80" }} onClick={() => goTo(nudge.nodeId, true)}>Leave {nudge.items.length === 1 ? "it" : "them"}</button>
          </div>
        </Sheet>
      )}
      {mapOpen && (
        <Sheet title={mapOpen === "pick" ? "🔮 Pick a room to look into" : mapOpen === "view" ? "📜 Your map" : mapOpen === "found" ? "📍 Your map: found them" : "🧨 Your map, by torchlight"} onClose={() => setMapOpen(null)}>
          {mapOpen === "pick" && <p style={{ fontSize: 13, color: MUTED, margin: "0 0 8px" }}>Tap any room: you&apos;ll see what&apos;s in it, and the rooms around it.</p>}
          {run.walk
            ? <WalkMap key={mapOpen} walk={run.walk} map={run.map} dungeon={dungeonOf(run)} here={runPosition(run)} been={run.path} cleared={run.cleared.filter((id) => walkRoom(run, id)?.done)}
              lit={run.lit} seen={run.seen} onPick={mapOpen === "pick" ? foresee : undefined} />
            : <DungeonMapView run={run} onPick={mapOpen === "pick" ? foresee : undefined} />}
        </Sheet>
      )}
      {sheet === "bag" && !clubTutorial && <Sheet title={`Your ${bagName(lab.meta).toLowerCase()}`} onClose={() => setSheet(null)}>{bagView}</Sheet>}
      {!walking && (run.pending?.length ?? 0) > 0 && (
        <div className="stone-panel" style={{ marginTop: 12, borderColor: "#c9a24a" }}>
          <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>Your {bagName(lab.meta).toLowerCase()} is full</div>
          <p style={{ fontSize: 13, color: "#d8d4c8", margin: "4px 0 8px" }}>
            Leave something below on the floor to make room — anything you don&apos;t take stays here when you move on.
          </p>
          {run.pending!.map((x) => (
            <div key={x.id} className="card-btn" style={{ cursor: "default", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
              <span>📦 <b style={{ color: x.dropType === "item" ? RARITY_COLORS[x.rarity].text : "white" }}>{dropLabel(x)}</b></span>
              <button className="chip" disabled={(lab.meta.bag ?? []).length >= bagSize(lab.meta)} onClick={() => takePending(x.id)}>Take it</button>
            </div>
          ))}
        </div>
      )}
    </>,
    {
      fill: walking,
      dock: (
        // Two by two: Party and Bag on top, Scroll and Retreat below (left-handed: mirrored, each row's right one first).
        <div className="dock-tabs" style={{ gridAutoFlow: "row", gridTemplateColumns: "1fr 1fr" }}>
          <button className="dock-tab" style={side(false)} onClick={() => setSheet("roster")} disabled={!!clubTutorial}>
            🐾 Party <span className="count">{fightingTeam(run).length}/{run.party.length}</span>
          </button>
          <button className="dock-tab" style={side(true)} onClick={() => { setBagStart(undefined); setSheet("bag"); }} disabled={!!clubTutorial || alarmed}>
            🎒 Bag <span className="count">{(lab.meta.bag ?? []).length}/{bagSize(lab.meta)}</span>
            {(run.pending?.length ?? 0) > 0 && <span aria-label="Your bag is full" style={{ position: "absolute", top: 3, right: 3, width: 10, height: 10, borderRadius: 5, background: "#ff6b5e", border: "2px solid #1d1209" }} />}
          </button>
          {/* A look costs one of the run's; tapped while the scroll's already out, it's put away, free. */}
          <button className="dock-tab" style={leftHanded ? { order: 3 } : undefined} onClick={() => {
            if (walking ? walkScroll : mapOpen === "view") { if (walking) setWalkScroll(false); else setMapOpen(null); return; }
            setSheet(null); if (walking) setWalkScroll(true); else setMapOpen("view"); updateRun((r) => ({ ...r, scrollLooks: (r.scrollLooks ?? 0) + 1 }));
          }}
            disabled={!!clubTutorial || alarmed || !run.inside /* (the map's already open at the entrance) */ || (scrollLooksLeft(run) === 0 && !(walking ? walkScroll : mapOpen === "view"))}>
            📜 Scroll <span className="count">{scrollLooksLeft(run)}/{SCROLL_LOOKS}</span>
          </button>
          {/* Retreat: tap twice (it ends the run). (The Trials: Leave, back to the hall; the stage waits as it is.) */}
          {trial ? (
            <button className="dock-tab" style={leftHanded ? { order: 2 } : undefined} disabled={battle.match !== null && !battle.match.state.winner}
              onClick={() => { closeLoot(); setSheet(null); setEntered(false); }}>
              🚪 Leave
            </button>
          ) : <button className="dock-tab" style={{ color: "#ff8a80", background: retreatArmed ? "#6e1f18" : undefined, ...(leftHanded ? { order: 2 } : {}) }}
            disabled={battle.match !== null && !battle.match.state.winner}
            onClick={() => {
              if (!retreatArmed) { setRetreatArmed(true); window.setTimeout(() => setRetreatArmed(false), 3000); return; }
              setRetreatArmed(false);
              witchLeave(); // (mid-game with the witch: you walk away with the cards you've won)
              updateRun((r) => ({ ...leaveSack(r), status: "retreated", battle: undefined }));
            }}>
            {retreatArmed ? "Tap: leave" : "🏃 Retreat"}
          </button>}
        </div>
      ),
    },
  );
}
