// lib/online/ranked.ts
// The ranked ladder on the server (supabase/migrations/…_ranked.sql): one
// table of ratings for players and the simulated rivals alike, every match
// kept with its log, and the rivals' daily round posted once a day. The
// server works the Elo out itself (lib/pvp/elo.ts has the same sums for
// showing what a match will be worth). Everything takes the client as an
// argument, so tests hand in a stand-in; offline, every call says null.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { BattleEvent } from "../combat/battle";
import type { DuelResult, OverReason } from "../pvp/duel";

export const RANKED_TIMEOUT_MS = 10_000;
// A match log is cut to its last events before it's sent: at most this many, and no more than
// LOG_BYTES_KEPT of JSON. The server's table takes 200 KB a log as Postgres measures it at the
// insert (uncompressed, about 1.2× the JSON), and drops a log over that rather than the result:
// before 2026-12-05 its limit was 80 KB, and a long 5v5 fight (about 240 events) went over it, so
// the result was refused and the match later counted as a loss for leaving.
export const LOG_EVENTS_KEPT = 400;
export const LOG_BYTES_KEPT = 60_000;

export type LadderRow = { rank: number; id: string; name: string; rating: number; games: number; ai: boolean; me: boolean };
export type Ladder = {
  top: LadderRow[];
  me: { rank: number; rating: number; games: number } | null;
  rivals: { id: string; rating: number }[];
  lastRound: string | null; // the last day a rivals' round was posted ('YYYY-MM-DD'), if any
};
export type RatingMove = { before: number; after: number; rival: { before: number; after: number } };

function timeout<T>(p: PromiseLike<T>): Promise<T> {
  return Promise.race([
    Promise.resolve(p),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), RANKED_TIMEOUT_MS)),
  ]);
}

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

export function parseLadder(data: unknown): Ladder | null {
  const o = data as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.top) || !Array.isArray(o.rivals)) return null;
  const top: LadderRow[] = [];
  for (const x of o.top) {
    const r = x as Record<string, unknown>;
    const rank = int(r.rank), rating = int(r.rating), games = int(r.games);
    if (rank === null || rating === null || games === null || typeof r.id !== "string" || typeof r.name !== "string") return null;
    top.push({ rank, id: r.id, name: r.name, rating, games, ai: r.ai === true, me: r.me === true });
  }
  const rivals: Ladder["rivals"] = [];
  for (const x of o.rivals) {
    const r = x as Record<string, unknown>;
    const rating = int(r.rating);
    if (typeof r.id !== "string" || rating === null) return null;
    rivals.push({ id: r.id, rating });
  }
  const m = o.me as Record<string, unknown> | null | undefined;
  const me = m && typeof m === "object" && int(m.rank) !== null && int(m.rating) !== null ? { rank: int(m.rank)!, rating: int(m.rating)!, games: int(m.games) ?? 0 } : null;
  return { top, me, rivals, lastRound: typeof o.lastRound === "string" ? o.lastRound : null };
}

export function parseRatingMove(data: unknown): RatingMove | null {
  const o = data as Record<string, unknown> | null;
  const r = o?.rival as Record<string, unknown> | undefined;
  const before = int(o?.before), after = int(o?.after), rb = int(r?.before), ra = int(r?.after);
  if (before === null || after === null || rb === null || ra === null) return null;
  return { before, after, rival: { before: rb, after: ra } };
}

// A ladder (5v5, or 3v3 Legendary: lib/pvp/ranked.ts LADDER_KEY), or null if it couldn't be fetched (offline,
// signed out).
export async function fetchLadder(client: SupabaseClient, ladder: "5v5" | "3v3" = "5v5"): Promise<Ladder | null> {
  try {
    const { data, error } = await timeout(ladder === "5v5" ? client.rpc("pvp_leaderboard") : client.rpc("pvp_leaderboard", { ladder }));
    return error ? null : parseLadder(data);
  } catch {
    return null;
  }
}

// A match's log as it's kept: the last events, at most LOG_EVENTS_KEPT of them and LOG_BYTES_KEPT of JSON
// (the end of a fight is what settles it, so the start goes first). The "end" event is always among them.
export function logToKeep(log: readonly BattleEvent[]): BattleEvent[] {
  const kept = log.length > LOG_EVENTS_KEPT ? log.slice(-LOG_EVENTS_KEPT) : [...log];
  let bytes = 2; // the brackets
  let from = kept.length;
  while (from > 0) {
    const size = utf8Bytes(JSON.stringify(kept[from - 1])) + 1; // plus a comma
    if (bytes + size > LOG_BYTES_KEPT) break;
    bytes += size;
    from--;
  }
  return from > 0 ? kept.slice(from) : kept;
}

const utf8Bytes = (s: string) => (typeof TextEncoder === "undefined" ? s.length * 2 : new TextEncoder().encode(s).length);

// A ranked match starting (supabase/migrations/…_fair_play.sql): the server opens a ticket that
// counts as a loss unless the result closes it, so closing the app while losing still loses.
// false if it couldn't be reached: the match doesn't start.
export async function startRanked(client: SupabaseClient, m: { rival: string; format: string }): Promise<boolean> {
  try {
    const { data, error } = await timeout(client.rpc("ranked_start", { rival: m.rival, format: m.format }));
    return !error && data === true;
  } catch {
    return false;
  }
}

// A ranked match you played: both ratings move on the server. null if it couldn't be posted.
export async function reportRanked(client: SupabaseClient, m: { rival: string; format: string; result: DuelResult; reason: OverReason; log: readonly BattleEvent[] }): Promise<RatingMove | null> {
  try {
    const { data, error } = await timeout(client.rpc("ranked_result", { rival: m.rival, format: m.format, result: m.result, reason: m.reason, log: logToKeep(m.log) }));
    return error ? null : parseRatingMove(data);
  } catch {
    return null;
  }
}

// ── Players meeting in the 5v5 queue (the user, 2026-12-02) ──
// The queue's answer: paired (the match, whether you host, their name), or still waiting.
export type QueueAnswer = { match: string; host: boolean; vs: string } | { waiting: boolean };
export function parseQueue(data: unknown): QueueAnswer | null {
  const o = data as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  if (typeof o.match === "string") return { match: o.match, host: o.host === true, vs: typeof o.vs === "string" && o.vs ? o.vs.slice(0, 16) : "a player" };
  return typeof o.waiting === "boolean" ? { waiting: o.waiting } : null;
}
export const paired = (a: QueueAnswer | null): a is { match: string; host: boolean; vs: string } => !!a && "match" in a;

// Join the 5v5 queue: paired at once with someone waiting, or waiting yourself. null: couldn't be reached.
export async function queueJoin(client: SupabaseClient, format: string): Promise<QueueAnswer | null> {
  try {
    const { data, error } = await timeout(client.rpc("queue_join", { format }));
    return error ? null : parseQueue(data);
  } catch {
    return null;
  }
}

// Still waiting? leave: out of the queue (unless you've just been paired: then that's the answer).
export async function queuePoll(client: SupabaseClient, leave: boolean): Promise<QueueAnswer | null> {
  try {
    const { data, error } = await timeout(client.rpc("queue_poll", { leave }));
    return error ? null : parseQueue(data);
  } catch {
    return null;
  }
}

// A paired match's result from your side: both ratings move, once. null if it couldn't be posted, or
// the other player's word got there first (the ladder then has it).
export async function reportPair(client: SupabaseClient, m: { pair: string; result: DuelResult; reason: OverReason; log: readonly BattleEvent[] }): Promise<RatingMove | null> {
  try {
    const { data, error } = await timeout(client.rpc("pair_result", { pair: m.pair, result: m.result, reason: m.reason, log: logToKeep(m.log) }));
    return error ? null : parseRatingMove(data);
  } catch {
    return null;
  }
}

export type RoundResult = { a: string; b: string; format: string; winner: "a" | "b" | "draw"; log: readonly BattleEvent[] };

// One rival-against-rival match (the side match after a ranked match you played, lib/pvp/sideMatch.ts). true if it counted.
export async function postRivalMatch(client: SupabaseClient, r: RoundResult): Promise<boolean> {
  try {
    const { error } = await timeout(client.rpc("rival_match", { a: r.a, b: r.b, format: r.format, winner: r.winner, log: logToKeep(r.log) }));
    return !error;
  } catch {
    return false;
  }
}

// The rivals' round for a day. true: taken; false: someone had posted that day already; null: couldn't be posted.
export async function postRivalRound(client: SupabaseClient, day: string, results: RoundResult[]): Promise<boolean | null> {
  try {
    const { data, error } = await timeout(client.rpc("rival_round", { day, results: results.map((r) => ({ ...r, log: logToKeep(r.log) })) }));
    return error ? null : data === true;
  } catch {
    return null;
  }
}
