// lib/statModelSwitch.ts
// 🧪 The New stats test switch (the user, 2026-12-15: "push this live with testing able to toggle between the two to
// test"). Settings shows it only to the account named Testing. While it's on, on this device:
// - the PvP portal, rival fights and the Storehouse's creature windows use the locked-identity stat model
//   (lib/combat/statModel.ts: STAT_MODEL_RULES; fighterFor builds every creature under it, and defence divides damage);
// - nothing goes on the ranked ladder, the ranked queue meets a rival straight away (no other players), and friends'
//   duels are off, since the two sides would be on different rules;
// - everywhere else (the Labyrinth, Klutz, the pit…) stays on the game's rules: their foes aren't built for the model.
// Kept per device, not in the save (nothing in the save changes), like the Look.

export const STAT_MODEL_KEY = "codex_creatures_statmodel_v1";
export const STAT_MODEL_EVENT = "codex-stat-model"; // fired on window when it changes
// The account allowed to see the switch (its player name, any case).
export const STAT_MODEL_TESTER = "testing";
// Where the switch applies: these pages and anything under them.
export const STAT_MODEL_ROUTES = ["/pvp", "/duel", "/chest"];

type Store = Pick<Storage, "getItem" | "setItem">;

export function readStatModel(store: Store): boolean {
  try { return store.getItem(STAT_MODEL_KEY) === "on"; } catch { return false; }
}
export function writeStatModel(store: Store, on: boolean): boolean {
  try { store.setItem(STAT_MODEL_KEY, on ? "on" : "off"); } catch { /* blocked: it still applies until reload */ }
  return on;
}
export const isStatModelTester = (name: string | null | undefined) => (name ?? "").trim().toLowerCase() === STAT_MODEL_TESTER;
export const statModelRoute = (path: string) => STAT_MODEL_ROUTES.some((r) => path === r || path.startsWith(`${r}/`));
// Whether the switch is on in this browser (false on the server, or where storage is blocked).
export const statModelOn = () => typeof window !== "undefined" && readStatModel(window.localStorage);
