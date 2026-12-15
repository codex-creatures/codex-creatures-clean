// The New stats test switch (lib/statModelSwitch.ts): per device, Testing only, its pages only.
import { describe, it, expect } from "vitest";
import { readStatModel, writeStatModel, isStatModelTester, statModelRoute, STAT_MODEL_KEY } from "@/lib/statModelSwitch";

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
  it("applies on PvP, rival fights and the Storehouse, never the Labyrinth or Klutz", () => {
    for (const p of ["/pvp", "/duel", "/chest"]) expect(statModelRoute(p)).toBe(true);
    for (const p of ["/", "/dungeon", "/klutz", "/pit", "/training", "/pvpx", "/lab/statmodel"]) expect(statModelRoute(p)).toBe(false);
  });
});
