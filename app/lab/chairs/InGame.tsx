"use client";
// app/lab/chairs/InGame.tsx — 🧪 world version 26's themed spots and open alcoves in the game's own 3D view
// (components/WalkView3D.tsx) on a made-up Labyrinth run held in memory, as /lab/pocket shows the lever: jump to a
// dining spot, a guard post, a study nook, or an alcove holding crates, the machine or a chest, then walk about (tap, or
// WASD). The run holds no foes. Everything's shown as seen. Nothing is saved.

import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { newWalkRun } from "@/lib/world/migrate";
import { startWalkRun, walkInto, walkKeep, walkRoom } from "@/lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun, type Room } from "@/lib/dungeon/run";
import { panelOfSubcell } from "@/lib/world/grid";
import { layoutFloorplan } from "@/lib/dungeon/layout";
import { ROCK } from "@/lib/dungeon/floorplan";
import { placedAt, placedLike } from "@/lib/world/walkWorld";
import { CHAIR_SAMPLES, type ChairSample } from "@/lib/render3d/props3d";

const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const TEAM = [
  { id: "a", name: "Moss Wolf", rarity: "uncommon" as const, creatureId: "moss_wolf", maxHp: 60 },
  { id: "b", name: "Amber Wasp", rarity: "common" as const, creatureId: "amber_wasp", maxHp: 40 },
  { id: "c", name: "Moss Wolf", rarity: "common" as const, creatureId: "moss_wolf", maxHp: 50 },
];
const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
// (At world version 26 whatever new runs are made at, so the lab always shows it: version.ts NEW_RUNS_V.)
const V = 26;
const rollRun = (seed: number) => newWalkRun(startWalkRun(["a", "b", "c"], ["a", "b", "c"], { a: 1, b: 1, c: 1 }, 1, [{}, {}], false, seeded(seed), 1, false, true, true, V), V);

type Kind = "dining" | "guard" | "study" | "boxes" | "vendor" | "chest";
const KINDS: [Kind, string][] = [["dining", "Dining spot"], ["guard", "Guard post"], ["study", "Study nook"], ["boxes", "Alcove: crates"], ["vendor", "Alcove: machine"], ["chest", "Alcove: chest"]];
type Spot = { room: string; at: { x: number; y: number } };

// Every room of each kind in the run, and where to stand to look at it (two tiles south of the table, or of the alcove's
// mouth), worked out from the run's saved placements (as the screen reads them: placedAt).
function spotsOf(run: DungeonRun): Record<Kind, Spot[]> {
  const out: Record<Kind, Spot[]> = { dining: [], guard: [], study: [], boxes: [], vendor: [], chest: [] }, walk = run.walk!;
  const has = (id: string) => !!placedAt(walk, id);
  for (const id of Object.keys(walk.layout.rooms).sort()) {
    const r = walkRoom(run, id), a = r?.alcove;
    if (a) out[a.fill].push({ room: id, at: { x: a.inside.x + a.inside.w / 2 - 0.5, y: a.inside.y + a.inside.h + 1 } });
    const t = placedAt(walk, `table:${id}`);
    if (!t || !has(`chair:${id}:0`)) continue;
    // (A study's chair stands between its bookcase and its table.)
    const shelf = placedAt(walk, `shelf:${id}`);
    const study = !!shelf && placedLike(walk, `chair:${id}:`).some((i) => i.sy > shelf.sy && i.sy < t.sy);
    const kind: Kind = has(`decor:${id}:post:0`) ? "guard" : study ? "study" : "dining";
    out[kind].push({ room: id, at: { x: panelOfSubcell(t.sx), y: panelOfSubcell(t.sy) + 2 } });
  }
  return out;
}
// (From the seed on, the first run with every kind: a dungeon run has 60 rooms, so most do.)
function rollWithAll(seed: number): { run: DungeonRun; seed: number } {
  for (let s = seed; s < seed + 30; s++) { const run = rollRun(s); if (KINDS.every(([k]) => spotsOf(run)[k].length)) return { run, seed: s }; }
  return { run: rollRun(seed), seed };
}

// Every room cleared of foes: one that spots you would hold you still (the "!") for a fight the lab never starts.
const calm = (x: Room): Room => (x.enemies ? { ...x, done: true, enemies: undefined } : x);
function noFoes(run: DungeonRun): DungeonRun {
  const rooms = Object.fromEntries(Object.entries(run.walk!.rooms).map(([id, x]) => [id, calm(x)]));
  return { ...run, current: run.current && calm(run.current), walk: { ...run.walk!, rooms } };
}
// Into a spot's room, stood on the nearest open floor to where it says (never on rock or a thing standing there).
function enter(base: DungeonRun, s: Spot): DungeonRun { return walkInto(noFoes(base), s.room); }
function standNear(run: DungeonRun, at: { x: number; y: number }): { x: number; y: number } {
  const fp = layoutFloorplan(run.walk!.layout), taken = new Set(placedLike(run.walk, "").map((i) => `${panelOfSubcell(i.sx)},${panelOfSubcell(i.sy)}`));
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < fp.w && y < fp.h && fp.tiles[y * fp.w + x] !== ROCK && !taken.has(`${x},${y}`);
  const x0 = Math.round(at.x), y0 = Math.round(at.y);
  for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && open(x0 + dx, y0 + dy)) return { x: x0 + dx, y: y0 + dy };
  }
  return at;
}

export default function InGame({ art }: { art: ChairSample }) {
  // (The page opens on the first run's dining spot.)
  const [first] = useState(() => { const f = rollWithAll(1), s = spotsOf(f.run).dining[0]; return { ...f, run: enter(f.run, s), spot: s }; });
  const [seed, setSeed] = useState(first.seed);
  const [run, setRun] = useState<DungeonRun>(first.run);
  const spots = useMemo(() => spotsOf(run), [run]);
  const [kind, setKind] = useState<Kind>("dining");
  const [at, setAt] = useState(0); // which of that kind (pressing its button again goes on to the next)
  const [n, setN] = useState(0);
  const [startIn, setStartIn] = useState<string | undefined>(first.spot.room);
  const [startAt, setStartAt] = useState<{ x: number; y: number } | undefined>(() => standNear(first.run, first.spot.at));
  const [building, setBuilding] = useState(false);
  const busy = useRef<"waiting" | number | null>(null);
  const drawn = () => { if (typeof busy.current === "number" && ++busy.current >= 2) { busy.current = null; setBuilding(false); } };
  const rebuild = (work: () => void) => {
    if (busy.current) return;
    busy.current = "waiting"; setBuilding(true);
    setTimeout(() => { work(); busy.current = 0; }, 150);
  };
  const go = (base: DungeonRun, k: Kind, i = 0) => {
    const list = spotsOf(base)[k], s = list[i % Math.max(1, list.length)];
    if (!s) return;
    setKind(k); setAt(i % list.length);
    setRun(enter(base, s));
    setStartIn(s.room); setStartAt(standNear(base, s.at)); setN((q) => q + 1);
  };
  const another = () => rebuild(() => { const next = rollWithAll(seed + 1); setSeed(next.seed); go(next.run, spotsOf(next.run)[kind].length ? kind : "dining"); });

  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  const here = run.path[run.path.length - 1];
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 220px", maxWidth: 340, display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ fontSize: 13, color: "#aaa", margin: 0 }}>A made-up Labyrinth run (seed {seed}), by torchlight. Tap to walk, or WASD. Press a kind again for its next one. Nothing is saved.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {/* (Each press of the kind you're on goes to its next one in the run: "2/5".) */}
          {KINDS.map(([k, name]) => { const total = spots[k].length, mine = kind === k; return (
            <button key={k} disabled={!total} style={{ ...btn(mine), opacity: total ? 1 : 0.4 }} onClick={() => rebuild(() => go(run, k, mine ? at + 1 : 0))}>
              {name} {total ? `${mine ? at + 1 : "–"}/${total}` : "0"}
            </button>); })}
        </div>
        <button style={btn(false)} onClick={another}>Another run</button>
      </div>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          {building && (
            <div className="pixel-font" style={{ position: "absolute", inset: 0, zIndex: 7, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(10,10,18,0.85)", color: "#f1d9a0", fontSize: "4.5cqw" }}>
              Building a run…
            </div>
          )}
          {<WalkView3D key={n} walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={here} room={(id) => walkRoom(run, id)} busy={false}
            been={run.path} cleared={run.cleared} scroll={false} onScrollClose={() => {}} team={TEAM} hp={run.hp}
            onEnter={(id, st) => setRun((r) => walkInto(walkKeep(r, st), id))} onSpotted={() => {}}
            onObject={() => {}} onCage={() => {}} onHeal={() => {}} onKeep={(st) => setRun((r) => walkKeep(r, st))}
            seeAll startIn={startIn} startAt={startAt} onStats={drawn} chairArt={CHAIR_SAMPLES[art]} />}
        </div>
      </div>
    </div>
  );
}
