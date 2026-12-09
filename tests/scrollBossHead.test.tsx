// @vitest-environment happy-dom
// The scroll marks the boss's lair with its boss's head, on a bigger mark (the user, 2026-12-09: "the boss room when
// viewing the scroll - all bosses have that… the icons for those rooms a bit bigger").
import { describe, it, expect } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { WalkFirstMap } from "@/components/WalkParts";
import { DUNGEON_HEAD } from "@/components/DungeonHead";
import { startWalkRun } from "@/lib/dungeon/walkRun";
import { newWalkRun } from "@/lib/world/migrate";
import { dungeonOf, type DungeonId } from "@/lib/dungeon/run";

const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

describe("the boss's lair on the scroll", () => {
  it("shows its boss's head, bigger than a room's mark, in every walked dungeon", async () => {
    for (const d of [1, 2, 4, 3] as DungeonId[]) {
      const run = newWalkRun(startWalkRun(["a"], ["a"], { a: 1 }, 1, [], false, seeded(7 + d), d as 1 | 2 | 3 | 4));
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);
      await act(async () => { root.render(<WalkFirstMap walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} />); });
      const head = host.querySelector(`[data-boss-head="${d}"]`);
      expect(head, `dungeon ${d}`).not.toBeNull();
      expect(head!.getAttribute("href")).toBe(DUNGEON_HEAD[d].art);
      const mark = head!.parentElement!.querySelector("circle[fill]:not([fill='transparent'])");
      expect(Number(mark?.getAttribute("r"))).toBeGreaterThan(3.6);
      await act(async () => root.unmount());
      host.remove();
    }
  }, 60_000);
});
