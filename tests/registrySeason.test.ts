// Barcode seasons (lib/registrySeason.ts): the registry wiped every Friday, every barcode new to you again.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countSeasonScan, readSeason, turnSeason } from "../lib/registrySeason";
import { fetchRegistrySeason } from "../lib/online/registry";

describe("barcode seasons", () => {
  it("an old save starts in season 0 with everything it scanned counting this season", () => {
    const s = readSeason({ scanCounts: { "123456": 2 } });
    expect(s).toEqual({ season: 0, scans: { "123456": 2 } });
  });

  it("a saved season loads as it was, news too", () => {
    expect(readSeason({ registrySeason: 3, seasonScans: { "1234567": 1 }, seasonNews: 3, scanCounts: { "999999": 4 } }))
      .toEqual({ season: 3, scans: { "1234567": 1 }, news: 3 });
  });

  it("a newer season empties this season's barcodes and has news; the same or an older one changes nothing", () => {
    const s = { season: 1, scans: { "123456": 1 } };
    expect(turnSeason(s, 2)).toEqual({ season: 2, scans: {}, news: 2 });
    expect(turnSeason(s, 1)).toBe(s);
    expect(turnSeason(s, 0)).toBe(s);
  });

  it("counts a scan this season", () => {
    expect(countSeasonScan({ season: 2, scans: {} }, "123456", 1).scans).toEqual({ "123456": 1 });
  });

  it("asks the server for the season, and takes no answer as none", async () => {
    const client = (data: unknown, error: unknown = null) => ({ rpc: async () => ({ data, error }) }) as unknown as SupabaseClient;
    expect(await fetchRegistrySeason(client(4))).toBe(4);
    expect(await fetchRegistrySeason(client(null, { message: "no" }))).toBeNull();
    expect(await fetchRegistrySeason(client("4"))).toBeNull();
    const broken = { rpc: async () => { throw new Error("offline"); } } as unknown as SupabaseClient;
    expect(await fetchRegistrySeason(broken)).toBeNull();
  });
});
