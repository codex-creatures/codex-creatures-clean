"use client";
// app/lab/alcoves/InGame.tsx — the dug alcoves (lib/dungeon/alcove.ts addDugAlcoves; the user, 2026-12-25; world version 27) in the
// game's own 3D view (components/WalkView3D.tsx) on a made-up Labyrinth run held in memory, as /lab/chairs shows the
// themed spots: jump from one alcove to the next, or flick to the open alcoves before them (version 26) on the same seed, and walk about (tap,
// or WASD). Every room's foes are cleared (a foe that spots you holds you still for a fight the lab never starts).
// Everything's shown as seen. Nothing is saved.

import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { newWalkRun } from "@/lib/world/migrate";
import { startWalkRun, walkInto, walkKeep, walkRoom } from "@/lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun, type Room } from "@/lib/dungeon/run";
import { panelOfSubcell } from "@/lib/world/grid";
import { layoutFloorplan } from "@/lib/dungeon/layout";
import { ROCK } from "@/lib/dungeon/floorplan";
import { placedLike } from "@/lib/world/walkWorld";
import { CHAIR_SAMPLES, CHAIR_PICK } from "@/lib/render3d/props3d";

const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const TEAM = [
  { id: "a", name: "Moss Wolf", rarity: "uncommon" as const, creatureId: "moss_wolf", maxHp: 60 },
  { id: "b", name: "Amber Wasp", rarity: "common" as const, creatureId: "amber_wasp", maxHp: 40 },
  { id: "c", name: "Moss Wolf", rarity: "common" as const, creatureId: "moss_wolf", maxHp: 50 },
];
const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const V = 26;
type Way = "dug" | "open";

// Every room cleared of foes.
const calm = (x: Room): Room => (x.enemies ? { ...x, done: true, enemies: undefined } : x);
function noFoes(run: DungeonRun): DungeonRun {
  const rooms = Object.fromEntries(Object.entries(run.walk!.rooms).map(([id, x]) => [id, calm(x)]));
  return { ...run, current: run.current && calm(run.current), walk: { ...run.walk!, rooms } };
}
const rollRun = (seed: number, way: Way) => noFoes(newWalkRun(startWalkRun(["a", "b", "c"], ["a", "b", "c"], { a: 1, b: 1, c: 1 }, 1, [{}, {}], false, seeded(seed), 1, false, true, true, V, way), V));

type Spot = { room: string; at: { x: number; y: number }; fill: string };
// Every alcove in the run, and where to stand to look at it (two tiles south of its mouth).
function spotsOf(run: DungeonRun): Spot[] {
  const out: Spot[] = [], walk = run.walk!;
  for (const id of Object.keys(walk.layout.rooms).sort()) {
    const a = walkRoom(run, id)?.alcove;
    if (a) out.push({ room: id, fill: a.fill, at: { x: a.inside.x + a.inside.w / 2 - 0.5, y: a.inside.y + a.inside.h + 1 } });
  }
  return out;
}
// Stood on the nearest open floor to where a spot says (never on rock or a thing standing there).
function standNear(run: DungeonRun, at: { x: number; y: number }): { x: number; y: number } {
  const fp = layoutFloorplan(run.walk!.layout), taken = new Set(placedLike(run.walk, "").map((i) => `${panelOfSubcell(i.sx)},${panelOfSubcell(i.sy)}`));
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < fp.w && y < fp.h && fp.tiles[y * fp.w + x] !== ROCK && !taken.has(`${x},${y}`);
  const x0 = Math.round(at.x), y0 = Math.round(at.y);
  for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && open(x0 + dx, y0 + dy)) return { x: x0 + dx, y: y0 + dy };
  }
  return at;
}
const FILL: Record<string, string> = { boxes: "crates", vendor: "a machine", chest: "a chest" };

// (The page opens on the first run's first alcove.)
function opening(seed: number, way: Way) {
  const base = rollRun(seed, way), s = spotsOf(base)[0];
  return { run: s ? walkInto(base, s.room) : base, startIn: s?.room, startAt: s && standNear(base, s.at) };
}

export default function InGame() {
  const [first] = useState(() => opening(1, "dug"));
  const [seed, setSeed] = useState(1);
  const [way, setWay] = useState<Way>("dug");
  const [at, setAt] = useState(0);
  const [n, setN] = useState(0);
  const [run, setRun] = useState<DungeonRun>(first.run);
  const spots = useMemo(() => spotsOf(run), [run]);
  const [startIn, setStartIn] = useState<string | undefined>(first.startIn);
  const [startAt, setStartAt] = useState<{ x: number; y: number } | undefined>(first.startAt);
  const [building, setBuilding] = useState(false);
  const busy = useRef<"waiting" | number | null>(null);
  const drawn = () => { if (typeof busy.current === "number" && ++busy.current >= 2) { busy.current = null; setBuilding(false); } };
  const rebuild = (work: () => void) => {
    if (busy.current) return;
    busy.current = "waiting"; setBuilding(true);
    setTimeout(() => { work(); busy.current = 0; }, 150);
  };
  const go = (base: DungeonRun, i: number) => {
    const list = spotsOf(base), s = list[i % Math.max(1, list.length)];
    setRun(s ? walkInto(base, s.room) : base); setAt(s ? i % list.length : 0);
    setStartIn(s?.room); setStartAt(s && standNear(base, s.at)); setN((q) => q + 1);
  };
  const remake = (s: number, w: Way) => rebuild(() => { setSeed(s); setWay(w); go(rollRun(s, w), 0); });

  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  const here = run.path[run.path.length - 1], s = spots[at];
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 220px", maxWidth: 340, display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ fontSize: 13, color: "#aaa", margin: 0 }}>A made-up Labyrinth run (seed {seed}) with no foes, by torchlight. Tap to walk, or WASD. Nothing is saved.</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={btn(way === "dug")} onClick={() => remake(seed, "dug")}>Dug in (the game's)</button>
          <button style={btn(way === "open")} onClick={() => remake(seed, "open")}>Before (v26)</button>
        </div>
        <p style={{ fontSize: 15, margin: 0 }}>{spots.length} alcoves in this run{s ? `; number ${at + 1} holds ${FILL[s.fill]}` : ""}</p>
        <button disabled={!spots.length} style={{ ...btn(false), opacity: spots.length ? 1 : 0.4 }} onClick={() => rebuild(() => go(run, at + 1))}>Next alcove</button>
        <button style={btn(false)} onClick={() => remake(seed + 1, way)}>Another run</button>
      </div>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          {building && (
            <div className="pixel-font" style={{ position: "absolute", inset: 0, zIndex: 7, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(10,10,18,0.85)", color: "#f1d9a0", fontSize: "4.5cqw" }}>
              Building a run…
            </div>
          )}
          <WalkView3D key={n} walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={here} room={(id) => walkRoom(run, id)} busy={false}
            been={run.path} cleared={run.cleared} scroll={false} onScrollClose={() => {}} team={TEAM} hp={run.hp}
            onEnter={(id, st) => setRun((r) => walkInto(walkKeep(r, st), id))} onSpotted={() => {}}
            onObject={() => {}} onCage={() => {}} onHeal={() => {}} onKeep={(st) => setRun((r) => walkKeep(r, st))}
            seeAll startIn={startIn} startAt={startAt} onStats={drawn} chairArt={CHAIR_SAMPLES[CHAIR_PICK]} />
        </div>
      </div>
    </div>
  );
}
