"use client";
// components/GroundEffects.tsx
// What lies under a side's field (lib/combat/battle.ts: ground effects),
// drawn on the floor beneath its creatures:
// - the blood pool from Blood Sacrifice: the Blood Pool effect, with a drop
//   for each creature it's still waiting on before it bursts (lit drops: already hit);
// - Haemorrhage's blood: the Blood Pool, smaller and fainter;
// - a poison cloud (Choking Smog, Implode, the Hydra's breath): the Toxic Cloud,
//   with the rounds it has left;
// - caltrops: spikes scattered on the floor;
// - Countdown's count: the number left, over the floor;
// - the Brood Mother's silk: the Silk Floor web over the whole floor, with the rounds it has left (approved 2026-12-10).
// (The effects: lib/fx/moveFx.ts GROUND_FX, the user's approved loops, 2026-12-02.)

import type { GroundEffect } from "@/lib/combat/battle";
import { FX_PACKS, GROUND_FX, type FxName } from "@/lib/fx/moveFx";
import { Loop } from "./FxClip";
import Glyph from "./Glyph";

const loopOf = (name: FxName) => ({ ...FX_PACKS[name].whole, fps: FX_PACKS[name].fps, loop: true });

export default function GroundEffects({ ground, at }: { ground?: GroundEffect[]; at: React.CSSProperties }) {
  if (!ground?.length) return null;
  const blood = ground.find((g) => g.kind === "blood");
  const gore = ground.find((g) => g.kind === "gore");
  const cloud = ground.find((g) => g.kind === "cloud");
  const trops = ground.find((g) => g.kind === "caltrops");
  const silk = ground.find((g) => g.kind === "silk");
  const count = ground.find((g) => g.kind === "countdown");
  return (
    <>
      {count && <div aria-label={`Countdown: ${count.left} left`} className="ground-countdown pixel-font" style={at}>⏳ {count.left}</div>}
      {silk && (
        <div aria-label={`Silk: ${silk.rounds} rounds left`} className="ground-silk" style={at}>
          <Loop clip={loopOf(GROUND_FX.silk!)} />
          <span className="pixel-font"><Glyph icon="🕸" art="status_silk" title="Silk" size="1.4em" /> {silk.rounds}</span>
        </div>
      )}
      {trops && <div aria-label="Caltrops" className="ground-caltrops" style={at} />}
      {gore && <div aria-label={`Blood: toxic damage +${Math.round(gore.amp * 100)}%`} className="ground-gore" style={at}><Loop clip={loopOf(GROUND_FX.gore!)} style={{ opacity: 0.75 }} /></div>}
      {blood && (
        <div aria-label={`Blood pool: bursts in ${blood.entries - blood.count} more`} className="ground-blood" style={at}>
          <Loop clip={loopOf(GROUND_FX.blood!)} />
          <div className="ground-blood-drops pixel-font">
            {Array.from({ length: blood.entries }, (_, i) => <span key={i} className={i < blood.count ? "on" : undefined} />)}
          </div>
        </div>
      )}
      {cloud && (
        <div aria-label={`Poison cloud: ${cloud.rounds} rounds left`} className="ground-cloud" style={at}>
          <Loop clip={loopOf(GROUND_FX.cloud!)} />
          <span className="pixel-font"><Glyph icon="☁" art="status_cloud" title="Poison cloud" size="1.4em" /> {cloud.rounds}</span>
        </div>
      )}
    </>
  );
}
