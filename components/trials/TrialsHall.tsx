"use client";
// components/trials/TrialsHall.tsx
// The Trials' hall (docs/design/trials.md), laid out as the Labyrinth's entrance is (components/dungeon/Entrance.tsx; the
// user, 2026-12-28: "make it the same as entering a labyrinth"): the chapter's dungeons as medallions in a row (its
// guardian in each), one short panel on the one picked, then who goes in, picked as at the entrance (free pick or one
// of your teams, the same cards: components/dungeon/PartyCard.tsx), and the way in in the dock. The rest is behind "?".

import { useMemo, useState } from "react";
import type { useGameState } from "@/hooks/useGameState";
import { MUTED, SectionTitle, loadOwnedCreatures, type OwnedCreature } from "@/components/BattleScreen";
import { CreatureArt } from "@/components/CreaturePortrait";
import RaceTag from "@/components/RaceTag";
import Help from "@/components/Help";
import Sheet from "@/components/Sheet";
import LootGrid from "@/components/LootGrid";
import PartyCard, { PARTY_GRID } from "@/components/dungeon/PartyCard";
import { TEAM_SLOTS, teamMembers } from "@/lib/teams";
import { PARTY_SIZE } from "@/lib/dungeon/run";
import { dungeonState, fightCounts, stageById, type DungeonState, type TrialChapter, type TrialDungeon } from "@/lib/trials/chapters";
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
// A dungeon's guardian at its foot (its last stage's): the face on its medallion.
const guardianOf = (d: TrialDungeon) => { const s = d.stages[d.stages.length - 1]; return s.rooms[s.layout.boss]?.enemies?.[0]?.creatureId; };
const short = (d: TrialDungeon) => d.name.replace(/^The /, "").replace(/ of the .*$/, "");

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
  // Who goes in, as at the entrance: a free pick (empty each time), or one of your teams (its first TRIAL_TEAM).
  const [free, setFree] = useState<string[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const [askPick, setAskPick] = useState(false);
  const [ask, setAsk] = useState<"crypt" | "abandon" | null>(null);
  const [rewardOpen, setRewardOpen] = useState<string | null>(null);
  // The creature training in the pit can't go in: shown greyed, last (as at the entrance).
  const away = useMemo(() => loadOwnedCreatures(undefined, true, true).filter((c) => c.away), [game.inventory, game.tavern]); // eslint-disable-line react-hooks/exhaustive-deps
  const awayIds = new Set(away.map((c) => c.id));
  const ownedIds = new Set([...owned, ...away].map((c) => c.id));
  const listed = pick === null ? free : teamMembers(game.teams, pick, ownedIds);
  const team = listed.filter((id) => !awayIds.has(id)).slice(0, TRIAL_TEAM);

  const d = chapter.dungeons[picked], state = states[picked], look = STATE_LOOK[state];
  const here = e?.dungeon === d.id;
  const counts = fightCounts(d);
  const pending = pendingRewards(trials);
  const reward = pending.find((r) => r.dungeon === rewardOpen);
  const busy = !!e && !here; // (another dungeon's under way: one expedition at a time)
  const stageNo = here ? d.stages.findIndex((s) => s.id === e!.stage) + 1 : 0;
  const toggle = (id: string) => {
    if (pick !== null) { game.toggleTeam(pick, id); return; }
    setFree((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= TRIAL_TEAM ? t : [...t, id]));
  };
  const go = () => {
    if (here) { onResume(); return; }
    if (team.length === 0) { setAskPick(true); return; }
    if (d.stages.length > 1) { setAsk("crypt"); return; }
    onEnter(d.id, team);
  };
  const canGo = here ? loadout === "same" : state !== "locked" && !busy;
  const opening = `opening:${chapter.id}`;
  const hint = busy ? "Finish or give up your expedition first" : state === "locked" ? "Clear the one before it first"
    : askPick && team.length === 0 ? "Pick who goes in" : pick === null ? `Tap up to ${TRIAL_TEAM}` : "Tap to add or take out";

  return (
    <>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", padding: "10px 12px", overflowY: "auto", overscrollBehavior: "contain" }}>
        {!trials.seen.includes(opening) && (
          <button className="stone-panel" onClick={() => onSeen(opening)} style={{ textAlign: "left", fontSize: 13, color: "#f1d9a0", padding: "6px 10px", minHeight: 44, marginBottom: 8 }}>
            {chapter.opening} <span style={{ color: MUTED }}>✕</span>
          </button>
        )}
        {pending.length > 0 && (
          <button className="pixel-btn" onClick={() => setRewardOpen(pending[0].dungeon)} style={{ minHeight: 44, marginBottom: 8 }}>
            🎁 A reward waits: {chapter.dungeons.find((x) => x.id === pending[0].dungeon)?.name ?? "a dungeon"}
          </button>
        )}

        {/* The chapter's dungeons as medallions, in order: tap one to show it below. */}
        <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
          <div className="pixel-font" style={{ color: "#f1d9a0", fontSize: 15, textAlign: "center" }}>{chapter.name}</div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${chapter.dungeons.length}, minmax(0, 1fr))`, gap: 4 }}>
            {chapter.dungeons.map((x, i) => {
              const locked = states[i] === "locked", on = i === picked;
              return (
                <button key={x.id} onClick={() => setPicked(i)} aria-pressed={on} aria-label={x.name} title={locked ? "Clear the one before it first" : x.name}
                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 0 }}>
                  <span className="medallion" data-on={on} data-locked={locked}><span className="medallion-in" style={{ position: "relative" }}>
                    {locked ? <span style={{ fontSize: 18, opacity: 0.6 }}>🔒</span> : <CreatureArt creatureId={guardianOf(x)} title={x.name} />}
                  </span></span>
                  <span className="pixel-font" style={{ fontSize: 10, color: on ? "#ffe7a8" : locked ? "#6f6b62" : "#a9a49a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
                    {states[i] === "cleared" ? "✓ " : states[i] === "under way" ? "⏳ " : ""}{short(x)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* The one picked: its name and (i), its race and size, and where you are in it. A fixed two lines. */}
          <div className="stone-panel" style={{ display: "grid", gap: 4, padding: "8px 10px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
              <span className="pixel-font" style={{ fontSize: 15, color: "#f1d9a0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{d.name}</span>
              <Help title={d.name} label={`About ${d.name}`} icon="i">
                <p>{d.hook}</p>
                <p><b>What tends to work:</b> {d.counters}</p>
                <ul>{d.stages.map((s) => <li key={s.id}><b>{s.name}</b>: {s.required.length} fights and a guardian{s.optional.length ? `, ${s.optional.length} you can skip` : ""}.</li>)}</ul>
              </Help>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: MUTED, whiteSpace: "nowrap", overflow: "hidden" }}>
              <RaceTag race={d.race} font={11} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {here ? `Stage ${stageNo} of ${d.stages.length}: ${stageById(e!.stage)?.name}`
                  : `${d.stages.length > 1 ? `${d.stages.length} stages` : "1 stage"} · ${counts.required} fights · ${counts.optional} optional`}
              </span>
              <span className="pixel-font" style={{ marginLeft: "auto", fontSize: 10, color: look.color }}>{look.label}</span>
            </div>
          </div>
        </div>

        {/* Who goes in: picked as at the entrance, or (under way) the team in there, as they stand. */}
        {here ? (
          <>
            <SectionTitle>In there ({e!.team.length}/{TRIAL_TEAM})</SectionTitle>
            <div className="inv-panel party-panel" style={PARTY_GRID}>
              {e!.team.map((id, i) => {
                const c = owned.find((o) => o.id === id);
                if (!c) return <div key={id} style={{ fontSize: 12, color: MUTED, textAlign: "center", alignSelf: "center" }}>Gone</div>;
                const share = Math.max(0, hp?.[id] ?? e!.entryHp[id] ?? 1);
                return <PartyCard key={id} c={c} equipment={game.equipment[c.id]} slot={i} hp={share} out={share <= 0} locked title={c.name} />;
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
          </>
        ) : (
          <>
            {/* Free pick, or one of the teams. */}
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${TEAM_SLOTS + 1}, 1fr)`, gap: 6 }}>
              {[null, ...Array.from({ length: TEAM_SLOTS }, (_, i) => i)].map((p) => (
                <button key={p ?? "free"} className="chip" data-active={pick === p} onClick={() => setPick(p)}
                  style={{ minHeight: 44, padding: "2px 4px", textTransform: "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {p === null ? "Free pick" : `Team ${p + 1}`}
                  <span style={{ display: "block", fontSize: 11, opacity: 0.7, visibility: p === null ? "hidden" : "visible" }}>
                    {p === null ? "-" : `${teamMembers(game.teams, p, ownedIds).length}/${PARTY_SIZE}`}
                  </span>
                </button>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
              <SectionTitle>{pick === null ? "Your party" : `Team ${pick + 1}`} ({pick === null ? `${listed.length}/${TRIAL_TEAM}` : `${listed.length}/${PARTY_SIZE}`})</SectionTitle>
              <span style={{ fontSize: 12, color: busy || (askPick && team.length === 0) ? "#ff8a80" : MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{hint}</span>
            </div>
            <div className="inv-panel party-panel" style={PARTY_GRID}>
              {[...owned, ...away].map((c) => {
                const slot = listed.indexOf(c.id), out = !!c.away;
                const waits = slot >= 0 && !out && !team.includes(c.id); // (in the team, past the first TRIAL_TEAM)
                const what = pick === null ? "party" : "team";
                return (
                  <PartyCard key={c.id} c={c} equipment={game.equipment[c.id]} slot={slot} out={out} dim={waits} locked={out && !(pick !== null && slot >= 0)}
                    note={c.away ? "🏋️ In the pit" : undefined} onClick={() => toggle(c.id)}
                    title={c.away ? `${c.name} is training in the pit` : slot >= 0 ? `Take ${c.name} out of the ${what}` : `Add ${c.name} to the ${what}`} />
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* The way in, in a dock along the bottom, with the Trials' rules behind the "?". */}
      <footer className="screen-dock" style={{ display: "grid", gap: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {here && (
            <button className="chip" onClick={() => setAsk("abandon")} style={{ minHeight: 44, color: "#ff8a80", textTransform: "none", whiteSpace: "nowrap" }}>↺ Start again</button>
          )}
          <button className="pixel-btn" onClick={go} disabled={!canGo} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: "10px 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {here ? "🔥 Resume" : state === "cleared" ? "🔁 Play again (practice)" : `🔥 Enter ${d.name.replace(/^The /, "the ")}`}
          </button>
          <Help title={`The ${TRIALS_NAME}`}>
            <ul>
              <li>Fixed dungeons: the <b>same rooms and foes</b> for everyone, every time.</li>
              <li>Every foe in a dungeon is <b>one race</b>, using its race&apos;s moves. Build a team that answers it.</li>
              <li>Take <b>{TRIAL_TEAM} creatures</b> in: a free pick, or the first {TRIAL_TEAM} of one of your teams.</li>
              <li><b>No XP</b> from fights here, and no drops. A dungeon&apos;s <b>first clear</b> pays a reward; its chests open <b>once, ever</b>.</li>
              <li>Your team&apos;s gear and moves are <b>locked</b> till the dungeon ends.</li>
              <li>A dungeon of several stages: <b>health carries</b> down. Lose, and you <b>try again</b> from that stage&apos;s entrance, as you came in.</li>
              <li>Leaving never gives up: come back and <b>resume</b>.</li>
            </ul>
          </Help>
        </div>
        {askPick && team.length === 0 && !here && <p style={{ fontSize: 13, color: "#ff8a80", textAlign: "center", margin: 0 }}>Pick at least one creature to take in{pick === null ? "" : ` (Team ${pick + 1} has nobody who can go)`}.</p>}
      </footer>
      </div>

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
