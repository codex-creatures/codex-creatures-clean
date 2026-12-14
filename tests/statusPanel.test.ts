// The fight's 🔍 panel (components/StatusPanel.tsx): every effect the engine puts on a creature has words.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { currentChanges, describeGround, describeStatus } from "../components/StatusPanel";
import type { Combatant } from "../lib/combat/battle";

describe("the effects panel", () => {
  it("names every status the battle engine can give a creature (bar the ones kept hidden)", () => {
    const src = readFileSync("lib/combat/battle.ts", "utf8") + readFileSync("components/BattleScreen.tsx", "utf8");
    const ids = new Set([...src.matchAll(/id: "([a-z]+)"/g)].map((m) => m[1]));
    const hidden = new Set(["fear", "reflect", "brace"]); // (fear shows when it strikes; a one-time block or reflect when it happens)
    const missing = [...ids].filter((id) => !hidden.has(id) && !describeStatus({ id, rounds: 2 }));
    expect(missing).toEqual([]);
    expect(describeStatus({ id: "fear", rounds: 2 })).toBeNull();
  });
  it("says what lies under a field", () => {
    expect(describeGround({ kind: "caltrops", move: "Caltrops", entry: 0.1 })).toContain("10%");
    expect(describeGround({ kind: "cloud", move: "Choking Smog", rounds: 5, tick: 0.1, tailMin: 1, tailMax: 3 })).toContain("5 rounds");
  });
  it("shows the creature out now as it stands: its stat changes in numbers, then its other effects", () => {
    const f = { boost: { melee: 0.75 }, surge: 0.5, defenceCut: 0.3, statuses: [{ id: "weaken", rounds: 3, loss: 0.4, style: "magic" }, { id: "seal", rounds: 2 }] } as unknown as Combatant;
    const lines = currentChanges(f).map((x) => x.text);
    expect(lines).toEqual(["+75% melee attack", "−40% magic attack · 3 rounds", "+50% magic damage", "−30% defences", "Sealed: can't swap out · 2 rounds"]);
  });
});
