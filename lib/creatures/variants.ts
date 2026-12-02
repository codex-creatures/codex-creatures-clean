// lib/creatures/variants.ts
// Cursed and blessed creatures (the user, 2026-12-03): an ultra-rare look a scanned creature or
// card can come with, so there's always a reason to scan. Exactly the creature it would have
// been, only drawn with black smoke curling off it (cursed) or motes of light rising round it
// (blessed): components/VariantAura.tsx. Purely for show.
//
// Only from scans (lib/scanning.ts scanDrop), rolled by each player like a creature's %s, so the
// barcode registry doesn't know about it. A card's carries over when it's summoned
// (summonedVariant). Saved as a creature or card's `variant`; missing: neither.

import type { Drop } from "../types";

export type Variant = "cursed" | "blessed";

// The chance a scanned creature or card is either, then a coin flip which (the user, 2026-12-03:
// "1 in 1000 roll then 50/50 which way it goes"): 1 in 2,000 for each.
export const VARIANT_CHANCE = 1 / 1000;

export const VARIANT_INFO: Record<Variant, { name: string; color: string }> = {
  cursed: { name: "Cursed", color: "#b48cff" },
  blessed: { name: "Blessed", color: "#fff1b0" },
};

export const isVariant = (v: unknown): v is Variant => v === "cursed" || v === "blessed";

export function rollVariant(rng: () => number = Math.random): Variant | undefined {
  const r = rng(); // (one roll: its lower half of the chance is cursed, the upper blessed)
  if (r >= VARIANT_CHANCE) return undefined;
  return r < VARIANT_CHANCE / 2 ? "cursed" : "blessed";
}

// A scan's drop, cursed or blessed now and then if it's a creature or card.
export function withVariant(d: Drop | null, rng: () => number = Math.random): Drop | null {
  if (!d || (d.dropType !== "creature" && d.dropType !== "card")) return d;
  const v = rollVariant(rng);
  return v ? { ...d, variant: v } : d;
}

// The creature summoned from three cards: the kept card's look, else any of the three's, so
// a cursed or blessed card is never lost by picking another card or a fresh roll.
export function summonedVariant(cards: readonly { id: string; variant?: Variant }[], keepId: string | null): Variant | undefined {
  const keep = cards.find((c) => c.id === keepId)?.variant;
  return keep ?? cards.find((c) => c.variant)?.variant;
}

// "Cursed Moss Wolf", or the name as it is.
export const variantName = (name: string, v?: Variant) => (v ? `${VARIANT_INFO[v].name} ${name}` : name);
