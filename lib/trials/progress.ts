// lib/trials/progress.ts
// Trials progress, kept in its own field of the save (lib/save.ts OWN_FIELDS: "trials"), and the run of the stage
// you're in, kept apart from the Labyrinth's (TRIAL_RUN_FIELD: the same shape as the Labyrinth's own field, so the
// Labyrinth screen plays it unchanged: lib/dungeon/run.ts loadDungeon on /trials). Old saves have neither: missing
// means nothing done yet.
//
// What's kept for good: the dungeons you've cleared, every container you've opened (a stable id each: opened once,
// ever), the lines you've read (so a retry doesn't repeat them), each first clear's reward (rolled once, kept till it's
// in your storage: TrialReward) and the one expedition under way.
//
// An expedition: the dungeon you're in, its stage, the team you took in and what they wore (locked till it ends), and
// its checkpoint: the team's health as they came into this stage, before its campfire. Losing puts you back there.

import { readSave, writeSaveField } from "../save";
import type { Drop } from "../types";
import type { Loadout } from "../../hooks/useGameState";

export const TRIALS_FIELD = "trials";
export { TRIAL_RUN_FIELD } from "../dungeon/run";

export type Expedition = {
  id: string;
  chapter: string;
  dungeon: string;
  stage: string;                          // the stage you're on (its id)
  team: string[];                         // creature drop ids, in order
  loadout: Record<string, Loadout>;       // what each wore and knew going in: kept till the expedition ends
  entryHp: Record<string, number>;        // the checkpoint: each one's share of max HP at this stage's entrance (0: knocked out)
  replay?: true;                          // a dungeon cleared before: no clear reward
  startedAt: string;
};
// A first clear's reward: what it is (rolled once, as it's won) and whether it's all in your storage yet.
export type TrialReward = { dungeon: string; drops: Drop[]; delivered?: true };
export type TrialsSave = {
  cleared: string[];                      // dungeons cleared (their ids)
  opened: string[];                       // containers opened, ever (stage.ts containerId)
  seen: string[];                         // lines read (a room's, a bookcase's, the chapter's opening)
  rewards: TrialReward[];
  expedition: Expedition | null;
};
export const EMPTY_TRIALS: TrialsSave = { cleared: [], opened: [], seen: [], rewards: [], expedition: null };

// A save's Trials, or nothing done (missing, or anything that isn't one: an old save, a broken field).
export function trialsOf(raw: unknown): TrialsSave {
  if (!raw || typeof raw !== "object") return { ...EMPTY_TRIALS };
  const o = raw as Partial<TrialsSave>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return {
    cleared: list(o.cleared), opened: list(o.opened), seen: list(o.seen),
    rewards: Array.isArray(o.rewards) ? o.rewards.filter((r) => r && typeof r === "object" && Array.isArray(r.drops)) : [],
    expedition: o.expedition && typeof o.expedition === "object" && typeof o.expedition.id === "string" ? o.expedition : null,
  };
}
export const loadTrials = (): TrialsSave => trialsOf(readSave()[TRIALS_FIELD]);
export const saveTrials = (t: TrialsSave) => writeSaveField(TRIALS_FIELD, t);
export const updateTrials = (fn: (t: TrialsSave) => TrialsSave): TrialsSave => { const next = fn(loadTrials()); saveTrials(next); return next; };

// ── Changes (pure) ──────────────────────────────────────────────────

const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);
export const noteOpened = (t: TrialsSave, id: string): TrialsSave => ({ ...t, opened: add(t.opened, id) });
export const noteSeen = (t: TrialsSave, id: string): TrialsSave => ({ ...t, seen: add(t.seen, id) });

// Into a dungeon: an expedition from its first stage, at full health. Never over one already under way.
export function beginExpedition(t: TrialsSave, e: Omit<Expedition, "entryHp" | "startedAt" | "replay">, now = new Date()): TrialsSave {
  if (t.expedition) return t;
  const replay = t.cleared.includes(e.dungeon);
  return { ...t, expedition: { ...e, entryHp: Object.fromEntries(e.team.map((id) => [id, 1])), startedAt: now.toISOString(), ...(replay ? { replay: true as const } : {}) } };
}
// Down to the next stage: its checkpoint is the team as they come in (before its fire).
export function nextStage(t: TrialsSave, stage: string, hp: Record<string, number>): TrialsSave {
  if (!t.expedition) return t;
  return { ...t, expedition: { ...t.expedition, stage, entryHp: Object.fromEntries(t.expedition.team.map((id) => [id, Math.max(0, Math.min(1, hp[id] ?? 0))])) } };
}
// The dungeon's beaten: the expedition's over, the dungeon's cleared, and (the first time, `drops` rolled) its reward
// kept to hand over. A replay's clear gives nothing; a reward already kept for it is never rolled again.
export function finishExpedition(t: TrialsSave, drops: () => Drop[]): TrialsSave {
  const e = t.expedition;
  if (!e) return t;
  const first = !t.cleared.includes(e.dungeon) && !t.rewards.some((r) => r.dungeon === e.dungeon);
  return { ...t, expedition: null, cleared: add(t.cleared, e.dungeon), rewards: first ? [...t.rewards, { dungeon: e.dungeon, drops: drops() }] : t.rewards };
}
// Given up (or left for a new team): the expedition's over, nothing cleared. Containers opened stay opened.
export const endExpedition = (t: TrialsSave): TrialsSave => ({ ...t, expedition: null });
// A reward all in your storage.
export const rewardDelivered = (t: TrialsSave, dungeon: string): TrialsSave =>
  ({ ...t, rewards: t.rewards.map((r) => (r.dungeon === dungeon ? { ...r, delivered: true as const } : r)) });
export const pendingRewards = (t: TrialsSave) => t.rewards.filter((r) => !r.delivered);

// What a reward still has to hand over: those of its drops not already in your storage (by id). Handing it over twice
// (a double tap, a reload part-way) only ever adds what's missing.
export const stillToGive = (r: TrialReward, owned: ReadonlySet<string>) => r.drops.filter((d) => !owned.has(d.id));
