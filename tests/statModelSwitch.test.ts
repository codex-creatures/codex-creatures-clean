// The New stats test switch (lib/statModelSwitch.ts): per device, Testing only, its pages only.
import { describe, it, expect } from "vitest";
import { readStatModel, writeStatModel, isStatModelTester, statModelRoute, stampRun, STAT_MODEL_KEY, readLevelCaps, writeLevelCaps, LEVEL_CAP_KEY, TEST_LEVEL_CAPS } from "@/lib/statModelSwitch";

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe("New stats test switch", () => {
  it("is off until turned on, and remembers it on the device", () => {
    const s = store();
    expect(readStatModel(s)).toBe(false);
    writeStatModel(s, true);
    expect(s.m.get(STAT_MODEL_KEY)).toBe("on");
    expect(readStatModel(s)).toBe(true);
    writeStatModel(s, false);
    expect(readStatModel(s)).toBe(false);
  });
  it("is off where storage is blocked", () => {
    expect(readStatModel({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toBe(false);
  });
  it("is offered to the Testing account only", () => {
    expect(isStatModelTester("Testing")).toBe(true);
    expect(isStatModelTester(" testing ")).toBe(true);
    expect(isStatModelTester("Stix")).toBe(false);
    expect(isStatModelTester(null)).toBe(false);
  });
  it("decides the rules everywhere but the Labyrinth (its run decides) and the labs", () => {
    for (const p of ["/", "/pvp", "/duel", "/chest", "/klutz", "/pit", "/training", "/dungeonx"]) expect(statModelRoute(p)).toBe(true);
    for (const p of ["/dungeon", "/lab", "/lab/statmodel"]) expect(statModelRoute(p)).toBe(false);
  });
  it("stamps a new run with the switch's mode, and a run keeps it", () => {
    expect(stampRun({ id: "a" }, undefined, true)).toEqual({ id: "a", statModel: true });
    expect(stampRun({ id: "a" }, undefined, false)).toEqual({ id: "a" });
    expect(stampRun({ id: "a" }, "a", true)).toEqual({ id: "a" }); // a run under way started without it: stays without
    expect(stampRun({ id: "a", statModel: true }, "a", false)).toEqual({ id: "a", statModel: true }); // and with it: keeps it
  });

  it("its test level caps: off until turned on; the Hydra's run Lv 15, the Minotaur's 30, no others (the user, 2026-12-17)", () => {
    const s = store();
    expect(readLevelCaps(s)).toBe(false);
    writeLevelCaps(s, true);
    expect(s.m.get(LEVEL_CAP_KEY)).toBe("on");
    expect(readLevelCaps(s)).toBe(true);
    expect(TEST_LEVEL_CAPS).toEqual({ 2: 15, 4: 30 });
  });
});
