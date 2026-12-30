"use client";
// app/lab/walls/InGame.tsx — the lab-only wall tiles (lib/render3d/tiles.ts LAB_WALLS, labWallVariants) on a made-up
// Labyrinth run's top walls, in the game's own 3D view (components/WalkView3D.tsx `labWalls`), as /lab/alcoves shows its
// alcoves: all of them mixed or one at a time (that one on more of the walls), shown or hidden; jump room to room, or
// walk about (tap, or WASD). Every room's foes are cleared. Everything's shown as seen. Nothing is saved.

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { newWalkRun } from "@/lib/world/migrate";
import { startWalkRun, walkInto, walkKeep, walkRoom } from "@/lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun, type Room } from "@/lib/dungeon/run";
import { layoutFloorplan } from "@/lib/dungeon/layout";
import { LAB_WALLS, LAB_WALL_SHARE, LAB_FACE0, labWallSpots } from "@/lib/render3d/tiles";
import { CHAIR_SAMPLES, CHAIR_PICK } from "@/lib/render3d/props3d";
import type { LabWalls } from "@/components/WalkView3D";

const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const TEAM = [
  { id: "a", name: "Moss Wolf", rarity: "uncommon" as const, creatureId: "moss_wolf", maxHp: 60 },
  { id: "b", name: "Amber Wasp", rarity: "common" as const, creatureId: "amber_wasp", maxHp: 40 },
  { id: "c", name: "Moss Wolf", rarity: "common" as const, creatureId: "moss_wolf", maxHp: 50 },
];
const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const V = 27;
// What each one is, in a few words.
const ABOUT: Record<(typeof LAB_WALLS)[number], string> = {
  crack: "A cracked block", crumble: "A crumbled hole", arch: "A bricked-up arch", niche: "A niche with a skull", drain: "A drain grate",
  scorch: "Soot from an old torch", roots: "Roots breaking through", stain: "A damp streak and moss", tally: "Tally marks",
  slit: "An arrow slit (not in the game)", chains: "Rings and chains", face: "A carved face",
};
// One shown alone is put on this share of the top walls, so it's easy to find.
const ALONE_SHARE = 0.5;

const calm = (x: Room): Room => (x.enemies ? { ...x, done: true, enemies: undefined } : x);
function noFoes(run: DungeonRun): DungeonRun {
  const rooms = Object.fromEntries(Object.entries(run.walk!.rooms).map(([id, x]) => [id, calm(x)]));
  return { ...run, current: run.current && calm(run.current), walk: { ...run.walk!, rooms } };
}
const rollRun = (seed: number) => noFoes(newWalkRun(startWalkRun(["a", "b", "c"], ["a", "b", "c"], { a: 1, b: 1, c: 1 }, 1, [{}, {}], false, seeded(seed), 1, false, true, true, V, "dug"), V));
// Where the lab's walls go (as the 3D view works them out: its stream, seed 931), the room each is in and where to stand
// to see it (just in front of it). (One beside a mouse hole or a web isn't drawn, so now and then a spot shows plain wall.)
function wallsOf(run: DungeonRun, w: LabWalls | undefined): { id: string; kind: number; at: { x: number; y: number } }[] {
  const fp = layoutFloorplan(run.walk!.layout), out: { id: string; kind: number; at: { x: number; y: number } }[] = [];
  if (!w) return Object.keys(fp.rooms).sort().map((id) => { const r = fp.rooms[id][0]; return { id, kind: -1, at: { x: r.x + Math.floor(r.w / 2), y: r.y + 1 } }; });
  for (const s of labWallSpots(fp, seeded(931), w.kinds, w.share)) {
    const id = Object.keys(fp.rooms).find((k) => fp.rooms[k].some((r) => s.x >= r.x && s.x < r.x + r.w && s.y >= r.y && s.y < r.y + r.h));
    if (id && fp.rooms[id].some((r) => s.y + 1 < r.y + r.h)) out.push({ id, kind: s.code - LAB_FACE0, at: { x: s.x, y: s.y + 1 } });
  }
  return out;
}

export default function InGame() {
  const [seed, setSeed] = useState(1);
  const [base, setBase] = useState(() => rollRun(1));
  const [at, setAt] = useState(0);
  const [n, setN] = useState(0);
  const [show, setShow] = useState(true);
  const [only, setOnly] = useState<number | null>(null);
  const shown = (s: boolean, o: number | null): LabWalls | undefined => (!s ? undefined : o === null ? { share: LAB_WALL_SHARE * 2 } : { kinds: [o], share: ALONE_SHARE });
  const labWalls = useMemo(() => shown(show, only), [show, only]);
  const rooms = useMemo(() => wallsOf(base, labWalls), [base, labWalls]);
  const [run, setRun] = useState<DungeonRun>(() => walkInto(base, wallsOf(base, shown(true, null))[0].id));
  const go = (b: DungeonRun, i: number, w = labWalls) => { const list = wallsOf(b, w), r = list[i % list.length]; setRun(walkInto(b, r.id)); setAt(i % list.length); setN((q) => q + 1); };
  const pick = (s: boolean, o: number | null) => { setShow(s); setOnly(o); go(base, s ? 0 : at, shown(s, o)); };
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  const here = run.path[run.path.length - 1], r = rooms[at];
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 220px", maxWidth: 360, display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ fontSize: 13, color: "#aaa", margin: 0 }}>Kit F&apos;s top wall, edited in one place each. A made-up run (seed {seed}) with no foes. Tap to walk, or WASD. The game has all but the arrow slit, a few to a run (The game&apos;s shows them as it puts them). Nothing is saved.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={btn(show)} onClick={() => pick(true, only)}>Show them</button>
          <button style={btn(!show)} onClick={() => { setShow(false); setN((q) => q + 1); }}>The game&apos;s</button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={btn(only === null)} onClick={() => pick(true, null)}>All, mixed</button>
          {LAB_WALLS.map((w, i) => (
            <button key={w} title={ABOUT[w]} style={{ ...btn(only === i), display: "flex", alignItems: "center", gap: 6 }} onClick={() => pick(true, i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/sprites/walk/kit-f-north-${w}.png`} alt="" style={{ height: 40, imageRendering: "pixelated" }} />{ABOUT[w]}
            </button>
          ))}
        </div>
        <p style={{ fontSize: 15, margin: 0 }}>{show ? `Wall ${at + 1} of ${rooms.length}${r && r.kind >= 0 ? `: ${ABOUT[LAB_WALLS[r.kind]].toLowerCase()}` : ""}` : `Room ${at + 1} of ${rooms.length}`}</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={btn(false)} onClick={() => go(base, at + 1)}>{show ? "Next wall" : "Next room"}</button>
          <button style={btn(false)} onClick={() => { const b = rollRun(seed + 1); setSeed(seed + 1); setBase(b); go(b, 0); }}>Another run</button>
        </div>
      </div>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          <WalkView3D key={n} walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={here} room={(id) => walkRoom(run, id)} busy={false}
            been={run.path} cleared={run.cleared} scroll={false} onScrollClose={() => {}} team={TEAM} hp={run.hp}
            onEnter={(id, st) => setRun((x) => walkInto(walkKeep(x, st), id))} onSpotted={() => {}}
            onObject={() => {}} onCage={() => {}} onHeal={() => {}} onKeep={(st) => setRun((x) => walkKeep(x, st))}
            seeAll startIn={r?.id} startAt={r?.at} chairArt={CHAIR_SAMPLES[CHAIR_PICK]} labWalls={labWalls} />
        </div>
      </div>
    </div>
  );
}
