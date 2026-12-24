"use client";
// app/lab/alcoves/page.tsx — the dug alcoves (the user, 2026-12-25: more "pockets", "a corridor behind it"; world version 27):
// alcoves dug back into the rock behind the rooms' top walls (lib/dungeon/alcove.ts addDugAlcoves), beside the open
// ones before them, in the game's own 3D view on a made-up run with no foes. Nothing is saved. Three.js is loaded on this page only.

import dynamic from "next/dynamic";

const InGame = dynamic(() => import("./InGame"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Building a run…</p> });

export default function AlcovesLab() {
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Alcoves</h1>
      <InGame />
    </div>
  );
}
