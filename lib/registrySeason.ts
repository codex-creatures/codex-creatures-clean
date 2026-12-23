// lib/registrySeason.ts
// Barcode seasons (the user, 2026-12-24): every Friday at 06:00 UTC the server
// wipes the global registry (supabase/migrations: wipe_barcode_registry, on
// pg_cron) and counts a new season. "The Labyrinth has shifted": every barcode
// holds something new, and every barcode is new to you again.
//
// The save keeps two lists of barcodes: scanCounts, every scan you've ever made
// (your Total scans, the leaderboards), and seasonScans, the ones this season,
// which decide what's a rescan (gold). A new season empties seasonScans only.
// Saved as registrySeason (missing: 0, before the first wipe), seasonScans
// (missing: a copy of scanCounts, so nothing changes until a season turns) and
// seasonNews (the season whose news you haven't seen yet; missing: none).

export type SeasonState = { season: number; scans: Record<string, number>; news?: number };

// A save's season, as it loads.
export function readSeason(p: { registrySeason?: unknown; seasonScans?: unknown; seasonNews?: unknown; scanCounts?: unknown }): SeasonState {
  const obj = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, number>) : undefined);
  const out: SeasonState = {
    season: typeof p.registrySeason === "number" ? p.registrySeason : 0,
    scans: { ...(obj(p.seasonScans) ?? obj(p.scanCounts) ?? {}) },
  };
  if (typeof p.seasonNews === "number") out.news = p.seasonNews;
  return out;
}

// The server's season, seen: a newer one empties this season's barcodes and has news for you.
// (An older or the same one changes nothing: a device can't go back a season.)
export function turnSeason(s: SeasonState, server: number): SeasonState {
  return server > s.season ? { season: server, scans: {}, news: server } : s;
}

// One scan of a barcode counted this season (count: its scans this season, as useDropGeneration says).
export const countSeasonScan = (s: SeasonState, code: string, count: number): SeasonState => ({ ...s, scans: { ...s.scans, [code]: count } });
