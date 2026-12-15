// @vitest-environment happy-dom
// /lab/match (the user, 2026-12-11): a copied player's biggest saved team against Crag's, 5v5 Legendary, both at the format's level.
import { describe, it, expect } from "vitest";
import { loadOwnedCreatures } from "@/components/BattleScreen";
import { RIVALS, rivalTeam } from "@/lib/pvp/rivals";
import { chooseFighters, firstPicks } from "@/lib/pvp/duel";
import { PVP_FORMATS } from "@/lib/pvp/formats";
import PLAYERS from "@/app/lab/brood/players.json";

describe("the match lab's teams", () => {
  it("Testing's biggest team and Crag's both field five, at the format's level", () => {
    const f = PVP_FORMATS["5v5-legendary"];
    const raw = (PLAYERS as unknown as Record<string, Record<string, unknown> & { teams: string[][] }>).Testing;
    const owned = loadOwnedCreatures(f.level, f.scaleUp, false, raw);
    const mine = raw.teams.reduce<string[]>((best, t) => (t.length > best.length ? t : best), []).map((id) => owned.find((c) => c.id === id)).filter(Boolean);
    expect(mine).toHaveLength(5);
    expect(mine.every((c) => c!.fighter.level === f.level)).toBe(true);
    const crag = RIVALS.find((r) => r.id === "crag")!;
    expect(chooseFighters(rivalTeam(crag, f), firstPicks(f.size), f.size).fighters).toHaveLength(5);
  });
});
