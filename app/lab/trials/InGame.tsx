"use client";
// app/lab/trials/InGame.tsx — the Trials' stages (lib/trials; docs/design/trials.md) in the game's own 3D view
// (components/WalkView3D.tsx), each made just as the game makes it (lib/trials/stage.ts startTrialStage), held in memory:
// pick a stage, jump to any of its rooms, and walk about (tap, or WASD). Foes are taken out unless you ask for them (one
// that spots you holds you still for a fight the lab never starts). Everything's shown as seen. Nothing is saved.

import { useState } from "react";
import dynamic from "next/dynamic";
import { walkInto, walkKeep, walkRoom } from "@/lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun, type Room } from "@/lib/dungeon/run";
import { roomCentre } from "@/lib/dungeon/layout";
import { CHAPTERS } from "@/lib/trials/chapters";
import { startTrialStage, type TrialStage } from "@/lib/trials/stage";
import { CHAIR_SAMPLES, CHAIR_PICK } from "@/lib/render3d/props3d";

const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const TEAM = [
  { id: "a", name: "Moss Wolf", rarity: "uncommon" as const, creatureId: "moss_wolf", maxHp: 60 },
  { id: "b", name: "Amber Wasp", rarity: "common" as const, creatureId: "amber_wasp", maxHp: 40 },
  { id: "c", name: "Moss Wolf", rarity: "common" as const, creatureId: "moss_wolf", maxHp: 50 },
];
const STAGES: { stage: TrialStage; dungeon: string }[] = CHAPTERS.flatMap((c) => c.dungeons.flatMap((d) => d.stages.map((stage) => ({ stage, dungeon: d.name }))));

const calm = (x: Room): Room => (x.enemies ? { ...x, done: true, enemies: undefined, container: undefined } : x);
function make(stage: TrialStage, foes: boolean, room?: string): DungeonRun {
  let run = startTrialStage(stage, "lab", "lab", "lab", ["a", "b", "c"], { a: 1, b: 1, c: 1 });
  if (!foes) run = { ...run, current: run.current && calm(run.current), walk: { ...run.walk!, rooms: Object.fromEntries(Object.entries(run.walk!.rooms).map(([id, x]) => [id, calm(x)])) } };
  return room && room !== run.map.start ? walkInto(run, room) : run;
}

// (?stage=<n>&room=<id>&foes=1 opens on one: a link to a room, or a screenshot of it.)
const asked = () => { const q = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search); const p = Math.min(STAGES.length - 1, Math.max(0, Number(q.get("stage") ?? 0) || 0)); const r = q.get("room") ?? undefined; return { p, r: r && STAGES[p].stage.layout.rooms[r] ? r : undefined, f: q.get("foes") === "1" }; };

export default function InGame() {
  const [first] = useState(asked);
  const [pick, setPick] = useState(first.p);
  const [foes, setFoes] = useState(first.f);
  const [room, setRoom] = useState<string | undefined>(first.r);
  const [run, setRun] = useState<DungeonRun>(() => make(STAGES[first.p].stage, first.f, first.r));
  const [n, setN] = useState(0);
  const { stage, dungeon } = STAGES[pick];
  const go = (p: number, f: boolean, r?: string) => { setPick(p); setFoes(f); setRoom(r); setRun(make(STAGES[p].stage, f, r)); setN((q) => q + 1); };
  const startAt = room ? roomCentre(stage.layout.rooms[room]) : stage.startAt;
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  const here = run.path[run.path.length - 1];
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 220px", maxWidth: 360, display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ fontSize: 13, color: "#aaa", margin: 0 }}>Each stage as the game makes it, by torchlight. Tap to walk, or WASD. Nothing is saved.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {STAGES.map((s, i) => <button key={s.stage.id} style={btn(i === pick)} onClick={() => go(i, foes)}>{s.stage.name}</button>)}
        </div>
        <p style={{ fontSize: 15, margin: 0 }}>{dungeon}{dungeon !== stage.name ? ` · ${stage.name}` : ""}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {Object.keys(stage.layout.rooms).map((id) => <button key={id} style={btn(id === (room ?? stage.layout.start))} onClick={() => go(pick, foes, id)}>{id}</button>)}
        </div>
        <button style={btn(foes)} onClick={() => go(pick, !foes, room)}>{foes ? "Foes shown (they'll hold you still)" : "Foes taken out"}</button>
        <p style={{ fontSize: 13, color: "#ccc", margin: 0 }}>{stage.lines?.[room ?? stage.layout.start]}</p>
      </div>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          <WalkView3D key={n} walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={here} room={(id) => walkRoom(run, id)} busy={false}
            been={run.path} cleared={run.cleared} scroll={false} onScrollClose={() => {}} team={TEAM} hp={run.hp}
            onEnter={(id, st) => setRun((r) => walkInto(walkKeep(r, st), id))} onSpotted={() => {}}
            onObject={() => {}} onCage={() => {}} onHeal={() => {}} onKeep={(st) => setRun((r) => walkKeep(r, st))}
            seeAll startIn={room ?? stage.layout.start} startAt={startAt} chairArt={CHAIR_SAMPLES[CHAIR_PICK]} />
        </div>
      </div>
    </div>
  );
}
