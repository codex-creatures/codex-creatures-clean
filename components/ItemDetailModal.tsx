"use client";
// components/ItemDetailModal.tsx
// One item up close: its stats against the most it could roll, its sell
// value (and a Sell button, asking first), and ← → or a swipe to flick
// through the rest. Every part has a fixed height (names and notes are
// clamped to their lines), so flicking between items only changes what's
// written: nothing moves.

import { useEffect, useRef, useState } from "react";
import { isSellableItem } from "@/lib/types";
import { findPrice, isSellableConsumable } from "@/lib/scanReveal";
import type { CreatureOrItemDrop } from "@/lib/types";
import type { Rarity } from "@/lib/items/budgets";
import { RARITY_COLORS, getStatCapForDrop } from "@/lib/items/gameHelpers";
import { ARMOR_META, ARMOR_SLOT_INFO, SET_BONUS } from "@/lib/items/armor";
import { computeSellGold } from "@/lib/items/economy/sell";
import { WEAPON_AFFINITY } from "@/lib/items/ceilings";
import { DAMAGE_TYPE_INFO } from "@/lib/creatures/creatureData";
import { AFFINITY_BONUS, combatRules, damageTypesOn } from "@/lib/combat/engine";
import EnchantLine from "./EnchantLine";
import { MaterialIcon } from "./PixelSprite";
import { MATERIALS, SCHEMATICS, STORAGE_PLANS, STORAGE_TIER, countMaterial, type MaterialKey, type StoragePlan } from "@/lib/items/materials";
import { BOX_CAPS, BOX_NAMES } from "@/lib/items/storage";
import { gearStatShown } from "@/lib/combat/statModel";
import { canEnchant, enchantOf, enchantText, ENCHANTS, ENCHANT_KEYS, type EnchantKey } from "@/lib/items/enchantments";
import { GEM_ESSENCE, gemKey, gemsFor } from "@/lib/items/gems";
import Help from "./Help";

type Props = {
  item: CreatureOrItemDrop;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onClose: () => void;
  items: CreatureOrItemDrop[];
  currentIndex: number;
  onNavigate: (index: number) => void;
  // Selling from here (the Inventory). Without it, only the price shows.
  onSell?: (id: string) => void;
  locked?: boolean; // favourited, packed, or worn and above Rare: not for sale
  wornBy?: string;  // who's wearing it (a worn piece of Rare or less sells, after a second "take it off?": the user, 2026-11-24)
  onRead?: () => void; // an XP scroll: pick who reads it (components/ScrollTargetPicker)
  materials?: Partial<Record<MaterialKey, number>>; // yours, for a schematic's have/need (and your gems)
  onSetGem?: (k: EnchantKey) => CreatureOrItemDrop | null; // set an Enchantment gem in it (lib/items/gems.ts)
};

// How far a finger must travel sideways to flick to the next item.
const SWIPE_PX = 40;

const WEAPON_STATS = [
  { label: "Melee",   key: "melee"   },
  { label: "Ranged",  key: "ranged"  },
  { label: "Magic",   key: "magic"   },
  { label: "Agility", key: "agility" },
  { label: "Health",  key: "hp"      },
];

// Text cut to a number of lines (with …), in a box always that tall.
const clamp = (lines: number, lineHeight: number): React.CSSProperties => ({
  display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight, minHeight: `${lines * lineHeight}em`,
});

const ARMOR_STATS = [
  { label: "Agility",    key: "agility" },
  { label: "Melee Def",  key: "mDef"    },
  { label: "Ranged Def", key: "rDef"    },
  { label: "Magic Def",  key: "magDef"  },
  { label: "Health",     key: "hp"      },
];

export function getBarColor(value: number): string {
  if (value >= 90) return "#f5c542";               // gold
  if (value >= 70) return "#a855f7";               // purple
  if (value >= 50) return "#4ea1ff";               // blue
  if (value >= 30) return "#22c55e";               // green
  return "rgba(255,255,255,0.25)";                 // grey
}

// shown: under the New stats test, what the piece adds ("+12%"), in place of its roll out of the cap (the bar stays its roll).
function StatBar({ label, value, cap, shown }: { label: string; value: number; cap: number; shown?: string }) {
  const pct = cap > 0 ? Math.min(100, Math.round((value / cap) * 100)) : 0;
  const barColor = getBarColor(value);

  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4, opacity: 0.9 }}>
        <span>{label}</span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          <b style={{ color: value >= 70 ? barColor : "white" }}>{shown ?? value}</b>
          {shown === undefined && <span style={{ opacity: 0.45 }}> / {cap}</span>}
        </span>
      </div>
      <div style={{ height: 8, background: "rgba(255,255,255,0.08)", borderRadius: 999, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: barColor, borderRadius: 999, transition: "width 0.3s ease" }} />
      </div>
    </div>
  );
}

const sellBox: React.CSSProperties = {
  flex: 1, display: "flex", alignItems: "center", background: "rgba(245,197,66,0.07)", border: "1px solid rgba(245,197,66,0.2)", borderRadius: 10,
};
const sellBtn: React.CSSProperties = {
  borderRadius: 10, border: "1px solid rgba(245,197,66,0.4)", background: "rgba(245,197,66,0.07)", color: "white", fontWeight: 700, fontSize: 15, cursor: "pointer",
};

function RarityBadge({ rarity }: { rarity: Rarity }) {
  const c = RARITY_COLORS[rarity];
  return (
    <span style={{ display: "inline-block", padding: "2px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: c.text, border: `1px solid ${c.border}`, background: c.glow }}>
      {rarity}
    </span>
  );
}

// The gems that fit an item (its kind's seven), opened from the gem button by its enchantment line: how many of
// each you hold, and Set (tap twice: the second sets it, for the gem and an Essence crystal). A fixed list, so
// it never changes shape: one you don't hold, or the item's own enchantment, is greyed out.
function GemPicker({ item, materials, onSet, onClose }: {
  item: CreatureOrItemDrop; materials: Partial<Record<MaterialKey, number>>; onSet: (k: EnchantKey) => void; onClose: () => void;
}) {
  const [armed, setArmed] = useState<EnchantKey | null>(null);
  const slot = item.itemCategory === "weapon" ? "weapon" : "armor";
  const usable = new Set(gemsFor(item, materials));
  const essence = countMaterial(materials, "essence");
  const was = enchantOf(item);
  return (
    <div onClick={(e) => { e.stopPropagation(); onClose(); }} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 5, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: 14, paddingTop: 60 }}>
      <div onClick={(e) => e.stopPropagation()} className="stone-panel" style={{ width: "100%", padding: 14, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <b className="pixel-font" style={{ color: "#f1d9a0", fontSize: 15 }}>Enchantment gems</b>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Help title="Enchantment gems" label="About Enchantment gems">
              <p>Only barcodes hold them. Set one into a Rare or better {slot === "weapon" ? "weapon" : "armour piece"} for the gem and {GEM_ESSENCE} Essence crystal: it takes that enchantment at its rarity&apos;s strength, in place of the one it had.</p>
              <p>The Enchantress takes spare gems for Essence crystals.</p>
            </Help>
            <button onClick={onClose} aria-label="Close" style={{ background: "transparent", border: "none", color: "rgba(255,255,255,0.5)", fontSize: 20, cursor: "pointer", minWidth: 44, minHeight: 44 }}>✕</button>
          </span>
        </div>
        {ENCHANT_KEYS.filter((k) => ENCHANTS[k].on === slot).map((k) => {
          const have = countMaterial(materials, gemKey(k));
          const can = usable.has(k) && essence >= GEM_ESSENCE;
          const on = armed === k;
          return (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 8, opacity: usable.has(k) ? 1 : 0.45 }}>
              <span title={enchantText(k, item.rarity)} style={{ flex: 1, minWidth: 0, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                <MaterialIcon k={gemKey(k)} /> <b className="enchant-line">{ENCHANTS[k].name}</b> <span style={{ opacity: 0.6 }}>×{have}</span>
              </span>
              <button className="chip" disabled={!can} onClick={() => { if (!on) { setArmed(k); return; } setArmed(null); onSet(k); }}
                style={{ minHeight: 44, width: 132, flexShrink: 0, justifyContent: "center", whiteSpace: "nowrap", overflow: "hidden", background: on ? "#6e1f18" : undefined }}>
                {k === was ? "Has it" : on ? (was ? `Replace ${ENCHANTS[was].name}?` : "Set?") : <>Set <MaterialIcon k="essence" />{GEM_ESSENCE}</>}
              </button>
            </div>
          );
        })}
        <p style={{ margin: 0, fontSize: 12, opacity: 0.6 }}>You have {essence} Essence {essence === 1 ? "crystal" : "crystals"}.</p>
      </div>
    </div>
  );
}

export default function ItemDetailModal({ item, isFavorite, onToggleFavorite, onClose, items, currentIndex, onNavigate, onSell, locked, wornBy, onRead, materials, onSetGem }: Props) {
  // The gem list open (for this item: flicking to another closes it).
  const [gemListFor, setGemListFor] = useState<string | null>(null);
  const gemsOpen = gemListFor === item.id;
  const gemmable = !!onSetGem && !!materials && canEnchant(item);
  // "Sell for …?" waiting for a yes (then, worn, "take it off?"). Flicking to another item cancels it.
  const [confirmFor, setConfirmFor] = useState<{ id: string; step: 1 | 2 } | null>(null);
  const confirming = confirmFor?.id === item.id ? confirmFor.step : 0;
  const setConfirming = (step: 0 | 1 | 2) => setConfirmFor(step ? { id: item.id, step } : null);
  // Gear shows its stat bars; a schematic what it builds and costs; anything else (a potion, a Revival Elixir,
  // a scroll, a tool) just its words (the user, 2026-11-24: they showed empty stat bars).
  const gear = item.itemCategory === "weapon" || item.itemCategory === "armor";
  const plan = item.schematic ? SCHEMATICS[item.schematic] : undefined;
  const storageTo = item.schematic && item.schematic in STORAGE_PLANS ? BOX_CAPS[STORAGE_TIER[item.schematic as StoragePlan]] : undefined;
  const touch = useRef<{ x: number; y: number } | null>(null);
  const stats = item.stats ?? {};
  const statDefs = item.itemCategory === "armor" ? ARMOR_STATS : WEAPON_STATS;
  const sellValue = isSellableConsumable(item) ? findPrice(item, () => 0) : item.itemCategory !== "material"
    ? computeSellGold({ drop: item as any, getStatCapForDrop: (d: any, k: string) => getStatCapForDrop(d, k) ?? 0 })
    : 0;
  const rarityColor = RARITY_COLORS[item.rarity]?.text ?? "white";
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < items.length - 1;

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "ArrowLeft" && hasPrev) onNavigate(currentIndex - 1);
      if (e.key === "ArrowRight" && hasNext) onNavigate(currentIndex + 1);
      if (e.key === "Escape") { e.preventDefault(); onClose(); } // (so it doesn't also go back a page)
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [currentIndex, hasPrev, hasNext, onNavigate, onClose]);

  return (
    // (Its padding clears a phone's status bar: the backdrop covers the whole screen, the notch's strip too, so a
    // window centred in it slid its top under the status bar, cutting off the name: the user, 2026-12-03.)
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 20, paddingTop: "calc(env(safe-area-inset-top, 0px) + 20px)" }}>
      {/* A fixed frame (the stone panel, like the creature window): the same
          size for every item, so flicking through them changes only what's inside. */}
      <div onClick={(e) => e.stopPropagation()} className="modal-panel stone-panel"
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          const t = touch.current;
          touch.current = null;
          if (!t) return;
          const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
          // Sideways only (the panel scrolls up and down).
          if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          if (dx < 0 && hasNext) onNavigate(currentIndex + 1);
          if (dx > 0 && hasPrev) onNavigate(currentIndex - 1);
        }} style={{ borderColor: "#12131a", boxShadow: `inset 3px 3px 0 #3a3e4b, inset -3px -3px 0 #181a21, 0 0 0 2px ${RARITY_COLORS[item.rarity].border}, 0 0 40px ${RARITY_COLORS[item.rarity].glow}`, padding: 20, width: "100%", maxWidth: 440, height: "min(92cqh, 100%)", boxSizing: "border-box", overflowY: "auto", position: "relative" }}>

        <button onClick={onClose} style={{ position: "absolute", top: 14, right: 14, background: "transparent", border: "none", color: "rgba(255,255,255,0.4)", fontSize: 20, cursor: "pointer", lineHeight: 1, padding: 4 }}>✕</button>

        <div style={{ marginBottom: 20, paddingRight: 24, paddingTop: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <RarityBadge rarity={item.rarity} />
            <span style={{ fontSize: 12, opacity: 0.45, textTransform: "capitalize" }}>{item.itemCategory === "armor" && item.armorSlot ? `armour · ${ARMOR_SLOT_INFO[item.armorSlot].name}` : item.itemCategory}</span>
          </div>
          <h2 className="pixel-font" title={item.name} style={{ margin: 0, fontSize: 24, fontWeight: 600, color: rarityColor, ...clamp(2, 1.2) }}>{item.name}</h2>
          {/* Its note, two lines (empty or not). */}
          <p title={item.desc} style={{ margin: "8px 0 0", fontSize: 13, opacity: 0.55, fontStyle: "italic", ...clamp(2, 1.4) }}>{item.desc}</p>
          {/* What it's good for: a weapon's damage type, or an armour piece's set
              bonus. The same height either way (and when there's neither); none for a weapon while damage
              types are off (the user, 2026-12-03: it left a big empty gap under every weapon's note). */}
          {(item.itemCategory !== "weapon" || damageTypesOn()) && <div style={{ marginTop: 10, height: 70 }}>
            {damageTypesOn() && item.itemCategory === "weapon" && item.itemKey && WEAPON_AFFINITY[item.itemKey] ? (
              <p style={{ margin: 0, fontSize: 13, color: DAMAGE_TYPE_INFO[WEAPON_AFFINITY[item.itemKey]].color, ...clamp(3, 1.4) }}>
                {DAMAGE_TYPE_INFO[WEAPON_AFFINITY[item.itemKey]].icon} Strong in {DAMAGE_TYPE_INFO[WEAPON_AFFINITY[item.itemKey]].name}: {DAMAGE_TYPE_INFO[WEAPON_AFFINITY[item.itemKey]].name} moves do +{Math.round(AFFINITY_BONUS * 100)}% damage with it.
              </p>
            ) : item.armorKey ? (
              <div title={`Wear the ${ARMOR_META[item.armorKey].name} helmet, chest and legs`}
                style={{ height: "100%", boxSizing: "border-box", padding: "6px 10px", fontSize: 12, background: "rgba(255,214,110,0.06)", border: "1px solid rgba(241,217,160,0.25)", borderRadius: 8, color: "#f1d9a0" }}>
                <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: 1.4 }}>
                  <b>Set bonus — {SET_BONUS[item.armorKey].name}</b> <span style={{ opacity: 0.6 }}>(full {ARMOR_META[item.armorKey].name} set)</span>
                </div>
                <div style={{ opacity: 0.85, ...clamp(2, 1.4) }}>{SET_BONUS[item.armorKey].text}</div>
              </div>
            ) : null}
          </div>}
          {/* Its enchantment, if any (the line keeps its place either way), and the gem button (Rare+ gear: kept in
              place, hidden, on anything else, so nothing below moves). */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, height: 44 }}>
            <EnchantLine item={item} style={{ fontSize: 14, flex: 1 }} />
            <button className="chip" onClick={() => setGemListFor(item.id)} aria-label="Enchantment gems" title="Enchantment gems"
              style={{ minWidth: 44, minHeight: 44, justifyContent: "center", flexShrink: 0, visibility: gemmable ? "visible" : "hidden" }}>
              {/* (A gem that fits: one of yours, else greyed out.) */}
              {materials && gemsFor(item, materials).length > 0 ? <MaterialIcon k={gemKey(gemsFor(item, materials)[0])} />
                : <span style={{ opacity: 0.4 }}><MaterialIcon k={item.itemCategory === "armor" ? "gem_stalwart" : "gem_keen"} /></span>}
            </button>
          </div>
        </div>

        <div style={{ height: 1, background: "rgba(255,255,255,0.07)", marginBottom: 20 }} />

        {gear && <>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, opacity: 0.4, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 12 }}>Stats</div>
            {statDefs.map(({ label, key }) => {
              const value = (stats as any)[key] ?? 0;
              const cap   = getStatCapForDrop(item as any, key) ?? 0;
              const m = combatRules().divideK ? gearStatShown(item, key) : undefined;
              return <StatBar key={key} label={label} value={value} cap={cap} shown={m ? `+${m.value}${m.unit}` : undefined} />;
            })}
          </div>

          <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
            {[
              { label: "0–29",  color: "rgba(255,255,255,0.25)" },
              { label: "30–49", color: "#22c55e" },
              { label: "50–69", color: "#4ea1ff" },
              { label: "70–89", color: "#a855f7" },
              { label: "90+",   color: "#f5c542" },
            ].map(({ label, color }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, opacity: 0.6 }}>
                <div style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
                {label}
              </div>
            ))}
          </div>

          <div style={{ height: 1, background: "rgba(255,255,255,0.07)", marginBottom: 20 }} />
        </>}

        {/* A schematic: what it builds (a box: its size now and after) and each material it takes, have/need
            when your materials are to hand, else just the need. Built where it goes (the Storehouse, the cage…). */}
        {plan && item.schematic && <>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, opacity: 0.4, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 12 }}>Builds</div>
            <div style={{ fontSize: 14, color: "#f1d9a0", marginBottom: 10 }}>
              {storageTo !== undefined ? `Your ${BOX_NAMES[STORAGE_PLANS[item.schematic as StoragePlan]]} box: up to ${storageTo}` : plan.desc.replace(/^Plans (for|to) /, "")}
            </div>
            <div style={{ fontSize: 11, opacity: 0.4, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>Costs</div>
            <div style={{ display: "grid", gap: 6 }}>
              {(Object.entries(plan.cost) as [MaterialKey, number][]).map(([k, n]) => {
                const have = materials ? countMaterial(materials, k) : undefined;
                return (
                  <div key={k} className="pixel-font" style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: have === undefined ? "#d8d4c8" : have >= n ? "#5ee08a" : "#ff8a80" }}>
                    <span><MaterialIcon k={k} /> {MATERIALS[k].name}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>{have === undefined ? n : `${have}/${n}`}</span>
                  </div>
                );
              })}
              {(plan.gold ?? 0) > 0 && <div className="pixel-font" style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#d8d4c8" }}><span>🪙 Gold</span><span>{plan.gold!.toLocaleString()}</span></div>}
            </div>
          </div>
          <div style={{ height: 1, background: "rgba(255,255,255,0.07)", marginBottom: 20 }} />
        </>}

        {/* (Kept in place, hidden, for things that don't sell: so nothing below moves.) */}
        {/* Sell: tap, then Yes. The box is the same height whichever it shows. */}
        <div style={{ display: "flex", gap: 8, alignItems: "stretch", height: 48, marginBottom: 20,
          visibility: isSellableItem(item) || isSellableConsumable(item) ? "visible" : "hidden" }}>
          {!onSell ? (
            <div style={{ ...sellBox, justifyContent: "space-between", padding: "0 14px" }}>
              <span style={{ fontSize: 14, opacity: 0.7 }}>Sell value</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: "#f5c542" }}>{sellValue.toLocaleString()}g</span>
            </div>
          ) : confirming ? <>
            {/* Worn: a second question names who wears it before it comes off (the user, 2026-11-24). */}
            <div style={{ ...sellBox, flex: 2, justifyContent: "center", fontSize: 14, color: "#f5c542", fontWeight: 700, textAlign: "center", lineHeight: 1.2 }}>
              {confirming === 2 ? `It's on ${wornBy}. Take it off and sell?` : `Sell for ${sellValue.toLocaleString()}g?`}
            </div>
            <button onClick={() => setConfirming(0)} style={{ ...sellBtn, flex: 1 }}>No</button>
            <button onClick={() => { if (wornBy && confirming === 1) { setConfirming(2); return; } setConfirming(0); onSell(item.id); }}
              style={{ ...sellBtn, flex: 1, background: "#f5c542", color: "#1a1a1a", border: "none" }}>Yes</button>
          </> : (
            <button onClick={() => setConfirming(1)} disabled={locked}
              title={locked ? "Favourited or packed pieces, and worn gear above Rare, can't be sold" : wornBy ? `Worn by ${wornBy}: it would come off` : undefined}
              style={{ ...sellBtn, flex: 1, opacity: locked ? 0.4 : 1, cursor: locked ? "not-allowed" : "pointer" }}>
              {locked ? "🔒 Can't sell" : <>Sell · <span style={{ color: "#f5c542" }}>{sellValue.toLocaleString()}g</span>{wornBy ? <span style={{ fontSize: 12, opacity: 0.7 }}> (worn)</span> : null}</>}
            </button>
          )}
        </div>

        {/* (A scroll's Read sits beside Favourite, in the same row: nothing below moves.) */}
        <div style={{ display: "flex", gap: 10 }}>
          {item.scroll && onRead && (
            <button className="pixel-btn" onClick={onRead} style={{ flex: 1, minHeight: 44 }}>📜 Read</button>
          )}
          <button onClick={() => onToggleFavorite(item.id)} style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: isFavorite ? "1px solid rgba(245,197,66,0.6)" : "1px solid rgba(255,255,255,0.15)", background: isFavorite ? "rgba(245,197,66,0.12)" : "transparent", color: isFavorite ? "#f5c542" : "rgba(255,255,255,0.7)", cursor: "pointer", fontWeight: 600, fontSize: 14, transition: "all 0.15s" }}>
            {isFavorite ? "★ Favorited — protected from selling" : "☆ Add to Favourites"}
          </button>
        </div>

        {/* Kept in place (hidden) with only one item, so nothing above it moves. */}
        {(
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 20, paddingTop: 16, borderTop: "1px solid rgba(255,255,255,0.07)", visibility: items.length > 1 ? "visible" : "hidden" }}>
            <button onClick={() => hasPrev && onNavigate(currentIndex - 1)} disabled={!hasPrev} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)", background: "transparent", color: hasPrev ? "white" : "rgba(255,255,255,0.2)", cursor: hasPrev ? "pointer" : "not-allowed", fontSize: 18, lineHeight: 1 }}>←</button>
            <span style={{ fontSize: 12, opacity: 0.4 }}>{currentIndex + 1} / {items.length}</span>
            <button onClick={() => hasNext && onNavigate(currentIndex + 1)} disabled={!hasNext} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)", background: "transparent", color: hasNext ? "white" : "rgba(255,255,255,0.2)", cursor: hasNext ? "pointer" : "not-allowed", fontSize: 18, lineHeight: 1 }}>→</button>
          </div>
        )}

        {gemsOpen && materials && onSetGem && (
          <GemPicker item={item} materials={materials} onClose={() => setGemListFor(null)} onSet={(k) => { onSetGem(k); setGemListFor(null); }} />
        )}
      </div>
    </div>
  );
}