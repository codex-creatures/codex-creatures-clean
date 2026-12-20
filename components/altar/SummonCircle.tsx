"use client";
// components/altar/SummonCircle.tsx
// Spirit Summon (the user, 2026-12-21: "it looks like you are committing to summoning a card before you get to review your
// collection"; made to match the ascension ritual, components/AscendRitual.tsx). Over the altar's soul fire:
// - the summoning circle: rune rings, three card places round the spirit to be, each joined to it by a thread of light
//   once a card's in; the spirit takes the creature's shape as its cards go in, faint for a fresh roll, whole when ★ keeps
//   one card's creature;
// - what comes out: the creature, and whether it's a kept card's or a fresh roll;
// - the inspect panel: whichever card you tapped, in full (its soul stone, birth rolls and moves), with the buttons to place
//   it, keep it or take it out;
// - the tray: every card you hold, its kind's count on it, in a row you swipe sideways; drag one up into the circle.
// Nothing's picked for you (a card you could summon, tapped in the Pit or the Storehouse, comes here with its kind's first 3
// in the circle, that card among them and in view: /altar?summon=<id>&card=<id>).
// Fixed structure: the circle, the strip, the panel and the tray stay put; only what's in them changes.

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CreatureOrItemDrop } from "@/lib/types";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import { defaultMoveNames, findCreatureTemplate, moveOf, type CreatureProficiency, type CreatureTemplate } from "@/lib/creatures/creatureData";
import { rollsOf } from "@/lib/creatures/levels";
import { CARDS_TO_SUMMON } from "@/lib/creatures/summon";
import { SOUL_STONES } from "@/lib/creatures/soulStones";
import { StoneIcon } from "../PixelSprite";
import { CreatureArt } from "../CreaturePortrait";
import { CardFace } from "../CardGallery";
import { Runes, useDrag, type DragHandlers } from "../AscendRitual";
import SummonShow from "../SummonShow";

const MUTED = "rgba(255,255,255,0.55)";
const GOLD = "#f1d9a0";
const STAR = "#ffd66e";
const SPIRIT = "#7fd8ff"; // Spirit Summon's colour, till a kind's in the circle
// Where the cards sit round the middle (degrees; 0 = right, 90 = down): one above, two below.
const RING = [270, 150, 30];
const RING_R = 33;
const SHORT: Record<string, string> = { atk: "Mel", rng: "Rng", mag: "Mag", agil: "Agi", mdef: "MDef", rdef: "RDef", magdef: "MgDef", hp: "HP" };

const kindOf = (c: CreatureOrItemDrop) => c.creatureId ?? c.name;
const templateOf = (c: CreatureOrItemDrop) => findCreatureTemplate(c.creatureId, c.name);
const at = (a: number) => ({ x: 50 + RING_R * Math.cos((a * Math.PI) / 180), y: 50 + RING_R * Math.sin((a * Math.PI) / 180) });

export default function SummonCircle({ cards, start, startCard, onSummon, top }: {
  cards: CreatureOrItemDrop[]; // every card you hold
  start?: string | null;       // a kind to set in the circle as it opens (?summon=<id>)
  startCard?: string | null;   // the card tapped to come here (&card=<id>): one of those set in, and in view
  onSummon: (cardIds: string[], keepId: string | null) => CreatureOrItemDrop;
  top?: React.ReactNode;       // the header row's back button, title and "?"
}) {
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of cards) m.set(kindOf(c), (m.get(kindOf(c)) ?? 0) + 1);
    return m;
  }, [cards]);

  const [placedIds, setPlaced] = useState<(string | null)[]>(() => {
    const own = start ? cards.filter((c) => kindOf(c) === start) : [];
    const tapped = own.find((c) => c.id === startCard);
    const first = (tapped ? [tapped, ...own.filter((c) => c !== tapped)] : own).slice(0, CARDS_TO_SUMMON).map((c) => c.id);
    return Array.from({ length: CARDS_TO_SUMMON }, (_, i) => first[i] ?? null);
  });
  const [keptPick, setKeepId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(() => (startCard && cards.some((c) => c.id === startCard) ? startCard : null));
  const [show, setShow] = useState<{ used: CreatureOrItemDrop[]; result: CreatureOrItemDrop } | null>(null);

  // A card gone (summoned, or sold elsewhere) is out of its place.
  const placed = placedIds.map((id) => (id && byId.has(id) ? id : null));
  const keepId = keptPick && placed.includes(keptPick) ? keptPick : null;

  const inCircle = placed.flatMap((id) => (id && byId.get(id) ? [byId.get(id)!] : []));
  const kind = inCircle[0] ? kindOf(inCircle[0]) : null;
  const t = inCircle[0] ? templateOf(inCircle[0]) : undefined;
  const kept = keepId ? byId.get(keepId) : undefined;
  const focus = focusId ? byId.get(focusId) : undefined;
  const ready = !!t && inCircle.length === CARDS_TO_SUMMON;
  const glow = t ? RARITY_COLORS[t.rarity].text : SPIRIT;
  const problem = !kind ? `Place ${CARDS_TO_SUMMON} cards of a creature`
    : !ready ? `Needs ${CARDS_TO_SUMMON - inCircle.length} more ${t?.name ?? "card"}` : null;
  // Why a card can't go in (null: it can).
  const reasonFor = (c: CreatureOrItemDrop) => (kind && kindOf(c) !== kind ? "Another kind" : null);

  function place(id: string, slot: number | "auto") {
    const c = byId.get(id);
    if (!c || reasonFor(c)) return;
    if (slot === "auto") slot = placed.indexOf(null);
    if (slot < 0 || slot >= CARDS_TO_SUMMON) return;
    setPlaced(placed.map((o, i) => (i === slot ? id : o === id ? null : o)));
    setFocusId(id);
  }
  function takeOut(id: string) {
    setPlaced(placed.map((o) => (o === id ? null : o)));
    if (keepId === id) setKeepId(null);
  }
  function clearAll() {
    setPlaced(Array(CARDS_TO_SUMMON).fill(null));
    setKeepId(null);
  }
  // Another kind's card, looked at with one in the circle: start again with it.
  function swapTo(id: string) {
    setPlaced([id, ...Array(CARDS_TO_SUMMON - 1).fill(null)]);
    setKeepId(null);
    setFocusId(id);
  }
  function summon() {
    if (!ready) return;
    const ids = inCircle.map((c) => c.id);
    const result = onSummon(ids, kept ? kept.id : null);
    setShow({ used: inCircle, result });
    clearAll();
    setFocusId(null);
  }

  const drag = useDrag((id, slot) => place(id, slot === "kept" ? "auto" : slot));

  // The tray: the kind in the circle first; then the kinds you could summon now (most cards first), then the rest.
  const tray = useMemo(() => {
    const rank = (c: CreatureOrItemDrop) => (kind ? (kindOf(c) === kind ? 0 : 2) : (counts.get(kindOf(c)) ?? 0) >= CARDS_TO_SUMMON ? 0 : 1);
    return [...cards].sort((a, b) => rank(a) - rank(b) || (counts.get(kindOf(b)) ?? 0) - (counts.get(kindOf(a)) ?? 0) || a.name.localeCompare(b.name));
  }, [cards, counts, kind]);

  if (show) {
    const st = templateOf(show.result)!;
    return <SummonShow t={st} cards={show.used} result={show.result} onDone={() => setShow(null)} extra={<Born c={show.result} t={st} />} />;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 8px 2px" }}>{top}</div>

      {/* The summoning circle. */}
      <div data-circle style={{ position: "relative", flex: "1 1 0", minHeight: 150, display: "flex", alignItems: "center", justifyContent: "center",
        outline: drag.held ? `2px dashed ${glow}66` : "none", outlineOffset: -4, borderRadius: 12 }}>
        <div style={{ position: "relative", height: "min(100%, 82cqw)", aspectRatio: "1" }}>
          <Runes color={glow} lit={ready} />
          <svg viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}>
            {/* The triangle the three cards make, faint, and a thread of light from each card in. */}
            <polygon points={RING.map((a) => `${at(a).x},${at(a).y}`).join(" ")} fill="none" stroke={glow} strokeWidth="0.4" opacity="0.35" />
            {RING.map((a, i) => placed[i] && (
              <line key={i} x1={at(a).x} y1={at(a).y} x2="50" y2="50" className="summon-thread"
                stroke={placed[i] === keepId ? STAR : glow} strokeWidth="0.9" strokeDasharray="2 1.5" opacity="0.85" style={{ filter: `drop-shadow(0 0 2px ${glow})` }} />
            ))}
          </svg>
          <Spirit t={t} kept={kept} ready={ready} glow={glow} filled={inCircle.length} />
          {RING.map((a, i) => (
            <CardSlot key={i} c={placed[i] ? byId.get(placed[i]!) : undefined} slot={i} {...at(a)} glow={glow}
              kept={!!placed[i] && placed[i] === keepId} focused={!!placed[i] && focusId === placed[i]}
              onTap={() => placed[i] && setFocusId(placed[i])} over={drag.over} />
          ))}
        </div>
      </div>

      {/* What comes out. */}
      <Becomes t={t} kept={kept} ready={ready} count={inCircle.length} glow={glow} />

      {/* The card you tapped, in full. */}
      <Inspect c={focus} count={focus ? counts.get(kindOf(focus)) ?? 0 : 0}
        role={!focus ? "loose" : placed.includes(focus.id) ? (focus.id === keepId ? "kept" : "placed") : "loose"}
        reason={focus ? reasonFor(focus) : null} full={inCircle.length >= CARDS_TO_SUMMON}
        onPlace={() => focus && place(focus.id, "auto")} onSwap={() => focus && swapTo(focus.id)}
        onKeep={() => focus && setKeepId(keepId === focus.id ? null : focus.id)} onTakeOut={() => focus && takeOut(focus.id)} />

      {/* Your cards: swipe along, drag one up. */}
      <div style={{ display: "flex", gap: 8, overflowX: "auto", overflowY: "hidden", padding: "8px 8px 6px", touchAction: "pan-x", flexShrink: 0, minHeight: 128, boxSizing: "border-box",
        background: "linear-gradient(to bottom, rgba(4,5,9,0.2), rgba(4,5,9,0.85))" }}>
        {tray.length === 0 && <p style={{ margin: 8, fontSize: 14, color: MUTED }}>No creature cards yet. <Link href="/scan" style={{ color: "white", textDecoration: "underline" }}>Scan</Link> barcodes for them.</p>}
        {tray.map((c, i) => {
          const isIn = placed.includes(c.id);
          const why = isIn ? null : reasonFor(c);
          // (A small gap between kinds, so a stack reads as one.)
          const newKind = i > 0 && kindOf(tray[i - 1]) !== kindOf(c);
          return <TrayCard key={c.id} c={c} count={counts.get(kindOf(c)) ?? 0} placed={isIn} kept={c.id === keepId} why={why} focused={focusId === c.id} gap={newKind}
            onTap={() => setFocusId(c.id)} handlers={why || isIn ? undefined : drag.handlers(c)} />;
        })}
      </div>

      {/* The summoning. */}
      <div style={{ display: "flex", gap: 6, padding: "6px 8px 8px", flexShrink: 0, background: "rgba(4,5,9,0.85)" }}>
        <button className="dock-tab" onClick={clearAll} disabled={!kind} style={{ padding: "0 14px" }}>Clear</button>
        <button className="pixel-btn" disabled={!ready} onClick={summon}
          style={{ flex: 1, minHeight: 48, fontSize: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", boxShadow: ready ? `0 0 18px ${glow}aa` : undefined }}>
          {problem ?? (kept ? `✨ Summon this ${t!.name}` : `✨ Summon a fresh ${t!.name}`)}
        </button>
      </div>

      {drag.ghost}
    </div>
  );
}

// The spirit to be, in the middle: an empty breathing ring; then the creature's shape, faint while its cards gather and
// for a fresh roll (a "?" over it), whole when ★ keeps one card's creature.
function Spirit({ t, kept, ready, glow, filled }: { t?: CreatureTemplate; kept?: CreatureOrItemDrop; ready: boolean; glow: string; filled: number }) {
  const size = 34;
  const strength = !t ? 0 : kept ? 1 : 0.2 + 0.12 * filled;
  return (
    <div className={ready ? "summon-spirit ready" : t ? "summon-spirit" : "summon-spirit ritual-slot-empty"} aria-label={t ? `${t.name}: ${kept ? "the kept card's" : "a fresh roll"}` : "The spirit to summon"}
      style={{ position: "absolute", left: `${50 - size / 2}%`, top: `${50 - size / 2}%`, width: `${size}%`, height: `${size}%`, borderRadius: "50%", pointerEvents: "none",
        border: `${t ? 3 : 2}px ${t ? "solid" : "dashed"} ${kept ? STAR : glow}`, color: glow,
        background: `radial-gradient(circle, ${glow}${t ? "40" : "14"} 0%, #0b0e14ee 72%)`, boxShadow: t ? `0 0 ${ready ? 28 : 14}px ${kept ? STAR : glow}aa` : undefined,
        display: "flex", alignItems: "center", justifyContent: "center", transition: "box-shadow 0.3s" }}>
      {t ? <>
        <span style={{ position: "absolute", inset: "8%", opacity: strength, filter: kept ? undefined : `brightness(1.6) drop-shadow(0 0 6px ${glow})`, transition: "opacity 0.4s" }}>
          <CreatureArt creatureId={kept?.creatureId ?? t.id} title={t.name} variant={kept?.variant} />
        </span>
        {!kept && <span className="pixel-font" style={{ position: "relative", fontSize: "clamp(28px, 10cqw, 44px)", color: "white", textShadow: `0 0 3px #000, 0 0 3px #000, 0 0 12px ${glow}` }}>?</span>}
        <span className="pixel-font" style={{ position: "absolute", left: "50%", bottom: -10, transform: "translateX(-50%)", fontSize: 11, whiteSpace: "nowrap", padding: "1px 6px",
          color: kept ? STAR : GOLD, background: "#0b0e14", border: `1px solid ${kept ? STAR : glow}99`, borderRadius: 8 }}>{kept ? "★ kept" : "fresh roll"}</span>
      </> : <span className="pixel-font" style={{ fontSize: 12, textAlign: "center" }}>Summon</span>}
    </div>
  );
}

// A card's place in the circle: the card, or a breathing empty outline.
function CardSlot({ c, slot, x, y, glow, kept, focused, onTap, over }: {
  c?: CreatureOrItemDrop; slot: number; x: number; y: number; glow: string; kept: boolean; focused: boolean; onTap: () => void; over: string | null;
}) {
  const w = 20, h = w * 1.4;
  const t = c && templateOf(c);
  const hot = over === String(slot);
  const ring = hot ? "#fff" : kept ? STAR : focused ? GOLD : glow;
  return (
    <button data-slot={String(slot)} onClick={onTap} aria-label={c ? `${c.name} card in the circle${kept ? ", kept" : ""}` : "Card place"}
      className={c ? undefined : "ritual-slot-empty"}
      style={{ position: "absolute", left: `${x - w / 2}%`, top: `${y - h / 2}%`, width: `${w}%`, height: `${h}%`, padding: 0, cursor: "pointer", overflow: "visible",
        background: c ? "none" : "rgba(6,10,14,0.6)", border: c ? "none" : `2px dashed ${ring}`, color: glow, font: "inherit",
        boxShadow: hot ? "0 0 14px #fff" : undefined }}>
      {c && t ? (
        <span key={c.id} className="summon-card-in" style={{ position: "absolute", inset: 0, display: "block" }}>
          <CardFace t={t} creatureId={c.creatureId ?? t.id} soulStone={c.soulStone} variant={c.variant} mini />
          <span aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", borderRadius: 4, boxShadow: `0 0 ${kept ? 14 : 9}px ${kept ? 4 : 2}px ${ring}${kept ? "" : "99"}` }} />
          <span className="pixel-font" style={{ position: "absolute", left: "50%", top: -9, transform: "translateX(-50%)", fontSize: 12, color: STAR, padding: "0 5px",
            background: "#0b0e14", border: `1px solid ${STAR}99`, borderRadius: 8, visibility: kept ? "visible" : "hidden" }}>★</span>
        </span>
      ) : <span className="pixel-font" style={{ fontSize: 10 }}>Card</span>}
    </button>
  );
}

// What comes out: always two lines.
function Becomes({ t, kept, ready, count, glow }: { t?: CreatureTemplate; kept?: CreatureOrItemDrop; ready: boolean; count: number; glow: string }) {
  const line: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textAlign: "center", height: 18, lineHeight: "18px" };
  const [a, b]: [React.ReactNode, React.ReactNode] = !t
    ? [<span key="a" style={{ color: SPIRIT }}>Drag {CARDS_TO_SUMMON} cards of a creature into the circle</span>, "or tap one below to look at it first"]
    : !ready
      ? [<span key="a" style={{ color: glow }}>{t.name} · {count}/{CARDS_TO_SUMMON} cards</span>, `Place ${CARDS_TO_SUMMON - count} more of its cards`]
      : kept
        ? [<span key="a"><span style={{ color: STAR }}>★ </span><span style={{ color: glow }}>This {t.name}, exactly as on its card</span></span>, "Its rolls, moves and soul stone · the 3 cards are used up"]
        : [<span key="a" style={{ color: glow }}>A fresh {t.name}</span>, "New rolls, moves and soul stone · ★ a card to keep it instead"];
  return (
    <div style={{ padding: "4px 10px", margin: "0 8px", flexShrink: 0, position: "relative", zIndex: 1, background: "linear-gradient(to bottom, rgba(4,5,9,0.55), rgba(4,5,9,0.88))" }}>
      <div className="pixel-font" style={{ ...line, fontSize: 14, textShadow: "0 0 3px #000, 0 0 3px #000" }}>{a}</div>
      <div style={{ ...line, fontSize: 12, color: MUTED, textShadow: "0 0 3px #000" }}>{b}</div>
    </div>
  );
}

// A card's soul stone, birth rolls and moves: one line each (the inspect panel, and what came out).
function Lines({ c, t, row }: { c: CreatureOrItemDrop; t: CreatureTemplate; row: React.CSSProperties }) {
  const stone = c.soulStone ? SOUL_STONES[c.soulStone] : undefined;
  const rolls = rollsOf(t, c.proficiency);
  const rolled = (Object.keys(SHORT) as (keyof CreatureProficiency)[]).filter((k) => rolls[k] !== 0);
  const own = defaultMoveNames(t);
  return <>
    <div style={row} title={stone ? `${stone.name}: ${stone.text}` : undefined}>
      <span style={{ color: MUTED }}>Soul stone </span>
      {stone ? <span style={{ color: "#b9e6ff" }}><StoneIcon k={c.soulStone!} /> {stone.name} <span style={{ color: MUTED }}>· {stone.text}</span></span> : <span style={{ color: MUTED }}>none</span>}
    </div>
    <div style={row}>
      <span style={{ color: MUTED }}>Birth rolls </span>
      {rolled.length ? rolled.map((k) => <span key={k} style={{ color: rolls[k] > 0 ? "#7CFC9A" : "#ff8a80", marginRight: 6 }}>{SHORT[k]} {rolls[k] > 0 ? "+" : ""}{rolls[k]}</span>)
        : <span style={{ color: MUTED }}>standard</span>}
    </div>
    <div style={row} title={(c.moves ?? []).join(", ")}>
      <span style={{ color: MUTED }}>Moves </span>
      {/* (A rare move it was born with, in gold.) */}
      {(c.moves ?? own).filter((n) => moveOf(t, n)).map((n) => <span key={n} style={{ marginRight: 6, color: own.includes(n) ? undefined : STAR }}>{own.includes(n) ? n : `✦${n}`}</span>)}
    </div>
  </>;
}

// One card in full, and what you can do with it. Fixed rows, each one line.
function Inspect({ c, count, role, reason, full, onPlace, onSwap, onKeep, onTakeOut }: {
  c?: CreatureOrItemDrop; count: number; role: "loose" | "placed" | "kept"; reason: string | null; full: boolean;
  onPlace: () => void; onSwap: () => void; onKeep: () => void; onTakeOut: () => void;
}) {
  const box: React.CSSProperties = { margin: "2px 8px 0", padding: "8px 10px", background: "rgba(10,13,18,0.88)", border: "1px solid #2a3a3a", flexShrink: 0,
    display: "grid", gridTemplateRows: "auto repeat(4, 17px)", rowGap: 3, fontSize: 12, height: 138, boxSizing: "border-box" };
  const row: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "17px" };
  const t = c && templateOf(c);
  if (!c || !t) {
    return (
      <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "center", color: MUTED, textAlign: "center", fontSize: 13 }}>
        Tap a card to see its soul stone, birth rolls and moves.
      </div>
    );
  }
  const col = RARITY_COLORS[c.rarity].text;
  const chip: React.CSSProperties = { minHeight: 40, flexShrink: 0, textTransform: "none", fontSize: 12 };
  const hint = role === "kept" ? "★ Summoning keeps this creature exactly"
    : role === "placed" ? "★ Keep it to summon exactly this one"
      : reason ? `Swap starts again with ${c.name}` : full ? "The circle's full: take a card out first" : count < CARDS_TO_SUMMON ? `${CARDS_TO_SUMMON} of its cards summon it` : "Place it in the circle, or drag it up";
  return (
    <div style={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span style={{ position: "relative", width: 40, height: 40, flexShrink: 0, border: `1px solid ${col}88`, background: "#0b0e14" }}><CreatureArt creatureId={c.creatureId} title={c.name} variant={c.variant} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="pixel-font" style={{ ...row, fontSize: 14, color: col }}>{c.name}</div>
          <div style={{ ...row, color: MUTED }}><span style={{ textTransform: "capitalize" }}>{c.rarity}</span> card · <span style={{ color: count >= CARDS_TO_SUMMON ? GOLD : MUTED }}>{count} held</span></div>
        </div>
        {role === "loose" ? (
          <button className="chip" disabled={!reason && full} onClick={reason ? onSwap : onPlace} style={{ ...chip, minWidth: 84, opacity: !reason && full ? 0.45 : 1 }}>{reason ? "Swap" : "Place"}</button>
        ) : <>
          <button className="chip" onClick={onKeep} aria-pressed={role === "kept"} style={{ ...chip, minWidth: 64, color: role === "kept" ? STAR : undefined, borderColor: role === "kept" ? STAR : undefined }}>{role === "kept" ? "★ Kept" : "☆ Keep"}</button>
          <button className="chip" onClick={onTakeOut} style={{ ...chip, minWidth: 64 }}>Take out</button>
        </>}
      </div>
      <Lines c={c} t={t} row={row} />
      <div style={{ ...row, color: role === "loose" ? MUTED : STAR }}>{hint}</div>
    </div>
  );
}

// One of your cards in the tray: the card, its name, and how many of its kind you hold (gold once there's enough).
function TrayCard({ c, count, placed, kept, why, focused, gap, onTap, handlers }: {
  c: CreatureOrItemDrop; count: number; placed: boolean; kept: boolean; why: string | null; focused: boolean; gap: boolean; onTap: () => void; handlers?: DragHandlers;
}) {
  const t = templateOf(c);
  const col = RARITY_COLORS[c.rarity].text;
  return (
    <button data-card={c.id} onClick={onTap} {...(handlers ?? {})} aria-label={`${c.name} card, ${count} held${placed ? ", in the circle" : ""}`}
      style={{ flex: "0 0 68px", position: "relative", padding: 3, marginLeft: gap ? 8 : 0, background: focused ? "#1f2a2a" : "#12151c", color: "inherit", font: "inherit", cursor: "pointer",
        border: `2px solid ${placed ? (kept ? STAR : GOLD) : focused ? SPIRIT : col + "55"}`, opacity: why ? 0.42 : placed ? 0.55 : 1, textAlign: "center",
        userSelect: "none", WebkitUserSelect: "none", touchAction: "pan-x" }}>
      <span style={{ position: "relative", display: "block", width: "100%", aspectRatio: "5 / 7", pointerEvents: "none" }}>
        {t && <CardFace t={t} creatureId={c.creatureId ?? t.id} soulStone={c.soulStone} variant={c.variant} mini />}
      </span>
      <span style={{ display: "block", fontSize: 10, color: col, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{c.name}</span>
      <span className="pixel-font" style={{ display: "block", fontSize: 10, whiteSpace: "nowrap", color: placed ? STAR : count >= CARDS_TO_SUMMON ? GOLD : MUTED }}>
        {placed ? (kept ? "★ kept" : "In circle") : `×${count}`}
      </span>
    </button>
  );
}

// What came out, under it at the end of the show.
function Born({ c, t }: { c: CreatureOrItemDrop; t: CreatureTemplate }) {
  const row: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "18px", textAlign: "left" };
  return (
    <div style={{ display: "grid", gap: 3, width: "100%", maxWidth: 360, fontSize: 12, background: "rgba(18,19,26,0.9)", padding: "6px 10px", boxSizing: "border-box" }}>
      <Lines c={c} t={t} row={row} />
      <div style={{ ...row, color: MUTED }}>In your Creatures: equip it in the Pit.</div>
    </div>
  );
}
