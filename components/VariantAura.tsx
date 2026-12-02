// components/VariantAura.tsx
// How a cursed or blessed creature looks (lib/creatures/variants.ts): black smoke curling up off
// it, souls-like, or motes and four-point sparkles of light rising round it, each with a glow
// hugging its outline. Drawn in code from square "pixels" (no art), so it fits any box.
// Use: put <VariantAura variant layer="back" /> before the creature's picture and
// layer="front" after it, inside a positioned box the picture fills, and add
// variantFilter(variant) to the picture's filter.

import type { Variant } from "@/lib/creatures/variants";

// The glow round its outline: a dark shroud, or a soft golden light.
export function variantFilter(v?: Variant): string | undefined {
  if (v === "cursed") return "drop-shadow(0 0 1px #000) drop-shadow(0 0 4px rgba(10,0,14,1)) drop-shadow(0 -3px 10px rgba(50,14,70,0.75))";
  if (v === "blessed") return "drop-shadow(0 0 2px rgba(255,248,215,0.95)) drop-shadow(0 0 8px rgba(255,222,130,0.6))";
  return undefined;
}

// Adds the variant's glow to a filter already there.
export const withVariantFilter = (filter: string | undefined, v?: Variant) =>
  [filter, variantFilter(v)].filter(Boolean).join(" ") || undefined;

// One particle: where it starts (x across, y up from the bottom, % of the box), its size (% of
// the box's width), how long one rise takes and when it starts (s), and how far it drifts
// sideways (% of the box). A fixed scatter, the same every time.
type Mote = { x: number; y: number; size: number; dur: number; delay: number; dx: number };

const SMOKE_BACK: Mote[] = [
  { x: 24, y: 6, size: 20, dur: 3.4, delay: 0, dx: -8 }, { x: 46, y: 2, size: 24, dur: 3.9, delay: 1.1, dx: 4 },
  { x: 70, y: 8, size: 19, dur: 3.2, delay: 0.5, dx: 9 }, { x: 34, y: 22, size: 17, dur: 3.6, delay: 2.2, dx: -6 },
  { x: 62, y: 20, size: 21, dur: 4.1, delay: 2.9, dx: 7 }, { x: 52, y: 4, size: 18, dur: 3.0, delay: 1.7, dx: -3 },
  { x: 40, y: 36, size: 15, dur: 3.3, delay: 0.8, dx: -4 }, { x: 74, y: 30, size: 14, dur: 3.7, delay: 2.5, dx: 8 },
  { x: 28, y: 14, size: 16, dur: 2.9, delay: 3.2, dx: -9 },
];
const SMOKE_FRONT: Mote[] = [
  { x: 30, y: 14, size: 12, dur: 2.8, delay: 0.3, dx: -10 }, { x: 64, y: 16, size: 11, dur: 3.1, delay: 1.4, dx: 8 },
  { x: 48, y: 28, size: 10, dur: 2.6, delay: 2.4, dx: 2 }, { x: 76, y: 34, size: 9, dur: 2.9, delay: 0.9, dx: 7 },
  { x: 22, y: 34, size: 9, dur: 3.3, delay: 2.0, dx: -6 }, { x: 56, y: 44, size: 8, dur: 2.7, delay: 1.0, dx: 4 },
];
const SPARKLES: Mote[] = [
  { x: 14, y: 30, size: 9, dur: 2.6, delay: 0, dx: 2 }, { x: 82, y: 44, size: 10, dur: 2.9, delay: 0.8, dx: -2 },
  { x: 50, y: 70, size: 8, dur: 2.4, delay: 1.6, dx: 1 }, { x: 28, y: 64, size: 7, dur: 2.7, delay: 2.1, dx: -1 },
  { x: 70, y: 18, size: 8, dur: 3.0, delay: 1.2, dx: 2 },
];
const LIGHT_MOTES: Mote[] = [
  { x: 24, y: 6, size: 3, dur: 3.2, delay: 0.2, dx: -4 }, { x: 40, y: 2, size: 2.5, dur: 3.6, delay: 1.3, dx: 3 },
  { x: 58, y: 8, size: 3, dur: 3.0, delay: 0.7, dx: 5 }, { x: 74, y: 4, size: 2.5, dur: 3.8, delay: 2.0, dx: -3 },
  { x: 34, y: 16, size: 2, dur: 2.8, delay: 2.6, dx: 2 }, { x: 66, y: 20, size: 2, dur: 3.4, delay: 1.8, dx: -5 },
  { x: 50, y: 10, size: 3, dur: 3.1, delay: 3.0, dx: 0 },
];

// Each particle rides a layer the size of the box, so its rise is a share of the box's height.
function Rise({ m, kind, children }: { m: Mote; kind: string; children: React.ReactNode }) {
  return (
    <span className={`variant-rise variant-${kind}`} style={{
      position: "absolute", inset: 0, animationDuration: `${m.dur}s`, animationDelay: `-${m.delay}s`, "--dx": `${m.dx}%`,
    } as React.CSSProperties}>
      <span style={{ position: "absolute", left: `${m.x}%`, bottom: `${m.y}%`, width: `${m.size}%`, aspectRatio: "1", translate: "-50% 0" }}>{children}</span>
    </span>
  );
}

export default function VariantAura({ variant, layer }: { variant?: Variant; layer: "back" | "front" }) {
  if (!variant) return null;
  const box: React.CSSProperties = { position: "absolute", inset: 0, pointerEvents: "none", zIndex: layer === "front" ? 1 : 0 };
  if (variant === "cursed") {
    const list = layer === "back" ? SMOKE_BACK : SMOKE_FRONT;
    return (
      <span aria-hidden style={box}>
        {/* Behind it, a dark pool it seems to stand in. */}
        {layer === "back" && <span style={{ position: "absolute", left: "10%", right: "10%", bottom: "-4%", height: "26%", background: "radial-gradient(ellipse at 50% 70%, rgba(10,0,14,0.85), rgba(40,10,50,0.35) 55%, transparent 72%)" }} />}
        {list.map((m, i) => <Rise key={i} m={m} kind={layer === "back" ? "smoke" : "wisp"}><span className="variant-puff" /></Rise>)}
      </span>
    );
  }
  return (
    <span aria-hidden style={box}>
      {layer === "back"
        ? LIGHT_MOTES.map((m, i) => <Rise key={i} m={m} kind="motes"><span className="variant-dot" /></Rise>)
        : SPARKLES.map((m, i) => <Rise key={i} m={m} kind="sparkle"><span className="variant-star" /></Rise>)}
    </span>
  );
}
