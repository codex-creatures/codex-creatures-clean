"use client";
// app/lab/props/page.tsx — 🧪 every 3D thing you can find in the Labyrinth (the user, 2026-11-17: "a lab of all
// 3D assets that can be found in the labyrinth"), drawn with the game's own models: all of them laid out on
// the floor, or one at a time up close under a torch, opened or shut. Nothing is saved; the game doesn't use it. On the live site since 2026-12-30 (the user: to look at the 3D things that were pictures).
// Three.js is loaded on this page only.

import { useState } from "react";
import { Stick } from "@/components/WalkParts";
import dynamic from "next/dynamic";
import { PROPS, WALK_INPUT, GROUPS, groupOf, FLAMES } from "./props";

const PropsScene = dynamic(() => import("./PropsScene"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

export default function PropsLab() {
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  const [walk, setWalk] = useState(true);
  const [near, setNear] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [close, setClose] = useState(false);
  const [flame, setFlame] = useState(0);
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  const shown = walk ? near : all ? null : at, p = shown === null ? undefined : PROPS[shown];
  return (
    <div style={{ background: "#111", color: "#f1d9a0", minHeight: "100vh", padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 18, margin: "0 0 4px" }}>The Labyrinth&apos;s 3D things</h1>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 8px", maxWidth: 560 }}>
        Everything you can find in the Labyrinth that&apos;s drawn in 3D, with the game&apos;s own models. Walk round them with the arrow keys or WASD, the stick, or tap the floor; or tap a name to look at it up close. Open swings lids and doors, puts out the campfire and uses the gem.
      </p>
      <div style={{ position: "relative", width: "100%", maxWidth: 560, aspectRatio: "4 / 3", borderRadius: 8, overflow: "hidden", containerType: "size" }}>
        <PropsScene at={at} all={all} open={open} walk={walk} close={close} flame={flame} onNear={setNear} />
        {walk && <Stick onPush={(q) => { WALK_INPUT.push = q; }} />}
      </div>
      {/* The one you're looking at: one line each, so nothing moves. */}
      <div style={{ maxWidth: 560, marginTop: 8, minHeight: 40 }}>
        <div style={{ fontWeight: 700, visibility: p ? "visible" : "hidden" }}>{p?.name ?? "-"}</div>
        <div style={{ fontSize: 12, color: "#cbbf9f", visibility: p ? "visible" : "hidden" }}>{p?.where ?? "-"}</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4, maxWidth: 560 }}>
        <button style={btn(walk)} onClick={() => { setWalk(true); setAll(false); }}>🔥 Walk around</button>
        <button style={btn(!walk && all)} onClick={() => { setWalk(false); setAll(true); }}>All of them</button>
        <button style={btn(open)} onClick={() => setOpen((v) => !v)}>{open ? "Open / used" : "Shut / unused"}</button>
        <button style={btn(close)} onClick={() => setClose((v) => !v)}>Closer</button>
      </div>
      {/* The flames: the game's, or a sample (on the torches and candles). */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, maxWidth: 560, alignItems: "center" }}>
        <span style={{ fontSize: 13 }}>Flames:</span>
        {FLAMES.map((f, i) => <button key={f.name} style={btn(flame === i)} onClick={() => setFlame(i)}>{f.name}</button>)}
      </div>
      {/* Grouped: what's in the game, then the drafts (improved and new), which the game doesn't draw. */}
      {GROUPS.filter(({ group }) => PROPS.some((q) => groupOf(q) === group)).map(({ group, title }) => (
        <div key={group} style={{ maxWidth: 560, marginTop: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: group === "game" ? "#f1d9a0" : "#9fd3a0", marginBottom: 4 }}>{title}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {PROPS.map((q, i) => groupOf(q) !== group ? null : <button key={q.id} style={btn(!walk && !all && at === i)} onClick={() => { setAt(i); setAll(false); if (walk) WALK_INPUT.jump = i; }}>{q.name}</button>)}
          </div>
        </div>
      ))}
    </div>
  );
}
