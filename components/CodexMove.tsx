"use client";
// components/CodexMove.tsx
// What a codex teaches, at a glance (the user, 2026-11-13: a basic visual
// snapshot, the details behind a "?"): on the left its stone tablet (MoveTile),
// on the right two fixed lines (style and race; raw damage and energy) and a
// "?" that opens the full move card and who can learn it.

import { MoveTile } from "./MoveTile";
import { MoveCard } from "./MoveSlots";
import { MoveKind, moveTag } from "./ClassBadge";
import Glyph from "./Glyph";
import Help from "./Help";
import { MOVE_BY_NAME, codexLearners } from "@/lib/creatures/creatureData";

const MUTED = "rgba(255,255,255,0.6)";
const LINE: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", height: 20, lineHeight: "20px" };
const NUM: React.CSSProperties = { fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif", fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "#fbf1dc" };

export default function CodexMove({ move }: { move: string }) {
  const m = MOVE_BY_NAME[move];
  if (!m) return <span>Teaches {move}</span>;
  const tag = moveTag(m), learners = codexLearners(move);
  const utility = m.self || m.damage === 0;
  // Two short lines only (the user, 2026-12-02: kind, race, raw damage, energy; the rest behind "?").
  // The gap clears the tablet's energy badge, which pokes out past its right edge.
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 150px) 1fr auto", gap: 18, alignItems: "center" }}>
      <MoveTile m={m} />
      <div style={{ fontSize: 13, minWidth: 0, display: "grid", gap: 4 }}>
        <div style={{ ...LINE, color: MUTED }}>{utility ? <>✨ Utility · <Glyph icon={tag.icon} art={tag.art} /> {tag.name}</> : <MoveKind m={m} />}</div>
        <div style={{ ...LINE, color: MUTED }}>
          {utility ? "No damage" : <><span style={NUM}>{m.damage}{m.mult && m.mult !== 1 ? ` ×${m.mult}` : ""}</span> dmg</>}
          {" · "}⚡<span style={NUM}>{m.energyCost}</span>
        </div>
      </div>
      <Help title={m.name} label={`What ${m.name} does`}>
        <MoveCard m={m} />
        <p style={{ color: learners.color }}>Learned by: {learners.text}</p>
      </Help>
    </div>
  );
}
