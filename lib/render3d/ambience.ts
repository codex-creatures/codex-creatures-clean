// lib/render3d/ambience.ts — what makes the walked dungeon feel alive without changing a thing in it
// (the user, 2026-11-28: "more in the labyrinths to make it feel more alive", ideas 1 and 2):
// - Flames flicker as flames do (flame): a few waves at odd rates, so it never settles into a beat, and
//   now and then a gutter, a quick dip as if a draught caught it. Each light has its own `seed`, so
//   two torches on one wall don't flicker together. Your own torch flickers less (TORCH_FLICKER).
// - The dark breathes (breath): what you remember but can't see now swells and fades a little, slowly.
// - Dust hangs in the light (moteAt): specks drifting round you, seen only where it's lit (the
//   renderer brightens each by the light where it is).
// - Drips (dripAt): a drop falls into a puddle just before each of its ripples.
//   Brightest by you, fading out to the edge of your light (moteGlow), so it reads as dust in the air
//   round you, not sparkles all over the room (the user, 2026-12-02).
// Pure numbers, all from the clock: nothing here is saved or touches the walk. Drawn in
// components/WalkView3D.tsx. The numbers are 🧪 (Claude's, for the user to judge).

import { TORCH_RADIUS, FLARE_REACH } from "../dungeon/torch";

export const FLICKER ={ depth: 0.1, gutterEvery: 9, gutterDip: 0.22, gutterTime: 0.35 }; // 🧪
export const TORCH_FLICKER = 0.4;  // 🧪 your torch's flicker, as a share of a wall torch's
export const BREATH = { period: 7, depth: 0.12 }; // 🧪 seconds a breath; how far the remembered dark swells
// Dust fills a square out to a lit flare's reach (the user, 2026-12-02: it stopped at 5 tiles under a
// flare; seen to the flare's edge, dimmer out there as the light is), `density` specks a tile (0.7 till
// then: too much). Unlit specks don't show, so without a flare it's only what your torch reaches.
const DUST_REACH = TORCH_RADIUS * FLARE_REACH + 0.5, DUST_DENSITY = 0.35; // 🧪
export const DUST = { count: Math.round(DUST_DENSITY * (2 * DUST_REACH) ** 2), reach: DUST_REACH, rise: 0.06, drift: 0.12, low: 0.15, high: 2.1, glow: 0.4 }; // 🧪 glow: a speck's brightness at your feet (0.55 till 2026-12-02: too bright)
export const DRIP = { fall: 0.45, from: 2.2 }; // 🧪 seconds a drop falls before it lands; u it falls from

// A number 0–1 from a seed and a salt (the same each time).
function hash(seed: number, salt: number): number {
  const s = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// How bright a flame is at `t` seconds, as a share of its full power: 1 - FLICKER.depth to 1, and a
// gutter's dip below that now and then (about every FLICKER.gutterEvery seconds, never on a beat).
export function flame(t: number, seed: number): number {
  const p = hash(seed, 1) * 6.283;
  const wave = (Math.sin(t * 7.3 + p) + Math.sin(t * 11.9 + p * 2.1) * 0.6 + Math.sin(t * 2.6 + p * 0.7) * 0.8) / 2.4; // -1..1
  let v = 1 - FLICKER.depth * (0.5 - wave / 2);
  // Gutters: each slot of gutterEvery seconds has one, at its own moment in the slot.
  const slot = Math.floor(t / FLICKER.gutterEvery + hash(seed, 2)), at = (slot + 0.15 + hash(seed, slot + 3) * 0.7) * FLICKER.gutterEvery - hash(seed, 2) * FLICKER.gutterEvery;
  const into = (t - at) / FLICKER.gutterTime;
  if (into >= 0 && into < 1) v -= FLICKER.gutterDip * Math.sin(into * Math.PI);
  return v;
}

// Your torch: the same flicker, gentler, so the light you carry doesn't swim.
export const torchFlame = (t: number) => 1 - (1 - flame(t, 0.5)) * TORCH_FLICKER;

// The remembered dark's brightness at `t`, as a share of its usual: 1 ± BREATH.depth / 2.
export const breath = (t: number) => 1 + (BREATH.depth / 2) * Math.sin((t / BREATH.period) * Math.PI * 2);

// A speck of dust: where it is at `t`, round (cx, cy) (you), as x across, y up, z deep. Each drifts and
// rises slowly in its own way, and comes round again: one that leaves the patch round you comes back
// in on the far side, so there are always DUST.count about you. `i`: which speck.
export function moteAt(i: number, t: number, cx: number, cy: number): { x: number; y: number; z: number } {
  const R = DUST.reach * 2, wrap = (v: number) => ((v % R) + R) % R - DUST.reach;
  const ax = hash(i, 11) * R + t * DUST.drift * (hash(i, 12) - 0.5) * 2 + Math.sin(t * 0.4 + i) * 0.3;
  const az = hash(i, 13) * R + t * DUST.drift * (hash(i, 14) - 0.5) * 2 + Math.cos(t * 0.33 + i * 1.7) * 0.3;
  const span = DUST.high - DUST.low, up = (hash(i, 15) * span + t * DUST.rise * (0.5 + hash(i, 16))) % span;
  // (Kept on the grid round you, not round where you were: specks don't trail after you.)
  return { x: cx + wrap(ax - cx), y: DUST.low + up, z: cy + wrap(az - cy) };
}

// How bright a speck is, before the light where it floats: DUST.glow at your feet, fading to nothing at
// `reach` (your light's: torchReach). d: how far it is from you, in tiles.
export const moteGlow = (d: number, reach: number) => DUST.glow * Math.max(0, 1 - d / reach);

// A drop over a puddle: how far it has fallen (0 at DRIP.from up, 1 on the water), `seconds` before the
// ripple it makes; null while there's no drop in the air.
export function dripAt(secondsToRipple: number): number | null {
  if (secondsToRipple < 0 || secondsToRipple > DRIP.fall) return null;
  return 1 - secondsToRipple / DRIP.fall;
}
