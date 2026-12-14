// components/StatusPanel.tsx
// The fight's 🔍 panel (the user, 2026-12-14: "a status button at the bottom that when pressed tells you which creatures
// have what effects"): every creature on both sides, fighting or benched, with each effect on it in words and the
// rounds it has left, and what lies under each side's field. The small icons over the two on the field stay as they are.

import type { BattleSide, GroundEffect, StatusEffect } from "@/lib/combat/battle";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import type { Rarity } from "@/lib/items/budgets";
import Glyph from "./Glyph";

const STYLE: Record<string, string> = { melee: "melee", ranged: "ranged", magic: "magic" };
const pct = (x?: number) => `${Math.round((x ?? 0) * 100)}%`;

// An effect in words: its icon, its name, what it does. null: not shown (fear stays hidden until it strikes; a
// one-time block or reflect shows when it happens, not as a status).
export function describeStatus(s: StatusEffect): { icon: string; art?: string; name: string; text: string } | null {
  const style = s.style ? `${STYLE[s.style] ?? s.style} ` : "";
  switch (s.id) {
    case "cripple": return { icon: "🐌", art: "status_cripple", name: "Crippled", text: `slower${s.loss ? ` (−${pct(s.loss)} agility)` : ""}, may stumble` };
    case "slow": return { icon: "🐌", art: "status_slow", name: "Slowed", text: `−${pct(s.loss)} agility` };
    case "haste": return { icon: "⚡", art: "status_haste", name: "Hasted", text: "moves first" };
    case "venom": return { icon: "☣️", art: "status_poison", name: "Venom", text: "loses HP each round" };
    case "poison": return { icon: "☣️", art: "status_poison", name: "Poisoned", text: "loses HP each round, on the bench too" };
    case "illness": return { icon: "🤢", name: "Ill", text: "loses HP each round" };
    case "bleed": return { icon: "🩸", art: "status_bleed", name: "Bleeding", text: "loses HP each round till it leaves the field" };
    case "burn": return { icon: "♨️", art: "status_burn", name: "Burning", text: "loses HP each round" };
    case "curse": return { icon: "💀", art: "status_curse", name: "Cursed", text: "takes damage each round" };
    case "mirage": return { icon: "✨", art: "status_mirage", name: "Mirage", text: "may dodge hits" };
    case "corpsify": return { icon: "⚰️", art: "status_corpse", name: "Corpsified", text: "rises again once knocked out" };
    case "seal": return { icon: "⛓️", art: "status_seal", name: "Sealed", text: "can't swap out" };
    case "soak": return { icon: "🫧", art: "status_soak", name: "Soaked", text: `defences −${pct(s.loss)}` };
    case "boost": return { icon: "💪", art: "status_boost", name: "Boosted", text: `${style}attack up${s.stacks && s.stacks > 1 ? ` (${s.stacks} steps)` : ""}` };
    case "cull": return { icon: "💪", art: "status_boost", name: "Cull", text: `+${pct(s.gain)} melee attack and agility` };
    case "weaken": return { icon: "🔻", art: "status_weaken", name: "Weakened", text: `${style || "all "}attack down${s.stacks && s.stacks > 1 ? ` (${s.stacks} steps)` : ""}` };
    case "ward": return { icon: "💎", art: "status_ward", name: "Warded", text: "shrugs off harmful effects" };
    case "flame": return { icon: "🔥", art: "status_flame", name: "Flame Body", text: "burns whoever hits it up close" };
    case "charged": return { icon: "💢", art: "status_charged", name: "Wound up", text: "a big hit comes next turn" };
    case "locked": return { icon: "⚔️", art: "status_locked", name: "Locked in", text: s.move ? `swinging ${s.move}` : "can't change move" };
    case "marked": return { icon: "🎯", art: "status_marked", name: "Marked", text: "takes more damage" };
    case "brittle": return { icon: "🧊", art: "status_brittle", name: "Brittle", text: "melee hits do more" };
    case "frost": return { icon: "❄️", art: "status_frost", name: "Frost Armour", text: "defences up, shatters on the foe" };
    case "focus": return { icon: "🔷", name: "Focused", text: "multi-hits land more hits" };
    case "sniffed": return { icon: "👃", name: "Sniffed out", text: `weakest to ${style.trim() || "a style"}` };
    default: return null;
  }
}

// What lies under a side's field, in words.
export function describeGround(g: GroundEffect): string {
  switch (g.kind) {
    case "caltrops": return `🪤 Caltrops: each creature coming in loses ${pct(g.entry)} of its HP`;
    case "cloud": return `☁️ Poison cloud: ${pct(g.tick)} of HP each round (${g.rounds} rounds)`;
    case "blood": return `🩸 Blood pool: hurts each creature coming in`;
    case "gore": return `🩸 Gore: hits do ${pct(g.amp)} more (${g.rounds} rounds)`;
    case "silk": return `🕸️ Silk (${g.rounds} rounds)`;
  }
}

const rounds = (s: StatusEffect) => (s.rounds > 0 && s.rounds < 99 ? ` · ${s.rounds} round${s.rounds === 1 ? "" : "s"}` : "");

function SideList({ side, title, rarities, yours }: { side: BattleSide; title: string; rarities: (Rarity | undefined)[]; yours: boolean }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="pixel-font" style={{ fontSize: 14, color: "#c9b48a", marginBottom: 4 }}>{title}</div>
      {side.team.map((f, i) => {
        if (f.hidden) return null;
        const effects = f.statuses.map((s) => ({ s, d: describeStatus(s) })).filter((x) => x.d);
        const where = f.hp <= 0 ? "out" : i === side.active ? "fighting" : "bench";
        const hp = yours ? `${Math.max(0, f.hp)}/${f.maxHp}` : `${Math.max(0, Math.ceil((f.hp / f.maxHp) * 100))}%`;
        return (
          <div key={i} style={{ padding: "4px 0", borderTop: "1px solid rgba(255,255,255,0.08)", opacity: f.hp <= 0 ? 0.5 : 1 }}>
            <div style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 13 }}>
              <b style={{ color: RARITY_COLORS[rarities[i] ?? "common"]?.text ?? "white", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</b>
              <span style={{ color: "#9a968a", fontSize: 12, whiteSpace: "nowrap" }}>{hp} · {where}</span>
            </div>
            {effects.length ? effects.map(({ s, d }, j) => (
              <div key={j} style={{ fontSize: 12, color: "#e8e2d0", paddingLeft: 6 }}>
                <Glyph icon={d!.icon} art={d!.art} /> <b>{d!.name}</b>: {d!.text}<span style={{ color: "#9a968a" }}>{rounds(s)}</span>
              </div>
            )) : <div style={{ fontSize: 12, color: "#6f6b62", paddingLeft: 6 }}>no effects</div>}
          </div>
        );
      })}
      <div style={{ fontSize: 12, color: "#d8d4c8", marginTop: 2 }}>
        {(side.ground ?? []).length ? (side.ground ?? []).map((g, k) => <div key={k}>{describeGround(g)}</div>)
          : <span style={{ color: "#6f6b62" }}>Nothing under {yours ? "your" : "their"} field</span>}
      </div>
    </div>
  );
}

export default function StatusPanel({ you, foe, rarities }: { you: BattleSide; foe: BattleSide; rarities: { A: (Rarity | undefined)[]; B: (Rarity | undefined)[] } }) {
  return (
    <div>
      <SideList side={you} title="Yours" rarities={rarities.A} yours />
      <SideList side={foe} title="Theirs" rarities={rarities.B} yours={false} />
    </div>
  );
}
