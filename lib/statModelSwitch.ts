// lib/statModelSwitch.ts
// The New stats (V2, lib/combat/statModel.ts STAT_MODEL_RULES) are the game's rules for everyone since 2026-12-19 (the user:
// "push v2 live"); the Testing account's switch between them and today's went with it. What's left here is the testers'
// extras, offered in Settings to the account named Testing only, per device: the 🛠 Admin fight log and the test level caps.
// (The old switch's key, codex_creatures_statmodel_v1, is left in browsers, unread; a run's saved statModel flag likewise:
// every run's fights are V2 now, a run started before the switch-over included.)

// The account offered the extras (its player name, any case).
export const STAT_MODEL_TESTER = "testing";
// Where the game screen sets the rules: everywhere but the labs (they set their own). The Labyrinth's page sets them too.
export const STAT_MODEL_ELSEWHERE = ["/lab"];

type Store = Pick<Storage, "getItem" | "setItem">;

export const isStatModelTester = (name: string | null | undefined) => (name ?? "").trim().toLowerCase() === STAT_MODEL_TESTER;
export const statModelRoute = (path: string) => !STAT_MODEL_ELSEWHERE.some((r) => path === r || path.startsWith(`${r}/`));

// 🛠 The Admin fight log (the user, 2026-12-17: every fight's 📜 Log shows why each hit was its size, engine.ts HIT_WHY).
// It came on with the New stats switch; now a toggle of its own, this device only.
export const ADMIN_LOG_KEY = "codex_creatures_adminlog_v1";
export const ADMIN_LOG_EVENT = "codex-admin-log"; // fired on window when it changes
export function readAdminLog(store: Store): boolean {
  try { return store.getItem(ADMIN_LOG_KEY) === "on"; } catch { return false; }
}
export function writeAdminLog(store: Store, on: boolean): boolean {
  try { store.setItem(ADMIN_LOG_KEY, on ? "on" : "off"); } catch { /* blocked: it still applies until reload */ }
  return on;
}

// 🧪 Test level caps (the user, 2026-12-17: "if I do hydra my level caps at 15 and minotaur at 30 - so I can get a feel for
// things"): while on, on this device, your creatures fight a run's battles at no more than its cap (levels kept, just not used
// above it). Offered to the Testing account; the save never changes.
export const LEVEL_CAP_KEY = "codex_creatures_levelcap_v1";
export const TEST_LEVEL_CAPS: Partial<Record<number, number>> = { 2: 15, 4: 30 }; // the Hydra's run, the Minotaur's
export function readLevelCaps(store: Store): boolean {
  try { return store.getItem(LEVEL_CAP_KEY) === "on"; } catch { return false; }
}
export function writeLevelCaps(store: Store, on: boolean): boolean {
  try { store.setItem(LEVEL_CAP_KEY, on ? "on" : "off"); } catch { /* blocked: it still applies until reload */ }
  return on;
}
// The cap for a run's fights on this device, if the test caps are on and the run has one.
export const testLevelCap = (dungeon: number): number | undefined =>
  typeof window !== "undefined" && readLevelCaps(window.localStorage) ? TEST_LEVEL_CAPS[dungeon] : undefined;
