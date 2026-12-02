"use client";
// app/lab/variants/page.tsx — 🧪 cursed and blessed creatures (the user, 2026-12-03; lib/creatures/variants.ts):
// a few creatures plain, cursed and blessed, as the game draws them on a card, as a big picture (the scan reveal,
// a fight) and as a tile in your collection, since at 1 in 1,000 nobody would see one otherwise. Nothing is saved.

import { useState } from "react";
import { CardFace } from "@/components/CardGallery";
import { CreatureArt } from "@/components/CreaturePortrait";
import { CreatureCard } from "@/components/TileGrid";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { VARIANT_INFO, variantName, type Variant } from "@/lib/creatures/variants";

const CREATURES = ["moss_wolf", "aurelius", "storm_phoenix", "plague_rat", "dire_wolf", "flicker_wisp"].filter((id) => CREATURE_BY_ID[id]);
const LOOKS: (Variant | undefined)[] = [undefined, "cursed", "blessed"];

export default function VariantsLab() {
  const [id, setId] = useState(CREATURES[0]);
  const t = CREATURE_BY_ID[id];
  return (
    <main style={{ minHeight: "100vh", background: "#15161b", color: "#d8d4c8", padding: 16, fontFamily: "inherit" }}>
      <h1 style={{ fontSize: 20, margin: "0 0 4px" }}>Cursed and blessed</h1>
      <p style={{ margin: "0 0 12px", opacity: 0.7, fontSize: 13 }}>1 in 1,000 on a scanned creature or card, then half and half. Pick a creature. Top to bottom: the creature (as in the scan reveal, its window and fights), its card, and its tile in your collection.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
        {CREATURES.map((c) => (
          <button key={c} onClick={() => setId(c)} style={{ minHeight: 44, padding: "0 12px", background: c === id ? "#3a3f4c" : "#23262f", color: "inherit", border: "1px solid #454a58" }}>
            {CREATURE_BY_ID[c].name}
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12, maxWidth: 640 }}>
        {LOOKS.map((v) => (
          <div key={v ?? "plain"} style={{ display: "grid", gap: 12, alignContent: "start" }}>
            <div className="pixel-font" style={{ textAlign: "center", color: v ? VARIANT_INFO[v].color : "#f1d9a0" }}>{v ? VARIANT_INFO[v].name : "Plain"}</div>
            <div style={{ position: "relative", aspectRatio: "1", background: "radial-gradient(ellipse at 50% 80%, #3a362e, #1c1d15 70%)", borderRadius: 8 }}>
              <CreatureArt creatureId={id} title={variantName(t.name, v)} variant={v} />
            </div>
            <CardFace t={t} creatureId={id} variant={v} />
            <CreatureCard d={{ name: variantName(t.name, v), rarity: t.rarity, creatureId: id, level: 12, variant: v }} onClick={() => {}} />
          </div>
        ))}
      </div>
    </main>
  );
}
