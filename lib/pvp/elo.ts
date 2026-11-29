// lib/pvp/elo.ts
// The ranked ladder's rating (docs/design/online.md §12; the user, 2026-11-24):
// plain Elo. Everyone starts at ELO_START; a win over an equal is worth
// ELO_K / 2. The same rules rate players and the simulated rivals alike
// (lib/pvp/rivals.ts), so one ladder holds them all.
//
// Also here: which rival you're matched with (the nearest in rating, with a
// little chance so it isn't always the same one), and the rivals' daily
// round (each rival fights two others, the pairings fixed by the day, so
// whoever's browser runs the round gets the same battles).

import { seeded } from "../creatures/soulStones";
import type { DuelResult } from "./duel";

export const ELO_START = 1000;
export const ELO_K = 32;

// How likely a is to beat b (0 to 1).
export const expectedScore = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));

// The score a result is worth to the side it's seen from.
export const resultScore = (r: DuelResult) => (r === "win" ? 1 : r === "loss" ? 0 : 0.5);

// Both ratings after a match, seen from a's side.
export function eloUpdate(a: number, b: number, result: DuelResult, k = ELO_K): { a: number; b: number } {
  const s = resultScore(result);
  const ea = expectedScore(a, b);
  const change = Math.round(k * (s - ea));
  return { a: a + change, b: b - change };
}

// What a would gain (or lose) from this result.
export const ratingChange = (a: number, b: number, result: DuelResult, k = ELO_K) => eloUpdate(a, b, result, k).a - a;

// Matchmaking (the user, 2026-11-29): anyone within MATCH_RANKS ranks of
// yours ("a gold doesn't vs a bronze", but "a low elo silver" may meet "a mid
// elo gold", and beating them is worth more). If nobody's that near, the
// nearest rank that has someone (the higher one on a tie, so you're pulled up).
export const MATCH_RANKS = 1;
// Within that, nearer ratings are likelier: a rival MATCH_SPREAD away is half as likely as an equal.
export const MATCH_SPREAD = 150;
export function inRange<T extends { rating: number }>(pool: readonly T[], rating: number): T[] {
  const at = (x: number) => RANKS.indexOf(rankOf(x));
  const mine = at(rating);
  const dist = (r: T) => Math.abs(at(r.rating) - mine);
  const near = pool.filter((r) => dist(r) <= MATCH_RANKS);
  if (near.length || !pool.length) return near;
  const best = Math.min(...pool.map(dist));
  const pickRank = Math.max(...pool.filter((r) => dist(r) === best).map((r) => at(r.rating)));
  return pool.filter((r) => at(r.rating) === pickRank);
}

// How likely a rival this far away is to be drawn (1 for an equal).
export const matchWeight = (gap: number) => 1 / (1 + (gap / MATCH_SPREAD) ** 2);

// One of the pool drawn for this rating: within range (inRange), weighted by matchWeight.
export function drawNear<T extends { id: string; rating: number }>(pool: readonly T[], rating: number, rng: () => number = Math.random): T | undefined {
  const near = [...inRange(pool, rating)].sort((x, y) => x.id.localeCompare(y.id));
  const ws = near.map((r) => matchWeight(r.rating - rating));
  let roll = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < near.length; i++) if ((roll -= ws[i]) < 0) return near[i];
  return near[near.length - 1];
}

// The rival you're matched with: drawn near your rating (drawNear), never the
// one you fought last if there's anyone else.
export function pickRival<T extends { id: string; rating: number }>(rivals: readonly T[], rating: number, lastId?: string, rng: () => number = Math.random): T | undefined {
  if (rivals.length === 0) return undefined;
  const others = rivals.length > 1 ? rivals.filter((r) => r.id !== lastId) : rivals;
  return drawNear(others, rating, rng);
}

// The day's rival round: the rivals in a ring, shuffled by the day, each
// fighting the DAILY_GAMES / 2 on either side of it (so with enough rivals,
// each is in DAILY_GAMES battles, all different). Two rivals make one battle.
// (Four since 2026-11-30, the user: so the ranks settle sooner.)
export const DAILY_GAMES = 4;
export function dailyPairs(ids: readonly string[], day: string, games = DAILY_GAMES): [string, string][] {
  const ring = [...ids].sort();
  const rng = seeded(`rivals:${day}`);
  for (let i = ring.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ring[i], ring[j]] = [ring[j], ring[i]];
  }
  if (ring.length < 2) return [];
  if (ring.length === 2) return [[ring[0], ring[1]]];
  const out: [string, string][] = [];
  const seen = new Set<string>(); // (a small ring would meet the same pair twice)
  for (let k = 1; k <= Math.max(1, Math.floor(games / 2)); k++) for (let i = 0; i < ring.length; i++) {
    const p: [string, string] = [ring[i], ring[(i + k) % ring.length]];
    const key = [...p].sort().join("|");
    if (!seen.has(key)) { seen.add(key); out.push(p); }
  }
  return out;
}

// Today, as the day's key (UTC, so every player's copy agrees).
export const dayKey = (now = new Date()) => now.toISOString().slice(0, 10);

// The ladder's ranks (the user, 2026-11-29): named bands of rating, from
// Bronze to Diamond. Everyone starts in Silver (ELO_START), where the first
// seven rivals sit; the second band of rivals starts in Gold. 🧪 the cut-offs are Claude's.
export const RANKS = [
  { name: "Bronze", from: -Infinity, icon: "🥉", color: "#c98a53" },
  { name: "Silver", from: 900, icon: "🥈", color: "#c9d1d9" },
  { name: "Gold", from: 1100, icon: "🥇", color: "#f1c94a" },
  { name: "Platinum", from: 1300, icon: "💠", color: "#7fe0d4" },
  { name: "Diamond", from: 1500, icon: "💎", color: "#9cc8ff" },
] as const;
export type Rank = (typeof RANKS)[number];
export const rankOf = (rating: number): Rank => [...RANKS].reverse().find((r) => rating >= r.from) ?? RANKS[0];
