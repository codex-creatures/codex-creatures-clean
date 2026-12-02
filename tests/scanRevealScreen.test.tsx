// @vitest-environment happy-dom
// The scan reveal on screen (components/ScanReveal.tsx): nothing about the find shows while the cache
// rattles (an item's "Epic weapon" line once showed through the hidden box: the user, 2026-12-03).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import ScanReveal from "@/components/ScanReveal";
import { weaponDrop, armorDrop } from "@/lib/drops";
import { ITEM_KEYS } from "@/lib/items/ceilings";
import { ARMOR_KEYS } from "@/lib/items/armor";
import { shakeMs } from "@/lib/scanReveal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root, host: HTMLDivElement;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("the scan reveal", () => {
  it("gives nothing away till the cache opens", () => {
    const finds: [ReturnType<typeof weaponDrop>, RegExp][] = [[weaponDrop(ITEM_KEYS[0], "epic"), /epic weapon/], [armorDrop(ARMOR_KEYS[0], "rare", "", undefined, "chest"), /rare chest/]];
    for (const [drop, kind] of finds) {
      act(() => root.render(<ScanReveal key={drop.id} drop={drop} sellValue={10} onKeep={() => {}} onSell={() => {}} onRelease={() => {}} />));
      const text = host.textContent ?? "";
      expect(text).toContain("The cache stirs");
      expect(text.toLowerCase()).not.toMatch(/weapon|chest|epic|rare/);
      act(() => { vi.advanceTimersByTime(shakeMs(drop) + 100); });
      expect(host.textContent!.toLowerCase()).toMatch(kind);
    }
  });
});

describe("waiting on the registry", () => {
  it("the cache rattles on screen, giving nothing away", async () => {
    const { CacheWaiting } = await import("@/components/ScanReveal");
    act(() => root.render(<CacheWaiting />));
    expect(host.textContent).toBe("?The cache stirs…");
  });

  it("only a new barcode, asked of the registry, starts the wait (calibrating, a rescan: none)", async () => {
    const { useDropGeneration: dropGeneration } = await import("@/hooks/useDropGeneration");
    const asked: string[] = [];
    const run = (code: string, more: Partial<Parameters<typeof dropGeneration>[0]>) => dropGeneration({
      rollMode: "deterministic", scanCounts: {}, onDrop: () => {}, onScanCountUpdate: () => {}, canScanNew: () => true,
      onOffline: () => {}, onAsking: () => asked.push(code), ...more,
    }).generateDrop(code);
    await run("5012345678900", {});
    await run("5012345678901", { calibrating: true, calibrated: [] });
    await run("5012345678902", { scanCounts: { "5012345678902": 1 } });
    expect(asked).toEqual(["5012345678900"]);
  });
});
