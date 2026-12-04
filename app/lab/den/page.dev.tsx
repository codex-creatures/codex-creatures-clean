"use client";
// app/lab/den/page.dev.tsx — 🧪 the new Den (components/Den3D.tsx; the user, 2026-11-18) in a phone-sized
// box, with switches for what the game would hand it: the old wall (shut, the Labyrinth Stone in hand, gone),
// Klutz home, resting or away, visitors in the tavern, the tavern repaired and its pit. Taps go where
// the game's would. Nothing is saved; the game doesn't use it.

import { useState } from "react";
import dynamic from "next/dynamic";
import type { TavernQuest } from "@/lib/tavern";
import type { KlutzMode, Rubble } from "@/lib/den3d/objects";
import { DEN_ANGLES, DEN_DEFAULTS, type DenOptions } from "@/lib/den3d/setting";

const Den3D = dynamic(() => import("@/components/Den3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

export default function DenLab() {
  const [rubble, setRubble] = useState<Rubble>("dynamite");
  const [klutz, setKlutz] = useState<KlutzMode>("home");
  const [repaired, setRepaired] = useState(true);
  const [visitors, setVisitors] = useState(true);
  const [pit, setPit] = useState(true);
  const [trainees, setTrainees] = useState(1); // how many creatures are training in the pit (one with a walk, one without, a floater)
  const [key, setKey] = useState(0);
  const [opts, setOpts] = useState<DenOptions>(DEN_DEFAULTS); // (Settings' options, set here instead)
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  // A tavern as the game keeps it, with a merchant and a librarian calling (lib/tavern.ts tavernVisitors).
  const [now] = useState(() => Date.now());
  const tavern: TavernQuest = { accepted: true, dynamite: true, blasted: rubble === "open", repaired, pit,
    guests: visitors ? { merchant: { until: now + 3_600_000 }, librarian: { until: now + 3_600_000 } } : undefined };
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 4px" }}>The new Den</h1>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 8px", maxWidth: 400 }}>Drag to look round; tap a place (it goes there, as in the game). Stand-ins where the art isn&apos;t made yet.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, maxWidth: 400 }}>
        {(["shut", "dynamite", "open"] as Rubble[]).map((r) => <button key={r} style={btn(rubble === r)} onClick={() => { setRubble(r); setKey((n) => n + 1); }}>Wall: {({ shut: "shut", dynamite: "stone in hand", open: "gone" } as Record<Rubble, string>)[r]}</button>)}
        {(["home", "pool", "away"] as KlutzMode[]).map((m) => <button key={m} style={btn(klutz === m)} onClick={() => setKlutz(m)}>Klutz: {m}</button>)}
        <button style={btn(repaired)} onClick={() => setRepaired(!repaired)}>Tavern repaired</button>
        <button style={btn(visitors)} onClick={() => setVisitors(!visitors)}>Visitors</button>
        <button style={btn(pit)} onClick={() => setPit(!pit)}>Pit + portal</button>
        <button style={btn(trainees > 0)} onClick={() => setTrainees((trainees + 1) % 4)}>Training: {trainees}</button>
        <button style={btn(opts.names)} onClick={() => setOpts({ ...opts, names: !opts.names })}>Names</button>
        {DEN_ANGLES.map((a) => <button key={a} style={btn(opts.angle === a)} onClick={() => setOpts({ ...opts, angle: a })}>{a}°</button>)}
      </div>
      <div style={{ position: "relative", width: 390, height: 560, maxWidth: "100%", borderRadius: 8, overflow: "hidden", containerType: "size" }}>
        <Den3D key={key} rubble={rubble} onBlast={() => setRubble("open")} klutz={klutz} klutzNews={false} tavern={tavern} pit={pit ? { ready: true, who: ["gloom_gnome", "dire_wolf", "flicker_wisp"].slice(0, trainees) } : undefined}
          tavernNews={visitors} boardNews crateNews={false} cageNews caged="dire_wolf" options={opts} keep="none" />
      </div>
    </div>
  );
}
