"use client";
// app/lab/walls/page.tsx — 🧪 wall tiles (the props brief, 2026-12-30; the user: "'wall tiles' … current walls adapted to make
// something unique", as the mouse hole was): kit F's north wall edited in one place each (lib/render3d/tiles.ts LAB_WALLS), in
// the game's own 3D view on a made-up run with no foes, or as the game puts them (all but the arrow slit, since 2026-12-30). Nothing is saved.
// Three.js is loaded on this page only.

import dynamic from "next/dynamic";

const InGame = dynamic(() => import("./InGame"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Building a run…</p> });

export default function WallsLab() {
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Wall tiles</h1>
      <InGame />
    </div>
  );
}
