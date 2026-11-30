"use client";
// components/TourOverlay.tsx
// Klutz's tours (lib/tour.ts), over whatever screen you're on: the screen
// dims except for the thing he's talking about, and his line sits at the
// top or bottom, away from it (with a picture under it on some steps:
// TourPicture). A tap anywhere goes on (to the next step's screen, if it's
// another); Skip ends it. While it's up, the screen under it can't be tapped.
//
// It covers the game screen inside its safe area (absolute in .screen-scale,
// not fixed to the whole screen), so his line never sits under a phone's
// notch or status bar.

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import PixelSprite from "./PixelSprite";
import TourPicture from "./TourPicture";
import { CREATURE_SPRITES } from "@/lib/sprites/creatures";
import { useTour } from "@/hooks/useTour";
import { TOURS, TOUR_CHOICES, endTour, nextTourStep, startTour, stepOf } from "@/lib/tour";

type Box = { key: string; left: number; top: number; width: number; height: number; low: boolean }; // low: in the bottom half
const PAD = 6;         // room round the lit-up thing
const EDGE = 12;       // Klutz's distance from the screen's top or bottom
const LOOK_MS = 2500;  // how long to look for it on a screen that's still loading

export default function TourOverlay() {
  const at = useTour();
  const path = usePathname();
  const router = useRouter();
  const me = useRef<HTMLDivElement>(null);
  const [found, setBox] = useState<Box | null>(null);
  const s = stepOf(at);
  const here = !!s && s.path === path;
  const key = at ? `${at.id}:${at.step}` : "";

  // On to the step's screen.
  useEffect(() => { if (s && !here) router.push(s.path); }, [s, here, router]);

  // Find what it's about (the screen may still be loading), bring it into
  // view and measure it, in this overlay's own units (the screen may be scaled).
  useEffect(() => {
    if (!s?.target || !here || !key) return;
    const started = Date.now();
    let raf = 0, scrolled = false;
    const look = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
      const o = me.current;
      if (el && o && el.offsetParent !== null) {
        if (!scrolled) { el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }); scrolled = true; }
        const r = el.getBoundingClientRect(), b = o.getBoundingClientRect();
        const k = b.width / (o.offsetWidth || 1);
        const top = (r.top - b.top) / k, height = r.height / k;
        setBox({ key, left: (r.left - b.left) / k, top, width: r.width / k, height, low: top + height / 2 > o.offsetHeight / 2 });
      }
      if (Date.now() - started < LOOK_MS) raf = requestAnimationFrame(look); // (keeps up while things settle)
    };
    raf = requestAnimationFrame(look);
    return () => cancelAnimationFrame(raf);
  }, [s, here, key]);

  if (!at || !s || !here) return null;
  const box = found?.key === key ? found : null; // (measured for this step)
  const onTop = !!box?.low; // the lit-up thing low down: Klutz up top
  const count = TOURS[at.id].length;
  const last = at.step === count - 1;

  return (
    <div ref={me} onClick={nextTourStep} role="dialog" aria-label="Klutz's tour"
      style={{ position: "absolute", inset: 0, zIndex: 400, cursor: "pointer", overflow: "hidden" }}>
      {/* The dimming, with a hole round the thing (or all over, with nothing to show). */}
      {box ? (
        <div className="tour-hole" style={{ position: "absolute", left: box.left - PAD, top: box.top - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2,
          boxShadow: "0 0 0 9999px rgba(4,5,9,0.72)", border: "2px solid #ffd66e", borderRadius: 8 }} />
      ) : (
        <div style={{ position: "absolute", inset: 0, background: "rgba(4,5,9,0.72)" }} />
      )}

      {/* Klutz and his line (never taller than the screen: a long one scrolls). */}
      <div key={key} className="klutz-say" style={{ position: "absolute", left: 10, right: 10, ...(onTop ? { top: EDGE } : { bottom: EDGE }),
        maxHeight: `calc(100% - ${EDGE * 2}px)`, display: "flex", alignItems: "flex-end", gap: 8 }}>
        {CREATURE_SPRITES.klutz && <div style={{ flexShrink: 0 }}><PixelSprite sprite={CREATURE_SPRITES.klutz} scale={1.4} title="Klutz" /></div>}
        <div className="tutorial-tip speech" style={{ fontSize: 15, flex: 1, minWidth: 0, lineHeight: 1.4, maxHeight: "100%", overflowY: "auto" }}>
          <b>Klutz:</b> &ldquo;{s.say}&rdquo;
          {s.show && <TourPicture show={s.show} />}
          {s.offer && (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              {s.offer.map((id) => (
                <button key={id} className="pixel-btn" style={{ flex: 1, minHeight: 44 }} onClick={(e) => { e.stopPropagation(); startTour(id); }}>
                  {TOUR_CHOICES.find((c) => c.id === id)?.label}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 6, fontSize: 12, opacity: 0.75 }}>
            <span>{at.step + 1}/{count} · {last ? "tap to finish" : "tap to carry on"}</span>
            {!last && (
              <button className="chip" onClick={(e) => { e.stopPropagation(); endTour(); }} style={{ minHeight: 32, padding: "2px 10px", fontSize: 12 }}>Skip tour</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
