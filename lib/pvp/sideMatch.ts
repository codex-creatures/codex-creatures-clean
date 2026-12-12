// lib/pvp/sideMatch.ts
// After every ranked match you play, two random rivals fight each other too
// (the user, 2026-11-24: "every time you play a battle, 2 random AI also
// battle, meaning that it continues to move"): the ladder shifts under
// everyone, not only where you fought. Your machine plays it, in the format
// you just played, once your own result is saved (app/duel), in the daily
// round's worker (lib/pvp/roundWorker.ts) so the game doesn't stall; then it's
// posted (rival_match on the server, which takes one only just after a ranked
// match you reported). Nothing is shown: it's the ladder moving in the background.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { PvpFormat } from "./formats";
import { playRoundBattle } from "./dailyRound";
import { drawNear } from "./elo";
import { RIVALS } from "./rivals";
import { fetchLadder, postRivalMatch, type RoundResult } from "../online/ranked";
import { LADDER_KEY, ratedQueueOf } from "./ranked";

export type SidePair = { a: string; b: string; format: PvpFormat };
// Who plays the battle: here, or (the game) a worker (lib/pvp/workerPlay.ts).
export type SidePlayer = (pair: SidePair) => Promise<RoundResult | null>;

// Two different rivals at random, in the format given; with their ratings, the second drawn near the
// first as a player's rival is (lib/pvp/elo.ts drawNear: a Gold rival doesn't fight a Bronze one).
export function pickSidePair(format: PvpFormat, ids: string[] = RIVALS.map((r) => r.id), rng: () => number = Math.random, ratings?: Record<string, number>): SidePair | null {
  if (ids.length < 2) return null;
  const a = ids[Math.floor(rng() * ids.length)];
  const rest = ids.filter((id) => id !== a);
  const b = ratings && ratings[a] !== undefined ? drawNear(rest.map((id) => ({ id, rating: ratings[id] ?? 1000 })), ratings[a], rng)!.id : rest[Math.floor(rng() * rest.length)];
  return { a, b, format };
}

// (The ladder of the format played.)
const ratingsNow = async (client: SupabaseClient, format: PvpFormat) => {
  const ladder = await fetchLadder(client, LADDER_KEY[ratedQueueOf(format.id) ?? "5v5"]);
  return ladder ? Object.fromEntries(ladder.rivals.map((r) => [r.id, r.rating])) : undefined;
};

const playHere: SidePlayer = async (pair) => {
  await new Promise<void>((r) => setTimeout(r, 0));
  return playRoundBattle(pair);
};

// After each ranked match, this many side matches, one after another (the user, 2026-11-30: three, so the
// ranks settle sooner; each a fresh pair).
export const SIDE_MATCHES = 3;

// Plays the side matches (or just the pair given) and posts them. true if any counted on the ladder.
// (Without a pair given, the ladder's ratings are fetched to keep the two in one rank.)
export async function startSideMatch(client: SupabaseClient, format: PvpFormat, play: SidePlayer = playHere, given?: SidePair | null): Promise<boolean> {
  try {
    if (given !== undefined) return given ? await playOne(client, play, given) : false;
    let ratings = await ratingsNow(client, format), any = false;
    for (let n = 0; n < SIDE_MATCHES; n++) {
      const pair = pickSidePair(format, undefined, undefined, ratings);
      if (!pair) break;
      const ok = await playOne(client, play, pair);
      any ||= ok;
      if (ok && n + 1 < SIDE_MATCHES) ratings = (await ratingsNow(client, format)) ?? ratings;
    }
    return any;
  } catch {
    return false;
  }
}
async function playOne(client: SupabaseClient, play: SidePlayer, pair: SidePair): Promise<boolean> {
  try {
    const r = await play(pair);
    return r ? await postRivalMatch(client, r) : false;
  } catch {
    return false;
  }
}
