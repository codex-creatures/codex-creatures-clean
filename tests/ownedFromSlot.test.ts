// @vitest-environment happy-dom
// /lab/brood fights with any save slot's team (the user, 2026-12-10: "using testing's team"): loadOwnedCreatures reads a
// parked slot's game as stored, never the one being played, and writes nothing.
import { describe, it, expect, beforeEach } from "vitest";
import { loadOwnedCreatures } from "@/components/BattleScreen";
import { starterCreature } from "@/lib/creatures/starter";
import { SAVE_KEY } from "@/lib/save";
import PLAYERS from "@/app/lab/brood/players.json";

describe("another save slot's creatures", () => {
  beforeEach(() => localStorage.clear());
  it("are read from that slot's game, not the one being played, and nothing is written", () => {
    const playing = { ...starterCreature(), id: "mine-1" }, parked = { ...starterCreature(), id: "testing-1" };
    const played = JSON.stringify({ inventory: [playing], teams: [["mine-1"]] });
    localStorage.setItem(SAVE_KEY, played);
    const before = JSON.stringify({ ...localStorage });
    const fromSlot = loadOwnedCreatures(undefined, true, false, { inventory: [parked], teams: [["testing-1"]] });
    expect(fromSlot.map((c) => c.id)).toEqual(["testing-1"]);
    expect(fromSlot[0].roster).toBe(true);
    expect(loadOwnedCreatures().map((c) => c.id)).toEqual(["mine-1"]);
    expect(JSON.stringify({ ...localStorage })).toBe(before);
  });
  it("/lab/brood's copied players (Stix, Testing) each load their first team, geared", () => {
    for (const [name, raw] of Object.entries(PLAYERS as unknown as Record<string, { teams: string[][] }>)) {
      const owned = loadOwnedCreatures(undefined, true, false, raw as unknown as Record<string, unknown>);
      const team = raw.teams[0].map((id) => owned.find((c) => c.id === id));
      expect(team.every(Boolean), name).toBe(true);
      expect(team.every((c) => c!.gear.length > 0), name).toBe(true);
    }
  });
});
