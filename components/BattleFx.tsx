"use client";
// components/BattleFx.tsx — the attack effects in a fight (lib/fx/moveFx.ts), drawn over the stage. Each step
// of a round (BattleScreen's playOut) shows one move: this finds its attacker and target on screen (the
// sprites tagged data-fx-spot="<side><team index>", or "<side>" for a boss drawn as one) and plays the move's
// effect between them. The step waits until it's done (moveFxMs), so moves play one at a time, in the order
// they happen.

import { useEffect, useRef, useState } from "react";
import type { SideKey } from "@/lib/combat/battle";
import type { CombatClass } from "@/lib/creatures/creatureData";
import { FLIGHT_MS, FX_MODE, FX_PACKS, FX_TINT, LOB_MS, fxMs, moveFx, withIgnite, type FxClip, type FxName, type FxTint } from "@/lib/fx/moveFx";
import { AtFeet, BeamLine, Flight, type Clip, type Pt } from "./FxClip";

// The effects were drawn on the Moss Wolf, 65 art pixels tall: on a creature they grow with its height on
// screen (within these bounds, so a tiny one's still readable and a boss's doesn't fill the room).
const MADE_ON_H = 65;
const K_MIN = 0.8, K_MAX = 3.2;
const LOB_ARC = 70; // px a lobbed rock rises

// One move being shown: who used it on whom (ignited: it set the cloud under the target alight).
export type FxShow = { id: number; side: SideKey; attacker?: number; target?: number; move: string; style: CombatClass; ignited?: boolean };
type Spot = { feet: Pt; mid: Pt; k: number };

// Where a creature stands on the stage, in px from the stage's top left.
function spotOf(stage: HTMLElement, side: SideKey, index?: number): Spot | null {
  const el = (index !== undefined && stage.querySelector(`[data-fx-spot="${side}${index}"]`))
    || stage.querySelector(`[data-fx-spot="${side}"]`) || stage.querySelector(`[data-fx-spot^="${side}"]`);
  if (!el) return null;
  const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
  const x = r.left - s.left + r.width / 2, bottom = r.bottom - s.top + stage.scrollTop;
  return { feet: { x, y: bottom }, mid: { x, y: bottom - r.height * 0.55 }, k: Math.min(K_MAX, Math.max(K_MIN, r.height / MADE_ON_H)) };
}

const withSpeed = (c: FxClip, name: FxName, start = c.start): Clip => ({ ...c, start, fps: FX_PACKS[name].fps, loop: FX_PACKS[name].loop });

// One effect, between two spots. Yours (side A) stand on the left: the art is drawn hit from the left, so it's
// mirrored when the foe is the one acting (and an effect on yourself is mirrored when you're side A).
function Effect({ name, tint, size = 1, by, at, fromRight, delayMs = 0 }: {
  name: FxName; tint: FxTint; size?: number; by: Spot; at: Spot; fromRight: boolean; delayMs?: number;
}) {
  const pack = FX_PACKS[name], mode = FX_MODE[name], colour = FX_TINT[tint];
  const k = at.k * size;
  if (mode === "self") return <AtFeet clip={withSpeed(pack.whole, name)} feet={by.feet} k={by.k * size} tint={colour} flip={!fromRight} delayMs={delayMs} />;
  if (mode === "hit" || mode === "drain") return <AtFeet clip={withSpeed(pack.whole, name)} feet={at.feet} k={k} tint={colour} flip={fromRight} delayMs={delayMs} />;
  // (A ground move's first loop: what it leaves lies under the side from then on, drawn by GroundEffects.)
  if (mode === "ground") return <AtFeet clip={withSpeed(pack.whole, name)} feet={at.feet} k={k} tint={colour} flip={fromRight} delayMs={delayMs} untilMs={fxMs(name)} />;
  // A travelling one lands on its first impact's middle; its impacts play from the moment it lands.
  const impacts = pack.impacts ?? [];
  const first = Math.min(...impacts.map((c) => c.start));
  const hit = impacts[0] ? { x: at.feet.x + (impacts[0].ox + impacts[0].w / 2) * k * (fromRight ? -1 : 1), y: at.feet.y + (impacts[0].oy + impacts[0].h / 2) * k } : at.mid;
  const travel = mode === "beam" ? 0 : mode === "lob" ? LOB_MS : FLIGHT_MS;
  return (
    <>
      {mode === "beam" && pack.line && <BeamLine clip={withSpeed(pack.line, name)} from={by.mid} to={hit} k={k} tint={colour} delayMs={delayMs} />}
      {(mode === "fly" || mode === "lob") && pack.projectile && (
        <Flight clip={withSpeed(pack.projectile, name)} from={by.mid} to={hit} k={Math.max(1.6, k * 0.8)} tint={colour}
          arc={mode === "lob" ? LOB_ARC : 0} ms={travel} delayMs={delayMs} />
      )}
      {impacts.map((c, i) => (
        <AtFeet key={i} clip={withSpeed(c, name, mode === "beam" ? c.start : c.start - first)} feet={at.feet} k={k} tint={colour} flip={fromRight} delayMs={delayMs + travel} />
      ))}
    </>
  );
}

export default function BattleFx({ show, stage }: { show: FxShow | null; stage: React.RefObject<HTMLElement | null> }) {
  const [spots, setSpots] = useState<{ id: number; by: Spot; at: Spot } | null>(null);
  const showRef = useRef(show);
  useEffect(() => { showRef.current = show; });
  // Measured a frame after the step begins (the sprites are where they'll be by then).
  useEffect(() => {
    const s = showRef.current, el = stage.current;
    if (!s || !el) return;
    const raf = requestAnimationFrame(() => {
      const by = spotOf(el, s.side, s.attacker), at = spotOf(el, s.side === "A" ? "B" : "A", s.target);
      if (by && at) setSpots({ id: s.id, by, at });
    });
    return () => cancelAnimationFrame(raf);
  }, [show?.id, stage]);
  if (!show || !spots || spots.id !== show.id) return null;

  const f = withIgnite(moveFx({ name: show.move, type: show.style }), show.ignited);
  const fromRight = show.side === "B";
  return (
    <div key={show.id} aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 3 }}>
      <Effect name={f.fx} tint={f.tint} size={f.size} by={spots.by} at={spots.at} fromRight={fromRight} />
      {f.then && (
        <Effect name={f.then.fx} tint={f.then.tint} size={f.then.size} by={f.then.on === "self" ? spots.by : spots.at} at={f.then.on === "self" ? spots.by : spots.at}
          fromRight={fromRight} delayMs={fxMs(f.fx)} />
      )}
    </div>
  );
}
