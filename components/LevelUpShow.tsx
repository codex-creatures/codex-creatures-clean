"use client";
// components/LevelUpShow.tsx
// After a fight, each creature that levelled up gets a little show:
// 1. "<name> levelled up!" pops in, with the creature;
// 2. its level bar fills from the old level to the new one (one fill a level);
// 3. its stats (before gear) count up from what they were, each with a green
//    +N beside it: under the New stats (V2, the game's rules), the creature's
//    own stats as fights use them, its birth rolls a % of each, as on its
//    creature window (the user, 2026-12-21: the old %s could show below 0);
//    under the old rules (the labs that compare), HP and its %s.
// Tap to skip ahead; Next / Continue goes on to the next creature.

import { useEffect, useRef, useState } from "react";
import PixelSprite, { creatureSprite } from "./PixelSprite";
import { useEscape } from "@/hooks/useEscape";
import { buzz } from "@/lib/haptics";
import { STATS } from "./CreatureDetailModal";
import Glyph from "./Glyph";
import { hpAt, proficiencyAt, withHpPct } from "@/lib/creatures/levels";
import { combatRules } from "@/lib/combat/engine";
import { combatSummary } from "@/lib/combat/loadout";
import { fighterFor } from "@/lib/creatures/instance";
import type { CreatureOrItemDrop } from "@/lib/types";
import type { CreatureProficiency, CreatureTemplate } from "@/lib/creatures/creatureData";

export type LevelUpInfo = { id: string; name: string; creatureId?: string; template: CreatureTemplate; rolled?: CreatureProficiency; steps: number; from: number; to: number };

const MUTED = "rgba(255,255,255,0.55)";
const GOLD = "#f1d9a0";
const GREEN = "#7CFC9A";
const NUM: React.CSSProperties = { fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif", fontWeight: 700, fontVariantNumeric: "tabular-nums" };

// When each part starts and how long it takes (ms).
const INTRO = 700;
const PER_LEVEL = 650;
const STATS_IN = 400;   // pause before the numbers start climbing
const COUNT = 1300;

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

// confetti: the Party Hats (lib/dungeon/vend.ts): paper falls over the show.
const CONFETTI = { count: 36, colours: ["#ff6b8a", "#ffd166", "#4fa8ff", "#8cff7a", "#b36cff"] };
export default function LevelUpShow({ ups, onDone, confetti = false }: { ups: LevelUpInfo[]; onDone: () => void; confetti?: boolean }) {
  const [n, setN] = useState(0);
  const [t, setT] = useState(0);      // ms into this creature's show
  // Tapped to skip: the clock stays at the end (it used to run on and pull the show back mid-way, so a tap flickered).
  const skipped = useRef(false);
  const u = ups[n];
  const levels = u ? u.to - u.from : 0;
  const barEnd = INTRO + PER_LEVEL * levels;
  const end = barEnd + STATS_IN + COUNT;

  useEffect(() => { if (u) buzz("levelUp"); }, [n, u]); // each creature's show starts with a buzz (Settings → Vibration)

  useEffect(() => {
    if (!u) return;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let raf = 0;
    skipped.current = false;
    const tick = (now: number) => {
      const e = reduced || skipped.current ? end : now - start; // (reduced motion: straight to the end)
      setT(e);
      if (e < end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [n, u, end]);

  const done = t >= end;
  const next = () => { if (!done) { skipped.current = true; setT(end); return; } if (n + 1 < ups.length) { setN(n + 1); setT(0); } else onDone(); };
  useEscape(next); // Esc works like a tap: skip, then Next

  if (!u) return null;

  // The bar: which level it's filling towards, and how full.
  const barT = Math.max(0, t - INTRO);
  const step = Math.min(levels, Math.floor(barT / PER_LEVEL));
  const shownLevel = u.from + step;
  const fill = shownLevel >= u.to ? 1 : ease((barT % PER_LEVEL) / PER_LEVEL);
  // The right end shows the level it's filling towards from the start (dim), lit once reached.
  const target = Math.min(u.to, shownLevel + 1);
  const reached = shownLevel >= target;
  // The stats, from the old level's to the new one's.
  const k = ease((t - barEnd - STATS_IN) / COUNT);
  const showStats = t >= barEnd;
  const v2 = !!combatRules().divideK;
  // (V2: its own stats at a level, no gear, as its creature window shows them.)
  const own = (level: number) => combatSummary(fighterFor({ id: u.id, name: u.name, creatureId: u.creatureId, proficiency: u.rolled, level, ascended: u.steps } as CreatureOrItemDrop, u.template));
  const before = proficiencyAt(u.template, u.rolled, u.from, u.steps), after = proficiencyAt(u.template, u.rolled, u.to, u.steps);
  const ownBefore = v2 ? own(u.from) : null, ownAfter = v2 ? own(u.to) : null;
  const rows = STATS.map((s) => {
    if (ownBefore && ownAfter) {
      const a = Math.round(ownBefore[s.key]), b = Math.round(ownAfter[s.key]);
      return { ...s, a, b, now: Math.round(a + (b - a) * k) };
    }
    // (Its health with its HP % at each level, before gear.)
    const a = s.key === "hp" ? withHpPct(hpAt(u.template, u.from, u.steps), before.hp) : before[s.key as keyof CreatureProficiency];
    const b = s.key === "hp" ? withHpPct(hpAt(u.template, u.to, u.steps), after.hp) : after[s.key as keyof CreatureProficiency];
    return { ...s, a, b, now: Math.round(a + (b - a) * k) };
  }).filter((r) => r.key === "hp" || r.a !== 0 || r.b !== 0);

  // As wide as the screen lets it be, and the creature a share of it: the same size on a computer as on a phone
  // (the user, 2026-11-27: it had a 400px cap, so on a big laptop window it was smaller than on a phone).
  return (
    <div onClick={next} style={{ position: "fixed", inset: 0, zIndex: 260, background: "rgba(4,5,9,0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, overflow: "hidden" }}>
      {confetti && Array.from({ length: CONFETTI.count }, (_, i) => (
        <span key={i} className="confetti" aria-hidden style={{ left: `${(i * 37) % 100}%`, background: CONFETTI.colours[i % CONFETTI.colours.length], animationDelay: `${(i % 9) * 0.3}s`, animationDuration: `${2.4 + (i % 5) * 0.4}s` }} />
      ))}
      <div role="dialog" aria-label={`${u.name} levelled up`} className="stone-panel levelup-pop"
        style={{ width: "100%", maxHeight: "92cqh", overflowY: "auto", padding: 14, display: "grid", gap: 10, textAlign: "center" }}>
        <div className="pixel-font levelup-title" style={{ fontSize: 20, color: GOLD }}>{u.name} levelled up!</div>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div className={done ? undefined : "levelup-hop"}>
            <PixelSprite sprite={creatureSprite(u.creatureId)} scale={3} style={{ width: "auto", height: "auto", maxWidth: "33cqw", maxHeight: "30cqw", filter: "drop-shadow(0 0 10px rgba(255,214,110,0.55)) drop-shadow(0 3px 0 rgba(0,0,0,0.6))" }} />
          </div>
        </div>

        {/* The level bar: old level → new level. */}
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", alignItems: "center", gap: 8 }}>
          <span className="pixel-font" style={{ fontSize: 14, color: MUTED }}>Lv {u.from}</span>
          <div style={{ position: "relative", height: 14, background: "#0e0f14", border: "2px solid #2a2d38" }}>
            <div style={{ position: "absolute", inset: 0, width: `${fill * 100}%`, background: "linear-gradient(#ffe39a, #d9a23a)" }} />
            <div style={{ position: "absolute", inset: 0, background: "repeating-linear-gradient(90deg, transparent 0 9px, rgba(0,0,0,0.35) 9px 10px)" }} />
          </div>
          <span key={shownLevel} className={`pixel-font${reached ? " levelup-bump" : ""}`} style={{ fontSize: 16, color: reached ? GOLD : MUTED, minWidth: 44, textAlign: "right" }}>Lv {target}</span>
        </div>

        {/* What it gained. */}
        {/* (Its room kept from the start, hidden, so the window doesn't grow and jump as it appears.) */}
        {(
          <div className={showStats ? "levelup-stats" : undefined} style={{ visibility: showStats ? "visible" : "hidden", display: "grid", gap: 4, textAlign: "left", padding: "8px 10px", background: "rgba(0,0,0,0.3)", border: "2px solid #2a2d38" }}>
            {rows.map((r) => {
              const pct = r.key === "hp" || v2 ? "" : "%";
              const gain = r.b - r.a;
              return (
                <div key={r.key} style={{ display: "grid", gridTemplateColumns: "22px 1fr auto 52px", alignItems: "center", gap: 6, fontSize: 14 }}>
                  <span style={{ textAlign: "center" }}><Glyph icon={r.icon} art={r.art} /></span>
                  <span>{r.label}</span>
                  <span style={{ ...NUM, fontSize: 16, color: k >= 1 && gain > 0 ? GREEN : "white" }}>{r.now}{pct}</span>
                  <span style={{ ...NUM, fontSize: 13, color: GREEN, textAlign: "right", opacity: gain > 0 ? Math.min(1, k * 2) : 0 }}>+{gain}{pct}</span>
                </div>
              );
            })}
          </div>
        )}

        <button className="pixel-btn" onClick={(e) => { e.stopPropagation(); next(); }} style={{ justifySelf: "center", visibility: done ? "visible" : "hidden" }}>
          {n + 1 < ups.length ? "Next" : "Continue"}
        </button>
        {ups.length > 1 && <div style={{ fontSize: 11, color: MUTED }}>{n + 1} / {ups.length}</div>}
      </div>
    </div>
  );
}
