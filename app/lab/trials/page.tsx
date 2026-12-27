"use client";
// app/lab/trials/page.tsx — the Trials' five stages (lib/trials; docs/design/trials.md) to look round in the game's own 3D view,
// made as the game makes them, held in memory. The Testing account only, as the Trials are (lib/trials/access.ts); it
// writes no saves. Three.js is loaded on this page only.

import dynamic from "next/dynamic";
import { useTrialsAccess } from "@/hooks/useTrialsAccess";

const InGame = dynamic(() => import("./InGame"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Building the stage…</p> });

export default function TrialsLab() {
  const access = useTrialsAccess();
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>The Trials&apos; stages</h1>
      {access === "yes" ? <InGame /> : <p style={{ color: "#888" }}>{access === "no" ? "For the Testing account only." : "Checking…"}</p>}
    </div>
  );
}
