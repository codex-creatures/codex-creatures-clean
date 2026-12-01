// lib/pvp/ranked.ts
// The ranked ladder's two queues (the user, 2026-11-24): 3v3 with Rare the
// rarest creature or gear, everyone at Lv 15; and 5v5 up to Legendary at
// Lv 25. Both scaled: every creature fights at exactly the level. You queue
// at the PvP portal's Ranked tab and are matched with a simulated rival
// (lib/pvp/rivals.ts) near your rating (lib/pvp/elo.ts).

import { makeFormat, type PvpFormat } from "./formats";

export type RankedQueue = "3v3" | "5v5";
export const RANKED_QUEUES: RankedQueue[] = ["3v3", "5v5"];
export const RANKED_FORMATS: Record<RankedQueue, PvpFormat> = {
  "3v3": makeFormat({ size: 3, maxRarity: "rare", level: 15, scaleUp: true }),
  "5v5": makeFormat({ size: 5, maxRarity: "legendary", level: 25, scaleUp: true }),
};
export const rankedQueueOf = (formatId: string): RankedQueue | undefined => RANKED_QUEUES.find((q) => RANKED_FORMATS[q].id === formatId);

// Only the 5v5 queue is rated (the user, 2026-12-02, for the first tournament: the winner is the top of
// the 5v5 ladder). 3v3 is practice: no rating moves, nothing goes to the ladder, and you meet one of
// PRACTICE_RIVALS, one of each skill, the less developed where there's a choice (the Silver band's),
// drawn at random (never the one you just fought).
export const RATED_QUEUE: RankedQueue = "5v5";
export const isRated = (formatId: string) => formatId === RANKED_FORMATS[RATED_QUEUE].id;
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
