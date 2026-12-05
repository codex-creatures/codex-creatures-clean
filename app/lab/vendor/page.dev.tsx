"use client";
// app/lab/vendor/page.dev.tsx — 🧪 the Labyrinth's vending machine (lib/dungeon/vend.ts) on its own, to judge its
// look in each state: off (dim lights, unpaid), on (lights turning purple, gold, blue) and sold out (dark).
// Drag to turn it, wheel to zoom. Nothing is saved, and the game doesn't use this page.
// Dev tool: Three.js is loaded on this page only.

import { useState } from "react";
import dynamic from "next/dynamic";
import type { VendorState } from "./VendorScene";

const VendorScene = dynamic(() => import("./VendorScene"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const STATES: { state: VendorState; label: string }[] = [{ state: "off", label: "Found (unpaid)" }, { state: "on", label: "Paid for" }, { state: "sold", label: "Sold out" }];

export default function VendorLab() {
  const [state, setState] = useState<VendorState>("on");
  const [dark, setDark] = useState(true);
  const [spin, setSpin] = useState(false);
  const [reset, setReset] = useState(0);
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 12px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>The vending machine</h1>
      <div style={{ position: "relative", width: "100%", maxWidth: 480, aspectRatio: "3 / 4" }}>
        <VendorScene state={state} dark={dark} spin={spin} reset={reset} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12, maxWidth: 480 }}>
        {STATES.map((s) => <button key={s.state} style={btn(state === s.state)} onClick={() => setState(s.state)}>{s.label}</button>)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, maxWidth: 480 }}>
        <button style={btn(dark)} onClick={() => setDark(!dark)}>Pitch black {dark ? "on" : "off"}</button>
        <button style={btn(spin)} onClick={() => setSpin(!spin)}>Turntable {spin ? "on" : "off"}</button>
        <button style={btn(false)} onClick={() => setReset((n) => n + 1)}>Reset view</button>
      </div>
      <p style={{ color: "#a89878", fontSize: 13, maxWidth: 480 }}>
        Its prop recipe (lib/props/recipes/vendor.json): a PixelLab front in the dungeon palette on a box with the shared
        iron-tinted stone, outlined and toon lit, 1 × 1.96 × 0.5 u; three lamps over the drawing&apos;s sockets take turns at
        purple, gold and blue once it&apos;s paid for. Its light: three colours sliding past each other in the glass, a halo spilling out in front and three pools
        turning on the floor, lit from the moment it&apos;s found, dark once sold out. &quot;Pitch black&quot; is a room beyond your torch. The other drawings are in art/vendor-2026-12-06. Drag to turn, wheel to zoom.
      </p>
    </div>
  );
}
