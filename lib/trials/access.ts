// lib/trials/access.ts
// Who may play the Trials while they're being built (the user, 2026-12-26): the Testing account only (its player name,
// STAT_MODEL_TESTER, as the 🛠 Admin fight log), everywhere the Trials can be reached: the Labyrinth entrance's button,
// /trials itself (sent home otherwise), and every change to Trials progress (all made on that page). `npm run dev` lets
// anyone in, for testing on this machine. The name on screen is one constant, to change in one place.

import { isStatModelTester } from "../statModelSwitch";

export const TRIALS_NAME = "Trials";
export const TRIALS_OPEN_LOCALLY = process.env.NODE_ENV === "development";
export type TrialsAccess = "checking" | "yes" | "no";
// What a signed-in account's name says (none signed in, or no online settings: no).
export const trialsAccessFor = (account: { status: string; name?: string | null } | null): TrialsAccess =>
  TRIALS_OPEN_LOCALLY || (account?.status === "in" && isStatModelTester(account.name)) ? "yes" : "no";
