"use client";
// components/LootWindow.tsx
// An opened chest or sack, in a window over the room, with your bag right
// under it: the swap is all on one screen.
// - Tap something in the chest for a closer look (its stats), with a Take
//   button. Gold and creature cards have nothing to see: a tap takes them.
// - Tap something in your bag to see it too (to compare), or put it back.
// - Drag it onto a bag slot to take it there; a slot that's full swaps:
//   what was in it goes into the chest. Two bag slots dragged one onto the other swap places.
// - Drag something from your bag into the chest to leave it there.
// - Drag a weapon or armour piece from your bag onto one of your creatures
//   (the row under the bag, with each one's HP %) to equip it, or tap it and
//   pick who. A potion goes on a hurt creature the same way, to heal it.
// - A potion in the chest can go straight onto a hurt creature too (drag it,
//   or tap it and Give): no need to make room in your bag for it first.
// - So can gear: you see how it compares first, and nothing moves unless you
//   equip it (it goes straight on; what it replaces goes in your bag, or the
//   chest if your bag is full).
// - An XP scroll (in the chest or your bag) can be dragged onto any creature to
//   read it on them; a Revival Elixir onto a knocked-out one. A flare or a
//   clairvoyance scroll is used where it is: tap it, then Light it / Read it.
// - teach: Klutz's Club, the first loot you pick up, walks you through
//   all of this (take it, then equip it).
// Take all grabs what takes no room, then the rarest things first, and says
// so if your bag fills up before the chest is empty.
// Gold, the backpack and creature cards take no room. Whatever's left in the
// chest stays on the floor when you move on.

import { useLayoutEffect, useRef, useState } from "react";
import { useEscape } from "@/hooks/useEscape";
import { useDragDrop } from "@/hooks/useDragDrop";
import { doubleTapper } from "@/lib/doubleTap";
import PixelSprite from "./PixelSprite";
import TeamDropRow, { type TeamMember } from "./TeamDropRow";
import { ICON, NAME, lookOf } from "./ContainerLoot";
import { BAG_COLS, LockedSlot, StackCount, type SlotLook } from "./BagSlots";
import { BAG_MAX, POTIONS, type SackItem } from "@/lib/dungeon/run";
import { GEAR_STATS, GearStatIcon } from "./GearCompare";
import { getBarColor } from "./ItemDetailModal";
import { ARMOR_SLOT_INFO } from "@/lib/items/armor";
import { TOOLS, isLocator } from "@/lib/items/materials";
import CodexMove from "./CodexMove";
import EnchantLine from "./EnchantLine";
import { enchantOf } from "@/lib/items/enchantments";
import type { CreatureOrItemDrop } from "@/lib/types";
import type { Sprite } from "@/lib/sprites/pixels";
import { gearStatShown } from "@/lib/combat/statModel";

const MUTED = "rgba(255,255,255,0.55)";
// The gear stats in two rows of four: each defence under the attack it guards.
const STAT_GRID = ["melee", "ranged", "magic", "agility", "mDef", "rDef", "magDef", "hp"];
type From = { kind: "loot" | "bag"; i: number };
// The club tutorial's step: take it (item i of the loot), equip it (bag slot i), or done.
export type LootTeach = { step: "take" | "equip" | "done"; i: number };
// What a thing is for, here: gear to wear, a potion, an XP scroll, a Revival
// Elixir, or a tool used where it is (a flare, a clairvoyance scroll).
type Use = "gear" | "potion" | "scroll" | "revival" | "tool";
const purposeOf = (x?: SackItem): Use | undefined => {
  if (!x) return undefined;
  if ("potion" in x) return "potion";
  if (!("gear" in x)) return undefined;
  const g = x.gear as CreatureOrItemDrop;
  if (g.potion) return "potion";
  if (g.itemCategory === "weapon" || (g.itemCategory === "armor" && g.armorSlot)) return "gear";
  if (g.scroll) return "scroll";
  if (g.tool === "revival") return "revival";
  return g.tool && g.tool !== "gold_key" && g.tool !== "klutz_pack" ? "tool" : undefined; // (a Gold Key opens a golden chest, a Pack Upgrade goes on Klutz at home: nothing to use them on here)
};
const standing = (c: TeamMember) => (c.hp ?? 1) > 0;
// Can a potion help them? (standing, but not at full health)
const hurt = (c: TeamMember) => standing(c) && (c.hp ?? 0) < 1;
// Who it can go on: gear on anyone standing, a potion on the hurt, an XP
// scroll on anyone, a Revival Elixir on the knocked out.
const takes = (u: Use | undefined, c: TeamMember) =>
  u === "gear" ? standing(c) : u === "potion" ? hurt(c) : u === "scroll" ? true : u === "revival" ? !standing(c) : false;

export default function LootWindow({ name, sprite, items, bag, slots, bagName, onTake, onTakeAll, onSwap, onPutBack, onMove, onClose, party = [], onEquip, onDrink, onDrinkLoot, onEquipLoot, onGive, onUseTool, teach, putLabel = "Put in the chest" }: {
  name: string; sprite: Sprite;
  items: SackItem[];
  bag: SlotLook[];          // what's in each filled slot, in order
  slots: number; bagName: string;
  onTake: (lootIndex: number) => void;
  onTakeAll: () => void;
  onSwap: (lootIndex: number, bagIndex: number) => void; // into that slot (swapping if it's full)
  onPutBack: (bagIndex: number) => void;                 // from the bag into the chest
  onMove?: (from: number, to: number) => void;           // one bag slot dragged onto another: the two swap places (the user, 2026-11-24)
  onClose: () => void;
  party?: TeamMember[];                                  // your creatures (hp 0: knocked out): drop things on them
  onEquip?: (bagIndex: number, creatureId: string) => void; // (asks first: see EquipPreview)
  onDrink?: (bagIndex: number, creatureId: string) => void; // a potion from the bag, on a hurt creature
  onDrinkLoot?: (lootIndex: number, creatureId: string) => void; // a potion straight from the chest (no bag slot needed)
  onEquipLoot?: (lootIndex: number, creatureId: string) => void; // gear straight from the chest (asks first)
  onGive?: (from: "loot" | "bag", i: number, creatureId: string) => void; // an XP scroll or a Revival Elixir, on a creature
  onUseTool?: (from: "loot" | "bag", i: number) => void;  // a flare or a clairvoyance scroll
  teach?: LootTeach;
  putLabel?: string;                                     // "Put in the chest", "Drop it"…
}) {
  const full = bag.length >= slots;
  const [picked, setPicked] = useState<number | null>(null); // a bag slot tapped (to see it, or put it back)
  const [seen, setSeen] = useState<number | null>(null);     // a loot item tapped (to see it before taking it)
  const [was, setWas] = useState(items); // things moved: the indexes are stale
  const [triedAll, setTriedAll] = useState(false); // Take all was tapped (and nothing else since)
  // The chest's rows of 5: as many as it opened with (or has grown to), never
  // fewer, so taking things never pulls everything below it up.
  const [openRows] = useState(() => Math.max(1, Math.ceil(items.length / 5)));
  const cells = Math.max(openRows, Math.ceil(items.length / 5)) * 5;
  // Take all left things behind for want of room: say so.
  const noRoom = triedAll && full && items.some((x) => !lookOf(x).free);
  // Esc puts away a closer look first, then closes the window.
  useEscape(() => (seen !== null ? setSeen(null) : picked !== null ? setPicked(null) : onClose()));
  if (was !== items && (was.length || items.length)) { setWas(items); setSeen(null); setPicked(null); } // (a fresh [] each render is no change)

  const [doubleTap] = useState(doubleTapper); // a quick second tap on loot takes it
  const { box: dragBox, ...dnd } = useDragDrop<From>({
    onTap: (d) => {
      setTriedAll(false);
      if (d.kind === "loot") {
        if (lookOf(items[d.i]).free) onTake(d.i);
        else if (doubleTap(`loot:${d.i}`) && !full) { onTake(d.i); setSeen(null); }
        else { setSeen((s) => (s === d.i ? null : d.i)); setPicked(null); }
      } else { setPicked((p) => (p === d.i ? null : d.i)); setSeen(null); }
    },
    onDrop: (d, t) => {
      setTriedAll(false);
      if (d.kind === "loot" && t?.startsWith("bag:")) { onSwap(d.i, Number(t.slice(4))); return; }
      if (d.kind === "bag" && t === "loot") { onPutBack(d.i); setPicked(null); return; }
      if (d.kind === "bag" && t?.startsWith("bag:")) { const to = Number(t.slice(4)); if (to !== d.i && to < slots) onMove?.(d.i, to); setPicked(null); return; }
      const c = t?.startsWith("who:") ? party.find((m) => m.id === t.slice(4)) : undefined;
      const u = purposeOf(thing(d));
      const fn = giver(d.kind, u);
      if (c && fn && takes(u, c)) { fn(d.i, c.id); setSeen(null); setPicked(null); }
    },
  });
  const { over, press, handlers } = dnd;
  // Centred as it opens, then the chest stays put: a closer look grows the
  // window downwards (moving it up only as far as the screen needs), so the
  // second tap of a double-tap lands where the first did. No space is kept for
  // the closer look while nothing's tapped (the user, 2026-11-26: a big empty gap).
  const card = useRef<HTMLDivElement>(null);
  const restTop = useRef(6);
  const [top, setTop] = useState(6);
  const peeking = (seen !== null && !!items[seen]) || (picked !== null && !!bag[picked]);
  // (Measures after every render, as the contents change; setTop only when it moves, so it settles.)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = card.current, room = el?.parentElement?.clientHeight;
    if (!el || !room) return;
    const h = el.offsetHeight;
    if (!peeking) restTop.current = Math.max(6, (room - h) / 2);
    const t = Math.max(6, Math.min(restTop.current, room - 6 - h));
    if (Math.abs(t - top) > 0.5) setTop(t);
  });
  const lifted = (kind: From["kind"], i: number) => dnd.lifted?.kind === kind && dnd.lifted.i === i;
  const thing = (d: From) => (d.kind === "loot" ? items[d.i] : bag[d.i]?.peek);
  // How to give it to a creature, from the chest or from your bag (none: it can't be).
  const giver = (from: From["kind"], u?: Use): ((i: number, creatureId: string) => void) | undefined =>
    u === "gear" ? (from === "loot" ? onEquipLoot : onEquip)
    : u === "potion" ? (from === "loot" ? onDrinkLoot : onDrink)
    : (u === "scroll" || u === "revival") && onGive ? (i, id) => onGive(from, i, id)
    : undefined;
  // Its buttons for using it here: one per creature it can go on, or just
  // Light it / Read it (a flare, a clairvoyance scroll).
  const actionChips = (from: From["kind"], i: number, pulse = false) => {
    const x = thing({ kind: from, i });
    const u = purposeOf(x);
    const done = () => { setSeen(null); setPicked(null); };
    if (u === "tool") {
      const tool = x && "gear" in x ? (x.gear as CreatureOrItemDrop).tool : undefined;
      return onUseTool && <button className="chip" onClick={() => { onUseTool(from, i); done(); }}>{tool === "flare" ? "🧨 Light it" : tool && isLocator(tool) ? `${TOOLS[tool].icon} Use it` : "🔮 Read it"}</button>;
    }
    const fn = giver(from, u);
    if (!fn || (from === "loot" && u === "gear")) return null; // (gear in the chest: drag it onto someone to compare)
    const verb = u === "gear" ? "Equip on" : u === "potion" ? "Give" : u === "scroll" ? "Read on" : "Revive";
    return party.filter((c) => takes(u, c)).map((c) => (
      <button key={c.id} className={`chip${pulse ? " tutorial-pulse" : ""}`} onClick={() => { fn(i, c.id); done(); }}>{verb} {c.name}</button>
    ));
  };

  const glowBg = (glow?: string) => `radial-gradient(circle, ${glow ?? "rgba(255,255,255,0.05)"} 0%, transparent 62%)`;

  return (
    // (Centred by `top` above: the user, 2026-11-24, a double-tap's second tap missed when it slid; 2026-11-26, too high up at the top.)
    <div className="pop" ref={dragBox} onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 190, background: "rgba(4,5,9,0.72)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: 6, paddingTop: top }}>
      <div ref={card} role="dialog" aria-label={name} onClick={(e) => e.stopPropagation()} className="title-bar sheet-up"
        style={{ width: "100%", maxHeight: "97cqh", overflowY: "auto", overflowX: "hidden", padding: 10, display: "grid", gap: 8, userSelect: "none", WebkitUserSelect: "none" }}>
        {/* The chest */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <PixelSprite sprite={sprite} scale={1.8} style={{ filter: "drop-shadow(0 3px 0 rgba(0,0,0,0.6))" }} />
          <div className="pixel-font" style={{ fontSize: 21, color: "#f1d9a0", flex: 1 }}>{name}</div>
          <button className="chip" aria-label="Close" onClick={onClose} style={{ minHeight: 44, padding: "2px 14px" }}>✕</button>
        </div>
        {teach && (
          <div className="tutorial-tip" style={{ fontSize: 13 }}>
            {teach.step === "take" ? <><b>Looting.</b> Drag Klutz&apos;s Club onto a creature, or into your bag. <span className="tutorial-arrow">👇</span></>
              : teach.step === "equip" ? <><b>Equipping.</b> Now drag it from your bag onto a creature, or tap it and pick who. <span className="tutorial-arrow">👇</span></>
              : <><b>That&apos;s it.</b> Gear you find down here works the same way. Tap Done.</>}
          </div>
        )}
        <div data-drop="loot" className="inv-panel"
          style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, outline: over === "loot" ? "2px solid #ffd66e" : undefined }}>
          {items.length === 0 && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: MUTED }}>Empty</div>}
          {Array.from({ length: cells - items.length }, (_, k) => (
            // Empty places keep the grid's shape (shown after the things in it).
            <div key={`empty${k}`} aria-hidden style={{ order: 1, visibility: "hidden" }}>
              <span style={{ display: "block", aspectRatio: "1" }} /><span style={{ ...NAME, fontSize: 13 }}>-</span>
            </div>
          ))}
          {items.map((x, i) => {
            const l = lookOf(x);
            const blocked = full && !l.free;
            const up = lifted("loot", i);
            return (
              <div key={i} onPointerDown={press({ kind: "loot", i }, l)} {...handlers} title={l.name}
                className={teach?.step === "take" && teach.i === i && !up ? "tutorial-pulse" : undefined}
                style={{ minWidth: 0, cursor: "grab", touchAction: "none", opacity: up ? 0.3 : blocked ? 0.75 : 1 }}>
                <span style={{ aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, background: glowBg(l.glow),
                  ...(seen === i ? { outline: "2px solid #ffd66e", boxShadow: "0 0 12px rgba(255,214,110,0.55)" } : {}) }}>
                  {l.sprite ? <PixelSprite sprite={l.sprite} scale={4} style={ICON} /> : <span style={{ fontSize: 28 }}>{l.icon}</span>}
                </span>
                <span style={{ ...NAME, fontSize: 13, color: l.color }}>{l.name}</span>
              </div>
            );
          })}
        </div>

        {/* Under the chest: the hint, with Take all at the right (it stays put while you look at things). */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 14, color: noRoom ? "#ff8a80" : MUTED }}>
            {noRoom ? `Your ${bagName.toLowerCase()} is full` : `Tap to look · double-tap or drag to take${full ? " (your bag is full)" : ""}`}
          </div>
          <button className="dock-tab" style={{ flex: "none", minHeight: 44, padding: "4px 12px" }} onClick={() => { onTakeAll(); setTriedAll(true); }} disabled={items.length === 0}>Take all</button>
        </div>
        {/* A closer look: one fixed box for whatever you tapped in the chest or
            in your bag. Nothing tapped: nothing here. */}
        {seen !== null && items[seen] ? (
          <ItemPeek item={items[seen]} action={<>
            {actionChips("loot", seen)}
            <button className={`chip${teach?.step === "take" && teach.i === seen && !full ? " tutorial-pulse" : ""}`} disabled={full} onClick={() => { onTake(seen); setSeen(null); }}>{full ? "Bag full: drag to swap" : "Take"}</button>
          </>} />
        ) : picked !== null && bag[picked] ? (() => {
          const l = bag[picked];
          const teaching = teach?.step === "equip" && teach.i === picked;
          return (
            <ItemPeek item={l.peek} look={l} action={<>
              {actionChips("bag", picked, teaching)}
              {!teaching && <button className="chip" onClick={() => { onPutBack(picked); setPicked(null); }}>{putLabel}</button>}
            </>} />
          );
        })() : null}

        {/* Your bag */}
        <div className="pixel-font" style={{ fontSize: 17, color: full ? "#ff8a80" : "#c9b48a" }}>🎒 {bagName} {bag.length}/{slots}</div>
        {/* Every bag the same shape (BAG_MAX slots, the ones you haven't got locked: see BagSlots). */}
        {/* (As wide as the chest's grid above, and gilded: yours. The user, 2026-11-26.) */}
        <div className="inv-panel inv-mine" style={{ display: "grid", gridTemplateColumns: `repeat(${BAG_COLS}, minmax(0, 1fr))`, justifyContent: "center", gap: 4 }}>
          {Array.from({ length: Math.max(slots, BAG_MAX) }, (_, i) => {
            if (i >= slots) return <LockedSlot key={i} style={{ aspectRatio: "1" }} />;
            const l = bag[i];
            const up = lifted("bag", i);
            const hot = over === `bag:${i}`;
            return (
              <div key={i} data-drop={`bag:${i}`} className="inv-slot" title={l ? l.name : "Empty"}
                onPointerDown={l ? press({ kind: "bag", i }, l) : undefined} {...(l ? handlers : {})}
                style={{
                  position: "relative", aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", touchAction: "none", cursor: l ? "grab" : "default",
                  ...(l ? { background: `radial-gradient(circle, ${l.glow ?? "rgba(255,255,255,0.05)"} 0%, rgba(0,0,0,0.35) 65%)` } : {}),
                  ...(hot || picked === i ? { borderColor: "#ffd66e", boxShadow: "0 0 12px rgba(255,214,110,0.55)" } : {}),
                  ...(teach?.step === "equip" && teach.i === i && picked !== i && !up ? { animation: "tutorial-pulse 1s ease-in-out infinite" } : {}),
                  opacity: up ? 0.3 : 1,
                }}>
                {l && (l.sprite ? <PixelSprite sprite={l.sprite} scale={4} style={ICON} /> : <span style={{ fontSize: 26 }}>{l.icon}</span>)}
                {l?.count && <StackCount n={l.count} />}
              </div>
            );
          })}
        </div>
        {/* Your creatures: drop gear, a potion, an XP scroll or a Revival Elixir on one. */}
        {(onEquip || onDrink || onDrinkLoot || onGive) && (() => {
          const d = dnd.lifted;
          const u = d && purposeOf(thing(d));
          return <TeamDropRow team={party} over={over} pulse={teach?.step === "equip"}
            ready={d && giver(d.kind, u) ? (c) => takes(u, c) : false} />;
        })()}

        <div className="dock-tabs">
          <button className={`dock-tab${teach?.step === "done" ? " tutorial-pulse" : ""}`} data-active onClick={onClose}>Done</button>
        </div>
      </div>

      {/* What you're dragging, under your finger. */}
      {dnd.ghost}
    </div>
  );
}

// A closer look at one thing: what it is and its stats, with its buttons.
// A fixed frame (PEEK_BODY tall), whatever it shows: a name line and a kind
// line, beside one row of buttons (it scrolls sideways if there are many);
// then the body, cut to fit.
const PEEK_BODY = 84;
const textBody = (t?: string) => <div style={{ fontSize: 14, lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }} title={t}>{t}</div>;
export function ItemPeek({ item, look, action }: { item?: SackItem; look?: SlotLook; action?: React.ReactNode }) {
  const l = look ?? lookOf(item!);
  const gear = item && "gear" in item ? (item.gear as CreatureOrItemDrop) : undefined;
  let kind = "", body: React.ReactNode = null;
  let title = l.name; // (a codex: its kind instead: the move's name is on its tablet below)
  if (!item) { /* (just its name: a bag slot with no closer look) */ }
  else if ("potion" in item) { kind = "potion"; body = textBody(`Heals one creature ${POTIONS[item.potion].heal} HP`); }
  else if ("gear" in item) {
    const g = item.gear as CreatureOrItemDrop;
    // Only weapons and armour have stats: a potion found as an item (left on a
    // floor, say) says what it heals.
    if (g.potion) { kind = "potion"; body = textBody(`Heals one creature ${POTIONS[g.potion].heal} HP`); }
    else if (g.material || g.tool || g.schematic) {
      kind = g.material ? "material" : g.tool ? `${g.rarity} tool` : `${g.rarity} schematic`;
      body = textBody(g.desc);
    } else if (g.stone) {
      kind = "soul stone";
      body = textBody(g.desc);
    } else if (g.scroll) {
      kind = "xp scroll";
      body = textBody(g.desc);
    } else if (g.codexMove) {
      // (Just "Rare codex": its name is on the tablet, who learns it behind the "?": the user, 2026-11-20.)
      title = `${g.rarity[0].toUpperCase()}${g.rarity.slice(1)} codex`;
      body = <CodexMove move={g.codexMove} />;
    } else {
      kind = `${g.rarity} ${g.itemCategory === "armor" && g.armorSlot ? ARMOR_SLOT_INFO[g.armorSlot].name.toLowerCase() : g.itemCategory ?? "item"}`;
      const stats = g.stats as Record<string, number> | undefined;
      // Every stat in a fixed box (0 where it has none), so flicking between
      // pieces of gear only changes the numbers: each defence sits under the
      // attack it guards (Agility, then HP, at the ends). Each box is coloured
      // like that stat's bar in the Items tab. Fixed line heights: two rows of
      // 38px fit PEEK_BODY whatever the font (they were cut off at the bottom).
      const label = Object.fromEntries(GEAR_STATS);
      body = (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
          {STAT_GRID.map((k) => {
            const v = stats?.[k] ?? 0, m = gearStatShown(g, k); // (the box's colour its roll; the number what it adds under New stats)
            const c = getBarColor(v);
            return (
              <span key={k} style={{ minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", padding: "1px 0",
                background: v >= 30 ? `color-mix(in srgb, ${c} 18%, rgba(0,0,0,0.4))` : "rgba(0,0,0,0.35)", border: `2px solid ${v >= 30 ? c : "#3a3326"}` }}>
                <span style={{ fontSize: 12, lineHeight: "14px", height: 14, color: MUTED, whiteSpace: "nowrap" }}><GearStatIcon stat={k} /> {label[k]}</span>
                <b style={{ fontSize: 16, lineHeight: "18px", fontVariantNumeric: "tabular-nums", color: v >= 30 ? c : v ? "white" : MUTED }}>{m.value}{m.value ? m.unit : ""}</b>
              </span>
            );
          })}
        </div>
      );
    }
  }
  return (
    <div className="stone-panel" style={{ padding: "8px 10px", display: "grid", gridTemplateRows: `48px ${PEEK_BODY}px`, gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
          <div title={l.name} style={{ color: l.color, fontSize: 16, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
          {/* Its kind, and its enchantment. */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, height: 26 }}>
            <div title={kind} style={{ visibility: kind ? "visible" : "hidden", flexShrink: 1, minWidth: 0, fontSize: 13, color: MUTED, textTransform: "capitalize", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{kind || "-"}</div>
            {gear && enchantOf(gear) && <EnchantLine item={gear} style={{ fontSize: 13, height: 26, flexShrink: 0, maxWidth: "60%" }} />}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, maxWidth: "62%", overflowX: "auto", flexShrink: 0, whiteSpace: "nowrap" }}>{action}</div>
      </div>
      <div style={{ fontSize: 15, minHeight: 0, overflow: "hidden" }}>{body}</div>
    </div>
  );
}
