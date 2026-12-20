"use client";
// components/CreatureDetailModal.tsx
// A creature's window, in two tabs:
// - Gear & stats: the creature on its pedestal with its weapon on one side
//   and its armour (helmet, chest, legs) on the other, its set bonus if it
//   wears a full set, its stats as bars and its gear multipliers;
// - Moves: its 4 move slots (all it knows), and the codexes it could read.
// Tap a slot to browse your gear: tapping an item previews the change on
// every stat before you equip it; dragging it onto its slot equips it.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CreatureOrItemDrop } from "@/lib/types";
import type { Rarity } from "@/lib/items/budgets";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import { WEAPON_AFFINITY } from "@/lib/items/ceilings";
import { combatRules, damageTypesOn } from "@/lib/combat/engine";
import { codexLevelOf, codexTooLow } from "@/lib/creatures/codexLevel";
import { gearLevelOf, gearTooLow } from "@/lib/items/gearLevel";
import { itemModelStat } from "@/lib/combat/statModel";
import { canLearnFromCodex, CLASS_INFO, DAMAGE_TYPE_INFO, defaultMoveNames, findCreatureTemplate, MOVE_BY_NAME, MOVE_SLOTS, resolveMoves, type CombatClass, type CreatureTemplate } from "@/lib/creatures/creatureData";
import { combatSummary } from "@/lib/combat/loadout";
import { fighterFor, proficiencyOf } from "@/lib/creatures/instance";
import { clampLevel, hpAt, proficiencyAt, rollsOf, xpToNext, MAX_LEVEL, scrollKind, SCROLL_KINDS } from "@/lib/creatures/levels";
import ScrollChooser, { type ScrollChoice } from "./ScrollChooser";
import { preferredStyles, ROLE_HINT } from "@/lib/creatures/creatureType";
import { armorPieces, type EquipSlot, type Loadout } from "@/hooks/useGameState";
import { ARMOR_META, ARMOR_SLOTS, ARMOR_SLOT_INFO, SET_BONUS, wornArmor, type ArmorKey } from "@/lib/items/armor";
import { hasTeams, teamFull, teamsWith, type Teams } from "@/lib/teams";
import { PARTY_SIZE } from "@/lib/dungeon/run";
import MoveSlots from "./MoveSlots";
import { MoveTile } from "./MoveTile";
import CodexMove from "./CodexMove";
import CodexWindow from "./CodexWindow";
import SideArrow from "./SideArrow";
import RaceTag from "./RaceTag";
import ClassBadge from "./ClassBadge";
import { SOUL_STONES, SOUL_STONE_KEYS, setStoneCost, type SoulStoneKey } from "@/lib/creatures/soulStones";
import { SOUL_COLOR } from "./SoulStoneTag";
import { NICK_MAX } from "@/lib/creatures/nickname";
import PixelSprite, { creatureSprite, itemSprite, StoneIcon } from "./PixelSprite";
import VariantAura, { variantFilter } from "./VariantAura";
import { sizeHeight } from "@/lib/creatures/sizes";
import { artFor } from "@/lib/sprites/art";
import { STONE_SPRITES } from "@/lib/sprites/items";
import { useDragDrop } from "@/hooks/useDragDrop";
import { doubleTapper } from "@/lib/doubleTap";
import { Coin } from "./GoldCount";
import Glyph from "./Glyph";
import Help from "./Help";
import { ENCHANTS, enchantOf, enchantText } from "@/lib/items/enchantments";

const CODEX_TAG = { text: "codex", color: "#c7b8ff" };

type Props = {
  creature: CreatureOrItemDrop;
  teams?: { teams: Teams; onToggle: (team: number) => void }; // the Labyrinth's teams (missing: no team button, e.g. Klutz)
  loadout?: Loadout;
  weapons: CreatureOrItemDrop[];
  armors: CreatureOrItemDrop[];
  equippedOn: Map<string, string>;      // item id → creature drop id
  creatureNameById: Map<string, string>; // creature drop id → name
  onEquip: (slot: EquipSlot, itemId: string | null) => void;
  onSetMoves?: (moves: string[]) => void;
  codexes?: CreatureOrItemDrop[];          // every codex you own
  onLearnCodex?: (codexId: string) => void;
  scrolls?: CreatureOrItemDrop[];          // every XP scroll you own
  onReadScroll?: (scrollId: string) => void;
  onClose: () => void;
  unavailable?: Set<string>;               // items you can't take right now (with Klutz in the Labyrinth)
  locked?: string;                         // gear can't be changed right now: why (Klutz is away)
  // Flicking through your creatures: where this one sits in the list.
  position?: { index: number; count: number };
  onPrev?: () => void;
  onNext?: () => void;
  scrollMemo?: { current: number }; // how far down the window is: kept when flicking to the next creature
  tabMemo?: { current: "gear" | "moves" }; // which tab is open: kept too (the user, 2026-11-24: left/right on the moves page stays on it)
  onRename?: (name: string) => void; // your creatures: tap the name to give it one (lib/creatures/nickname.ts; "" clears it)
  teachArmour?: boolean; // Klutz wants armour on a creature (lib/quest.ts needsGearUp): glow the way through
  // Klutz: his %s are points you spend (lib/klutz.ts), shown in place of the gear multipliers.
  points?: { free: number; onSpend: (add: Partial<Record<ProfKey, number>>) => void; respec: { cost: number; can: boolean; run: () => boolean } };
  // Your creatures (and Klutz): the loose soul stones you own that can go in it, to set
  // in it for good (free into an empty slot, SOUL_STONE_REPLACE_COST gold to replace one).
  stones?: { owned: CreatureOrItemDrop[]; gold: number; onSet: (stoneId: string) => void };
};
type ProfKey = Exclude<StatKey, "hp">;

const MUTED = "rgba(255,255,255,0.45)";
const GOLD = "#f1d9a0";
const RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

// The stats a weapon or armour piece can roll, in a fixed order, as the
// creature stat each one feeds (so they share its icon and colour).
const WEAPON_STATS: [string, StatKey][] = [["melee", "atk"], ["ranged", "rng"], ["magic", "mag"], ["agility", "agil"], ["hp", "hp"]];
const ARMOR_STATS:  [string, StatKey][] = [["agility", "agil"], ["mDef", "mdef"], ["rDef", "rdef"], ["magDef", "magdef"], ["hp", "hp"]];
// The gear picker shows 3 rows of 3; more than that scrolls inside it.
const PICKER_COLS = 3, PICKER_ROW = 58, PICKER_GAP = 6;

// Text cut to a number of lines (with …) in a box always that tall: the
// window's boxes stay put whatever the words.
const lines = (n: number, lineHeight: number): React.CSSProperties => ({
  display: "-webkit-box", WebkitLineClamp: n, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight, height: `${n * lineHeight}em`,
});

// Each stat's bar is full at about the best a creature reaches with Legendary gear.
export type StatKey = "hp" | "atk" | "rng" | "mag" | "agil" | "mdef" | "rdef" | "magdef";
// art: its PixelLab icon (public/sprites/icons); the rest keep their emoji until theirs is picked.
// In the one order every screen shows a creature's stats in (the user, 2026-11-26): attacks and agility, then
// defences and health.
export const STATS: { key: StatKey; icon: string; art?: string; label: string; max: number; color: string }[] = [
  { key: "atk",  icon: "⚔️", art: "stat_atk",  label: "Melee",      max: 180, color: "#ff9f43" },
  { key: "rng",  icon: "🏹", label: "Ranged",     max: 180, color: "#6fdc6f" },
  { key: "mag",  icon: "🔮", art: "stat_mag",  label: "Magic",      max: 180, color: "#c08cff" },
  { key: "agil", icon: "💨", art: "stat_agil", label: "Agility",    max: 240, color: "#5ee0c0" },
  { key: "mdef", icon: "🛡️", label: "Melee Def",  max: 160, color: "#7aa7ff" },
  { key: "rdef", icon: "🔰", label: "Ranged Def", max: 160, color: "#8fd0ff" },
  { key: "magdef", icon: "🧿", label: "Magic Def", max: 160, color: "#e0a8ff" },
  { key: "hp",   icon: "❤️", art: "stat_hp",   label: "Health",     max: 350, color: "#e0524a" },
];

const rarityColor = (r: Rarity) => RARITY_COLORS[r]?.text ?? "white";
// Numbers in a plain, bold face: easy to read at a glance.
const NUM: React.CSSProperties = { fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif", fontWeight: 700, fontVariantNumeric: "tabular-nums" };

export default function CreatureDetailModal({
  creature, teams, loadout, weapons, armors,
  equippedOn, creatureNameById, onEquip, onSetMoves, codexes = [], onLearnCodex, scrolls = [], onReadScroll, onClose, position, onPrev, onNext, scrollMemo, tabMemo, onRename, teachArmour, unavailable, locked, points, stones,
}: Props) {
  // Flicked here from another creature: open as far down as that one was.
  const panelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scrollMemo && panelRef.current) panelRef.current.scrollTop = scrollMemo.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Points tapped onto stats but not yet confirmed (Klutz).
  const [pending, setPending] = useState<Partial<Record<ProfKey, number>>>({});
  const pendingTotal = Object.values(pending).reduce((s, n) => s + (n ?? 0), 0);
  const template = findCreatureTemplate(creature.creatureId, creature.name);
  const weapon = weapons.find((w) => w.id === loadout?.weaponId);
  const worn   = armorPieces(loadout, (id) => armors.find((a) => a.id === id)); // helmet, chest, legs
  // A weapon's damage type (Force, Pierce or Arcane): its moves of that type hit
  // harder. Only under the old rules: Combat V2 has no damage types.
  const weaponKind = damageTypesOn() && weapon?.itemKey && WEAPON_AFFINITY[weapon.itemKey] ? DAMAGE_TYPE_INFO[WEAPON_AFFINITY[weapon.itemKey]] : undefined;
  const inSlot = (slot: EquipSlot) => (slot === "weapon" ? weapon : worn[ARMOR_SLOTS.indexOf(slot)]);
  const c = RARITY_COLORS[creature.rarity];

  // The slot being browsed, and the item picked to preview (null = take it off).
  const [picking, setPicking] = useState<EquipSlot | null>(null);
  const [stonePicking, setStonePicking] = useState(false); // the soul stone picker (your loose stones)
  const canSetStone = !!stones && !locked; // else tapping the stone just says what it does
  const [preview, setPreview] = useState<CreatureOrItemDrop | null | undefined>(undefined);
  const [tab, setTabState] = useState<"gear" | "moves">(tabMemo?.current ?? "gear");
  const setTab = (t: "gear" | "moves") => { setTabState(t); if (tabMemo) tabMemo.current = t; };
  const [teaching, setTeaching] = useState<CreatureOrItemDrop | null>(null); // a codex being read, waiting for a move to forget
  // Naming it: tap the name and it's a text box (NICK_MAX letters); Enter or tapping away keeps what's typed, Esc drops it.
  const [naming, setNaming] = useState<string | null>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  // Selected once as the box opens (not on every letter, or each one typed over the last).
  const isNaming = naming !== null;
  useEffect(() => { if (isNaming) nameBox.current?.select(); }, [isNaming]);
  const keepName = () => { if (naming !== null) { if (naming.trim() !== creature.name) onRename?.(naming); setNaming(null); } };
  const pickerRef = useRef<HTMLDivElement>(null); // tapping anywhere else in the window closes the picker
  // Gear dragged from the picker onto its slot goes straight on (a tap only previews it).
  // Too young to wear it yet (lib/items/gearLevel.ts): it can be looked at, not put on.
  const young = (opt: CreatureOrItemDrop | null | undefined) => !!opt && gearTooLow(creature.level, opt);
  const { box: dragBox, ...dnd } = useDragDrop<CreatureOrItemDrop>({ onDrop: (opt, t) => {
    if (!picking || t !== `slot:${picking}` || locked || young(opt)) return;
    if (opt.id !== inSlot(picking)?.id) onEquip(picking, opt.id);
    closePicker();
  } });

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); onClose(); } // (so it doesn't also go back a page)
      if (e.key === "ArrowLeft") onPrev?.();
      if (e.key === "ArrowRight") onNext?.();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, onPrev, onNext]);

  // Opening a slot starts on what's worn now, so you can flick between it and the others.
  const openSlot = (slot: EquipSlot) => {
    if (locked) return;
    setPicking((p) => (p === slot ? null : slot));
    setPreview(inSlot(slot));
    setStonePicking(false);
  };
  const closePicker = () => { setPicking(null); setPreview(undefined); };
  // Tapping a piece previews it; a quick second tap puts it on (null: the Unequip tile).
  const [doubleTap] = useState(doubleTapper);
  const tapOption = (opt: CreatureOrItemDrop | null) => {
    setPreview(opt);
    if (!doubleTap(opt?.id ?? "none") || !picking || young(opt)) return;
    if ((opt?.id ?? null) !== (inSlot(picking)?.id ?? null)) onEquip(picking, opt ? opt.id : null);
    closePicker();
  };

  const summary = (w: CreatureOrItemDrop | undefined, pieces: (CreatureOrItemDrop | undefined)[], cr: CreatureOrItemDrop = creature) => {
    if (!template) return null;
    const f = fighterFor(cr, template, w?.stats, pieces, loadout?.moves, w?.itemKey, w);
    return { f, s: combatSummary(f) };
  };
  // The stat-model lab's rules: the creature with no gear, to show what its gear adds.
  const bare = combatRules().divideK ? summary(undefined, []) : null;
  const armed = bare ? summary(weapon, []) : null; // the creature with its weapon only: the armour's % is on top
  const unrolled = bare ? summary(undefined, [], { ...creature, proficiency: undefined }) : null; // its species and level alone: its base stats
  // Klutz with his unconfirmed points added (to preview them on his stats).
  const withPending = (): CreatureOrItemDrop => {
    const p = { ...(creature.proficiency ?? template!.proficiency) };
    for (const [k, n] of Object.entries(pending) as [ProfKey, number][]) p[k] = (p[k] ?? 0) + n;
    return { ...creature, proficiency: p };
  };
  const now = summary(weapon, worn);
  const current = picking ? inSlot(picking) : undefined;
  const isCurrent = !!preview && preview.id === current?.id;
  const previewing = picking && preview !== undefined && !isCurrent;
  // The armour pieces with the previewed one swapped in.
  const nextPieces = previewing && picking !== "weapon"
    ? worn.map((p, i) => (ARMOR_SLOTS[i] === picking ? preview ?? undefined : p))
    : worn;
  const next = previewing
    ? summary(picking === "weapon" ? preview ?? undefined : weapon, nextPieces)
    : pendingTotal > 0 ? summary(weapon, worn, withPending()) : null;
  const setNow = wornArmor(worn).set;
  const setNext = wornArmor(nextPieces).set;
  const prof = template ? proficiencyOf(creature, template) : undefined;
  const level = clampLevel(creature.level);
  const base = template?.proficiency;

  const options = picking === "weapon" ? weapons : armors.filter((a) => (a.armorSlot ?? "chest") === picking);
  const slotName = picking === "weapon" ? "weapon" : picking ? ARMOR_SLOT_INFO[picking].name.toLowerCase() : "";
  const sorted = [...options].sort((a, b) =>
    RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) || a.name.localeCompare(b.name));
  const tooMany = sorted.length + (current ? 1 : 0) > PICKER_COLS * 3; // (the Unequip tile counts)
  const previewOwner = preview && equippedOn.get(preview.id) !== creature.id ? creatureNameById.get(equippedOn.get(preview.id) ?? "") : undefined;

  // Klutz's lesson: armour slot → a piece → Equip, each glowing in turn (only slots you've armour for).
  const teach = teachArmour && !locked && !!template;
  const armourFor = (slot: EquipSlot) => armors.some((a) => (a.armorSlot ?? "chest") === slot && !unavailable?.has(a.id));
  const teachSlot = (slot: EquipSlot) => teach && slot !== "weapon" && !picking && armourFor(slot);
  const teachPicker = teach && !!picking && picking !== "weapon";

  function confirm() {
    if (!picking || preview === undefined || isCurrent || young(preview)) return;
    onEquip(picking, preview ? preview.id : null);
    closePicker();
  }

  return (
    <div ref={dragBox} onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 16 }}>
      {/* Previous / next creature, low on the sides of the screen (← → keys too); the window's foot leaves them room. */}
      {position && position.count > 1 && (["prev", "next"] as const).map((d) => (
        <SideArrow key={d} dir={d} label={d === "prev" ? "Previous creature" : "Next creature"}
          onClick={(e) => { e.stopPropagation(); (d === "prev" ? onPrev : onNext)?.(); }} />
      ))}
      <div onClick={(e) => {
        e.stopPropagation();
        // Tapping off the gear picker closes it (the slots open and switch it themselves).
        const t = e.target as HTMLElement;
        if (picking && !pickerRef.current?.contains(t) && !t.closest("[data-drop^='slot:']")) closePicker();
      }} className="modal-panel stone-panel" ref={panelRef}
        onScroll={scrollMemo ? (e) => { scrollMemo.current = e.currentTarget.scrollTop; } : undefined}
        style={{ borderColor: "#12131a", boxShadow: `inset 3px 3px 0 #3a3e4b, inset -3px -3px 0 #181a21, 0 0 0 2px ${c.border}, 0 0 40px ${c.glow}`, padding: 18, paddingBottom: position && position.count > 1 ? 76 : 18, width: "100%", maxWidth: 520, height: "92cqh", overflowY: "auto", position: "relative" }}>

        <button onClick={onClose} aria-label="Close" style={{ position: "absolute", top: 10, right: 12, background: "transparent", border: "none", color: "rgba(255,255,255,0.5)", fontSize: 20, cursor: "pointer", lineHeight: 1, padding: 4 }}>✕</button>

        {/* Which creature this is of the list (the arrows are on the screen's sides) */}
        {position && position.count > 1 && (
          <div className="pixel-font" style={{ fontSize: 13, color: MUTED, marginBottom: 8 }}>{position.index + 1} / {position.count}</div>
        )}

        {/* Name plate: the name big and centred on top, its species under it when named, then its rarity, race(s)
            and style, bigger, so the race icons can be made out (the user, 2026-11-27). Clear of the ✕ on both sides. */}
        <div style={{ padding: "0 28px", marginBottom: 12, textAlign: "center" }}>
          {/* Two lines' room, the name centred in it (a long name wraps, one too long for two ends in "…"), so
              flicking between creatures never moves anything below it, and the letters' tops aren't cut off.
              Your own creatures: tap the name to give it one of your own (it becomes a text box in the same place). */}
          <h2 className="pixel-font" title={onRename ? "Tap to name it" : creature.name} style={{ margin: 0, fontSize: 30, fontWeight: 600, color: c.text, lineHeight: 1.25, height: "2.5em", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {naming !== null ? (
              <input ref={nameBox} value={naming} maxLength={NICK_MAX} aria-label="Its name" className="pixel-font"
                onChange={(e) => setNaming(e.target.value)} onBlur={keepName}
                onKeyDown={(e) => { if (e.key === "Enter") keepName(); else if (e.key === "Escape") { e.stopPropagation(); setNaming(null); } }}
                style={{ flex: 1, minWidth: 0, font: "inherit", color: c.text, background: "rgba(0,0,0,0.35)", border: `2px solid ${c.border}`, borderRadius: 6, padding: "0 6px", outline: "none" }} />
            ) : (
              <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>
                <span onClick={onRename ? () => setNaming(creature.nick ?? "") : undefined} role={onRename ? "button" : undefined}
                  style={{ cursor: onRename ? "text" : undefined, borderBottom: onRename ? `1px dashed ${c.border}` : undefined }}>
                  {creature.name}
                </span>
                {" "}<span style={{ fontSize: 18, color: "#f1d9a0", whiteSpace: "nowrap" }}>Lv {level}</span>{creature.ascended ? <span title={`Ascended ${creature.ascended} rarit${creature.ascended === 1 ? "y" : "ies"} at the Soul Altar`} style={{ fontSize: 16, color: "#ffd66e", whiteSpace: "nowrap" }}> {"★".repeat(creature.ascended)}</span> : null}
              </span>
            )}
          </h2>
          {/* Named: its species, small, under the name (the line's there either way, so nothing below moves). */}
          <div style={{ fontSize: 12, color: MUTED, height: 16, lineHeight: "16px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {creature.nick && template ? template.name : naming !== null ? `Up to ${NICK_MAX} letters. Leave it empty for its own name.` : ""}
          </div>
          {/* Two rows' room whatever it has, so nothing below moves. */}
          <div style={{ display: "flex", alignContent: "center", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 6, flexWrap: "wrap", height: 62, overflow: "hidden" }}>
            <span className="pixel-font" style={{ padding: "1px 8px", fontSize: 15, textTransform: "uppercase", color: c.text, border: `2px solid ${c.border}`, background: c.glow }}>{creature.rarity}</span>
            <RaceTag race={template?.race} races={template?.races} font={15} />
            {template?.neutral && <ClassBadge neutral font={15} />}
            {/* The style(s) it's built for, "Melee - Magic" (the user, 2026-11-24: in place of its type words). */}
            {prof && preferredStyles(prof).length > 0 && <StyleTag styles={preferredStyles(prof)} />}
          </div>
        </div>

        {!template || !now ? (
          <p style={{ fontSize: 13, color: MUTED }}>This creature is from an older roster and has no combat data, so it can&apos;t be equipped.</p>
        ) : (
          <>
            {/* Tabs: gear & stats, or moves */}
            <div role="tablist" className="inv-tabs" style={{ marginTop: 0, marginBottom: 12 }}>
              {([["gear", "🛡️ Gear & stats"], ["moves", "⚔️ Moves"]] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} data-active={tab === k} onClick={() => { setTab(k); closePicker(); }} className={`pixel-font inv-tab${teach && k === "gear" && tab !== "gear" ? " tutorial-pulse" : ""}`}
                  style={{ fontSize: 15 }}>
                  {label}
                </button>
              ))}
            </div>

            {tab === "moves" && (
              <>
                <MoveSlots template={template} moves={loadout?.moves ?? creature.moves} learned={creature.learned}
                  teaching={teaching ? {
                    move: teaching.codexMove!,
                    onPick: (i) => {
                      const next = resolveMoves(template, loadout?.moves ?? creature.moves).map((m) => m.name);
                      next[i] = teaching.codexMove!;
                      onLearnCodex?.(teaching.id); onSetMoves?.(next); setTeaching(null);
                    },
                    onCancel: () => setTeaching(null),
                  } : undefined} />
                {!teaching && (
                  <CodexShelf level={creature.level} template={template} known={[...(creature.moves ?? defaultMoveNames(template)), ...(creature.learned ?? [])]} codexes={codexes}
                    onLearn={onLearnCodex && ((codexId) => {
                      // The new move goes straight into a slot: a free one, or one you choose to forget.
                      const codex = codexes.find((c) => c.id === codexId);
                      const slots = resolveMoves(template, loadout?.moves ?? creature.moves).map((m) => m.name);
                      if (!codex?.codexMove || !onSetMoves) { onLearnCodex(codexId); return; }
                      if (slots.length >= MOVE_SLOTS) { setTeaching(codex); return; }
                      onLearnCodex(codexId); onSetMoves([...slots, codex.codexMove]);
                    })} />
                )}
              </>
            )}

            {tab === "gear" && <>
            {teach && !picking && (
              <div className="tutorial-tip" style={{ marginBottom: 8 }}>
                <span className="tutorial-arrow">👇</span> Tap a glowing <b>armour slot</b> to put some of Klutz&apos;s armour on.
              </div>
            )}
            {/* Paper doll: weapon · creature · armour, on a stage lit in its rarity's colour. */}
            {/* (The sides share what's left equally, never sized by what's in them, and the pedestal's column is one width
                for every creature: flicking between creatures never moves a slot. The user, 2026-11-27.) */}
            <div style={{ display: "grid", gridTemplateColumns: `minmax(${SIDE_W}px, 1fr) minmax(0, ${PEDESTAL_W}) minmax(${SIDE_W}px, 1fr)`, alignItems: "center", gap: 8, padding: "12px 8px", background: `repeating-conic-gradient(from 0deg at 50% 78%, ${c.text}12 0 6deg, transparent 6deg 18deg), radial-gradient(ellipse at 50% 74%, ${c.text}55, transparent 52%), radial-gradient(ellipse at 50% 0%, ${c.text}24, #0e0f13 75%)`, border: "2px solid #0e0f14", boxShadow: "inset 0 0 24px rgba(0,0,0,0.6)" }}>
              {/* (A wide gap between the weapon and the stone, so "Soul stone" plainly names the box under it.) */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
                <Slot label={weaponKind ? `${weaponKind.icon} ${weaponKind.name} weapon` : "Weapon"} labelColor={weaponKind?.color} slot="weapon" item={weapon} active={picking === "weapon"} hot={dnd.over === "slot:weapon"} onClick={() => openSlot("weapon")} small />
                <SoulSlot stone={creature.soulStone} active={stonePicking} changeable={canSetStone}
                  onClick={canSetStone || creature.soulStone ? () => { setStonePicking((p) => !p); setPicking(null); setPreview(undefined); } : undefined} />
              </div>
              <Pedestal creature={creature} glow={c.glow} border={c.border} hp={next?.s.hp ?? now.s.hp} />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                {ARMOR_SLOTS.map((slot, i) => (
                  <Slot key={slot} label={ARMOR_SLOT_INFO[slot].name} slot={slot} item={worn[i]} active={picking === slot} hot={dnd.over === `slot:${slot}`} onClick={() => openSlot(slot)} small glow={teachSlot(slot)} />
                ))}
              </div>
            </div>

            {creature.dropType === "creature" && (
              <LevelBar level={level} xp={creature.xp ?? 0}
                scrolls={onReadScroll ? SCROLL_KINDS.flatMap((k) => { const of = scrolls.filter((s) => scrollKind(s) === k);
                  return of.length ? [{ kind: k, count: of.length, read: () => onReadScroll(of[0].id) }] : []; }) : []} />
            )}

            <SetLine worn={nextPieces} now={setNow} next={previewing && picking !== "weapon" ? setNext : setNow}
              focus={picking && picking !== "weapon" ? (preview === undefined ? current : preview ?? undefined)?.armorKey : undefined} />
            {/* The lock line keeps its space when unlocked, so nothing under it moves between creatures. */}
            <div title={locked || undefined} style={{ marginTop: 6, height: 17, fontSize: 12, color: MUTED, textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", visibility: locked ? "visible" : "hidden" }}>🔒 {locked || "-"}</div>

            {/* A stone that can't be changed here: tapping it just says what it does */}
            {stonePicking && !canSetStone && creature.soulStone && (
              <div style={{ marginTop: 10, padding: 10, background: "#15161d", border: "2px solid #8a6a3a", fontSize: 12, lineHeight: 1.4, color: SOUL_COLOR }}>
                <b><StoneIcon k={creature.soulStone} /> {SOUL_STONES[creature.soulStone].name}</b>: {SOUL_STONES[creature.soulStone].text}
              </div>
            )}

            {/* A creature of yours: set one of your loose soul stones in it */}
            {stonePicking && canSetStone && stones && (
              <StoneSetter current={creature.soulStone} {...stones} onSet={(id) => { stones.onSet(id); setStonePicking(false); }} />
            )}

            {/* Gear picker */}
            {picking && (
              <div ref={pickerRef} style={{ marginTop: 10, padding: 10, background: "#15161d", border: "2px solid #8a6a3a" }}>
                <div className="pixel-font" style={{ fontSize: 14, color: GOLD, marginBottom: 8 }}>
                  Choose {picking === "weapon" ? "a weapon" : `a ${slotName}`}: tap to compare, double-tap or drag onto the slot to equip
                </div>
                {teachPicker && options.length > 0 && (
                  <div className="tutorial-tip" style={{ marginBottom: 8 }}>
                    {preview && !isCurrent
                      ? <><span className="tutorial-arrow">👇</span> Now tap <b>Equip</b> to put it on.</>
                      : <><span className="tutorial-arrow">👇</span> Tap a piece to see what it does.</>}
                  </div>
                )}
                {options.length === 0 ? (
                  <p style={{ fontSize: 13, color: MUTED, margin: 0 }}>You don&apos;t own a {slotName} piece yet. Scan barcodes or explore the labyrinth to find some.</p>
                ) : (
                  // Always 3 rows tall, so the item's stats and the Equip button sit in the same place
                  // whatever you own; with more than 9 you scroll inside the grid (a swipe up or down
                  // scrolls it then, rather than dragging; double-tap or Equip still put it on).
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${PICKER_COLS}, 1fr)`, gridAutoRows: PICKER_ROW, gap: PICKER_GAP,
                    height: 3 * PICKER_ROW + 2 * PICKER_GAP, overflowY: "auto", overscrollBehavior: "contain", alignContent: "start" }}>
                    {current && (
                      <Tile selected={preview === null} onClick={() => tapOption(null)} title="Take it off" scrolls={tooMany}>
                        <span style={{ fontSize: 22, color: MUTED }}>⊘</span>
                        <span style={{ fontSize: 11, color: MUTED }}>Unequip</span>
                      </Tile>
                    )}
                    {sorted.map((opt) => {
                      const owner = equippedOn.get(opt.id);
                      const here = owner === creature.id;
                      const sp = itemSprite(opt);
                      const away = unavailable?.has(opt.id);
                      return (
                        <Tile key={opt.id} rarity={opt.rarity} selected={preview?.id === opt.id} disabled={away} scrolls={tooMany}
                          glow={teachPicker && !away && !preview}
                          title={away ? `${opt.name} — Klutz has it with him in the Labyrinth` : here ? `${opt.name} (worn now)` : opt.name}
                          grab={away ? undefined : { onPointerDown: dnd.press(opt, { sprite: sp, icon: "📦" }), ...dnd.handlers }}
                          onClick={() => { if (!dnd.wasDrag()) tapOption(opt); }}>
                          {sp ? <PixelSprite sprite={sp} scale={3} /> : <span style={{ fontSize: 22 }}>?</span>}
                          {here && <Badge color={GOLD}>ON</Badge>}
                          {!here && young(opt) && <Badge color={MUTED}>Lv {gearLevelOf(opt)}</Badge>}
                          {owner && !here && <Badge color="#f5c542">{away ? "🌀" : "⚑"}</Badge>}
                        </Tile>
                      );
                    })}
                  </div>
                )}

                {/* The picked item, and the confirm bar (always there, so nothing jumps) */}
                {options.length > 0 && (
                  // A fixed frame: name, the stat boxes, set, owner, each kept when
                  // empty, and the button beside them, never wrapping under. The "i" by the name has
                  // what the short lines can't hold: its set bonus and its enchantment in full.
                  <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center" }}>
                    <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateRows: "26px 50px 16px 16px 16px", rowGap: 2, fontSize: 12, lineHeight: 1.4 }}>
                      {preview ? (
                        <>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                            <div title={preview.name} style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: rarityColor(preview.rarity), whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {preview.name}{isCurrent && <span style={{ fontSize: 11, color: GOLD, fontWeight: 400 }}> · worn now</span>}
                            </div>
                            <span style={{ visibility: preview.armorKey || enchantOf(preview) ? "visible" : "hidden" }}><GearInfo item={preview} /></span>
                          </div>
                          <ItemStats item={preview} worn={current} keys={picking === "weapon" ? WEAPON_STATS : ARMOR_STATS} />
                          <div style={{ fontSize: 11, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", visibility: preview.armorKey ? "visible" : "hidden" }}>
                            {preview.armorKey ? `Set: ${ARMOR_META[preview.armorKey].name} — ${SET_BONUS[preview.armorKey].name}` : "-"}
                          </div>
                          <div className="enchant-line" style={{ fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", visibility: enchantOf(preview) ? "visible" : "hidden" }}>
                            ✦ {enchantOf(preview) ? ENCHANTS[enchantOf(preview)!].name : "-"}
                          </div>
                          <div style={{ fontSize: 11, color: young(preview) ? "#ff8a80" : "#f5c542", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", visibility: previewOwner || (young(preview) && !isCurrent) ? "visible" : "hidden" }}>
                            {young(preview) && !isCurrent ? `${creature.name} needs to be Lv ${gearLevelOf(preview)} to wear it.` : previewOwner ? `Worn by ${previewOwner} — equipping takes it from them.` : "-"}
                          </div>
                        </>
                      ) : (
                        <div style={{ gridRow: "1 / -1", alignSelf: "center", color: MUTED, fontSize: 13 }}>
                          {preview === undefined ? "Nothing in this slot yet — tap one to see what it would do." : `Leave the ${slotName} slot empty.`}
                        </div>
                      )}
                    </div>
                    <button className={`pixel-btn${teachPicker && preview && !isCurrent ? " tutorial-pulse" : ""}`} style={{ flexShrink: 0, minHeight: 44, fontSize: 14, padding: "6px 12px", opacity: preview === undefined || isCurrent || young(preview) ? 0.4 : 1 }}
                      disabled={preview === undefined || isCurrent || young(preview)} onClick={confirm}>{preview === null ? "Unequip" : young(preview) && !isCurrent ? `Lv ${gearLevelOf(preview!)}` : "Equip"}</button>
                  </div>
                )}
              </div>
            )}

            {/* Stats */}
            <div className="pixel-font" style={{ fontSize: 14, color: GOLD, margin: "16px 0 8px" }}>
              Stats {(previewing || pendingTotal > 0) && <span style={{ fontSize: 12, color: "#ffd66e" }}>· previewing</span>}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {STATS.map((st) => {
                const total = Math.round(now.s[st.key]);
                // (The stat-model lab: what the creature brings and what its gear adds, in place of gear × %.)
                const own = bare ? Math.round(bare.s[st.key]) : 0, baseV = unrolled ? Math.round(unrolled.s[st.key]) : 0, rolled = bare ? rollsOf(template, creature.proficiency)[st.key] ?? 0 : 0;
                const byWeapon = armed ? Math.round(armed.s[st.key]) - own : 0;
                const byArmour = armed && armed.s[st.key] > 0 ? Math.round((now.s[st.key] / armed.s[st.key] - 1) * 100) : 0;
                const after = next ? Math.round(next.s[st.key]) : total;
                const p = now.f.proficiency[st.key];
                const diff = st.key === "hp" || !base || points || bare ? 0 : prof![st.key] - base[st.key];
                // (Its HP % is on the whole: level and gear together.)
                const gear = bare ? `${baseV} base${rolled ? ` ${rolled > 0 ? "+" : ""}${rolled}% roll` : ""}${byWeapon ? ` +${byWeapon} weapon` : ""}${byArmour ? ` +${byArmour}% armour` : ""}` : st.key === "hp" ? `(${hpAt(template, level, creature.ascended ?? 0)} at Lv ${level} + ${now.f.weapon.hp + now.f.armor.hp} gear) × +${p}%`
                  : `${gearValue(now.f, st.key)} gear × +${p}%`;
                return <StatRow key={st.key} icon={<Glyph icon={st.icon} art={st.art} />} label={st.label} color={st.color} max={st.max} total={total} after={after} detail={gear} diff={diff} />;
              })}
            </div>
            {/* The stat-model lab: no gear multipliers there; how its stats are made, in one line. */}
            {bare && unrolled ? (<>
            <div className="pixel-font" style={{ fontSize: 14, color: GOLD, margin: "16px 0 8px" }}>
              Base stats <span style={{ fontSize: 12, color: MUTED }}>· its species and level; its rolls never change</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 5, maxWidth: 420, margin: "0 auto" }}>
              {STATS.map((st) => {
                const k = st.key, b = Math.round(unrolled.s[k]), r = rollsOf(template, creature.proficiency)[k] ?? 0; // (its birth roll, a %)
                return (
                  <div key={k} title={`${st.label}: ${b} from its species at level ${level}${r ? `, ${r > 0 ? "+" : ""}${r}% from the rolls it was born with` : ""}`}
                    style={{ textAlign: "center", padding: "6px 2px", minWidth: 0, background: "#12131a", border: "2px solid #2a2d38", borderTop: `3px solid ${st.color}` }}>
                    <div style={{ fontSize: 13 }}><Glyph icon={st.icon} art={st.art} /></div>
                    <div style={{ fontSize: 11, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{st.label}</div>
                    <div style={{ ...NUM, fontSize: 18, color: st.color, whiteSpace: "nowrap" }}>{b}</div>
                    <div style={{ fontSize: 11, color: r > 0 ? "#7CFC9A" : r < 0 ? "#ff8a80" : MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{points ? `${r} point${r === 1 ? "" : "s"}` : r > 0 ? `+${r}% roll` : r < 0 ? `${r}% roll` : "standard"}</div>
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize: 11, color: MUTED, margin: "8px 0 0", lineHeight: 1.4 }}>
              Its stats above are these base stats, plus its rolls, plus its gear: a weapon adds flat points, armour a % of the creature&apos;s own.
            </p>
            {/* Klutz under the New stats test: his points still to spend here (the user, 2026-12-18: they couldn't be), each +0.5% of
                an average Rare creature's stat at his level (KLUTZ_V2). */}
            {points && (<>
              <div className="pixel-font" style={{ fontSize: 14, color: GOLD, margin: "16px 0 8px" }}>
                Points <span style={{ fontSize: 12, color: MUTED }}>· tap a stat to spend a point</span>
              </div>
              <PointsGrid prof={(creature.proficiency ?? {}) as Record<ProfKey, number>} free={points.free} pending={pending} locked={!!locked} model
                onAdd={(k) => setPending((p) => (pendingTotal < points.free ? { ...p, [k]: (p[k] ?? 0) + 1 } : p))}
                onConfirm={() => { points.onSpend(pending); setPending({}); }}
                onCancel={() => setPending({})}
                respec={points.respec} />
            </>)}
            </>) : <>
            {/* The creature's own %s: what each point of gear is multiplied by. */}
            <div className="pixel-font" style={{ fontSize: 14, color: GOLD, margin: "16px 0 8px" }}>
              Gear multipliers <span style={{ fontSize: 12, color: MUTED }}>· {points ? "tap a stat to spend a point" : "grow with level; its rolls never change"}</span>
            </div>
            {points ? (
              <PointsGrid prof={now.f.proficiency} free={points.free} pending={pending} locked={!!locked}
                onAdd={(k) => setPending((p) => (pendingTotal < points.free ? { ...p, [k]: (p[k] ?? 0) + 1 } : p))}
                onConfirm={() => { points.onSpend(pending); setPending({}); }}
                onCancel={() => setPending({})}
                respec={points.respec} />
            ) : (
            // Four a row, in the one stat order: Melee, Ranged, Magic, Agility over Melee Def, Ranged Def, Magic Def, Health
            // (the user, 2026-11-27: "a row of 4"), centred, each box one size whatever its numbers.
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 5, maxWidth: 420, margin: "0 auto" }}>
              {/* Health last, as everywhere: its HP % (the user, 2026-11-25) is on its whole HP rather than on gear. */}
              {STATS.map((st) => {
                const k = st.key;
                const d = base ? (prof![k] ?? 0) - (base[k] ?? 0) : 0;
                const what = k === "hp" ? "its whole health (level and gear)" : `gear ${st.label.toLowerCase()}`;
                return (
                  <div key={k} title={`${st.label}: ${what} is boosted by ${now.f.proficiency[k]}% (at level ${MAX_LEVEL}: ${proficiencyAt(template, prof, MAX_LEVEL, creature.ascended ?? 0)[k]}%)`}
                    style={{ textAlign: "center", padding: "6px 2px", minWidth: 0, background: "#12131a", border: "2px solid #2a2d38", borderTop: `3px solid ${st.color}` }}>
                    <div style={{ fontSize: 13 }}><Glyph icon={st.icon} art={st.art} /></div>
                    <div style={{ fontSize: 11, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{st.label}</div>
                    <div style={{ ...NUM, fontSize: 18, color: st.color, whiteSpace: "nowrap" }}>{now.f.proficiency[k] >= 0 ? "+" : ""}{now.f.proficiency[k]}%</div>
                    <div style={{ fontSize: 11, color: d > 0 ? "#7CFC9A" : d < 0 ? "#ff8a80" : MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d > 0 ? `+${d} roll` : d < 0 ? `${d} roll` : "standard"}</div>
                  </div>
                );
              })}
            </div>
            )}

            <p style={{ fontSize: 11, color: MUTED, margin: "8px 0 0", lineHeight: 1.4 }}>
              Stats come from gear: each one is the gear&apos;s value boosted by the creature&apos;s % above. With no gear on, only Health has a value.
            </p>
            </>}
            </>}
          </>
        )}

        {teams && <TeamButton id={creature.id} {...teams} />}
      </div>
      {dnd.ghost}
    </div>
  );
}

// Klutz's %s as points to spend, in the usual order: attacks and agility on top,
// defences below with the points left where health would be (his HP % isn't bought). Tap a stat to put a point on it, then
// confirm or cancel; the stats above preview it. The boxes never move.
const POINT_ROWS: (ProfKey | "free")[] = ["atk", "rng", "mag", "agil", "mdef", "rdef", "magdef", "free"];
// model: the New stats test's Klutz, whose points count as themselves (each +0.5% of a Rare's stat), not a % on his gear.
function PointsGrid({ prof, free, pending, locked, onAdd, onConfirm, onCancel, respec, model }: {
  prof: Record<ProfKey, number>; free: number; pending: Partial<Record<ProfKey, number>>; locked: boolean; model?: boolean;
  onAdd: (k: ProfKey) => void; onConfirm: () => void; onCancel: () => void;
  respec: { cost: number; can: boolean; run: () => boolean };
}) {
  const [respecArmed, setRespecArmed] = useState(false);
  // Away, a tap says why nothing happens (the user, 2026-11-19: the Kit tab glowed, but the boxes did nothing).
  const [why, setWhy] = useState(false);
  const pendingTotal = Object.values(pending).reduce((s, n) => s + (n ?? 0), 0);
  const left = free - pendingTotal;
  const tap = (k: ProfKey) => {
    if (!locked) return onAdd(k);
    setWhy(true);
    window.setTimeout(() => setWhy(false), 2500);
  };
  return (
    <>
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 5 }}>
        {why && (
          <div role="status" onClick={() => setWhy(false)} className="pixel-font"
            style={{ position: "absolute", inset: "20% 4%", zIndex: 2, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center",
              padding: 8, background: "#1d1a12", border: "2px solid #8a6a3a", color: GOLD, fontSize: 14, lineHeight: 1.4 }}>
            {"🔒 He's out hunting. Spend his points when he's home."}
          </div>
        )}
        {POINT_ROWS.map((k) => {
          if (k === "free") {
            return (
              <div key="free" className={left > 0 && !locked ? "news-glow" : undefined}
                style={{ textAlign: "center", padding: "6px 2px", background: "#1d1a12", border: `2px solid ${left > 0 ? "#8a6a3a" : "#2a2d38"}` }}>
                <div style={{ ...NUM, fontSize: 22, color: left > 0 ? GOLD : MUTED, lineHeight: 1.2 }}>{left}</div>
                <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.3 }}>skill point{left === 1 ? "" : "s"}<br />to spend</div>
              </div>
            );
          }
          const st = STATS.find((s) => s.key === k)!;
          const add = pending[k] ?? 0;
          return (
            <button key={k} disabled={left <= 0} onClick={() => tap(k)}
              title={model ? `${st.label}: ${prof[k] ?? 0} points. Tap to add one.` : `${st.label}: gear ${st.label.toLowerCase()} is boosted by ${prof[k]}%. Tap to add 1%.`}
              style={{ textAlign: "center", padding: "6px 2px", minHeight: 44, background: add ? "#1a2416" : "#12131a", border: "2px solid #2a2d38", borderTop: `3px solid ${st.color}`,
                color: "inherit", cursor: locked || left <= 0 ? "default" : "pointer", font: "inherit" }}>
              <div style={{ fontSize: 13 }}><Glyph icon={st.icon} art={st.art} /></div>
              <div style={{ fontSize: 11, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{st.label}</div>
              <div style={{ ...NUM, fontSize: 18, color: st.color }}>{model ? (prof[k] ?? 0) + add : `+${prof[k] + add}%`}</div>
              <div style={{ fontSize: 11, color: "#7CFC9A", visibility: add ? "visible" : "hidden" }}>+{add}</div>
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="pixel-btn" style={{ fontSize: 14, padding: "6px 12px", opacity: pendingTotal ? 1 : 0.4 }} disabled={!pendingTotal} onClick={onConfirm}>Confirm</button>
        <button className="chip" style={{ opacity: pendingTotal ? 1 : 0.4 }} disabled={!pendingTotal} onClick={onCancel}>Cancel</button>
        <button className="chip" style={{ marginLeft: "auto", background: respecArmed ? "#6e1f18" : undefined, opacity: respec.can && !locked ? 1 : 0.4 }}
          disabled={!respec.can || locked}
          title="Take back every point he's spent, to spend again"
          onClick={() => {
            if (!respecArmed) { setRespecArmed(true); window.setTimeout(() => setRespecArmed(false), 4000); return; }
            setRespecArmed(false);
            onCancel();
            respec.run();
          }}>{respecArmed ? <>Tap again: re-spec for <Coin /> {respec.cost}</> : <>↺ Re-spec · <Coin /> {respec.cost}</>}</button>
      </div>
    </>
  );
}

export function gearValue(f: NonNullable<ReturnType<typeof fighterFor>>, key: StatKey): number {
  switch (key) {
    case "atk":  return f.weapon.atk;
    case "rng":  return f.weapon.rng;
    case "mag":  return f.weapon.mag;
    case "agil": return f.weapon.agil + f.armor.agil;
    case "mdef": return f.armor.mdef;
    case "rdef": return f.armor.rdef;
    case "magdef": return f.armor.magdef;
    default:     return 0;
  }
}

// The creature standing on its stone pedestal.
const PEDESTAL_TALL = 180; // px: a size-5 creature's height on it
// Its column's width, the same for every creature (what's in it never sizes it): up to the widest art
// (min(180px, 40cqw)) with the padding round it, less on a narrow phone, where the slots' columns (SIDE_W) come first.
const PEDESTAL_W = "min(200px, calc(40cqw + 20px))";
const SIDE_W = 64; // px: a slot (60) and its label
function Pedestal({ creature, glow, border, hp }: { creature: CreatureOrItemDrop; glow: string; border: string; hp: number }) {
  const sprite = creatureSprite(creature.creatureId), a = artFor(sprite);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0, width: "100%", minWidth: 0 }}>
      <div style={{ position: "relative", padding: "6px 10px 0", height: 186, boxSizing: "border-box", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
        {/* The glow sits behind the creature itself, so a short one (Klutz) isn't under a glow floating above it. */}
        <span style={{ position: "relative", display: "flex" }}>
          <span style={{ position: "absolute", inset: "-15%", background: `radial-gradient(circle, ${glow}, transparent 70%)`, filter: "blur(2px)" }} />
          {/* As tall as its size (lib/creatures/sizes.ts: a size 5 fills the 180px box), fitted to the box's width:
              the widest art (Aurelius) would push the slots off the screen. (The weapon slot is the armour slots'
              size, so the creature gets the room.) */}
          {/* (Its scale sets the height, so a picture shown smaller than drawn is smoothed, not crisp: PixelSprite.) */}
          <VariantAura variant={creature.variant} layer="back" />
          <PixelSprite sprite={sprite} scale={a ? (2 * PEDESTAL_TALL * sizeHeight(creature.creatureId ?? "")) / a.h : 5} title={creature.name}
            style={{ position: "relative", maxWidth: "min(180px, 40cqw)", objectFit: "contain", objectPosition: "bottom", filter: variantFilter(creature.variant) }} />
          <VariantAura variant={creature.variant} layer="front" />
        </span>
      </div>
      <div style={{ width: 150, height: 14, marginTop: -6, background: "#3a3f4c", borderTop: `3px solid ${border}`, boxShadow: "inset 0 -3px 0 #23262f, 0 3px 0 rgba(0,0,0,0.5)", borderRadius: "50% / 40%" }} />
      <div style={{ ...NUM, fontSize: 15, color: "#ff8a80", marginTop: 6 }}>❤️ {Math.round(hp)} HP</div>
    </div>
  );
}

// The creature's soul stone, under its weapon: always there (empty for none),
// so nothing moves flicking between creatures, drawn with the stone's own art (not its old emoji),
// filling its box as a weapon's does (the user, 2026-11-27: it was half the size). Tapping it says
// what it does (or opens the picker, when it can be changed), so its name isn't written under it.
function SoulSlot({ stone, onClick, active, changeable }: { stone?: SoulStoneKey | null; onClick?: () => void; active?: boolean; changeable?: boolean }) {
  const s = stone ? SOUL_STONES[stone] : undefined;
  const Box = onClick ? "button" : "span";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0 }}>
      <span className="pixel-font" style={{ fontSize: 9, lineHeight: 1.2, color: s ? SOUL_COLOR : MUTED, textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "center" }}>Soul stone</span>
      <Box onClick={onClick} title={s ? `${s.name}: ${s.text}` : changeable ? "Choose a soul stone" : "No soul stone"} style={{
        cursor: onClick ? "pointer" : undefined, padding: 0, ...(active ? { outline: "2px solid #ffd66e" } : {}),
        width: 60, height: 60, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26,
        background: s ? "radial-gradient(circle, rgba(185,230,255,0.25), #101117 75%)" : "#101117",
        border: `3px solid ${s ? "rgba(185,230,255,0.6)" : "#2f3340"}`, boxShadow: "inset 2px 2px 0 rgba(255,255,255,0.06), 0 3px 0 rgba(0,0,0,0.5)",
      }}>{stone && s ? (STONE_SPRITES[stone] ? <PixelSprite sprite={STONE_SPRITES[stone]!} scale={3.3} /> : <span style={{ fontSize: 30 }}>{s.icon}</span>) : <span style={{ fontSize: 18, color: changeable ? MUTED : "#3a3e4b" }}>{changeable ? "+" : "—"}</span>}</Box>
    </div>
  );
}

// Your loose soul stones, to set one in a creature: tap one to see what it
// does, then confirm. Free into an empty slot; replacing a stone costs gold
// and destroys the old one. (Fixed lines, so nothing jumps.)
function StoneSetter({ current, owned, gold, onSet }: { current?: SoulStoneKey | null; owned: CreatureOrItemDrop[]; gold: number; onSet: (stoneId: string) => void }) {
  const kinds = SOUL_STONE_KEYS.filter((k) => owned.some((d) => d.stone === k));
  const [chosen, setChosen] = useState<SoulStoneKey | null>(null);
  const cost = setStoneCost(current);
  const stone = chosen && owned.find((d) => d.stone === chosen);
  const cur = current ? SOUL_STONES[current] : undefined;
  return (
    <div style={{ marginTop: 10, padding: 10, background: "#15161d", border: "2px solid #8a6a3a" }}>
      <div className="pixel-font" style={{ fontSize: 14, color: GOLD, marginBottom: 8 }}>Set a soul stone</div>
      {kinds.length === 0 ? (
        <>
          {cur && <p style={{ fontSize: 12, lineHeight: 1.4, color: SOUL_COLOR, margin: "0 0 6px" }}><b>{cur.name}</b>: {cur.text}</p>}
          <p style={{ fontSize: 13, color: MUTED, margin: 0 }}>You have no {cur ? "spare " : ""}soul stones. They turn up in new barcodes and boss chests.</p>
        </>
      ) : <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
          {kinds.map((k) => (
            <Tile key={k} rarity="legendary" selected={chosen === k} onClick={() => setChosen(k)} title={`${SOUL_STONES[k].name}: ${SOUL_STONES[k].text}`}>
              <StoneIcon k={k} scale={1.5} />
              <Badge color={GOLD}>×{owned.filter((d) => d.stone === k).length}</Badge>
            </Tile>
          ))}
        </div>
        <div style={{ marginTop: 8, height: "4.2em", overflow: "hidden", fontSize: 12, lineHeight: 1.4, color: chosen || cur ? SOUL_COLOR : MUTED }}>
          {chosen ? <><b>{SOUL_STONES[chosen].name}</b>: {SOUL_STONES[chosen].text}</> : cur ? <><b>{cur.name}</b>: {cur.text}</> : "Tap a stone to set it in this creature."}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
          <button className="pixel-btn" disabled={!stone || gold < cost} onClick={() => stone && onSet(stone.id)} style={{ fontSize: 13 }}>
            {cur ? <>Replace · <Coin /> {cost.toLocaleString()}</> : "Set it in"}
          </button>
          <span style={{ fontSize: 11, lineHeight: 1.3, color: gold < cost ? "#ff8a80" : MUTED, visibility: cur ? "visible" : "hidden" }}>
            {gold < cost ? "Not enough gold." : `${cur?.name ?? ""} is destroyed.`}
          </span>
        </div>
      </>}
    </div>
  );
}

// An equipment slot: a framed square with the item's sprite.
// slot: its name as a drop target (data-drop="slot:<slot>"); hot: gear's being dragged over it.
// glow: the tutorial wants you to tap it.
function Slot({ label, labelColor, slot, item, active, hot, onClick, small, glow }: { label: string; labelColor?: string; slot: EquipSlot; item?: CreatureOrItemDrop; active: boolean; hot?: boolean; onClick: () => void; small?: boolean; glow?: boolean }) {
  const col = item ? RARITY_COLORS[item.rarity] : undefined;
  const sp = item && itemSprite(item);
  const size = small ? 60 : 72;
  return (
    <button onClick={onClick} data-drop={`slot:${slot}`} title={item ? `${item.name} — tap to change` : `Equip ${label.toLowerCase()}`}
      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, color: "white", minWidth: 0 }}>
      <span className="pixel-font" style={{ fontSize: small ? 9 : 11, color: labelColor ?? MUTED, textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "center", ...(small ? { lineHeight: 1.2 } : { ...lines(2, 1.2), display: "flex", alignItems: "flex-end", justifyContent: "center" }) }}>{label}</span>
      <span className={glow ? "tutorial-pulse" : undefined} style={{
        width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center",
        background: item ? `radial-gradient(circle, ${col!.glow}, #101117 75%)` : "#101117",
        border: `3px solid ${active || hot ? "#ffd66e" : col ? col.border : "#2f3340"}`,
        boxShadow: `inset 2px 2px 0 rgba(255,255,255,0.06), 0 3px 0 rgba(0,0,0,0.5)${hot ? ", 0 0 18px rgba(255,214,110,0.8)" : active ? ", 0 0 12px rgba(255,214,110,0.5)" : ""}`,
      }}>
        {sp ? <PixelSprite sprite={sp} scale={small ? 3.3 : 3.5} /> : <span style={{ fontSize: small ? 18 : 26, color: "#3a3e4b" }}>＋</span>}
      </span>
      {!small && (
        <span style={{ fontSize: 11, textAlign: "center", color: item ? rarityColor(item.rarity) : MUTED, maxWidth: 110, ...lines(2, 1.2) }}>
          {item ? item.name : "Empty"}
        </span>
      )}
    </button>
  );
}

// The creature's level: this level on the left, the next on the right, the
// XP between as a bar (the numbers on hover). An XP scroll, if you have one.
// top: the level it stops at (Klutz's is his own: lib/klutz.ts KLUTZ_MAX_LEVEL).
// scrolls: each kind of XP scroll you own: one "XP Scroll" button, then pick which (components/ScrollChooser.tsx).
export function LevelBar({ level, xp, scrolls = [], top = MAX_LEVEL }: { level: number; xp: number; scrolls?: ScrollChoice[]; top?: number }) {
  const max = level >= top;
  const [choosing, setChoosing] = useState(false);
  const owned = scrolls.reduce((n, s) => n + s.count, 0);
  const need = xpToNext(level);
  return (
    <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8 }}>
      <span className="pixel-font" style={{ fontSize: 13, color: GOLD, whiteSpace: "nowrap" }}>Lv {level}</span>
      <div title={max ? "Max level" : `${xp} / ${need} XP to level ${level + 1}`} style={{ position: "relative", flex: 1, height: 12, background: "#0e0f14", border: "2px solid #2a2d38" }}>
        <div style={{ position: "absolute", inset: 0, width: `${max ? 100 : Math.min(100, (100 * xp) / need)}%`, background: GOLD, transition: "width 0.3s" }} />
        <div style={{ position: "absolute", inset: 0, background: "repeating-linear-gradient(90deg, transparent 0 9px, rgba(0,0,0,0.35) 9px 10px)" }} />
      </div>
      <span className="pixel-font" style={{ fontSize: 13, color: max ? MUTED : GOLD, whiteSpace: "nowrap" }}>{max ? "Max" : `Lv ${level + 1}`}</span>
      {!max && owned > 0 && (
        <button className="pixel-btn" title="Read an XP scroll" onClick={() => setChoosing(true)} style={{ fontSize: 11, padding: "1px 6px", minHeight: 28 }}>
          📜 XP Scroll <span style={{ color: MUTED }}>×{owned}</span>
        </button>
      )}
      {choosing && <ScrollChooser choices={scrolls} onClose={() => setChoosing(false)} />}
    </div>
  );
}

// The armour set: its mechanic if all three pieces match, or how close you are.
// next: the set with the previewed piece in (same as now when not previewing).
// focus: the set of the piece in the slot you tapped (or are previewing there):
// how close that one is, rather than whichever set has the most pieces on.
function SetLine({ worn, now, next, focus }: { worn: (CreatureOrItemDrop | undefined)[]; now?: ArmorKey; next?: ArmorKey; focus?: ArmorKey }) {
  const box = (children: React.ReactNode, lit: boolean) => (
    <div style={{ marginTop: 8, padding: "7px 10px", fontSize: 12, lineHeight: 1.4, background: lit ? "rgba(255,214,110,0.08)" : "#12131a",
      border: `2px solid ${lit ? "#8a6a3a" : "#2a2d38"}`, color: lit ? "#f1d9a0" : MUTED, height: "calc(3 * 1.4em + 18px)", overflow: "hidden", boxSizing: "border-box" }}>{children}</div>
  );
  if (next) {
    const b = SET_BONUS[next];
    return box(<>
      <b>✨ {ARMOR_META[next].name} — {b.name}</b>{next !== now && <span style={{ color: "#7CFC9A" }}> · completes the set</span>}
      <div>{b.text}</div>
    </>, true);
  }
  if (now) return box(<><b style={{ color: "#ff8a80" }}>Breaks your {ARMOR_META[now].name} set</b><div>You&apos;d lose {SET_BONUS[now].name}.</div></>, false);
  // Closest set: the armour you have the most pieces of.
  const counts = new Map<ArmorKey, number>();
  for (const p of worn) if (p?.armorKey) counts.set(p.armorKey, (counts.get(p.armorKey) ?? 0) + 1);
  const best = focus && counts.has(focus) ? [focus, counts.get(focus)!] as const : [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best) return box(<>Wear a helmet, chest and legs from the same armour to unlock its set bonus.</>, false);
  return box(<><b>{ARMOR_META[best[0]].name} {best[1]}/3</b> — the full set gives {SET_BONUS[best[0]].name}: {SET_BONUS[best[0]].text}</>, false);
}

function Tile({ children, rarity, selected, title, onClick, disabled, grab, scrolls, glow }: {
  children: React.ReactNode; rarity?: Rarity; selected?: boolean; title?: string; onClick: () => void; disabled?: boolean; glow?: boolean;
  grab?: React.HTMLAttributes<HTMLElement>; // drag it (hooks/useDragDrop)
  scrolls?: boolean; // in the gear picker (rows of a set height); true once it scrolls, so an up/down swipe scrolls it
}) {
  const col = rarity ? RARITY_COLORS[rarity] : undefined;
  return (
    <button onClick={onClick} title={title} aria-pressed={selected} disabled={disabled} {...grab} className={glow ? "tutorial-pulse" : undefined}
      style={{
        opacity: disabled ? 0.35 : 1, ...(grab ? { touchAction: scrolls ? "pan-y" : "none" } : {}),
        position: "relative", ...(scrolls === undefined ? { aspectRatio: "1" } : {}), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2,
        background: col ? `radial-gradient(circle, ${col.glow}, #101117 75%)` : "#101117",
        border: `2px solid ${selected ? "#ffd66e" : col ? col.border : "#2f3340"}`,
        boxShadow: selected ? "0 0 10px rgba(255,214,110,0.55)" : "0 2px 0 rgba(0,0,0,0.5)",
        cursor: "pointer", padding: 2,
      }}>
      {children}
    </button>
  );
}

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
  return <span style={{ ...NUM, position: "absolute", top: 1, right: 3, fontSize: 11, color }}>{children}</span>;
}

// One stat: icon, name, a chunky bar (with the previewed change), the total; under the name and
// bar, on one line of its own, where it comes from. Every row the same height and every column
// the same width whatever the numbers, so flicking between creatures moves nothing (the user,
// 2026-11-27: the "where from" line wrapped onto two or three lines for some creatures).
// compact: smaller, for narrow windows (EquipPreview).
export function StatRow({ icon, label, color, max, total, after, detail, diff, compact }: {
  icon: React.ReactNode; label: string; color: string; max: number; total: number; after: number; detail: string; diff: number; compact?: boolean;
}) {
  const pct = (v: number) => Math.min(100, (v / max) * 100);
  const change = after - total;
  const lo = Math.min(total, after), hi = Math.max(total, after);
  return (
    <div style={{ display: "grid", gridTemplateColumns: compact ? "18px 82px minmax(0, 1fr) 80px" : "22px 96px minmax(0, 1fr) 104px", alignItems: "center", columnGap: compact ? 6 : 8 }}>
      <span style={{ fontSize: 15, textAlign: "center" }}>{icon}</span>
      <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {label}
        {diff !== 0 && <sup style={{ marginLeft: 2, fontSize: 11, color: diff > 0 ? "#7CFC9A" : "#ff8a80" }}>{diff > 0 ? `+${diff}` : diff}</sup>}
      </span>
      <div style={{ position: "relative", height: 12, background: "#0e0f14", border: "2px solid #2a2d38" }}>
        <div style={{ position: "absolute", inset: 0, width: `${pct(lo)}%`, background: color, transition: "width 0.25s" }} />
        {change !== 0 && (
          <div style={{ position: "absolute", top: 0, bottom: 0, left: `${pct(lo)}%`, width: `${pct(hi) - pct(lo)}%`, background: change > 0 ? "#7CFC9A" : "#ff5d5d", opacity: 0.85, transition: "all 0.25s" }} />
        )}
        {/* pixel segments */}
        <div style={{ position: "absolute", inset: 0, background: "repeating-linear-gradient(90deg, transparent 0 9px, rgba(0,0,0,0.35) 9px 10px)" }} />
      </div>
      {/* Fixed width, change on the same line: flicking between items never moves anything. */}
      <span style={{ ...NUM, textAlign: "right", fontSize: compact ? 15 : 18, whiteSpace: "nowrap" }}>
        {change !== 0 && <span style={{ fontSize: 13, marginRight: 6, color: change > 0 ? "#7CFC9A" : "#ff8a80" }}>{change > 0 ? `▲+${change}` : `▼${change}`}</span>}
        {change !== 0 ? <span style={{ color: change > 0 ? "#7CFC9A" : "#ff8a80" }}>{after}</span> : total}
      </span>
      <span title={detail} style={{ gridColumn: "2 / 4", fontSize: 11, lineHeight: "14px", height: 14, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{detail}</span>
    </div>
  );
}

// A piece's stats as five fixed boxes (the same five for every weapon, and for
// every armour piece), with the Stats list's icons and colours. Under each, how
// it compares with what's worn in that slot now.
function ItemStats({ item, worn, keys }: { item: CreatureOrItemDrop; worn?: CreatureOrItemDrop; keys: [string, StatKey][] }) {
  // (The New stats test: what the piece adds there, a weapon's true rolls (its HP none), an armour piece's %.)
  const model = !!combatRules().divideK, unit = model && item.itemCategory !== "weapon" ? "%" : "";
  const val = (it: CreatureOrItemDrop | undefined, k: string) => (!it ? 0 : model ? itemModelStat(it, k).value : (it.stats as Record<string, number> | undefined)?.[k] ?? 0);
  const compare = worn && worn.id !== item.id;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${keys.length}, 1fr)`, gap: 3 }}>
      {keys.map(([k, key]) => {
        const st = STATS.find((s) => s.key === key)!;
        const v = val(item, k), d = compare ? v - val(worn, k) : 0;
        return (
          <div key={k} title={`${st.label} ${v}`} style={{ display: "grid", justifyItems: "center", alignContent: "center", background: "#101117", border: "2px solid #2a2d38", borderTop: `3px solid ${v ? st.color : "#2a2d38"}`, lineHeight: 1.1, minWidth: 0 }}>
            <span style={{ fontSize: 11, opacity: v ? 1 : 0.35 }}><Glyph icon={st.icon} art={st.art} /></span>
            <span style={{ ...NUM, fontSize: 14, color: v ? st.color : MUTED }}>{v}{v ? unit : ""}</span>
            <span style={{ ...NUM, fontSize: 10, color: d > 0 ? "#7CFC9A" : "#ff8a80", visibility: d ? "visible" : "hidden" }}>{d > 0 ? `▲${d}${unit}` : d < 0 ? `▼${-d}${unit}` : "-"}</span>
          </div>
        );
      })}
    </div>
  );
}

// Its preferred attack style(s), as one tag: "Melee", or "Melee - Magic".
// The gear picker's "i": the picked piece's set bonus and enchantment in full (its lines are one short line each).
function GearInfo({ item }: { item: CreatureOrItemDrop }) {
  const k = enchantOf(item);
  return (
    <Help title={item.name} icon="i" label={`About ${item.name}`}>
      {item.armorKey && <p><b>Set bonus: {SET_BONUS[item.armorKey].name}</b> (wear the full {ARMOR_META[item.armorKey].name} set). {SET_BONUS[item.armorKey].text}</p>}
      {k && <p className="enchant-line"><b>✦ {ENCHANTS[k].name}</b>: {enchantText(k, item.rarity)}</p>}
    </Help>
  );
}

function StyleTag({ styles }: { styles: CombatClass[] }) {
  return (
    <span title="The attack style its multipliers favour" className="style-tag" style={{ fontSize: 14, padding: "1px 7px", border: "2px solid #2f3340", background: "#1b1d25", color: "rgba(255,255,255,0.75)" }}>
      {styles.map((c) => CLASS_INFO[c].name).join(" - ")}
    </span>
  );
}

export function TypeTags({ roles }: { roles: string[] }) {
  return (
    <>
      {roles.map((r) => (
        <span key={r} title={ROLE_HINT[r]} style={{ fontSize: 11, padding: "1px 7px", border: "2px solid #2f3340", background: "#1b1d25", color: "rgba(255,255,255,0.75)" }}>{r}</span>
      ))}
    </>
  );
}

// Codexes on your bookcase this creature could read (one per move): any
// learnable move, or its own race's move — if it doesn't know it already.
// They're shown as the move tablets they teach; tapping one shows the move in
// full (CodexMove: style, race, power, cooldown, what it does) in a window
// floating over this one (CodexWindow), with Read. Reading uses the codex up.
function CodexShelf({ template, known, codexes, onLearn, level }: {
  template: CreatureTemplate; known: string[]; codexes: CreatureOrItemDrop[]; onLearn?: (codexId: string) => void;
  level?: number; // its level: a Rare, Epic or Legendary codex waits for Lv 10, 20 or 30 (lib/creatures/codexLevel.ts)
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const seen = new Set<string>();
  const readable = codexes.filter((c) => {
    const mv = c.codexMove!;
    if (seen.has(mv) || known.includes(mv) || !canLearnFromCodex(template, mv)) return false;
    seen.add(mv);
    return true;
  });
  const picked = readable.find((c) => c.id === pickedId);
  const tooLow = (c: CreatureOrItemDrop) => codexTooLow(level, c.codexMove!);
  const [youngNote, setYoungNote] = useState(false); // tapped Read while too young: say what level it needs
  const at = readable.findIndex((c) => c.id === pickedId);
  const step = (by: number) => setPickedId(readable[(at + by + readable.length) % readable.length].id);
  const btn: React.CSSProperties = { fontSize: 14, padding: "6px 14px", minHeight: 44 };
  return (
    <div style={{ marginTop: 16 }}>
      <div className="pixel-font" style={{ fontSize: 14, color: "#f1d9a0", marginBottom: 8 }}>On your bookcase</div>
      {readable.length === 0 ? (
        <div style={{ fontSize: 12, color: MUTED }}>
          📖 No codexes it could read. Codexes teach new moves — find them by scanning and exploring the Labyrinth.
        </div>
      ) : (
        <>
          {/* The tapped codex, in a window over this one (CodexWindow: ‹ › or a swipe for the next it could read). */}
          {picked && <CodexWindow index={at} count={readable.length} onPrev={() => step(-1)} onNext={() => step(1)} onClose={() => setPickedId(null)} rarity={picked.rarity}>
            <span className="pixel-font" title={picked.name} style={{ display: "block", fontSize: 17, color: RARITY_COLORS[picked.rarity].text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginBottom: 10 }}>{picked.name}</span>
            <CodexMove move={picked.codexMove!} />
            <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
              <button className="pixel-btn" style={btn} disabled={!onLearn} onClick={() => { if (tooLow(picked)) { setYoungNote(true); return; } setPickedId(null); onLearn?.(picked.id); }}>📖 Read</button>
              <button className="pixel-btn" style={btn} onClick={() => { setPickedId(null); setYoungNote(false); }}>Back</button>
            </div>
            <div style={{ fontSize: 12, color: "#ff8a80", minHeight: 18, marginTop: 6, visibility: youngNote && tooLow(picked) ? "visible" : "hidden" }}>
              It needs to be Lv {codexLevelOf(picked.codexMove!)} first to learn {picked.codexMove}.
            </div>
          </CodexWindow>}
          <div className="move-grid">
            {readable.map((c) => {
              const mv = MOVE_BY_NAME[c.codexMove!];
              return mv && <MoveTile key={c.id} m={mv} tag={CODEX_TAG} selected={c.id === pickedId} dim={tooLow(c)} note={tooLow(c) ? { text: `at Lv ${codexLevelOf(c.codexMove!)}`, color: "#ff8a80" } : undefined} onClick={() => { setPickedId(c.id); setYoungNote(false); }} />;
            })}
          </div>
        </>
      )}
    </div>
  );
}

// "Add to team": the first time, that makes Team 1; after that it opens the
// three teams to put the creature in or take it out of (lib/teams.ts).
function TeamButton({ id, teams, onToggle }: { id: string; teams: Teams; onToggle: (team: number) => void }) {
  const [open, setOpen] = useState(false);
  const inTeams = teamsWith(teams, id);
  const first = !hasTeams(teams);
  return (
    <div style={{ marginTop: 16 }}>
      <button onClick={() => (first ? onToggle(0) : setOpen((o) => !o))} className="chip" data-active={inTeams.length > 0} aria-expanded={first ? undefined : open}
        style={{ width: "100%", minHeight: 44, padding: "9px 0", textTransform: "none" }}>
        {inTeams.length ? `In ${inTeams.map((i) => `Team ${i + 1}`).join(", ")}` : "+ Add to team"}
      </button>
      {open && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginTop: 6 }}>
          {teams.map((t, i) => {
            const on = t.includes(id);
            return (
              <button key={i} className="chip" data-active={on} disabled={!on && teamFull(teams, i)} onClick={() => onToggle(i)}
                style={{ minHeight: 44, textTransform: "none" }}>
                {on ? "✓ " : ""}Team {i + 1} <span style={{ opacity: 0.7 }}>{t.length}/{PARTY_SIZE}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
