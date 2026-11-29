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

const ratingsNow = async (client: SupabaseClient) => {
  const ladder = await fetchLadder(client);
  return ladder ? Object.fromEntries(ladder.rivals.map((r) => [r.id, r.rating])) : undefined;
};

const playHere: SidePlayer = async (pair) => {
  await new Promise<void>((r) => setTimeout(r, 0));
  return playRoundBattle(pair);
};

// Plays one side match and posts it. true if it counted on the ladder.
// (Without a pair given, the ladder's ratings are fetched to keep the two in one rank.)
export async function startSideMatch(client: SupabaseClient, format: PvpFormat, play: SidePlayer = playHere, given?: SidePair | null): Promise<boolean> {
  try {
    const pair = given !== undefined ? given : pickSidePair(format, undefined, undefined, await ratingsNow(client));
    if (!pair) return false;
    const r = await play(pair);
    return r ? await postRivalMatch(client, r) : false;
  } catch {
    return false;
  }
}
