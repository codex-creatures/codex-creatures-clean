// lib/trials/chapters.ts
// The Trials' chapters (docs/design/trials.md): each a run of dungeons in order, each dungeon one stage or several in a
// row (Chapter I: one, one, then three). Ids are stable and never shown: progress is saved by them, not by name or place.
// A dungeon opens once the one before it is cleared; later chapters are just more entries here.

import type { RaceV2 } from "../creatures/racesV2";
import type { TrialStage } from "./stage";
import type { ClearReward } from "./rewards";
import type { TrialsSave } from "./progress";
import { CHAPTER_I } from "./chapter1";

export type TrialDungeon = {
  id: string;
  name: string;
  race: RaceV2;              // every foe in it is this race
  hook: string;              // a line or two on its card
  stages: TrialStage[];      // in order
  reward: ClearReward;       // its first clear's (lib/trials/rewards.ts)
  counters: string;          // the "?": what tends to work, a team anyone might have
};
export type TrialChapter = {
  id: string;
  name: string;
  opening: string;           // Klutz's line, the first time you open it
  ending: string[];          // shown when its last dungeon's cleared
  dungeons: TrialDungeon[];
};

export const CHAPTERS: TrialChapter[] = [CHAPTER_I];

export const chapterById = (id: string) => CHAPTERS.find((c) => c.id === id);
export const dungeonById = (id: string) => CHAPTERS.flatMap((c) => c.dungeons).find((d) => d.id === id);
export const stageById = (id: string) => CHAPTERS.flatMap((c) => c.dungeons.flatMap((d) => d.stages)).find((s) => s.id === id);
export const chapterOf = (dungeon: string) => CHAPTERS.find((c) => c.dungeons.some((d) => d.id === dungeon));
// The stage after this one in its dungeon (none: it was the last).
export function stageAfter(dungeon: string, stage: string): TrialStage | undefined {
  const d = dungeonById(dungeon), i = d?.stages.findIndex((s) => s.id === stage) ?? -1;
  return i >= 0 ? d!.stages[i + 1] : undefined;
}

// Where a dungeon stands for you: cleared, open to go in, shut till the one before it's cleared, or under way.
export type DungeonState = "cleared" | "open" | "locked" | "under way";
export function dungeonState(t: TrialsSave, chapter: TrialChapter, i: number): DungeonState {
  const d = chapter.dungeons[i];
  if (t.expedition?.dungeon === d.id) return "under way";
  if (t.cleared.includes(d.id)) return "cleared";
  return i === 0 || t.cleared.includes(chapter.dungeons[i - 1].id) ? "open" : "locked";
}
// Its fights: those you can't get past, and those you can, across its stages (the guardians among the first).
export const fightCounts = (d: TrialDungeon) => ({
  required: d.stages.reduce((n, s) => n + s.required.length + 1, 0),
  optional: d.stages.reduce((n, s) => n + s.optional.length, 0),
});
