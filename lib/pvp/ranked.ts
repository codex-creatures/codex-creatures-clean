// lib/pvp/ranked.ts
// The ranked queues (the user, 2026-11-24): 3v3 with Rare the rarest creature or gear, everyone at Lv 15
// (practice); 5v5 up to Legendary; and since 2026-12-11 3v3 up to Legendary too, a ladder of its own (the
// user: "make that a ranked ladder also"), at Lv 30, with 5v5 moved up to Lv 50 ("the 5vs5 can be level
// 50's"). All scaled: every creature fights at exactly the level. You queue at the PvP portal's Ranked
// tab and are matched with a simulated rival (lib/pvp/rivals.ts) near your rating on that ladder
// (lib/pvp/elo.ts).

import { makeFormat, type PvpFormat } from "./formats";

export type RankedQueue = "3v3" | "3v3L" | "5v5";
export const RANKED_QUEUES: RankedQueue[] = ["3v3", "3v3L", "5v5"];
export const RANKED_FORMATS: Record<RankedQueue, PvpFormat> = {
  "3v3": makeFormat({ size: 3, maxRarity: "rare", level: 15, scaleUp: true }),
  "3v3L": makeFormat({ size: 3, maxRarity: "legendary", level: 30, scaleUp: true }),
  "5v5": makeFormat({ size: 5, maxRarity: "legendary", level: 50, scaleUp: true }),
};
export const rankedQueueOf = (formatId: string): RankedQueue | undefined => RANKED_QUEUES.find((q) => RANKED_FORMATS[q].id === formatId);
// How a queue is shown (the two 3v3s tell apart by their rarity, under it).
export const QUEUE_LABEL: Record<RankedQueue, string> = { "3v3": "3v3", "3v3L": "3v3", "5v5": "5v5" };

// The rated queues, each its own ladder (the server's pvp_ratings: rating for 5v5, rating_3v3 for 3v3
// Legendary; supabase/migrations/…_ladder_3v3.sql). 5v5 is the main one (the user, 2026-12-02: the
// tournament's winner is the top of the 5v5 ladder). 3v3 Rare is practice: no rating moves, nothing goes to
// a ladder, and you meet one of PRACTICE_RIVALS, one of each skill, the less developed where there's a
// choice (the Silver band's), drawn at random (never the one you just fought).
export type RatedQueue = "5v5" | "3v3L";
export const RATED_QUEUES: RatedQueue[] = ["5v5", "3v3L"];
export const RATED_QUEUE: RatedQueue = "5v5";
// The ladder's name on the server (pvp_leaderboard(ladder)).
export const LADDER_KEY: Record<RatedQueue, "5v5" | "3v3"> = { "5v5": "5v5", "3v3L": "3v3" };
export const isRatedQueue = (q: RankedQueue): q is RatedQueue => (RATED_QUEUES as RankedQueue[]).includes(q);
export const ratedQueueOf = (formatId: string): RatedQueue | undefined => RATED_QUEUES.find((q) => RANKED_FORMATS[q].id === formatId);
export const isRated = (formatId: string) => !!ratedQueueOf(formatId);
export const PRACTICE_RIVALS = ["cinder", "ember", "hollow", "gale", "drift"]; // poor, steady, average, clever, champion
export function pickPracticeRival(lastId?: string, rng: () => number = Math.random): string {
  const pool = PRACTICE_RIVALS.filter((id) => id !== lastId);
  return pool[Math.floor(rng() * pool.length)];
}

// Queueing 5v5, you wait this long for another player queueing too (supabase/migrations/…_rated_5v5_only.sql:
// queue_join); nobody, and you meet a rival.
export const QUEUE_WAIT_SECONDS = 6;

// The short wait before a match is made (it feels like a queue; the rival is
// chosen at once).
export const QUEUE_SECONDS = 2;
