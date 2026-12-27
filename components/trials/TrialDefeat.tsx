"use client";
// components/trials/TrialDefeat.tsx
// A Trials stage lost (docs/design/trials.md §4): what did the damage, read from the fight (lib/trials/lesson.ts), the
// stage's own advice, and the way back in: try the stage again from its entrance, with the health you came in with.
// The user, 2026-12-26: losing should make it clear what went wrong, and make you want another go with a better plan.

import { MUTED } from "@/components/BattleScreen";
import RaceTag from "@/components/RaceTag";
import type { TrialStage } from "@/lib/trials/stage";
import type { TrialLoss } from "@/lib/trials/lesson";

export default function TrialDefeat({ stage, loss, stageNo, stages, onRetry, onLeave }: {
  stage: TrialStage; loss?: TrialLoss; stageNo: number; stages: number; onRetry: () => void; onLeave: () => void;
}) {
  const where = loss && (loss.room === stage.layout.boss ? `at ${stage.rooms[loss.room]?.enemies?.[0]?.name ?? "its guardian"}` : "on the way");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "8px 4px" }}>
      <div className="pixel-font" style={{ textAlign: "center", color: "#ff8a80", fontSize: 20, marginTop: 8 }}>Your team falls</div>
      <div className="pixel-font" style={{ textAlign: "center", color: MUTED, fontSize: 12 }}>
        {stage.name}{stages > 1 ? ` · stage ${stageNo} of ${stages}` : ""}{where ? ` · ${where}` : ""}{loss?.rounds ? ` · ${loss.rounds} rounds` : ""}
      </div>
      <div className="inv-panel" style={{ padding: "8px 10px" }}>
        <div className="pixel-font" style={{ fontSize: 13, color: "#f1d9a0", marginBottom: 6 }}>What hurt you most</div>
        {(loss?.hits.length ?? 0) === 0 ? <p style={{ margin: 0, fontSize: 13, color: MUTED }}>Nothing to tell.</p> : loss!.hits.map((h) => (
          <div key={`${h.by}|${h.move}`} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#d8d4c8", minHeight: 26 }}>
            <span style={{ minWidth: 38, textAlign: "right", color: "#ff8a80" }}>{Math.round(h.share * 100)}%</span>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><b>{h.move}</b>{h.by ? ` · ${h.by}` : ""}</span>
            {h.race && <RaceTag race={h.race} font={10} />}
          </div>
        ))}
        <p style={{ margin: "6px 0 0", fontSize: 12, color: MUTED, visibility: loss?.rises ? "visible" : "hidden" }}>
          {loss?.rises === 1 ? "A foe got back up once." : `Foes got back up ${loss?.rises ?? 0} times.`}
        </p>
      </div>
      <div className="stone-panel" style={{ padding: "8px 10px", fontSize: 13, color: "#d8d4c8" }}>💡 {stage.lesson}</div>
      <p style={{ margin: 0, fontSize: 12, color: MUTED, textAlign: "center" }}>
        Try again from this stage&apos;s entrance, as you came in. What you&apos;ve found stays yours.
      </p>
      <div style={{ display: "grid", gap: 8 }}>
        <button className="pixel-btn" onClick={onRetry} style={{ minHeight: 44, fontSize: 17 }}>⚔️ Try again</button>
        <button className="chip" onClick={onLeave} style={{ minHeight: 44, textTransform: "none" }}>Back to the hall</button>
      </div>
    </div>
  );
}
