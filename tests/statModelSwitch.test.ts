// The testers' extras (lib/statModelSwitch.ts): per device, Testing only. (The New stats are everyone's since 2026-12-19.)
import { describe, it, expect } from "vitest";
import { readAdminLog, writeAdminLog, ADMIN_LOG_KEY, isStatModelTester, statModelRoute, readLevelCaps, writeLevelCaps, LEVEL_CAP_KEY, TEST_LEVEL_CAPS } from "@/lib/statModelSwitch";
import { respecCost } from "@/lib/klutz";

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe("the testers' extras", () => {
  it("the Admin log is off until turned on, remembered on the device, and off where storage is blocked", () => {
    const s = store();
    expect(readAdminLog(s)).toBe(false);
    writeAdminLog(s, true);
    expect(s.m.get(ADMIN_LOG_KEY)).toBe("on");
    expect(readAdminLog(s)).toBe(true);
    writeAdminLog(s, false);
    expect(readAdminLog(s)).toBe(false);
    expect(readAdminLog({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toBe(false);
  });
  it("are offered to the Testing account only", () => {
    expect(isStatModelTester("Testing")).toBe(true);
    expect(isStatModelTester(" testing ")).toBe(true);
    expect(isStatModelTester("Stix")).toBe(false);
    expect(isStatModelTester(null)).toBe(false);
  });
  it("the game screen sets the New stats everywhere but the labs (the Labyrinth's page sets them too)", () => {
    for (const p of ["/", "/pvp", "/duel", "/chest", "/klutz", "/pit", "/training", "/dungeon"]) expect(statModelRoute(p)).toBe(true);
    for (const p of ["/lab", "/lab/statmodel"]) expect(statModelRoute(p)).toBe(false);
  });
  it("Klutz's points are re-picked free for now (the user, 2026-12-19)", () => {
    expect(respecCost()).toBe(0);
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
