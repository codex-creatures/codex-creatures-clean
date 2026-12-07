"use client";
// app/lab/chairs/page.tsx — 🧪 the chairs of world version 26's themed spots (lib/world/place.ts THEMES), drawn by the
// game's own code (components/Props3D.tsx ChairAs): one on its own, or a table with chairs round it facing it, as a
// dining spot has them; standing, or knocked over on its back or on its side (the user, 2026-12-08: "lab me the chairs
// both up and sideways"). Turn it any way. Nothing is saved. Three.js is loaded on this page only.

import { useState } from "react";
import dynamic from "next/dynamic";
import type { ChairFall } from "@/components/Props3D";
import { CHAIR_SAMPLES, CHAIR_PICK, type ChairSample } from "@/lib/render3d/props3d";

// "In the game": the game's own 3D view on a made-up run (./InGame.tsx), built in the browser only.
const InGame = dynamic(() => import("./InGame"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Building a run…</p> });
const ChairScene = dynamic(() => import("./ChairScene"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const FALLS: [ChairFall, string][] = [["up", "Standing"], ["back", "On its back"], ["side", "On its side"]];
// Which way a chair on its own faces, as the game turns them (place.ts: a chair faces its table; WalkView3D CHAIR_YAW).
const TURNS: [number, string][] = [[0, "Facing you"], [Math.PI / 2, "Side-on"], [Math.PI, "Facing away"]];
const BACKGROUNDS = [["#1a1a1f", "Dark"], ["#808080", "Grey"], ["#f4f4f4", "Light"]] as const;

export default function ChairsLab() {
  const [fall, setFall] = useState<ChairFall>("up");
  const [table, setTable] = useState(true);
  const [yaw, setYaw] = useState(0);
  const [game, setGame] = useState(true);
  const [view, setView] = useState<"models" | "game">("models");
  const [art, setArt] = useState<ChairSample>(CHAIR_PICK); // which PixelLab sample (props/chair3d) the chairs wear
  const [bg, setBg] = useState<string>(BACKGROUNDS[0][0]);
  const [reset, setReset] = useState(0);
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 4px" }}>Chairs</h1>
      <div style={{ display: "flex", gap: 8, margin: "0 0 8px" }}>
        <button style={btn(view === "models")} onClick={() => setView("models")}>Models</button>
        <button style={btn(view === "game")} onClick={() => setView("game")}>In the game</button>
      </div>
      {/* (The chair art samples to pick from: each a PixelLab front and seat, 2026-12-08.) */}
      <div style={{ display: "flex", gap: 8, margin: "0 0 8px", alignItems: "center" }}>
        <span style={{ fontSize: 13, color: "#aaa" }}>Art:</span>
        {(Object.keys(CHAIR_SAMPLES) as ChairSample[]).map((k) => <button key={k} style={btn(art === k)} onClick={() => setArt(k)}>{k.toUpperCase()}{k === CHAIR_PICK ? " (game)" : ""}</button>)}
      </div>
      {view === "game" ? <InGame art={art} /> : <>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 8px", maxWidth: 560 }}>
        As the Labyrinth builds them, from their PixelLab pictures (A, B, C: pick one). Drag to turn, scroll or pinch to zoom. With the table, the
        chairs at its ends are side-on and the knocked-over one is the chair at the front; on its own, turn it with the
        buttons under the picture. In the game a knocked-over chair lies on its back today. Game camera: looking down at 60° as the Labyrinth&apos;s camera does,
        where every art pixel shows square, 48 a unit; turned any other way, standing faces&apos; pixels look taller than wide (the
        table&apos;s too), as the art is laid for that camera.
      </p>
      <div style={{ position: "relative", width: "100%", maxWidth: 560, aspectRatio: "1 / 1", borderRadius: 8, overflow: "hidden" }}>
        <ChairScene fall={fall} table={table} yaw={yaw} bg={bg} reset={reset} game={game} art={art} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, maxWidth: 560 }}>
        {FALLS.map(([k, name]) => <button key={k} style={btn(fall === k)} onClick={() => setFall(k)}>{name}</button>)}
      </div>
      {!table && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, maxWidth: 560 }}>
        {TURNS.map(([y, name]) => <button key={name} style={btn(yaw === y)} onClick={() => setYaw(y)}>{name}</button>)}
      </div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, maxWidth: 560 }}>
        <button style={btn(game)} onClick={() => setGame(!game)}>Game camera</button>
        <button style={btn(table)} onClick={() => setTable(!table)}>At a table</button>
        {BACKGROUNDS.map(([c, name]) => <button key={c} style={btn(bg === c)} onClick={() => setBg(c)}>{name}</button>)}
        <button style={btn(false)} onClick={() => setReset((n) => n + 1)}>Reset view</button>
      </div>
      </>}
    </div>
  );
}
