import { describe, expect, it } from "vitest";
import { flame, torchFlame, breath, moteAt, moteGlow, dripAt, FLICKER, BREATH, DUST, DRIP } from "../lib/render3d/ambience";
import { torchReach } from "../lib/dungeon/torch";

describe("the dungeon's ambience", () => {
  it("a flame stays near full power, dips in a gutter now and then, and two flames don't flicker together", () => {
    const at = (seed: number) => Array.from({ length: 6000 }, (_, i) => flame(i / 100, seed));
    const a = at(1), b = at(2);
    expect(Math.max(...a)).toBeLessThanOrEqual(1.0001);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(1 - FLICKER.depth - FLICKER.gutterDip - 0.0001);
    // Gutters: dips below the plain flicker, some in a minute but not all the time.
    const deep = a.filter((v) => v < 1 - FLICKER.depth - 0.02).length / a.length;
    expect(deep).toBeGreaterThan(0.005);
    expect(deep).toBeLessThan(0.08);
    expect(a.filter((v, i) => Math.abs(v - b[i]) > 0.02).length).toBeGreaterThan(a.length / 3);
  });

  it("your torch flickers less than a wall torch", () => {
    const spread = (f: (t: number) => number) => { const v = Array.from({ length: 3000 }, (_, i) => f(i / 50)); return Math.max(...v) - Math.min(...v); };
    expect(spread(torchFlame)).toBeLessThan(spread((t) => flame(t, 0.5)) * 0.6);
  });

  it("the dark breathes slowly round its usual brightness", () => {
    expect(breath(0)).toBeCloseTo(1);
    expect(breath(BREATH.period / 4)).toBeCloseTo(1 + BREATH.depth / 2);
    expect(breath(BREATH.period)).toBeCloseTo(1);
  });

  it("dust stays round you, at a speck's height, and drifts slowly", () => {
    for (let i = 0; i < DUST.count; i++) for (const t of [0, 3.3, 61]) {
      const m = moteAt(i, t, 40, 25);
      expect(Math.abs(m.x - 40)).toBeLessThanOrEqual(DUST.reach);
      expect(Math.abs(m.z - 25)).toBeLessThanOrEqual(DUST.reach);
      expect(m.y).toBeGreaterThanOrEqual(DUST.low);
      expect(m.y).toBeLessThanOrEqual(DUST.high);
    }
    // Out to a lit flare's reach, so a flare shows dust to its edge.
    expect(DUST.reach).toBeGreaterThanOrEqual(torchReach(1));
    const a = moteAt(3, 10, 40, 25), b = moteAt(3, 10.1, 40, 25);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.1);
  });

  it("dust is brightest by you and fades out to your light's edge", () => {
    expect(moteGlow(0, 5.5)).toBe(DUST.glow);
    expect(moteGlow(2, 5.5)).toBeLessThan(moteGlow(1, 5.5));
    expect(moteGlow(5.5, 5.5)).toBe(0);
    expect(moteGlow(9, 5.5)).toBe(0);
    expect(moteGlow(9, torchReach(1))).toBeGreaterThan(0); // a flare's light reaches further
  });

  it("a drop falls just before its ripple, and lands as it starts", () => {
    expect(dripAt(DRIP.fall + 0.1)).toBeNull();
    expect(dripAt(DRIP.fall)).toBe(0);
    expect(dripAt(0)).toBe(1);
    expect(dripAt(-0.1)).toBeNull();
  });
});
