"use client";
// components/FxClip.tsx — playing the attack effects (lib/fx/moveFx.ts: PixelLab game packs in public/sprites/fx):
// a sheet's frames, tinted, placed at a creature's feet, flown from one creature to another, or stretched
// between them as a beam. Used by the battle (components/BattleFx.tsx) and the lab (/lab/fx).

import { useEffect, useRef, useState } from "react";
import type { FxClip } from "@/lib/fx/moveFx";

// A clip with its pack's speed: fps, and whether it loops.
export type Clip = FxClip & { fps: number; loop: boolean };
export type Pt = { x: number; y: number };

// One frame of a sheet, kx by ky screen pixels per art pixel. tint: laid over by multiply, so the shading stays.
export function Frame({ clip, frame, kx, ky, tint, flip }: { clip: Clip; frame: number; kx: number; ky: number; tint: string | null; flip: boolean }) {
  const col = frame % clip.cols, row = Math.floor(frame / clip.cols);
  const rows = Math.ceil(clip.frames / clip.cols);
  const size = `${clip.cols * clip.w * kx}px ${rows * clip.h * ky}px`, pos = `${-col * clip.w * kx}px ${-row * clip.h * ky}px`;
  const sheet: React.CSSProperties = { position: "absolute", inset: 0, backgroundImage: `url(${clip.src})`, backgroundSize: size, backgroundPosition: pos, imageRendering: "pixelated" };
  return (
    <div style={{ position: "relative", width: clip.w * kx, height: clip.h * ky, transform: flip ? "scaleX(-1)" : undefined }}>
      <div style={sheet} />
      {tint && <div style={{ ...sheet, backgroundImage: "none", backgroundColor: tint, mixBlendMode: "multiply",
        maskImage: `url(${clip.src})`, WebkitMaskImage: `url(${clip.src})`, maskSize: size, WebkitMaskSize: size,
        maskPosition: pos, WebkitMaskPosition: pos, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" }} />}
    </div>
  );
}

// A frame counter: from the clip's own start frame (plus delayMs), then once through, or round and round
// (until untilMs, if given).
function useFrames(clip: Clip, untilMs?: number, delayMs = 0) {
  const [frame, setFrame] = useState(-1);
  // (Clips are rebuilt on every render, so the timer keys on what it needs, not the object.)
  const { fps, start } = clip;
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | undefined;
    const delay = setTimeout(() => {
      setFrame(0);
      t = setInterval(() => setFrame((f) => f + 1), 1000 / fps);
    }, delayMs + (start / fps) * 1000);
    return () => { clearTimeout(delay); if (t) clearInterval(t); };
  }, [fps, start, delayMs]);
  const played = frame * (1000 / fps);
  const done = frame >= 0 && (untilMs ? played >= untilMs : !clip.loop && frame >= clip.frames);
  return frame < 0 || done ? -1 : frame % clip.frames;
}

// A clip placed at a creature's feet, k screen pixels per art pixel. The art faces left like a foe, hit from
// the left; flip mirrors it about the feet (a hit from the right, or one on your own creature).
export function AtFeet({ clip, feet, k, tint, flip, untilMs, delayMs, onFrame }: {
  clip: Clip; feet: Pt; k: number; tint: string | null; flip: boolean; untilMs?: number; delayMs?: number; onFrame?: (f: number) => void;
}) {
  const frame = useFrames(clip, untilMs, delayMs);
  const cb = useRef(onFrame);
  useEffect(() => { cb.current = onFrame; });
  useEffect(() => { if (frame >= 0) cb.current?.(frame); }, [frame]);
  if (frame < 0) return null;
  const left = flip ? feet.x - (clip.ox + clip.w) * k : feet.x + clip.ox * k;
  return <div style={{ position: "absolute", left, top: feet.y + clip.oy * k, pointerEvents: "none" }}>
    <Frame clip={clip} frame={frame} kx={k} ky={k} tint={tint} flip={flip} />
  </div>;
}

// A looping effect filling its box's width (a ground effect lying under a side: components/GroundEffects.tsx).
export function Loop({ clip, tint = null, style }: { clip: Clip; tint?: string | null; style?: React.CSSProperties }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const frame = useFrames(clip);
  const k = w / clip.w;
  return (
    <div ref={box} style={{ position: "relative", width: "100%", aspectRatio: `${clip.w} / ${clip.h}`, ...style }}>
      {w > 0 && frame >= 0 && <div style={{ position: "absolute", inset: 0 }}><Frame clip={clip} frame={frame} kx={k} ky={k} tint={tint} flip={false} /></div>}
    </div>
  );
}

// A projectile flown from one point to another (arc: px it rises, for a lob), facing the way it goes, its
// own frames cycling; onLand when it gets there.
export function Flight({ clip, from, to, k, tint, arc, ms, delayMs = 0, onLand }: {
  clip: Clip; from: Pt; to: Pt; k: number; tint: string | null; arc: number; ms: number; delayMs?: number; onLand?: () => void;
}) {
  const [t, setT] = useState(-1);
  const cb = useRef(onLand);
  useEffect(() => { cb.current = onLand; });
  useEffect(() => {
    let raf = 0, landed = false, begin = 0;
    const step = (now: number) => {
      if (!begin) begin = now;
      const p = Math.min(1, (now - begin) / ms);
      setT(p);
      if (p < 1) raf = requestAnimationFrame(step);
      else if (!landed) { landed = true; cb.current?.(); }
    };
    const wait = setTimeout(() => { raf = requestAnimationFrame(step); }, delayMs);
    return () => { clearTimeout(wait); cancelAnimationFrame(raf); };
  }, [ms, delayMs]);
  if (t < 0 || t >= 1) return null;
  const at = (p: number) => ({ x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p - arc * 4 * p * (1 - p) });
  const here = at(t), ahead = at(Math.min(1, t + 0.02));
  const angle = Math.atan2(ahead.y - here.y, ahead.x - here.x);
  const frame = Math.floor((t * ms) / (1000 / clip.fps)) % clip.frames;
  return <div style={{ position: "absolute", left: here.x - (clip.w * k) / 2, top: here.y - (clip.h * k) / 2, transform: `rotate(${angle}rad)`, pointerEvents: "none" }}>
    <Frame clip={clip} frame={frame} kx={k} ky={k} tint={tint} flip={false} />
  </div>;
}

// A beam's line, stretched from one point to another.
export function BeamLine({ clip, from, to, k, tint, delayMs }: { clip: Clip; from: Pt; to: Pt; k: number; tint: string | null; delayMs?: number }) {
  const frame = useFrames(clip, undefined, delayMs);
  if (frame < 0) return null;
  const len = Math.hypot(to.x - from.x, to.y - from.y), angle = Math.atan2(to.y - from.y, to.x - from.x);
  return <div style={{ position: "absolute", left: from.x, top: from.y - (clip.h * k) / 2, transformOrigin: `0 ${(clip.h * k) / 2}px`, transform: `rotate(${angle}rad)`, pointerEvents: "none" }}>
    <Frame clip={clip} frame={frame} kx={len / clip.w} ky={k} tint={tint} flip={false} />
  </div>;
}
