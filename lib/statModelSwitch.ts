// lib/statModelSwitch.ts
// 🧪 The New stats test switch (the user, 2026-12-15: "push this live with testing able to toggle between the two to
// test"; 2026-12-16: the whole game, a Labyrinth run keeping the mode it started in). Settings shows it only to the account
// named Testing. While it's on, on this device:
// - every page uses the locked-identity stat model (lib/combat/statModel.ts: STAT_MODEL_RULES; fighterFor builds every
//   creature under it, foes and bosses too, defence divides damage and a hit's bonuses add);
// - a Labyrinth run started now keeps it to the end (DungeonRun.statModel), and one started without it stays without;
// - nothing goes on the ranked ladder, the ranked queue meets a rival straight away (no other players), and friends'
//   duels are off, since the two sides would be on different rules.
// Kept per device, like the Look; the only thing in the save is a run's own statModel (optional, missing = the game's rules).

export const STAT_MODEL_KEY = "codex_creatures_statmodel_v1";
export const STAT_MODEL_EVENT = "codex-stat-model"; // fired on window when it changes
// The account allowed to see the switch (its player name, any case).
export const STAT_MODEL_TESTER = "testing";
// Where the switch decides the rules: everywhere but the Labyrinth (a run keeps the mode it started in: the page sets it)
// and the labs (they set their own).
export const STAT_MODEL_ELSEWHERE = ["/dungeon", "/lab"];

type Store = Pick<Storage, "getItem" | "setItem">;

export function readStatModel(store: Store): boolean {
  try { return store.getItem(STAT_MODEL_KEY) === "on"; } catch { return false; }
}
export function writeStatModel(store: Store, on: boolean): boolean {
  try { store.setItem(STAT_MODEL_KEY, on ? "on" : "off"); } catch { /* blocked: it still applies until reload */ }
  return on;
}
export const isStatModelTester = (name: string | null | undefined) => (name ?? "").trim().toLowerCase() === STAT_MODEL_TESTER;
export const statModelRoute = (path: string) => !STAT_MODEL_ELSEWHERE.some((r) => path === r || path.startsWith(`${r}/`));
// A run as it's saved: a new one takes the switch's mode (on: statModel), and keeps it.
export function stampRun<R extends { id: string; statModel?: boolean }>(next: R, prevId: string | undefined, on: boolean): R {
  return next.id !== prevId && next.statModel === undefined && on ? { ...next, statModel: true } : next;
}
// Whether the switch is on in this browser (false on the server, or where storage is blocked).
export const statModelOn = () => typeof window !== "undefined" && readStatModel(window.localStorage);

// 🧪 Test level caps (the user, 2026-12-17: "if I do hydra my level caps at 15 and minotaur at 30 - so I can get a feel for
// things"): while on, on this device, your creatures fight a run's battles at no more than its cap (levels kept, just not used
// above it). Offered beside the New stats switch, to the same account; the save never changes.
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
