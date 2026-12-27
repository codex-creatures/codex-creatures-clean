import { describe, it, expect } from "vitest";
import { CHAPTERS, dungeonState, fightCounts, stageAfter } from "../lib/trials/chapters";
import { EMPTY_TRIALS, trialsOf, noteOpened, rewardDelivered, pendingRewards, stillToGive, finishExpedition, type TrialsSave } from "../lib/trials/progress";
import { enterDungeon, descend, retryStage, finishDungeon, abandonDungeon, reconcile, checkLoadout, loadoutOf } from "../lib/trials/play";
import { containerId, trialOf } from "../lib/trials/stage";
import { rollReward, BOSS_TABLE, tableOdds } from "../lib/trials/rewards";
import { CAMPFIRE_HEAL } from "../lib/dungeon/campfire";
import type { DungeonSave } from "../lib/dungeon/run";

const C1 = CHAPTERS[0];
const [QUARRY, OUTPOST, CRYPT] = C1.dungeons;
const TEAM = ["a", "b", "c"];
const enter = (t: TrialsSave, d = CRYPT.id) => enterDungeon(t, d, TEAM, { a: { weaponId: "w1" } }, 6)!;

describe("Trials progress in the save (lib/trials/progress.ts)", () => {
  it("an old save with none, or a broken field, reads as nothing done", () => {
    expect(trialsOf(undefined)).toEqual(EMPTY_TRIALS);
    expect(trialsOf("junk")).toEqual(EMPTY_TRIALS);
    expect(trialsOf({ cleared: ["x", 3], opened: null, expedition: { nope: 1 } })).toEqual({ ...EMPTY_TRIALS, cleared: ["x"] });
  });

  it("dungeons open in order; one under way says so", () => {
    let t = { ...EMPTY_TRIALS };
    expect([0, 1, 2].map((i) => dungeonState(t, C1, i))).toEqual(["open", "locked", "locked"]);
    t = { ...t, cleared: [QUARRY.id] };
    expect([0, 1, 2].map((i) => dungeonState(t, C1, i))).toEqual(["cleared", "open", "locked"]);
    t = enter({ ...t, cleared: [QUARRY.id, OUTPOST.id] }).trials;
    expect(dungeonState(t, C1, 2)).toBe("under way");
  });

  it("Chapter I is 1–1–3: five stages, the crypt all Undead", () => {
    expect(C1.dungeons.map((d) => d.stages.length)).toEqual([1, 1, 3]);
    expect(CRYPT.race).toBe("undead");
    expect(fightCounts(CRYPT)).toEqual({ required: 9, optional: 3 });
    expect(new Set(C1.dungeons.flatMap((d) => [d.id, ...d.stages.map((s) => s.id)])).size).toBe(8);
  });
});

describe("an expedition (lib/trials/play.ts)", () => {
  it("goes in at full health on the first stage, its own bag, never over another one", () => {
    const { trials, save } = enter(EMPTY_TRIALS);
    expect(trials.expedition).toMatchObject({ dungeon: CRYPT.id, stage: CRYPT.stages[0].id, team: TEAM, entryHp: { a: 1, b: 1, c: 1 }, loadout: { a: { weaponId: "w1" } } });
    expect(save.meta).toMatchObject({ bag: [], injuries: {}, bagSize: 6 });
    expect(trialOf(save.run)).toMatchObject({ dungeon: CRYPT.id, stage: CRYPT.stages[0].id, expedition: trials.expedition!.id });
    expect(save.run!.hp).toEqual({ a: 1, b: 1, c: 1 });
    expect(enterDungeon(trials, QUARRY.id, TEAM, {}, 6)).toBeNull();
  });

  it("goes down with the health it has (a knockout stays one), the checkpoint taken before the fire", () => {
    const start = enter(EMPTY_TRIALS);
    const hurt: DungeonSave = { meta: { ...start.save.meta, bag: ["lesser"] }, run: { ...start.save.run!, hp: { a: 0.4, b: 0, c: 1 } } };
    const next = descend(start.trials, hurt)!;
    expect(next.trials.expedition).toMatchObject({ stage: CRYPT.stages[1].id, entryHp: { a: 0.4, b: 0, c: 1 } });
    expect(next.save.run!.hp).toEqual({ a: 0.4, b: 0, c: 1 });
    expect(next.save.meta.bag).toEqual(["lesser"]);
    expect(next.save.run!.walk!.fires).toEqual([expect.objectContaining({ room: CRYPT.stages[1].layout.start, left: CAMPFIRE_HEAL })]);
  });

  it("a lost stage starts again from its checkpoint: healing never stacks, the fire's full again, the bag as it is", () => {
    const start = enter(EMPTY_TRIALS);
    const down = descend(start.trials, { ...start.save, run: { ...start.save.run!, hp: { a: 0.3, b: 0.5, c: 0 } } })!;
    // Healed at the fire, drank a potion, then lost.
    const lost: DungeonSave = { meta: { ...down.save.meta, bag: [] }, run: { ...down.save.run!, hp: { a: 0, b: 0, c: 0 }, status: "dead", walk: { ...down.save.run!.walk!, fires: [{ ...down.save.run!.walk!.fires![0], left: 0 }] } } };
    const again = retryStage(down.trials, lost)!;
    expect(again.save.run!.hp).toEqual({ a: 0.3, b: 0.5, c: 0 });
    expect(again.save.run!.status).toBe("exploring");
    expect(again.save.run!.walk!.fires![0].left).toBe(CAMPFIRE_HEAL);
    expect(again.save.meta.bag).toEqual([]);
    expect(again.trials).toBe(down.trials);
  });

  it("a container opened once stays opened, ever: emptied, its guard gone; what was left in it is still there on a retry", () => {
    const start = enter(EMPTY_TRIALS);
    const stage = CRYPT.stages[0], id = containerId(stage.id, "niches");
    const t = noteOpened(start.trials, id);
    const old = start.save.run!;
    const lost: DungeonSave = { ...start.save, run: { ...old, status: "dead", walk: { ...old.walk!, rooms: { ...old.walk!.rooms, niches: { ...old.walk!.rooms.niches, done: true, opened: true, sack: [{ potion: "lesser" }] } } } } };
    const again = retryStage(t, lost)!.save.run!;
    expect(again.walk!.rooms.niches).toMatchObject({ done: true, opened: true, sack: [{ potion: "lesser" }] });
    // (Fresh from the data, on a replay: empty.)
    const replay = enterDungeon({ ...t, expedition: null }, CRYPT.id, TEAM, {}, 6)!.save.run!;
    expect(replay.walk!.rooms.niches).toMatchObject({ done: true, opened: true, sack: [] });
    expect(replay.walk!.rooms.ossuary.done).toBe(false);
  });

  it("the last stage beaten: cleared, the reward rolled once and kept till it's handed over; a replay gives none", () => {
    let both = enter(EMPTY_TRIALS);
    expect(finishDungeon(both.trials, both.save)).toBeNull(); // (not the last stage)
    both = descend(both.trials, both.save)!;
    both = descend(both.trials, both.save)!;
    const done = finishDungeon(both.trials, { ...both.save, meta: { ...both.save.meta, bag: ["lesser"] } })!;
    expect(done.trials.expedition).toBeNull();
    expect(done.trials.cleared).toEqual([CRYPT.id]);
    expect(done.home.bag).toEqual(["lesser"]);
    expect(done.save.run).toBeNull();
    const [reward] = pendingRewards(done.trials);
    expect(reward.dungeon).toBe(CRYPT.id);
    expect(reward.drops).toHaveLength(3);
    // Handed over twice (a double tap, a reload part-way): only what isn't already yours.
    expect(stillToGive(reward, new Set([reward.drops[0].id]))).toEqual(reward.drops.slice(1));
    const delivered = rewardDelivered(done.trials, CRYPT.id);
    expect(pendingRewards(delivered)).toEqual([]);
    // A replay's clear: nothing more.
    const replay = enterDungeon(delivered, CRYPT.id, TEAM, {}, 6)!;
    expect(replay.trials.expedition!.replay).toBe(true);
    expect(finishExpedition({ ...replay.trials, expedition: { ...replay.trials.expedition!, stage: CRYPT.stages[2].id } }, () => { throw new Error("rolled again"); }).rewards).toHaveLength(1);
  });

  it("given up: the expedition's gone and the bag comes home; clears and opened containers stay", () => {
    const start = enter({ ...EMPTY_TRIALS, cleared: [QUARRY.id], opened: ["x"] });
    const gone = abandonDungeon(start.trials, { ...start.save, meta: { ...start.save.meta, bag: ["potion"] } });
    expect(gone.trials).toMatchObject({ expedition: null, cleared: [QUARRY.id], opened: ["x"] });
    expect(gone.home.bag).toEqual(["potion"]);
    expect(gone.save.run).toBeNull();
  });

  it("a load puts things right: an expedition with no stage run gets one at its checkpoint; a stray stage run is dropped, its bag kept", () => {
    const start = enter(EMPTY_TRIALS);
    const made = reconcile(start.trials, { meta: start.save.meta, run: null });
    expect(trialOf(made.save.run)).toMatchObject({ expedition: start.trials.expedition!.id, stage: CRYPT.stages[0].id });
    const stray = reconcile(EMPTY_TRIALS, { ...start.save, meta: { ...start.save.meta, bag: ["lesser"] } });
    expect(stray.save.run).toBeNull();
    expect(stray.save.meta.bag).toEqual(["lesser"]); // (kept, to come home as the next expedition starts)
    expect(reconcile(start.trials, start.save).save).toBe(start.save);
  });

  it("the locked loadout: the same, changed, or something gone", () => {
    const locked = loadoutOf(["a"], { a: { weaponId: "w", moves: ["X", "Y"] } });
    const owned = new Set(["a", "w", "w2"]);
    expect(checkLoadout(locked, ["a"], { a: { weaponId: "w", moves: ["X", "Y"] } }, owned)).toBe("same");
    expect(checkLoadout(locked, ["a"], { a: { weaponId: "w2", moves: ["X", "Y"] } }, owned)).toBe("changed");
    expect(checkLoadout(locked, ["a"], { a: { weaponId: "w", moves: ["Y", "X"] } }, owned)).toBe("changed");
    expect(checkLoadout(locked, ["a"], { a: { weaponId: "w", moves: ["X", "Y"] } }, new Set(["a"]))).toBe("missing");
    expect(checkLoadout(locked, ["a"], {}, new Set(["w"]))).toBe("missing");
  });
});

describe("Trials rewards (lib/trials/rewards.ts)", () => {
  it("a clear's reward: its scrolls and gear as written, the boss table's roll mostly Rare", () => {
    const quarry = rollReward(QUARRY.reward);
    expect(quarry.map((d) => (d.dropType === "item" ? d.scroll ?? d.itemKey ?? d.armorKey : d.dropType))).toEqual(["tattered", "basalt_bulwark"]);
    const crypt = rollReward(CRYPT.reward);
    expect(crypt.map((d) => d.dropType === "item" && d.rarity)).toEqual(["rare", "rare", expect.stringMatching(/^(rare|epic)$/)]);
    expect(tableOdds(BOSS_TABLE, "epic")).toBeCloseTo(0.1);
    expect(stageAfter(CRYPT.id, CRYPT.stages[2].id)).toBeUndefined();
  });
});
