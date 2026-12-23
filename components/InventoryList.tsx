"use client";
// components/InventoryList.tsx

import { Coin } from "./GoldCount";
import { useMemo, useRef, useState } from "react";
import type { Drop } from "@/lib/types";
import type { CreatureOrItemDrop } from "@/lib/types";
import type { EnchantKey } from "@/lib/items/enchantments";
import { isRewardDrop, isItemDrop, isCreatureDrop, isCardDrop, isSellableItem } from "@/lib/types";
import { teamsWith, type Teams } from "@/lib/teams";
import { RARITY_COLORS, getStatCapForDrop } from "@/lib/items/gameHelpers";
import { computeSellGold } from "@/lib/items/economy/sell";
import { findCreatureTemplate, KLUTZ } from "@/lib/creatures/creatureData";
import { creatureTypeLabel } from "@/lib/creatures/creatureType";
import ItemDetailModal from "./ItemDetailModal";
import { findPrice, isSellableConsumable } from "@/lib/scanReveal";
import ScrollTargetPicker, { type ScrollReader } from "./ScrollTargetPicker";
import { scrollXp } from "@/lib/creatures/levels";
import CreatureDetailModal from "./CreatureDetailModal";
import PixelSprite, { creatureSprite, itemSprite } from "./PixelSprite";
import CardModal, { summonHref } from "./CardModal";
import { useRouter } from "next/navigation";
import { altarMended, loadDungeon } from "@/lib/dungeon/run";
import CardGallery from "./CardGallery";
import TileGrid, { groupTiles, RARITY_ORDER } from "./TileGrid";
import { CARDS_TO_SUMMON } from "@/lib/creatures/summon";
import { CreatureToolbar, NO_INV_FILTER, gearMarks, passes, sortCreatures, type InventoryFilter } from "./CreatureMarks";
import { boxCap, type CappedBox } from "@/lib/items/storage";
import type { MaterialKey } from "@/lib/items/materials";
import { useScrollKeep } from "@/hooks/useScrollKeep";

// Tabs shown as a grid of sprite squares (sorted by rarity) rather than rows.
const GRID_TABS = new Set<GameTabKey>(["roster", "creatures", "weapons", "armor", "materials", "consumables", "codexes"]);
// Tabs that are a chest box (lib/items/storage.ts): shown in red once full.
const CAPPED_TABS = new Map<GameTabKey, CappedBox>([["weapons", "weapon"], ["armor", "armor"], ["consumables", "consumable"]]);
import { KLUTZ_DROP_ID, type TabKey as GameTabKey, type Loadout, type EquipSlot } from "@/hooks/useGameState";

const hasArmor = (l?: Loadout) => !!(l?.helmetId || l?.chestId || l?.legsId);

type Props = {
  inventory: Drop[];
  filteredInventory: Drop[];
  equipment: Record<string, Loadout>;
  equippedOn: Map<string, string>;
  lockedIds: Set<string>; // favourited or equipped — can't be sold
  onEquip: (creatureId: string, slot: EquipSlot, itemId: string | null) => void;
  onSetMoves?: (creatureId: string, moves: string[]) => void;
  onLearnCodex?: (creatureId: string, codexId: string) => void;
  onReadScroll?: (creatureId: string, scrollId: string) => void;
  onSetGem?: (itemId: string, gem: EnchantKey) => CreatureOrItemDrop | null; // set an Enchantment gem from an item's window (lib/items/gems.ts)
  onSetSoulStone?: (creatureId: string, stoneId: string) => void; // set a loose soul stone in a creature
  gold?: number;                                                // (what replacing a stone costs is checked against it)
  tabCounts: Record<GameTabKey, number>;
  activeTab: GameTabKey;
  onTabChange: (tab: GameTabKey) => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  teams?: Teams;                                        // the Labyrinth's teams: a creature's window can add it to one
  onToggleTeam?: (team: number, creatureId: string) => void;
  sellMode: boolean;
  selectedForSale: Set<string>;
  onToggleSelectItem: (id: string) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  sellTotal: number;
  onOpenSellConfirm: () => void;
  onToggleSellMode: () => void;
  onSellOne?: (id: string) => void; // sell from an item's detail window
  onResetAll?: () => void;
  onGlobalReset?: () => void;
  // Which tabs this screen shows (the chest shows items, the pit creatures).
  tabs?: GameTabKey[];
  title?: React.ReactNode;
  showSell?: boolean;
  sellBar?: boolean; // false: the screen shows Select all / Sell selected itself
  emptyText?: string;
  headerExtra?: React.ReactNode; // e.g. the Pit's VS AI button
  unavailableItems?: Set<string>; // gear you can't take right now (Klutz has it in the Labyrinth)
  bigBoxes?: readonly CappedBox[]; // chest boxes built bigger (the storage schematics)
  klutzReads?: number;   // Klutz's level, once he's helping: he can read a scroll from here too
  perRow?: number;       // creatures and gear this many a row (the Inventory: 4); else as many as fit
  guideGearUp?: boolean; // Klutz wants armour on a creature (lib/quest.ts needsGearUp): glow the way to it
  materials?: Partial<Record<MaterialKey, number>>; // your materials: a schematic's window shows have/need
  wornBy?: Map<string, string>; // item id → who wears it (a worn piece sold from its window asks twice)
  onRename?: (creatureId: string, name: string) => void; // your creatures can be named from their window
};

const TABS: GameTabKey[] = ["all", "roster", "creatures", "weapons", "armor", "materials", "consumables", "codexes"];
const TAB_LABELS: Partial<Record<GameTabKey, string>> = { roster: "★ Teams" };

export default function InventoryList({
  inventory, filteredInventory, equipment, equippedOn, lockedIds, onEquip, onSetMoves, onLearnCodex, onReadScroll, onSetGem, onSetSoulStone, gold = 0,
  tabCounts, activeTab, onTabChange,
  favoriteIds, onToggleFavorite, teams, onToggleTeam, sellMode, selectedForSale,
  onToggleSelectItem, onSelectAll, onDeselectAll,
  sellTotal, onOpenSellConfirm, onToggleSellMode, onSellOne, onResetAll, onGlobalReset,
  tabs = TABS, title = "Inventory", showSell = true, sellBar = true, emptyText, headerExtra, unavailableItems, bigBoxes = [], guideGearUp, perRow, klutzReads, materials, wornBy, onRename,
}: Props) {
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [readingScroll, setReadingScroll] = useState<string | null>(null); // a scroll waiting for its reader
  const [openCreatureId, setOpenCreatureId] = useState<string | null>(null);
  // How far down the creature window is scrolled, and which tab it's on: flicking to the next creature stays there.
  const creatureScroll = useRef(0);
  const creatureWinTab = useRef<"gear" | "moves">("gear");
  // Changing tab keeps the screen about as far down as it was (hooks/useScrollKeep.ts).
  const { ref: keepRef, before: keepBefore } = useScrollKeep(activeTab);
  const changeTab = (tab: GameTabKey) => { keepBefore(); onTabChange(tab); };
  // Keep the card itself (not just its id): after summoning it's gone from
  // the inventory, but the window stays open to show what was summoned.
  const [openCard, setOpenCardRaw] = useState<CreatureOrItemDrop | null>(null);
  const router = useRouter();
  // A card you could summon now goes straight to the altar's summoning circle, that card in view (the user, 2026-12-21:
  // the card window first was "a dead page"); the rest, or any while the altar's broken, open their card window.
  function setOpenCard(d: CreatureOrItemDrop | null) {
    const kind = d?.creatureId;
    if (d && kind && altarMended(loadDungeon().meta) && inventory.filter((x) => isCardDrop(x) && x.creatureId === kind).length >= CARDS_TO_SUMMON) {
      router.push(`${summonHref(kind)}&card=${encodeURIComponent(d.id)}`);
      return;
    }
    setOpenCardRaw(d);
  }

  const asGrid = GRID_TABS.has(activeTab);
  // Creature tabs can be filtered by race and class, and grouped.
  const creatureTab = activeTab === "creatures" || activeTab === "roster";
  const [filter, setFilter] = useState<InventoryFilter>(NO_INV_FILTER);
  const tplOf = (d: Drop) => (isCreatureDrop(d) ? findCreatureTemplate(d.creatureId, d.name) : undefined);
  const gridItems = filteredInventory.filter((d) => !isRewardDrop(d)) as CreatureOrItemDrop[];
  // Creatures: one flat grid, filtered and sorted; gear: grouped by rarity.
  const filtered = creatureTab
    ? sortCreatures(gridItems.filter((d) => !isCreatureDrop(d) || passes(filter, d.name, tplOf(d)?.races ?? tplOf(d)?.race, tplOf(d)?.cls)), filter.sort,
        (d) => ({ name: d.name, rarity: d.rarity, race: tplOf(d)?.race, cls: tplOf(d)?.cls, createdAt: d.createdAt, level: isCreatureDrop(d) ? d.level : undefined }))
    : gridItems;
  const groupBy = creatureTab ? "none" as const : "rarity" as const;
  // Browsing (flicking through creatures) follows the order shown.
  const shown: Drop[] = asGrid ? (groupBy === "none" ? filtered : groupTiles(filtered, groupBy).flatMap(([, , , g]) => g)) : filteredInventory;
  // Only item drops are navigable in the modal
  const navigableItems = shown.filter(isItemDrop) as CreatureOrItemDrop[];

  const allWeapons = useMemo(() => inventory.filter((d) => isItemDrop(d) && d.itemCategory === "weapon") as CreatureOrItemDrop[], [inventory]);
  const allArmors  = useMemo(() => inventory.filter((d) => isItemDrop(d) && d.itemCategory === "armor") as CreatureOrItemDrop[], [inventory]);
  const creatureNameById = useMemo(
    () => new Map([...inventory.filter(isCreatureDrop).map((c) => [c.id, c.name] as [string, string]), [KLUTZ_DROP_ID, "Klutz"]]),
    [inventory]
  );
  // Who can read a scroll from here: Klutz (once he's helping), then your creatures, highest level first.
  const scrollReaders: ScrollReader[] = [
    ...(klutzReads !== undefined ? [{ id: KLUTZ_DROP_ID, name: "Klutz", level: klutzReads, creatureId: KLUTZ.id, rarity: KLUTZ.rarity }] : []),
    ...(inventory.filter(isCreatureDrop) as CreatureOrItemDrop[]).map((c) => ({ id: c.id, name: c.name, level: c.level ?? 1, creatureId: c.creatureId ?? "", rarity: c.rarity, ascended: c.ascended, gear: gearMarks(equipment[c.id]) || undefined }))
      .sort((a, b) => b.level - a.level),
  ];
  // The rarest creature you have enough cards to summon (its colour lights up the Cards tab).
  const summonable = useMemo(() => {
    const counts = new Map<string, { n: number; rarity: CreatureOrItemDrop["rarity"] }>();
    for (const d of inventory) {
      if (!isCardDrop(d)) continue;
      const t = findCreatureTemplate(d.creatureId, d.name);
      if (!t) continue;
      const c = counts.get(t.id) ?? { n: 0, rarity: t.rarity };
      counts.set(t.id, { ...c, n: c.n + 1 });
    }
    return RARITY_ORDER.find((r) => [...counts.values()].some((c) => c.rarity === r && c.n >= CARDS_TO_SUMMON));
  }, [inventory]);
  const openCreature = openCreatureId ? inventory.find((d) => d.id === openCreatureId) : undefined;
  // The creatures in the current list, to flick through (wrapping round).
  const creatureList = shown.filter(isCreatureDrop);
  const creatureIndex = creatureList.findIndex((d) => d.id === openCreatureId);
  const stepCreature = (by: number) => {
    if (creatureIndex < 0 || creatureList.length < 2) return;
    setOpenCreatureId(creatureList[(creatureIndex + by + creatureList.length) % creatureList.length].id);
  };

  // Gear, and potions, scrolls and tools, unless worn, packed or favourited.
  const canSell = (d: Drop) => (isSellableItem(d) || isSellableConsumable(d)) && !lockedIds.has(d.id);

  function handleRowClick(d: Drop) {
    if (sellMode) {
      if (canSell(d)) onToggleSelectItem(d.id);
      return;
    }
    if (isCardDrop(d)) {
      setOpenCard(d);
      return;
    }
    if (isCreatureDrop(d)) {
      creatureScroll.current = 0; creatureWinTab.current = "gear"; // (opened from the list: from the top, on its gear)
      setOpenCreatureId(d.id);
      return;
    }
    if (isItemDrop(d)) {
      const idx = navigableItems.findIndex((i) => i.id === d.id);
      if (idx !== -1) setDetailIndex(idx);
    }
  }

  return (
    <div ref={keepRef}>
      {/* Header */}
      {/* (A title can be a whole control, like the Inventory's Items / Creatures / Klutz tabs.) */}
      <div style={{ marginTop: typeof title === "string" ? 30 : 0, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        {typeof title === "string"
          ? <h2 className="pixel-font inv-title" style={{ margin: 0, fontWeight: 600, color: "#f1d9a0" }}>{title}</h2>
          : <div style={{ flex: 1 }}>{title}</div>}
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {headerExtra}
          {showSell && <button onClick={onToggleSellMode} style={{ padding: "8px 16px", borderRadius: 8, fontWeight: 700, fontSize: 14, cursor: "pointer", border: sellMode ? "none" : "1px solid rgba(255,80,80,0.5)", background: sellMode ? "#ff5050" : "transparent", color: sellMode ? "white" : "#ff5050", transition: "all 0.15s" }}>
            {sellMode ? "✕ Cancel Sell" : "💰 Sell Mode"}
          </button>}
          {onResetAll && <button onClick={onResetAll} title="Wipe your progress but keep registered barcodes — test scanning as a new player" style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid rgba(255,80,80,0.3)", background: "transparent", color: "#ff5050", cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Reset Player
          </button>}
          {onGlobalReset && <button onClick={onGlobalReset} title="Wipe the barcode registry — every barcode rolls fresh on its next scan. Inventory is kept." style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid rgba(255,80,80,0.3)", background: "transparent", color: "#ff5050", cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Global Reset
          </button>}
        </div>
      </div>

      {/* Sell toolbar (unless the screen puts it in its dock, as the Inventory does) */}
      {sellMode && sellBar && (
        <div style={{ marginTop: 10, padding: "12px 16px", background: "rgba(255,80,80,0.08)", border: "1px solid rgba(255,80,80,0.25)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button onClick={onSelectAll} style={smallBtnStyle}>Select All</button>
            <button onClick={onDeselectAll} style={smallBtnStyle}>Deselect All</button>
            <span style={{ fontSize: 13, opacity: 0.7 }}>{selectedForSale.size} selected</span>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {selectedForSale.size > 0 && <span style={{ color: "#f5c542", fontWeight: 700, fontSize: 15 }}>+{sellTotal.toLocaleString()}g</span>}
            <button onClick={onOpenSellConfirm} disabled={selectedForSale.size === 0} style={{ padding: "8px 18px", borderRadius: 8, fontWeight: 700, border: "none", background: selectedForSale.size > 0 ? "#f5c542" : "rgba(255,255,255,0.1)", color: selectedForSale.size > 0 ? "#1a1a1a" : "rgba(255,255,255,0.3)", cursor: selectedForSale.size > 0 ? "pointer" : "not-allowed", fontSize: 14 }}>
              Sell Selected
            </button>
          </div>
        </div>
      )}

      {/* Tabs: one segmented control. */}
      <div role="tablist" data-tour="tabs" className="inv-tabs">
        {tabs.map((tab) => {
          const on = activeTab === tab;
          const glow = tab === "cards" && summonable ? RARITY_COLORS[summonable].text : undefined;
          return (
            <button key={tab} role="tab" aria-selected={on} onClick={() => changeTab(tab)} data-active={on}
              className={`pixel-font inv-tab${glow ? " tab-glow" : ""}${guideGearUp && !creatureTab && tab === "creatures" ? " tutorial-pulse" : ""}`}
              title={glow ? `You can summon a ${summonable} creature` : undefined}
              style={{ ["--glow" as string]: glow, color: glow }}>
              {TAB_LABELS[tab] ?? tab.charAt(0).toUpperCase() + tab.slice(1)}{" "}
              {CAPPED_TABS.has(tab) && (tabCounts[tab] ?? 0) >= boxCap(CAPPED_TABS.get(tab)!, bigBoxes)
                ? <span style={{ color: "#ff8a80" }} title="Full: sell some to go back into the Labyrinth">{tabCounts[tab]}/{boxCap(CAPPED_TABS.get(tab)!, bigBoxes)}</span>
                : <span style={{ opacity: 0.6 }}>{tabCounts[tab] ?? 0}</span>}
            </button>
          );
        })}
      </div>

      {!sellMode && !creatureTab && activeTab !== "cards" && <p className="inv-hint" style={{ marginTop: 8, fontSize: 12, opacity: 0.35 }}>Tap any item for its full details.</p>}
      {sellMode && <p style={{ marginTop: 8, fontSize: 12, opacity: 0.45 }}>★ Favourited pieces, and worn gear above Rare, can&apos;t be sold. A worn piece asks twice.</p>}

      {/* Creature cards: a binder of trading cards. */}
      {activeTab === "cards" && filteredInventory.length > 0 && (
        <CardGallery cards={filteredInventory.filter(isCardDrop) as CreatureOrItemDrop[]} onOpen={(c) => !sellMode && setOpenCard(c)} />
      )}

      {/* Creature search, filter and sort. */}
      {asGrid && creatureTab && gridItems.length > 0 && (
        <CreatureToolbar value={filter} onChange={setFilter} shown={shown.length} total={gridItems.filter(isCreatureDrop).length} />
      )}
      {asGrid && creatureTab && gridItems.length > 0 && shown.length === 0 && (
        <p style={{ marginTop: 12, fontSize: 14, opacity: 0.5 }}>No creatures match those filters.</p>
      )}

      {guideGearUp && creatureTab && creatureList.length > 0 && (
        <div className="tutorial-tip" style={{ marginTop: 12 }}>
          <span className="tutorial-arrow">👇</span> Tap your creature to put some armour on it.
        </div>
      )}

      {/* Creatures and gear: sprite squares. */}
      {asGrid && shown.length > 0 && (
        <div data-tour="grid"><TileGrid
          groupBy={groupBy}
          large={creatureTab}
          perRow={perRow}
          pulse={guideGearUp && creatureTab ? creatureList[0]?.id : undefined}
          items={shown as CreatureOrItemDrop[]}
          favoriteIds={favoriteIds}
          gear={(d) => (isCreatureDrop(d) ? gearMarks(equipment[d.id]) || undefined : undefined)}
          teams={teams ? (d) => teamsWith(teams, d.id) : undefined}
          badge={(d) => {
            const owner = isCreatureDrop(d) ? undefined : equippedOn.get(d.id);
            return owner ? `on ${creatureNameById.get(owner) ?? "creature"}` : undefined;
          }}
          sellMode={sellMode}
          sellable={canSell}
          selected={selectedForSale}
          onOpen={handleRowClick}
        /></div>
      )}

      {/* Item rows */}
      {(activeTab !== "cards" && !asGrid) || filteredInventory.length === 0 ? <div style={{ marginTop: 8 }}>
        {filteredInventory.length === 0 && (
          <p style={{ marginTop: 12, fontSize: 14, opacity: 0.5 }}>{emptyText ?? "Nothing here yet."}</p>
        )}
        {filteredInventory.map((d) => {
          const isItem     = d.dropType === "item";
          const isCreature = d.dropType === "creature";
          const isCard     = d.dropType === "card";
          const isFav      = favoriteIds.has(d.id);
          const sellable   = canSell(d);
          const ownerId    = equippedOn.get(d.id);
          const loadout    = isCreature ? equipment[d.id] : undefined;
          const isSelected = selectedForSale.has(d.id);
          const sellVal    = (sellMode && sellable)
            ? isSellableConsumable(d) ? findPrice(d, () => 0) : computeSellGold({ drop: d as any, getStatCapForDrop: (drop: any, statKey: string) => getStatCapForDrop(drop, statKey) ?? 0 })
            : 0;

          return (
            <div key={d.id} style={{ marginTop: 4 }}>
              <div
                onClick={() => handleRowClick(d)}
                className="inv-row"
                style={{ padding: "8px 10px", borderLeftColor: isRewardDrop(d) ? "#5a4a1a" : RARITY_COLORS[(d as CreatureOrItemDrop).rarity]?.border, outline: sellMode && sellable ? (isSelected ? "2px solid rgba(245,197,66,0.8)" : "1px dashed rgba(255,255,255,0.15)") : "none", background: sellMode && isSelected ? "rgba(245,197,66,0.1)" : undefined, cursor: (sellMode && sellable) || (!sellMode && (isItem || isCreature)) ? "pointer" : "default", transition: "all 0.1s", display: "flex", alignItems: "center", justifyContent: "space-between", opacity: sellMode && !sellable && !isRewardDrop(d) ? 0.35 : 0.95 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {sellMode && sellable && (
                    <span style={{ fontSize: 15, color: isSelected ? "#f5c542" : "rgba(255,255,255,0.25)" }}>{isSelected ? "☑" : "☐"}</span>
                  )}
                  {(() => {
                    if (isRewardDrop(d)) return null;
                    const c = d as CreatureOrItemDrop;
                    const sp = isCreature || isCard ? creatureSprite(c.creatureId) : itemSprite(c);
                    return sp ? <PixelSprite sprite={sp} scale={isCreature || isCard ? 1.25 : 1.75} style={{ opacity: isCard ? 0.75 : 1 }} /> : null;
                  })()}
                  {isRewardDrop(d) ? (
                    <span style={{ opacity: 0.7 }}><Coin /> +{d.amount} Gold</span>
                  ) : (
                    <span style={{ color: RARITY_COLORS[(d as CreatureOrItemDrop).rarity]?.text ?? "white" }}>
                      {isCard ? "🃏 " : ""}{isItem ? (d as CreatureOrItemDrop).name ?? (d as any).itemKey ?? "Unknown" : (d as CreatureOrItemDrop).name}{isCard ? " card" : ""}
                    </span>
                  )}
                  {!sellMode && isItem && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onToggleFavorite(d.id); }}
                      title={isFav ? "Unfavorite" : "Favourite"}
                      style={{ cursor: "pointer", background: "transparent", border: "none", padding: 0, fontSize: 14, lineHeight: 1, color: isFav ? "#f5c542" : "rgba(255,255,255,0.18)" }}
                    >
                      {isFav ? "★" : "☆"}
                    </button>
                  )}
                  {(isCreature || isCard) && (() => {
                    const c = d as CreatureOrItemDrop;
                    const t = findCreatureTemplate(c.creatureId, c.name);
                    return t ? <span style={{ fontSize: 11, opacity: 0.45 }}>{creatureTypeLabel(c.proficiency ?? t.proficiency)}</span> : null;
                  })()}
                  {isCreature && (loadout?.weaponId || hasArmor(loadout)) && (
                    <span style={{ fontSize: 12, opacity: 0.6 }} title="Has gear equipped">
                      {loadout?.weaponId ? "⚔️" : ""}{hasArmor(loadout) ? "🛡️" : ""}
                    </span>
                  )}
                  {ownerId && (
                    <span style={{ fontSize: 11, color: "#f5c542", opacity: 0.8 }}>on {creatureNameById.get(ownerId) ?? "creature"}</span>
                  )}
                </div>
                {sellMode && sellable && (
                  <span style={{ fontSize: 13, color: "#f5c542", opacity: 0.8 }}>+{sellVal.toLocaleString()}g</span>
                )}
              </div>
            </div>
          );
        })}
      </div> : null}

      {/* Creature Detail Modal */}
      {openCreature && isCreatureDrop(openCreature) && (
        <CreatureDetailModal
          key={openCreature.id}
          creature={openCreature}
          position={creatureIndex >= 0 ? { index: creatureIndex, count: creatureList.length } : undefined}
          onPrev={() => stepCreature(-1)}
          onNext={() => stepCreature(1)}
          scrollMemo={creatureScroll}
          tabMemo={creatureWinTab}
          onRename={onRename && openCreature.dropType === "creature" ? (name) => onRename(openCreature.id, name) : undefined}
          teachArmour={guideGearUp}
          teams={teams && onToggleTeam ? { teams, onToggle: (team) => onToggleTeam(team, openCreature.id) } : undefined}
          loadout={equipment[openCreature.id]}
          weapons={allWeapons}
          armors={allArmors}
          equippedOn={equippedOn}
          creatureNameById={creatureNameById}
          onEquip={(slot, itemId) => onEquip(openCreature.id, slot, itemId)}
          onSetMoves={onSetMoves ? (moves) => onSetMoves(openCreature.id, moves) : undefined}
          codexes={inventory.filter((d) => isItemDrop(d) && d.codexMove) as CreatureOrItemDrop[]}
          onLearnCodex={onLearnCodex ? (codexId) => onLearnCodex(openCreature.id, codexId) : undefined}
          scrolls={inventory.filter((d) => isItemDrop(d) && d.scroll) as CreatureOrItemDrop[]}
          onReadScroll={onReadScroll ? (scrollId) => onReadScroll(openCreature.id, scrollId) : undefined}
          stones={onSetSoulStone && openCreature.dropType === "creature" ? {
            owned: inventory.filter((d) => isItemDrop(d) && d.stone) as CreatureOrItemDrop[], gold,
            onSet: (stoneId) => onSetSoulStone(openCreature.id, stoneId),
          } : undefined}
          onClose={() => setOpenCreatureId(null)}
          unavailable={unavailableItems}
        />
      )}

      {/* Card Modal */}
      {openCard && (
        <CardModal
          key={openCard.id}
          card={openCard}
          sameKind={inventory.filter((d) => isCardDrop(d) && d.creatureId === openCard.creatureId) as CreatureOrItemDrop[]}
          onClose={() => setOpenCard(null)}
        />
      )}

      {/* Item Detail Modal */}
      {detailIndex !== null && navigableItems[detailIndex] && (
        <ItemDetailModal
          item={navigableItems[detailIndex]}
          isFavorite={favoriteIds.has(navigableItems[detailIndex].id)}
          onToggleFavorite={(id) => onToggleFavorite(id)}
          onClose={() => setDetailIndex(null)}
          items={navigableItems}
          currentIndex={detailIndex}
          onNavigate={(idx) => setDetailIndex(idx)}
          locked={lockedIds.has(navigableItems[detailIndex].id)}
          wornBy={wornBy?.get(navigableItems[detailIndex].id)}
          materials={materials}
          onRead={onReadScroll && (() => setReadingScroll(navigableItems[detailIndex].id))}
          onSetGem={onSetGem && ((k) => onSetGem(navigableItems[detailIndex].id, k))}
          // Sold: the window stays open on the next piece (or the one before,
          // at the end), and closes once there's nothing left.
          onSell={onSellOne && ((id) => {
            onSellOne(id);
            const left = navigableItems.length - 1;
            setDetailIndex(left > 0 ? Math.min(detailIndex, left - 1) : null);
          })}
        />
      )}
      {readingScroll && onReadScroll && (
        <ScrollTargetPicker readers={scrollReaders} onClose={() => setReadingScroll(null)} xp={scrollXp((inventory.find((d) => d.id === readingScroll) ?? {}) as { scroll?: string })}
          onPick={(id) => {
            onReadScroll(id, readingScroll);
            setReadingScroll(null);
            setDetailIndex(null);
          }} />
      )}
    </div>
  );
}

const smallBtnStyle: React.CSSProperties = {
  padding: "6px 12px", borderRadius: 6, fontSize: 13,
  border: "1px solid rgba(255,255,255,0.2)",
  background: "transparent", color: "white", cursor: "pointer",
};
