"use client";
// components/HitWhyLog.tsx — 🛠 the stat-model lab's Admin window (the user, 2026-12-16: "an admin window instead of the log
// button that explains why it was so big or small ... it would be good to know that all is intentional"). Every hit of the
// fight, newest first, with what made it: the move's power, the attack and defence as they counted, the formula, and each
// multiplier that wasn't ×1. Built from the hits' `why` (engine.ts HIT_WHY), which only the lab switches on.

import type { BattleEvent, BattleState } from "@/lib/combat/battle";
import type { HitWhy } from "@/lib/combat/engine";

const MUTED = "#a89a80", GOLD = "#f1d9a0", UP = "#ff9a3c", DOWN = "#8fb8ff";
const pct = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;
const times = (x: number) => `×${Number(x.toFixed(2))}`;

// The multipliers that weren't ×1, as words.
function multipliers(w: HitWhy): { text: string; up: boolean }[] {
  const out: { text: string; up: boolean }[] = [];
  const add = (x: number, what: string) => { if (Math.abs(x - 1) > 0.005) out.push({ text: `${what} ${times(x)}`, up: x > 1 }); };
  add(w.race, w.race > 1 ? "race: effective" : "race: resisted");
  add(w.precise, "precise hit");
  add(w.roll, "damage roll");
  add(w.mult, "the move's own bonus");
  add(w.weakSpot, "weak spot");
  add(w.triangle, "style triangle");
  add(w.stance, "stance");
  add(w.dealt, "attacker's run effect");
  add(w.taken, "target's run effect");
  if (w.braced) out.push({ text: "braced ×0.5", up: false });
  return out;
}

// One hit, explained.
function Hit({ e, round, maxHp }: { e: Extract<BattleEvent, { type: "attack" }>; round: number; maxHp?: number }) {
  const w = e.why!;
  const atk = w.attack * (1 + w.boost) * (1 - w.weaken) * (1 + w.cull);
  const def = w.defence * (1 - w.defenceCut) * (1 + w.guard) * (1 - w.ignored);
  const atkMods = [w.boost && `${pct(w.boost)} buffed`, w.weaken && `${pct(-w.weaken)} weakened`, w.cull && `${pct(w.cull)} cull`].filter(Boolean).join(", ");
  const defMods = [w.defenceCut && `${pct(-w.defenceCut)} soaked`, w.guard && `${pct(w.guard)} guarded`, w.ignored > 0.005 && `${pct(-w.ignored)} ignored`].filter(Boolean).join(", ");
  const formula = w.model === "divide"
    ? `${w.power} power × ${Math.round(atk)} attack ÷ ${Math.round(def)} defence × ${w.K.toFixed(2)}`
    : w.model === "multiply" ? `${w.power} power × ${Math.round(atk)} attack ÷ 10, against ${Math.round(def)} defence` : `(${w.power} power + ${Math.round(atk)} attack), against ${Math.round(def)} defence`;
  const after = e.damage !== w.damage ? e.damage / w.damage : 1;
  const share = maxHp ? e.damage / maxHp : undefined;
  // The plain-English verdict: what pushed it up or down most.
  const ratio = atk / Math.max(1, def);
  const reasons = [
    ratio >= 1.6 && `its attack is ${ratio.toFixed(1)}× their defence`,
    ratio <= 0.6 && `their defence is ${(1 / ratio).toFixed(1)}× its attack`,
    w.power >= 100 && `a big move (power ${w.power})`,
    w.power <= 20 && `a light move (power ${w.power})`,
    ...multipliers(w).filter((m) => Math.abs(Number(m.text.split("×")[1]) - 1) >= 0.2).map((m) => m.text),
    Math.abs(after - 1) >= 0.2 && `${times(after)} after the formula (the move or a set)`,
  ].filter(Boolean);
  return (
    <div style={{ padding: "8px 0", borderBottom: "1px solid #2a2622", fontSize: 12, lineHeight: 1.45 }}>
      <div style={{ color: GOLD }}>
        <span style={{ color: MUTED }}>R{round} · </span>{e.attacker} → {e.target}: <b>{e.skill.name}</b> ({e.skill.type})
        <span style={{ float: "right", fontWeight: 700 }}>{e.damage}{share !== undefined ? <span style={{ color: share >= 0.5 ? UP : MUTED, fontWeight: 400 }}> · {Math.round(share * 100)}% HP</span> : null}</span>
      </div>
      <div style={{ color: "#ddd" }}>{formula} = {w.base}</div>
      <div style={{ color: MUTED }}>
        attack {w.agilstrike ? `${w.attack} (from agility)` : w.attack}{atkMods ? ` (${atkMods})` : ""} · defence {w.defence}{defMods ? ` (${defMods})` : ""}
      </div>
      {multipliers(w).length > 0 && <div>{multipliers(w).map((m, i) => <span key={i} style={{ color: m.up ? UP : DOWN, marginRight: 8 }}>{m.text}</span>)}</div>}
      {after !== 1 && <div style={{ color: after > 1 ? UP : DOWN }}>then {times(after)}{e.armorFx ? `: ${e.armorFx}` : " (the move's effect or a set)"}</div>}
      {reasons.length > 0 && <div style={{ color: GOLD }}>{share !== undefined && share >= 0.5 ? "Big: " : share !== undefined && share <= 0.08 ? "Small: " : "Why: "}{reasons.join("; ")}.</div>}
    </div>
  );
}

export default function HitWhyLog({ log, sides }: { log: readonly BattleEvent[]; sides: BattleState["sides"] }) {
  const hits: { e: Extract<BattleEvent, { type: "attack" }>; round: number }[] = [];
  let round = 0;
  for (const e of log) {
    if (e.type === "round") round = e.round;
    if (e.type === "attack" && e.why) hits.push({ e, round });
  }
  if (!hits.length) return <p style={{ color: MUTED, fontSize: 13 }}>No hits yet.</p>;
  return (
    <div>
      <p style={{ color: MUTED, fontSize: 12, margin: "0 0 4px" }}>
        Every hit, newest first: the formula, then each multiplier that wasn&apos;t ×1. Orange pushed it up, blue down.
      </p>
      {hits.reverse().map(({ e, round }, i) => {
        const foe = e.side === "A" ? "B" : "A";
        const maxHp = e.targetIndex !== undefined ? sides[foe].team[e.targetIndex]?.maxHp : undefined;
        return <Hit key={i} e={e} round={round} maxHp={maxHp} />;
      })}
    </div>
  );
}
