// components/StatusPanel.tsx
// The fight's 🔍 panel (the user, 2026-12-14): in two columns, yours and theirs, the conditions under each side's field
// and the stat changes on the creature each side has out now. The small icons over the two on the field stay as they are.

import type { BattleSide, Combatant, GroundEffect, StatusEffect } from "@/lib/combat/battle";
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
    case "toxbomb": return { icon: "💣", name: "Toxbombed", text: "leaves a poison cloud if it faints soon" };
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
    case "countdown": return `⏳ Countdown: ${g.left} more and the one in front faints`;
  }
}

const rounds = (s: StatusEffect) => (s.rounds > 0 && s.rounds < 99 ? ` · ${s.rounds} round${s.rounds === 1 ? "" : "s"}` : "");
const signed = (x: number) => `${x >= 0 ? "+" : "−"}${Math.round(Math.abs(x) * 100)}%`;

// The creature on the field now, as it stands: its stat changes in numbers first (what a boost, a weaken, a surge or a
// soak has done to it), then its other effects in words.
export function currentChanges(f: Combatant): { icon: string; art?: string; text: string }[] {
  const out: { icon: string; art?: string; text: string }[] = [];
  for (const [style, g] of Object.entries(f.boost ?? {})) if (g) out.push({ icon: "💪", art: "status_boost", text: `${signed(g)} ${STYLE[style] ?? style} attack` });
  for (const w of f.statuses.filter((x) => x.id === "weaken")) out.push({ icon: "🔻", art: "status_weaken", text: `${signed(-(w.loss ?? 0))} ${w.style ? STYLE[w.style] ?? w.style : "all"} attack${rounds(w)}` });
  const cull = f.statuses.find((x) => x.id === "cull");
  if (cull?.gain) out.push({ icon: "💪", art: "status_boost", text: `${signed(cull.gain)} melee attack and agility` });
  if (f.agilityUp) out.push({ icon: "⚡", text: `${signed(f.agilityUp)} agility` });
  if (f.surge) out.push({ icon: "⚡", text: `${signed(f.surge)} magic damage` });
  if (f.defenceCut) out.push({ icon: "🫧", art: "status_soak", text: `${signed(-f.defenceCut)} defences` });
  const frost = f.statuses.find((x) => x.id === "frost");
  if (frost?.gain) out.push({ icon: "❄️", art: "status_frost", text: `${signed(frost.gain)} defences${rounds(frost)}` });
  for (const st of f.statuses) {
    if (["boost", "weaken", "cull", "soak", "frost"].includes(st.id)) continue;
    const d = describeStatus(st);
    if (d) out.push({ icon: d.icon, art: d.art, text: `${d.name}: ${d.text}${rounds(st)}` });
  }
  return out;
}

const NONE = { fontSize: 12, color: "#6f6b62" } as const;
function Cell({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div className="pixel-font" style={{ fontSize: 13, color: "#c9b48a", marginBottom: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
      <div style={{ fontSize: 12, color: "#e8e2d0", display: "grid", gap: 2 }}>{children}</div>
    </div>
  );
}
function Field({ side }: { side: BattleSide }) {
  const g = side.ground ?? [];
  return g.length ? <>{g.map((x, i) => <div key={i}>{describeGround(x)}</div>)}</> : <span style={NONE}>nothing</span>;
}
function Changes({ f }: { f: Combatant }) {
  const c = currentChanges(f);
  return c.length ? <>{c.map((x, i) => <div key={i}><Glyph icon={x.icon} art={x.art} /> {x.text}</div>)}</> : <span style={NONE}>no changes</span>;
}

// Two columns, yours and theirs (the user, 2026-12-14: "so it's super clear and only shows the current situation"):
// the conditions under each side's field, then the stat changes on the creature each side has out now.
export default function StatusPanel({ you, foe, rarities }: { you: BattleSide; foe: BattleSide; rarities: { A: (Rarity | undefined)[]; B: (Rarity | undefined)[] } }) {
  const mine = you.team[you.active], theirs = foe.team[foe.active];
  const named = (f: Combatant | undefined, r?: Rarity) => <span style={{ color: RARITY_COLORS[r ?? "common"]?.text ?? "white" }}>{f?.name ?? "—"}</span>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 12, rowGap: 10 }}>
      <Cell title="Your side">{<Field side={you} />}</Cell>
      <Cell title="Their side">{<Field side={foe} />}</Cell>
      <Cell title={named(mine, rarities.A[you.active])}>{mine ? <Changes f={mine} /> : null}</Cell>
      <Cell title={named(theirs, rarities.B[foe.active])}>{theirs ? <Changes f={theirs} /> : null}</Cell>
    </div>
  );
}
