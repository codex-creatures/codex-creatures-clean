"use client";
// app/lab/battleroom/page.tsx — 🧪 (on the live site for the user to try: it writes no saves) a fight staged in the room it's in (the user, 2026-12-02: "make it look
// more like whatever the room it's in… a 4 height creature looking across the room"). A made-up run in the
// game's 3D view, standing in a fight room with its foes held still. "Call them" sounds the room's alarm:
// the foes come at you as in the game, the screen breaks up in a pixel dissolve (components/pixelDissolve.ts),
// the 3D view takes one picture of the room from low down, from a spot near the fight with a clear view of it
// (lib/render3d/battleView.ts; WalkView3D's Stage3D), and the battle plays on
// that picture instead of the drawn chamber, coming up out of the dissolve. Nothing is saved (no battle
// history either). Dev tool: Three.js is loaded on this page only.

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { GAME_VIEW, type Stage3D, type View3D, type WalkLab } from "@/components/WalkView3D";
import { BattleView, usePlayableBattle, type MemberInfo } from "@/components/BattleScreen";
import { paintDissolve } from "@/components/pixelDissolve";
import { newWalkRun } from "@/lib/world/migrate";
import { startWalkRun, walkInto, walkKeep, walkRoom, type WalkDungeon } from "@/lib/dungeon/walkRun";
import { dungeonOf, fightEnemies, enemyFighter, gearOf, gearName, type DungeonRun, type Room } from "@/lib/dungeon/run";
import { layoutFloorplan } from "@/lib/dungeon/layout";
import { parentOf } from "@/lib/dungeon/foes";
import { packById } from "@/lib/dungeon/packs";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { creatureTypeLabel } from "@/lib/creatures/creatureType";
import { buildFighter } from "@/lib/combat/loadout";
import { rollGear } from "@/lib/items/gear";
import { FOE_SIZE5_U } from "@/lib/world/objects";
import { SIZE_HEIGHT } from "@/lib/creatures/sizes";
import { battleViewpoint, VIEW_DIST } from "@/lib/render3d/battleView";

const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

// 🧪 The numbers to try (the user approved the dissolve with about a second in all: 2026-12-02).
const FADE_OUT = 0.9;   // s: the dissolve out of the dungeon (the game's fade is foes.ts FADE_TIME, 0.6)
const FADE_IN = 0.4;    // s: …and the battle coming up out of it
const SETTLE_MS = 300;  // ms: the backdrop's camera and sprites settle before the picture's taken
const AIM_U = 0.7;      // u: the height the camera looks at, over the room's middle
const SIZE4_EYE = SIZE_HEIGHT[4] * FOE_SIZE5_U * 0.85; // u: a size-4 creature's eyes (85% of its height)

const TEAM_IDS = ["moss_wolf", "thicket_archer", "rust_beetle"];
const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const roll = (d: WalkDungeon, seed: number) => newWalkRun(startWalkRun(["a", "b", "c"], ["a", "b", "c"], { a: 1, b: 1, c: 1 }, 1, [{}, {}], false, seeded(seed), d));
const isFightRoom = (r: Room | undefined) => !!r && (r.kind === "easy" || r.kind === "hard") && (r.enemies?.length ?? 0) > 0 && !r.done;
// The run's fight rooms, packs first (they're the new thing to look at).
const fightRooms = (run: DungeonRun) => Object.keys(run.walk!.rooms).filter((id) => isFightRoom(run.walk!.rooms[id]))
  .sort((a, b) => Number(!!run.walk!.rooms[b].pack) - Number(!!run.walk!.rooms[a].pack) || (a < b ? -1 : 1));

type Phase = "walk" | "called" | "staging" | "battle";

export default dynamic(() => Promise.resolve(BattleRoomLab), { ssr: false });

function BattleRoomLab() {
  const [dungeon, setDungeon] = useState<WalkDungeon>(1);
  const [seed, setSeed] = useState(11);
  const [run, setRun] = useState<DungeonRun>(() => roll(1, 11));
  const rooms = useMemo(() => fightRooms(run), [run]);
  const [pick, setPick] = useState(0);
  const [n, setN] = useState(0); // (start the walk afresh)
  const [phase, setPhase] = useState<Phase>("walk");
  const [backdrop, setBackdrop] = useState<string | null>(null);
  // The backdrop's camera.
  const [persp, setPersp] = useState(true);
  const [eye, setEye] = useState(SIZE4_EYE);
  const [dist, setDist] = useState(VIEW_DIST);
  const [stage, setStage] = useState<Stage3D | null>(null); // (worked out as the fight starts: where you are then)
  const [viewNote, setViewNote] = useState("");             // …and how it went, to show
  const [hfov, setHfov] = useState(75);
  const lab = useRef<WalkLab | null>(null);
  const battle = usePlayableBattle(undefined, { history: false });
  const fadeIn = useRef<HTMLCanvasElement>(null);

  const roomId = rooms[pick % Math.max(1, rooms.length)];
  const room = roomId ? walkRoom(run, roomId) : undefined;
  const here = run.path[run.path.length - 1];
  const plan = useMemo(() => layoutFloorplan(run.walk!.layout), [run.walk]);

  const restart = () => { setPhase("walk"); setBackdrop(null); battle.clear(); setN((k) => k + 1); };
  const reroll = (d: WalkDungeon, s: number) => { setDungeon(d); setSeed(s); setRun(roll(d, s)); setPick(0); restart(); };
  const nextRoom = () => { setRun(roll(dungeon, seed)); setPick((p) => p + 1); restart(); };
  const again = () => { setRun(roll(dungeon, seed)); restart(); };

  // The backdrop's camera: a spot near the fight (where you stand as they reach you) with a clear view of it.
  const stageFor = (L: WalkLab): Stage3D | null => {
    if (!roomId) return null;
    const floors = plan.rooms[parentOf(roomId)] ?? [];
    if (floors.length === 0) return null;
    const at = { x: Math.round(L.sim.me.x), y: Math.round(L.sim.me.y) };
    const v = battleViewpoint(L.sim.live, floors, L.solid(), at, dist);
    const moved = Math.hypot(v.to.x - at.x, v.to.y - at.y);
    setViewNote(`View: ${v.blocked === 0 ? "clear" : v.blocked < 0 ? "nowhere to stand" : `${v.blocked} blocked`}${moved ? `, looking ${moved.toFixed(1)} tiles off you` : ", looking at you"}`);
    const far = Math.hypot(v.to.x - v.from.x, v.to.y - v.from.y);
    return { from: v.from, to: v.to, aim: AIM_U, eye, pitch: Math.atan2(eye - AIM_U, far), hfov, persp, across: far * 2 + 2 };
  };
  // Drawn as a backdrop: no lean, and sprites stood up for the low camera (dungeon3d.ts uprightStretch).
  const view: View3D = phase === "staging" && stage ? { ...GAME_VIEW, lean: 0, pitch: stage.pitch } : GAME_VIEW;

  const call = () => {
    if (!roomId || !lab.current) return;
    lab.current.sim.fadeTime = FADE_OUT;
    lab.current.call(roomId);
    setPhase("called");
  };
  // Seen and reached: stage the room, take its picture, then the battle on it.
  const spotted = () => {
    if (lab.current) setStage(stageFor(lab.current));
    setPhase("staging");
    window.setTimeout(() => {
      const L = lab.current;
      if (!L) return;
      L.snap().then((url) => {
        setBackdrop(url);
        startBattle();
        setPhase("battle");
      });
    }, SETTLE_MS);
  };
  const startBattle = () => {
    if (!room) return;
    const level = room.enemies?.[0]?.level ?? 5;
    const mine = TEAM_IDS.map((id) => {
      const t = CREATURE_BY_ID[id], g = rollGear("common", t);
      return { fighter: buildFighter(t, g.weapon, g.armor, undefined, undefined, undefined, undefined, level), info: { rarity: t.rarity, label: creatureTypeLabel(t.proficiency), creatureId: t.id } as MemberInfo };
    });
    const theirs: MemberInfo[] = fightEnemies(room).map((e) => ({
      rarity: CREATURE_BY_ID[e.creatureId].rarity, label: creatureTypeLabel(e.proficiency), creatureId: e.creatureId,
      weaponName: gearOf(e, "weapon") && gearName(gearOf(e, "weapon")!), armorName: gearOf(e, "armor") && gearName(gearOf(e, "armor")!),
    }));
    battle.start({ A: mine.map((m) => m.fighter), B: fightEnemies(room).map(enemyFighter) }, { A: mine.map((m) => m.info), B: theirs }, room.level ?? "normal", { title: "Lab · a room's fight" });
  };
  // The battle comes up out of the dissolve.
  useEffect(() => {
    if (phase !== "battle") return;
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / (FADE_IN * 1000));
      if (fadeIn.current) paintDissolve(fadeIn.current, 1 - t);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const chip = (on: boolean, label: string, onClick: () => void) => <button key={label} className="chip" data-active={on} onClick={onClick} style={{ minHeight: 36 }}>{label}</button>;
  const row = (label: string, chips: React.ReactNode) => <><div style={{ fontSize: 12, opacity: 0.7 }}>{label}</div><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{chips}</div></>;
  const enter = (id: string, st: Parameters<typeof walkKeep>[1]) => setRun((r) => walkInto(walkKeep(r, st), id));
  const pack = room?.pack ? packById(room.pack) : undefined;
  const foes = (room?.enemies ?? []).map((e) => CREATURE_BY_ID[e.creatureId]?.name ?? e.creatureId).join(", ");

  return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", color: "#eee", padding: 12, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 240px", maxWidth: 340, display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className="pixel-font" style={{ fontSize: 20, color: "#f1d9a0", margin: 0 }}>Fights in their room</h1>
        <p style={{ fontSize: 13, opacity: 0.75, margin: 0 }}>A made-up run, standing in a fight room, its foes held still. Call them: they come at you, the screen dissolves, and the fight plays on a picture of the room. Nothing is saved.</p>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {chip(dungeon === 0, "Encampment", () => reroll(0, seed))}
          {chip(dungeon === 1, "Labyrinth", () => reroll(1, seed))}
          {chip(dungeon === 2, "Hydra", () => reroll(2, seed))}
          {chip(false, "Another run", () => reroll(dungeon, seed + 1))}
        </div>
        <div className="pixel-font" style={{ fontSize: 13, color: "#f1d9a0" }}>
          Room {rooms.length ? (pick % rooms.length) + 1 : 0} of {rooms.length}{pack ? ` · pack: ${pack.name}` : ""}
        </div>
        <div style={{ fontSize: 12, opacity: 0.8, minHeight: 32 }}>{foes}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="pixel-btn" disabled={phase !== "walk" || !roomId} onClick={call} style={{ minHeight: 44 }}>📣 Call them</button>
          {chip(false, "Next room", nextRoom)}
          {chip(false, "Again", again)}
        </div>
        {row("Backdrop camera", <>
          {chip(persp, "Perspective", () => setPersp(true))}
          {chip(!persp, "Flat", () => setPersp(false))}
        </>)}
        {row("Eye height", <>
          {[1, SIZE4_EYE, 2.6].map((v) => chip(Math.abs(eye - v) < 1e-6, v === SIZE4_EYE ? `Size 4 (${v.toFixed(1)} u)` : `${v} u`, () => setEye(v)))}
        </>)}
        {row("Distance from the fight", <>{[3.5, VIEW_DIST, 6].map((d) => chip(dist === d, `${d} tiles`, () => setDist(d)))}</>)}
        {persp && row("Width of view", <>{[60, 75, 90].map((d) => chip(hfov === d, `${d}°`, () => setHfov(d)))}</>)}
        <p style={{ fontSize: 12, opacity: 0.6, margin: 0 }}>Camera changes show on the next fight (Again).</p>
        <div className="pixel-font" style={{ fontSize: 12, color: "#9fe0a8", minHeight: 16 }}>{viewNote}</div>
      </div>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative", display: "flex", flexDirection: "column" }}>
          {phase !== "battle" ? <>
            {roomId && <WalkView3D key={`${n}:${roomId}`} walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={here} room={(id) => walkRoom(run, id)} view={view}
              busy={phase === "walk"} been={run.path} cleared={run.cleared} scroll={false} onScrollClose={() => {}} team={[]} hp={run.hp}
              onEnter={enter} onSpotted={spotted} onObject={() => {}} onCage={() => {}} onHeal={() => {}} onKeep={(st) => setRun((r) => walkKeep(r, st))}
              seeAll startIn={roomId} stage={phase === "staging" ? stage : null} labRef={lab} dissolve />}
            {/* (Black while the picture's taken: the dissolve has finished by then, and the alarm may clear under it.) */}
            {phase === "staging" && <div aria-hidden style={{ position: "absolute", inset: 0, background: "#000", zIndex: 5 }} />}
          </> : battle.match && <>
            <BattleView battle={battle} backdrop={backdrop ?? undefined}
              finishedActions={<div style={{ display: "flex", gap: 8 }}><button className="pixel-btn" onClick={again}>Again</button><button className="pixel-btn" onClick={nextRoom}>Next room</button></div>} />
            <canvas ref={fadeIn} aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", imageRendering: "pixelated", pointerEvents: "none", zIndex: 50 }} />
          </>}
        </div>
      </div>
    </main>
  );
}
