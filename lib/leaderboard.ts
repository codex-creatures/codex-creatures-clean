// lib/leaderboard.ts
// The leaderboards (docs/design.md §12), found at the Den's quest board.
// Each player's numbers are worked out here from their save and go up with
// their cloud save (lib/online/cloudSave.ts); the server ranks everyone
// (supabase/migrations: leaderboard()). Seasons are started by the user on
// the server: runs, wins, time played and scans count again from 0, species stay.

import type { Drop } from "./types";
import { DUNGEON_IDS, DUNGEONS, type DungeonId } from "./dungeon/run";
import { ownedCreatureSpecies, TOTAL_CREATURES } from "./items/gameHelpers";
import { readPlayTime } from "./playTime";

// What goes up with a save. Keys are dungeon ids, as text (they're JSON).
export type LeaderboardStats = {
  species: number;                 // creature species you've ever owned as a creature (cards don't count: ownedCreatureSpecies)
  runs: Record<string, number>;    // runs started, per dungeon
  wins: Record<string, number>;    // its final boss beaten, per dungeon
  best: Record<string, number>;    // its fastest clear, in seconds, per dungeon (only those cleared since times were kept: DungeonMeta.best)
  playTime: number;                // seconds played (lib/playTime.ts)
  scans: number;                   // barcodes scanned (scanning one again counts too)
};

// Where each dungeon keeps its counts in the save's Labyrinth progress (DungeonMeta).
const META_FIELDS: Record<DungeonId, [runs: string, wins: string]> = {
  0: ["campRuns", "campClears"],
  1: ["runs", "clears"],
  2: ["deepRuns", "deepClears"],
  3: ["abyssRuns", "abyssClears"],
  4: ["minoRuns", "minoClears"],
};

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// The numbers in a save's progress (the main save, as a save file holds it).
export function leaderboardStats(progress: Record<string, unknown> | null | undefined): LeaderboardStats {
  const inventory = Array.isArray(progress?.inventory) ? (progress.inventory as Drop[]) : [];
  const lab = progress?.labyrinth as { meta?: Record<string, unknown> } | undefined;
  const meta = lab?.meta ?? {};
  const runs: Record<string, number> = {}, wins: Record<string, number> = {}, best: Record<string, number> = {};
  const times = meta.best && typeof meta.best === "object" ? (meta.best as Record<string, unknown>) : {};
  for (const d of DUNGEON_IDS) {
    runs[d] = count(meta[META_FIELDS[d][0]]);
    wins[d] = count(meta[META_FIELDS[d][1]]);
    if (count(times[d]) > 0) best[d] = count(times[d]);
  }
  const scanCounts = progress?.scanCounts && typeof progress.scanCounts === "object" ? Object.values(progress.scanCounts) : [];
  const scans = scanCounts.reduce((n: number, c) => n + count(c), 0);
  const caged = Array.isArray(progress?.caged) ? (progress.caged as Drop[]) : [];
  return { species: ownedCreatureSpecies(progress?.ownedCreatures, [...inventory, ...caged]).size, runs, wins, best, playTime: readPlayTime(progress ?? {}), scans };
}

// ── The boards ────────────────────────────────────────────────────────
export type BoardKind = "species" | "runs" | "wins" | "time" | "scans";
// The server's name for a board: "species", "time" or "scans", or "runs:1" / "wins:1" (a dungeon's).
export type BoardKey = "species" | "time" | "scans" | `${"runs" | "wins"}:${DungeonId}`;
export const BOARD_KINDS: BoardKind[] = ["species", "runs", "wins", "time", "scans"];
export const BOARD_INFO: Record<BoardKind, { icon: string; name: string }> = {
  species: { icon: "🐾", name: "Species" },
  runs:    { icon: "🏃", name: "Runs" },
  wins:    { icon: "👑", name: "Wins" },
  time:    { icon: "⏳", name: "Time" },
  scans:   { icon: "📷", name: "Scans" },
};
// Boards for each dungeon (the others are one board each).
export const perDungeon = (kind: BoardKind) => kind === "runs" || kind === "wins";
export const boardKey = (kind: BoardKind, dungeon: DungeonId): BoardKey => (kind === "runs" || kind === "wins" ? `${kind}:${dungeon}` : kind);
export const dungeonName = (d: DungeonId) => DUNGEONS[d].name;
// For the board's dungeon buttons (the full names don't fit five across).
export const DUNGEON_SHORT: Record<DungeonId, string> = { 0: "Camp", 1: "Labyrinth", 2: "Deep", 3: "Abyss", 4: "Minotaur" };

// A board's number as shown: species out of every species there is (12/120),
// time played in hours and minutes (12h 05m, 45m).
export function boardValue(kind: BoardKind, value: number): string {
  if (kind === "species") return `${value}/${TOTAL_CREATURES}`;
  if (kind === "time") {
    const h = Math.floor(value / 3600), m = Math.floor((value % 3600) / 60);
    return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  }
  return `${value}`;
}
// A record clear time (the Wins boards): 9:05, or 1:02:09 past an hour.
export function clearTime(secs: number): string {
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = Math.floor(secs % 60);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// ── What the server sends ─────────────────────────────────────────────
export const BOARD_TOP = 50; // players listed on a board (the server's limit too)
// id: the player's account (for adding them as a friend; boards from before it have none).
// best: on a Wins board, the player's record clear time in seconds (missing: none kept yet).
export type BoardRow = { rank: number; name: string; value: number; me: boolean; id?: string; best?: number };
export type Board = { season: number; startedAt: string; top: BoardRow[]; me: { rank: number; value: number; best?: number } | null };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function parseBoard(data: unknown): Board | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  if (!isNum(o.season) || typeof o.startedAt !== "string" || !Array.isArray(o.top)) return null;
  const top: BoardRow[] = [];
  for (const r of o.top.slice(0, BOARD_TOP)) {
    const x = r as Record<string, unknown> | null;
    if (!x || !isNum(x.rank) || !isNum(x.value) || typeof x.name !== "string") return null;
    top.push({ rank: x.rank, name: x.name, value: x.value, me: x.me === true, ...(typeof x.id === "string" ? { id: x.id } : {}), ...(isNum(x.best) && x.best > 0 ? { best: x.best } : {}) });
  }
  const m = o.me as Record<string, unknown> | null | undefined;
  const me = m && isNum(m.rank) && isNum(m.value) ? { rank: m.rank, value: m.value, ...(isNum(m.best) && m.best > 0 ? { best: m.best } : {}) } : null;
  return { season: o.season, startedAt: o.startedAt, top, me };
}
