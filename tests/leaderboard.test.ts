import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { boardKey, boardValue, clearTime, leaderboardStats, parseBoard } from "../lib/leaderboard";
import { fetchBoard } from "../lib/online/leaderboard";
import { TOTAL_CREATURES } from "../lib/items/gameHelpers";
import { CREATURE_TEMPLATES } from "../lib/creatures/creatureData";

const species = (i: number, dropType = "creature") => ({ id: `d${i}-${dropType}`, dropType, creatureId: CREATURE_TEMPLATES[i].id, name: CREATURE_TEMPLATES[i].name });

describe("leaderboard stats from a save", () => {
  it("counts each species owned as a creature once (cards don't count), and each dungeon's runs and wins", () => {
    const progress = {
      inventory: [species(0), species(0, "card"), species(1, "card"), { id: "w", dropType: "item", itemKey: "void_scythe" }],
      caged: [species(3)],
      labyrinth: { meta: { runs: 7, clears: 2, campRuns: 3, campClears: 3, deepRuns: 1, injuries: {}, bag: [], best: { 0: 412, 1: "x", 2: -3 } } },
      playTime: 4000,
      scanCounts: { "5000112637922": 3, "0123456789012": 1 },
    };
    expect(leaderboardStats(progress)).toEqual({
      species: 2,
      runs: { 0: 3, 1: 7, 2: 1, 3: 0, 4: 0 },
      wins: { 0: 3, 1: 2, 2: 0, 3: 0, 4: 0 },
      best: { 0: 412 },
      playTime: 4000,
      scans: 4,
    });
  });

  it("counts creatures you've owned and let go, as the save remembers them (not the cards it remembers)", () => {
    const progress = { inventory: [species(0)], ownedCreatures: [CREATURE_TEMPLATES[0].id, CREATURE_TEMPLATES[2].id, "not_a_creature", 7], owned: [CREATURE_TEMPLATES[4].id] };
    expect(leaderboardStats(progress).species).toBe(2);
  });

  it("gives zeros for an empty or odd save", () => {
    const zero = { species: 0, runs: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, wins: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, best: {}, playTime: 0, scans: 0 };
    expect(leaderboardStats(null)).toEqual(zero);
    expect(leaderboardStats({ inventory: "x", labyrinth: { meta: { runs: -4, clears: "9", deepRuns: NaN } }, playTime: -5, scanCounts: { a: -2, b: "7" } })).toEqual(zero);
  });
});

describe("boards", () => {
  it("names them as the server does", () => {
    expect(boardKey("species", 2)).toBe("species");
    expect(boardKey("runs", 0)).toBe("runs:0");
    expect(boardKey("wins", 3)).toBe("wins:3");
    expect(boardKey("time", 1)).toBe("time");
    expect(boardKey("scans", 1)).toBe("scans");
  });

  it("shows species out of every species, and the counts as numbers", () => {
    expect(boardValue("species", 12)).toBe(`12/${TOTAL_CREATURES}`);
    expect(boardValue("scans", 250)).toBe("250");
    expect(boardValue("runs", 12)).toBe("12");
    expect(boardValue("time", 45 * 60 + 30)).toBe("45m");
    expect(boardValue("time", 12 * 3600 + 5 * 60)).toBe("12h 05m");
  });

  it("shows record clear times as minutes and seconds (hours past an hour), and reads them off a Wins board", () => {
    expect(clearTime(65)).toBe("1:05");
    expect(clearTime(3729)).toBe("1:02:09");
    const b = parseBoard({ season: 1, startedAt: "2026-12-02T00:00:00Z", top: [{ rank: 1, name: "Ada", value: 5, me: true, best: 600 }, { rank: 2, name: "Bo", value: 2, me: false, best: null }], me: { rank: 1, value: 5, best: 600 } });
    expect(b?.top.map((r) => r.best)).toEqual([600, undefined]);
    expect(b?.me?.best).toBe(600);
  });

  it("reads the server's answer, and refuses a malformed one", () => {
    const good = { season: 1, startedAt: "2026-10-31T12:00:00Z", top: [{ rank: 1, name: "Ada", value: 5, me: true }], me: { rank: 1, value: 5 } };
    expect(parseBoard(good)).toEqual(good);
    expect(parseBoard({ ...good, me: null })?.me).toBeNull();
    expect(parseBoard({ ...good, top: [{ rank: 1, value: 5 }] })).toBeNull();
    expect(parseBoard("nope")).toBeNull();
  });

  it("fetches a board, and gives null when the server can't be reached", async () => {
    const answer = { season: 2, startedAt: "2026-11-01T00:00:00Z", top: [], me: null };
    const asked: unknown[] = [];
    const ok = { rpc: async (fn: string, args: unknown) => { asked.push([fn, args]); return { data: answer, error: null }; } } as unknown as SupabaseClient;
    expect(await fetchBoard(ok, "wins:1")).toEqual(answer);
    expect(asked).toEqual([["leaderboard", { board: "wins:1" }]]);
    const offline = { rpc: async () => { throw new TypeError("Failed to fetch"); } } as unknown as SupabaseClient;
    expect(await fetchBoard(offline, "species")).toBeNull();
  });
});
