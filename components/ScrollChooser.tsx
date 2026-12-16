"use client";
// components/ScrollChooser.tsx — which XP scroll to read (the user, 2026-12-16: one "XP Scroll" button, then "they can choose
// the scroll to use"). Each kind you own, with its picture, name, XP and how many; tap one to read it.

import { useEscape } from "@/hooks/useEscape";
import { SCROLLS, type ScrollKind } from "@/lib/creatures/levels";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";

// Each kind's picture, framed in its rarity: the Tattered one is today's scroll, torn (the user, 2026-12-16).
export const SCROLL_ICON: Record<ScrollKind, string> = { tattered: "/sprites/items/xp_scroll_tattered.png", xp: "/sprites/items/xp_scroll.png", greater: "/sprites/items/xp_scroll.png" };

export type ScrollChoice = { kind: ScrollKind; count: number; read: () => void };

export default function ScrollChooser({ choices, onClose }: { choices: ScrollChoice[]; onClose: () => void }) {
  useEscape(onClose);
  return (
    <div className="pop" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 220, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "18cqh 16px" }}>
      <div className="inv-panel" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <div className="pixel-font" style={{ flex: 1, fontSize: 18, color: "#f1d9a0" }}>📜 Which scroll?</div>
          <button className="chip" onClick={onClose} aria-label="Close" style={{ minWidth: 44, minHeight: 44 }}>✕</button>
        </div>
        <div style={{ display: "grid", gap: 6 }}>
          {choices.map((c) => {
            const s = SCROLLS[c.kind], rc = RARITY_COLORS[s.rarity];
            return (
              <button key={c.kind} className="pixel-btn" onClick={() => { c.read(); onClose(); }}
                style={{ minHeight: 56, display: "flex", alignItems: "center", gap: 10, padding: "6px 10px", textAlign: "left", borderColor: rc.border }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={SCROLL_ICON[c.kind]} alt="" width={36} height={36} style={{ imageRendering: "pixelated", border: `2px solid ${rc.border}`, background: "#101117" }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", color: rc.text, fontSize: 14 }}>{s.name}</span>
                  <span style={{ display: "block", color: "#f1d9a0", fontSize: 12 }}>+{s.xp} XP</span>
                </span>
                <span style={{ color: "#a89a80", fontSize: 13 }}>×{c.count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
