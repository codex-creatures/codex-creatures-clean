import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { BOSS_MOVES, LEARNABLE_MOVES, RACE_MOVES, SPECIAL_MOVES } from "@/lib/creatures/creatureData";
import { CORE_MOVES } from "@/lib/creatures/raceKitsV2";
import { FX_MODE, FX_PACKS, FX_TINT, GROUND_FX, MOVE_FX, STYLE_FX, fxMs, moveFx, moveFxMs, type FxName } from "@/lib/fx/moveFx";

const LIVE_MOVES = [...CORE_MOVES, ...RACE_MOVES, ...SPECIAL_MOVES, ...LEARNABLE_MOVES, ...BOSS_MOVES];

describe("the move effect map (the user's, 2026-12-02)", () => {
  it("has every move in the game on it", () => {
    const missing = LIVE_MOVES.map((s) => s.name).filter((n) => !MOVE_FX[n]);
    expect(missing).toEqual([]);
  });

  it("names only effects that exist, with their pictures in public/", () => {
    const named = new Set<FxName>([
      ...Object.values(MOVE_FX).flatMap((f) => [f.fx, ...(f.then ? [f.then.fx] : [])]),
      ...Object.values(STYLE_FX).map((f) => f.fx), ...Object.values(GROUND_FX),
    ]);
    const broken: string[] = [];
    for (const name of named) {
      const p = FX_PACKS[name];
      if (!p) { broken.push(`${name}: no pack`); continue; }
      for (const c of [p.whole, p.projectile, p.line, ...(p.impacts ?? [])]) if (c && !existsSync(`public${c.src}`)) broken.push(`${name}: ${c.src}`);
      const mode = FX_MODE[name];
      if ((mode === "fly" || mode === "lob") && (!p.projectile || !p.impacts?.length)) broken.push(`${name}: flies without its pieces`);
      if (mode === "beam" && !p.line) broken.push(`${name}: a beam without its line`);
    }
    expect(broken).toEqual([]);
  });

  it("a move not on the map plays its style's effect", () => {
    expect(moveFx({ name: "Some New Move", type: "melee" }).fx).toBe("smash");
    expect(moveFx({ name: "Some New Move", type: "ranged" }).fx).toBe("shot");
    expect(moveFx({ name: "Some New Move", type: "magic" }).fx).toBe("orb");
  });

  it("follows the map's picks", () => {
    expect(MOVE_FX["Strike"]).toMatchObject({ fx: "smash", size: 0.75 });
    expect(MOVE_FX["Choking Smog"]).toMatchObject({ fx: "cloud_toxic", tint: "own" });
    expect(MOVE_FX["Blood Sacrifice"].fx).toBe("blood_drip");
    expect(MOVE_FX["Vampiric Bite"].then).toMatchObject({ fx: "drain", on: "target" });
    expect(FX_TINT.toxic).toBe("#a070e0"); // purple, as on the toxic move tablets
  });

  it("every show is short enough to keep a fight moving, and long enough to see", () => {
    const odd = Object.entries(MOVE_FX).map(([n, f]) => [n, moveFxMs(f)] as const).filter(([, ms]) => ms < 300 || ms > 2600);
    expect(odd).toEqual([]);
    expect(fxMs("shot")).toBeGreaterThan(280); // its flight and then its hit
  });
});

describe("the Brood Mother's effects (approved by the user, 2026-12-10)", () => {
  it("her moves play their own effects, and her silk lies on the floor as the Silk Floor web", () => {
    expect(MOVE_FX["Spread Silk"].fx).toBe("spread_silk");
    expect(MOVE_FX["Web Snare"].fx).toBe("web_snare");
    expect(MOVE_FX["Hatch Brood"].fx).toBe("hatch_brood");
    expect(GROUND_FX.silk).toBe("silk_floor");
    expect(FX_PACKS.silk_floor.loop).toBe(true);
  });
});

describe("the fight screen's status icons (the user's approved set, 2026-12-10)", () => {
  it("every icon a status asks for is a file, and reflecting shows none", async () => {
    const { readFileSync } = await import("node:fs");
    const src = ["components/BattleScreen.tsx", "components/BossStage.tsx", "components/GroundEffects.tsx"].map((f) => readFileSync(f, "utf8")).join("\n");
    const arts = [...src.matchAll(/art="(status_[a-z]+)"/g)].map((m) => m[1]);
    expect(arts.length).toBeGreaterThan(20);
    expect(arts.filter((a) => !existsSync(`public/sprites/icons/${a}.png`))).toEqual([]);
    expect(src.includes('has("reflect")')).toBe(false);
  });
});
