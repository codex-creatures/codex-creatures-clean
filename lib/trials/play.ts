// lib/trials/play.ts
// The Trials' moves between stages, pure (lib/trials/progress.ts for the save's side): going into a dungeon, down to
// its next stage, trying a lost stage again from its checkpoint, and the end, beaten or given up. Each takes the
// Trials' progress and the stage run's save (the Labyrinth's shape: lib/dungeon/run.ts DungeonSave, kept in its own
// field) and gives back both, for the screen to write together.

import type { BagEntry, DungeonMeta, DungeonRun, DungeonSave, Room, SackItem } from "../dungeon/run";
import { BINDLE } from "../dungeon/run";
import type { Loadout } from "../../hooks/useGameState";
import { CHAPTERS, dungeonById, stageAfter, stageById } from "./chapters";
import { containerId, startTrialStage, trialOf, type TrialStage } from "./stage";
import { beginExpedition, endExpedition, finishExpedition, nextStage, type TrialsSave } from "./progress";
import { rollReward } from "./rewards";

export type Both = { trials: TrialsSave; save: DungeonSave };

// A stage run's own bag (nothing of the Labyrinth's): empty, as big as yours.
export const freshMeta = (bagSize: number = BINDLE): DungeonMeta => ({ runs: 0, clears: 0, injuries: {}, bag: [], bagSize });

// Into a dungeon with this team (what they wear and know kept as `loadout`), at full health, on its first stage.
export function enterDungeon(t: TrialsSave, dungeonId: string, team: string[], loadout: Record<string, Loadout>, bagSize: number, now = new Date()): Both | null {
  const d = dungeonById(dungeonId), chapter = CHAPTERS.find((c) => c.dungeons.some((x) => x.id === dungeonId));
  if (!d || !chapter || t.expedition || team.length === 0) return null;
  const id = crypto.randomUUID();
  const trials = beginExpedition(t, { id, chapter: chapter.id, dungeon: d.id, stage: d.stages[0].id, team, loadout }, now);
  const run = startTrialStage(d.stages[0], chapter.id, d.id, id, team, trials.expedition!.entryHp, new Set(trials.opened));
  return { trials, save: { meta: freshMeta(bagSize), run } };
}

// Down to the next stage: its checkpoint is the team as they are now (a knockout stays one); the bag comes along.
export function descend(t: TrialsSave, save: DungeonSave): Both | null {
  const e = t.expedition, run = save.run, mark = trialOf(run);
  if (!e || !run || !mark || mark.expedition !== e.id) return null;
  const next = stageAfter(e.dungeon, e.stage);
  if (!next) return null;
  const hp = Object.fromEntries(e.team.map((id) => [id, Math.max(0, run.hp[id] ?? 0)]));
  const trials = nextStage(t, next.id, hp);
  return { trials, save: { meta: save.meta, run: startTrialStage(next, mark.chapter, e.dungeon, e.id, e.team, trials.expedition!.entryHp, new Set(trials.opened)) } };
}

// A lost stage again, from its checkpoint: made fresh (its fights back, its fire full: healing never stacks across
// tries, since you start from the health you came in with), what you've opened still opened. What you opened and left
// in a container is still in it; what you took (and drank) is gone from it.
export function retryStage(t: TrialsSave, save: DungeonSave): Both | null {
  const e = t.expedition, stage = e && stageById(e.stage);
  if (!e || !stage) return null;
  const run = startTrialStage(stage, e.chapter, e.dungeon, e.id, e.team, e.entryHp, new Set(t.opened));
  return { trials: t, save: { meta: save.meta, run: withLeftovers(run, stage, save.run, t) } };
}
// The opened containers' leftovers (and anything left on their room's floor) put back where they were.
function withLeftovers(run: DungeonRun, stage: TrialStage, old: DungeonRun | null, t: TrialsSave): DungeonRun {
  if (!old?.walk || trialOf(old)?.stage !== stage.id) return run;
  const before: Record<string, Room | undefined> = { ...old.walk.rooms, ...(old.current ? { [old.path[old.path.length - 1]]: old.current } : {}) };
  const rooms = { ...run.walk!.rooms };
  for (const [id, r] of Object.entries(rooms)) {
    if (!t.opened.includes(containerId(stage.id, id)) || id === stage.layout.boss) continue;
    const left: SackItem[] = [...(before[id]?.sack ?? []).filter((x) => !x.find), ...(old.floor ?? []).filter((f) => f.room === id)
      .map((f): SackItem => (f.drop ? { gear: f.drop } : { potion: f.potion! }))];
    rooms[id] = { ...r, sack: left };
  }
  return { ...run, walk: { ...run.walk!, rooms } };
}

// The last stage's guardian's beaten: the dungeon's cleared, its reward (the first time) rolled and kept, the
// expedition over. What's in the bag is `home`, for the screen to bring home; the stage run is gone.
export function finishDungeon(t: TrialsSave, save: DungeonSave): Both & { home: { bag: BagEntry[]; loot: DungeonMeta["loot"] } } | null {
  const e = t.expedition, d = e && dungeonById(e.dungeon);
  if (!e || !d || stageAfter(e.dungeon, e.stage)) return null;
  const trials = finishExpedition(t, () => rollReward(d.reward));
  return { trials, save: { meta: freshMeta(save.meta.bagSize), run: null }, home: { bag: save.meta.bag ?? [], loot: save.meta.loot } };
}

// Given up (to start again with another team): the expedition and its checkpoints are gone; what's in the bag comes
// home; clears, rewards and opened containers stay.
export function abandonDungeon(t: TrialsSave, save: DungeonSave): Both & { home: { bag: BagEntry[]; loot: DungeonMeta["loot"] } } {
  return { trials: endExpedition(t), save: { meta: freshMeta(save.meta.bagSize), run: null }, home: { bag: save.meta.bag ?? [], loot: save.meta.loot } };
}

// What a load finds, put right: a stage run with no expedition is dropped (its bag kept, to come home as the next
// expedition starts: the screen, once your storage has loaded); an expedition with no stage run, or with another
// stage's, gets its stage made again from its checkpoint.
export function reconcile(t: TrialsSave, save: DungeonSave): Both {
  const e = t.expedition, mark = trialOf(save.run);
  if (!e) return save.run ? { trials: t, save: { meta: save.meta, run: null } } : { trials: t, save };
  if (save.run && mark?.expedition === e.id && mark.stage === e.stage) return { trials: t, save };
  const stage = stageById(e.stage);
  if (!stage) return { trials: endExpedition(t), save: { meta: save.meta, run: null } };
  return { trials: t, save: { meta: save.meta.bag ? save.meta : freshMeta(), run: startTrialStage(stage, e.chapter, e.dungeon, e.id, e.team, e.entryHp, new Set(t.opened)) } };
}

// Has the team changed since it went in? Its gear and moves as `now` says (by creature), against the expedition's.
// "missing": a creature, or a piece it wore, isn't yours any more (only starting again will do).
export type LoadoutCheck = "same" | "changed" | "missing";
const SLOTS = ["weaponId", "helmetId", "chestId", "legsId"] as const;
const sameMoves = (a?: string[], b?: string[]) => (a ?? []).join("|") === (b ?? []).join("|");
export function checkLoadout(locked: Record<string, Loadout>, team: string[], now: Record<string, Loadout | undefined>, owned: ReadonlySet<string>): LoadoutCheck {
  for (const id of team) {
    if (!owned.has(id)) return "missing";
    for (const s of SLOTS) { const it = locked[id]?.[s]; if (it && !owned.has(it)) return "missing"; }
  }
  for (const id of team) {
    const a = locked[id] ?? {}, b = now[id] ?? {};
    if (SLOTS.some((s) => (a[s] ?? null) !== (b[s] ?? null)) || !sameMoves(a.moves, b.moves)) return "changed";
  }
  return "same";
}
export const loadoutOf = (team: string[], equipment: Record<string, Loadout | undefined>): Record<string, Loadout> =>
  Object.fromEntries(team.map((id) => [id, { ...(equipment[id] ?? {}) }]));
