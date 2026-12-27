"use client";
// components/trials/TrialsHall.tsx
// The Trials' hall (docs/design/trials.md): the chapter, its dungeons as cards in order (cleared, open, shut, or under
// way with its checkpoint), the team to take in, and the way in. Few words on the cards; the rest behind "?".
// Every card is the same frame whatever's in it: the hook clamped to two lines, the checkpoint line's space kept.

import { useState } from "react";
import type { useGameState } from "@/hooks/useGameState";
import type { OwnedCreature } from "@/components/BattleScreen";
import { MUTED, rarityColor } from "@/components/BattleScreen";
import CreaturePortrait from "@/components/CreaturePortrait";
import RaceTag, { RaceNames } from "@/components/RaceTag";
import Help from "@/components/Help";
import Sheet from "@/components/Sheet";
import LootGrid from "@/components/LootGrid";
import { gearMarks } from "@/components/CreatureMarks";
import { dungeonState, fightCounts, stageById, type DungeonState, type TrialChapter } from "@/lib/trials/chapters";
import { pendingRewards, type TrialReward, type TrialsSave } from "@/lib/trials/progress";
import type { LoadoutCheck } from "@/lib/trials/play";
import { TRIALS_NAME } from "@/lib/trials/access";

export const TRIAL_TEAM = 3; // creatures a Trials team takes in (as the Labyrinth's)

const STATE_LOOK: Record<DungeonState, { label: string; color: string }> = {
  cleared: { label: "✓ Cleared", color: "#5ee08a" },
  open: { label: "Open", color: "#f1d9a0" },
  locked: { label: "🔒 Locked", color: "#8a8478" },
  "under way": { label: "⏳ Under way", color: "#f5c542" },
};

export type HallProps = {
  game: ReturnType<typeof useGameState>;
  owned: OwnedCreature[];
  trials: TrialsSave;
  chapter: TrialChapter;
  hp: Record<string, number> | null;    // the expedition's team as they stand now (its stage run's)
  loadout: LoadoutCheck | null;         // the expedition's team against what it went in with
  full: boolean;                        // your storehouse has no room: rewards wait
  onEnter: (dungeon: string, team: string[]) => void;
  onResume: () => void;
  onAbandon: () => void;
  onRestoreLoadout: () => void;
  onTake: (reward: TrialReward) => void;
  onSeen: (id: string) => void;
};

export default function TrialsHall({ game, owned, trials, chapter, hp, loadout, full, onEnter, onResume, onAbandon, onRestoreLoadout, onTake, onSeen }: HallProps) {
  const e = trials.expedition;
  const states = chapter.dungeons.map((_, i) => dungeonState(trials, chapter, i));
  const firstOpen = Math.max(0, states.findIndex((s) => s === "under way" || s === "open"));
  const [picked, setPicked] = useState(firstOpen);
  const [team, setTeam] = useState<string[]>([]);
  const [ask, setAsk] = useState<"crypt" | "abandon" | null>(null);
  const [rewardOpen, setRewardOpen] = useState<string | null>(null);
  const d = chapter.dungeons[picked], state = states[picked];
  const here = e?.dungeon === d.id;
  const counts = fightCounts(d);
  const pending = pendingRewards(trials);
  const reward = pending.find((r) => r.dungeon === rewardOpen);
  const busy = !!e && !here; // (another dungeon's under way: one expedition at a time)
  const toggle = (id: string) => setTeam((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= TRIAL_TEAM ? t : [...t, id]));
  const stageNo = here ? d.stages.findIndex((s) => s.id === e!.stage) + 1 : 0;
  const go = () => {
    if (here) { onResume(); return; }
    if (d.stages.length > 1) { setAsk("crypt"); return; }
    onEnter(d.id, team);
  };
  const canGo = here ? loadout === "same" : state !== "locked" && !busy && team.length > 0;
  const opening = `opening:${chapter.id}`;

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minHeight: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="pixel-font" style={{ color: "#f1d9a0", fontSize: 16 }}>{chapter.name}</div>
          <Help title={`The ${TRIALS_NAME}`}>
            <ul>
              <li>Fixed dungeons: the <b>same rooms and foes</b> for everyone, every time.</li>
              <li>Every foe in a dungeon is <b>one race</b>, using its race&apos;s moves. Build a team that answers it.</li>
              <li><b>No XP</b> from fights here, and no drops. A dungeon&apos;s <b>first clear</b> pays a reward; its chests open <b>once, ever</b>.</li>
              <li>Your team&apos;s gear and moves are <b>locked</b> till the dungeon ends.</li>
              <li>A dungeon of several stages: <b>health carries</b> down. Lose, and you <b>try again</b> from that stage&apos;s entrance, as you came in.</li>
              <li>Leaving never gives up: come back and <b>resume</b>.</li>
            </ul>
          </Help>
        </div>
        {!trials.seen.includes(opening) && (
          <button className="stone-panel" onClick={() => onSeen(opening)} style={{ textAlign: "left", fontSize: 13, color: "#f1d9a0", padding: "6px 10px", minHeight: 44 }}>
            {chapter.opening} <span style={{ color: MUTED }}>✕</span>
          </button>
        )}
        {pending.length > 0 && (
          <button className="pixel-btn" onClick={() => setRewardOpen(pending[0].dungeon)} style={{ minHeight: 44 }}>
            🎁 A reward waits: {chapter.dungeons.find((x) => x.id === pending[0].dungeon)?.name ?? "a dungeon"}
          </button>
        )}

        {/* The dungeons, in order: each card one frame. */}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${chapter.dungeons.length}, 1fr)`, gap: 6 }}>
          {chapter.dungeons.map((x, i) => {
            const s = STATE_LOOK[states[i]];
            return (
              <button key={x.id} onClick={() => setPicked(i)} aria-pressed={i === picked} className="stone-panel"
                style={{ minHeight: 44, padding: "6px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, opacity: states[i] === "locked" ? 0.55 : 1,
                  boxShadow: i === picked ? "inset 0 0 0 2px #f1d9a0" : undefined }}>
                <span className="pixel-font" style={{ fontSize: 10, color: MUTED }}>{i + 1} · {x.stages.length > 1 ? `${x.stages.length} stages` : "1 stage"}</span>
                <RaceTag race={x.race} font={11} />
                <span className="pixel-font" style={{ fontSize: 10, color: s.color, whiteSpace: "nowrap" }}>{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* The dungeon picked: its name, hook, fights and, under way, where you are. */}
        <div className="inv-panel" style={{ padding: "8px 10px", display: "grid", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 6 }}>
            <span className="pixel-font" style={{ fontSize: 15, color: "#f1d9a0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.name}</span>
            <Help title={d.name} icon="i">
              <p>{d.hook}</p>
              <p><b>What tends to work:</b> {d.counters}</p>
              <ul>{d.stages.map((s) => <li key={s.id}><b>{s.name}</b>: {s.required.length} fights and a guardian{s.optional.length ? `, ${s.optional.length} you can skip` : ""}.</li>)}</ul>
            </Help>
          </div>
          <p title={d.hook} style={{ margin: 0, fontSize: 13, color: "#d8d4c8", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: "2.6em" }}>{d.hook}</p>
          <div className="pixel-font" style={{ fontSize: 11, color: MUTED }}>
            {counts.required} fights · {counts.optional} optional · {d.stages.length > 1 ? `${d.stages.length} stages, one team` : "one stage"}
          </div>
          <div className="pixel-font" style={{ fontSize: 11, color: "#f5c542", visibility: here ? "visible" : "hidden" }}>
            {here ? `Stage ${stageNo} of ${d.stages.length}: ${stageById(e!.stage)?.name}` : "-"}
          </div>
        </div>

        {/* Who goes in: picked here, or (under way) the team in there, as they stand. */}
        {here ? (
          <div className="inv-panel party-panel" style={{ flex: "1 1 0", minHeight: 120, overflowY: "auto", padding: 8 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {e!.team.map((id) => {
                const c = owned.find((o) => o.id === id), share = Math.max(0, hp?.[id] ?? e!.entryHp[id] ?? 1);
                return (
                  <div key={id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, opacity: share <= 0 ? 0.4 : 1 }}>
                    <span className="pixel-font" style={{ fontSize: 11, color: c ? rarityColor(c.rarity) : MUTED, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c?.name ?? "Gone"}</span>
                    <CreaturePortrait creatureId={c?.creatureId} title={c?.name} />
                    <span style={{ width: "80%", height: 5, background: "#1a0e0e", border: "1px solid #000" }}>
                      <span style={{ display: "block", height: "100%", width: `${share * 100}%`, background: share > 0.5 ? "#5ee08a" : share > 0.25 ? "#f5c542" : "#ff6b5e" }} />
                    </span>
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize: 12, color: loadout === "same" ? MUTED : "#ff8a80", margin: "8px 0 0", textAlign: "center" }}>
              {loadout === "missing" ? "Something they went in with is gone: a creature, a piece of gear or a move. Start again with a new team."
                : loadout === "changed" ? "Their gear or moves have changed since they went in."
                : "Their gear and moves are locked till this dungeon ends."}
            </p>
            {loadout === "changed" && (
              <div style={{ textAlign: "center", marginTop: 6 }}>
                <button className="chip" onClick={onRestoreLoadout} style={{ minHeight: 44 }}>↩ Put it back as it was</button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
              <span className="pixel-font" style={{ fontSize: 13, color: "#f1d9a0" }}>Your team ({team.length}/{TRIAL_TEAM})</span>
              <span style={{ fontSize: 12, color: busy ? "#ff8a80" : MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {busy ? "Finish or give up your expedition first" : state === "locked" ? "Clear the one before it first" : `Tap up to ${TRIAL_TEAM}`}
              </span>
            </div>
            <div className="inv-panel party-panel" style={{ flex: "1 1 0", minHeight: 120, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", alignContent: "start", gap: 8, overflowY: "auto", overscrollBehavior: "contain" }}>
              {owned.map((c) => {
                const slot = team.indexOf(c.id), on = slot >= 0;
                return (
                  <button key={c.id} onClick={() => toggle(c.id)} aria-pressed={on} disabled={!!c.away}
                    style={{ position: "relative", minWidth: 0, minHeight: 44, padding: "6px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, border: "none", borderRadius: 8, color: "white",
                      background: on ? "rgba(241,217,160,0.1)" : "none", boxShadow: on ? "inset 0 0 0 2px #f1d9a0" : undefined, opacity: c.away ? 0.35 : 1 }}>
                    <span className="pixel-font" style={{ maxWidth: "100%", fontSize: 11, color: rarityColor(c.rarity), textAlign: "center", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.15 }}>
                      <span style={{ color: "#f1d9a0" }}>Lv {c.fighter.level ?? 1}</span> {c.name}
                    </span>
                    <CreaturePortrait creatureId={c.creatureId} title={c.name} />
                    <span className="pixel-font" style={{ fontSize: 10 }}><RaceNames races={c.template.races} /></span>
                    {gearMarks(game.equipment[c.id]) && <span style={{ position: "absolute", top: 18, right: 4, fontSize: 11 }}>{gearMarks(game.equipment[c.id])}</span>}
                    <span className="pixel-font" style={{ position: "absolute", top: 18, left: 4, minWidth: 18, height: 18, borderRadius: 9, background: "#f1d9a0", color: "#1a140c", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "center", visibility: on ? "visible" : "hidden" }}>{slot + 1}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* The way in, along the bottom. */}
      <footer className="screen-dock" style={{ display: "grid", gap: 4 }}>
        <div style={{ display: "flex", gap: 8 }}>
          {here && (
            <button className="chip" onClick={() => setAsk("abandon")} style={{ minHeight: 44, color: "#ff8a80", textTransform: "none" }}>↺ Start again</button>
          )}
          <button className="pixel-btn" onClick={go} disabled={!canGo} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: "10px 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {here ? "🔥 Resume" : state === "cleared" ? "🔁 Play again (practice)" : `🔥 Enter ${d.name.replace(/^The /, "the ")}`}
          </button>
        </div>
      </footer>

      {ask === "crypt" && (
        <Sheet title={d.name} onClose={() => setAsk(null)}>
          <p style={{ fontSize: 14, color: "#d8d4c8", margin: "0 0 8px" }}>
            {d.stages.length} stages, one after another, with this team. Their gear and moves stay as they are, and their health carries down. Lose, and you try that stage again.
          </p>
          <div className="dock-tabs">
            <button className="dock-tab" onClick={() => setAsk(null)}>Not yet</button>
            <button className="dock-tab" onClick={() => { setAsk(null); onEnter(d.id, team); }}>Go in</button>
          </div>
        </Sheet>
      )}
      {ask === "abandon" && (
        <Sheet title="Start again?" onClose={() => setAsk(null)}>
          <p style={{ fontSize: 14, color: "#d8d4c8", margin: "0 0 8px" }}>
            You leave {d.name.replace(/^The /, "the ")} and lose its checkpoints: next time you start from its entrance, with any team. What you found comes home; chests you&apos;ve opened stay opened.
          </p>
          <div className="dock-tabs">
            <button className="dock-tab" onClick={() => setAsk(null)}>Stay</button>
            <button className="dock-tab" style={{ color: "#ff8a80" }} onClick={() => { setAsk(null); onAbandon(); }}>Start again</button>
          </div>
        </Sheet>
      )}
      {reward && (
        <Sheet title="🎁 Your reward" onClose={() => setRewardOpen(null)}>
          <LootGrid items={reward.drops.map((drop) => ({ drop }))} />
          <p style={{ fontSize: 12, color: full ? "#ff8a80" : MUTED, margin: "8px 0", textAlign: "center" }}>
            {full ? "Your storehouse is full. Make room and it'll wait here for you." : "Into your storehouse."}
          </p>
          <div className="dock-tabs">
            <button className="dock-tab" onClick={() => setRewardOpen(null)}>Later</button>
            <button className="dock-tab" disabled={full} onClick={() => { onTake(reward); setRewardOpen(null); }}>Take it all</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
