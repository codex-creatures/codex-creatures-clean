// @vitest-environment happy-dom
// The Bestiary's creature pages (app/guide/page.tsx, the Creatures tab) in a pretend browser: a creature you own is in
// the grid by name, one you haven't seen is "???" and doesn't open, and a creature's page moves its rarity and level
// with its sliders, showing the stats levels.ts works out for them.
import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SAVE_KEY } from "@/lib/save";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { makeCreatureDrop } from "@/lib/creatures/summon";
import { hpAt, proficiencyAt, withHpPct, REF_LEVEL } from "@/lib/creatures/levels";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/guide" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const tap = async (el: Element | null | undefined) => { expect(el).toBeTruthy(); await act(async () => { (el as HTMLElement).click(); }); };
// A slider moved as a finger would (React reads the value through its own setter).
const slide = async (el: HTMLInputElement, to: number) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, String(to));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("the Bestiary's creature pages", () => {
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it("opens a seen creature's page, and its sliders move its rarity, level and stats", async () => {
    const t = CREATURE_BY_ID.moss_wolf;
    localStorage.clear();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ inventory: [{ ...makeCreatureDrop(t, "creature", "x"), level: 3 }], equipment: {}, gold: 0, caged: [] }));
    const Page = (await import("@/app/guide/page")).default;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<Page />); });
    await tap(button("Creatures"));

    // The grid: the wolf by name, the creatures not seen yet as shadows that don't open.
    const tile = host.querySelector(`button[aria-label="${t.name}"]`);
    expect(tile).toBeTruthy();
    const shadow = host.querySelector('button[aria-label^="An unseen"]') as HTMLButtonElement;
    expect(shadow?.disabled).toBe(true);
    expect(shadow.textContent).toContain("???");

    // Its page, at its own rarity and the level its %s are listed at.
    await tap(tile);
    const [rarity, level] = [...host.querySelectorAll('input[type="range"]')] as HTMLInputElement[];
    expect(level.value).toBe(String(REF_LEVEL));
    const hp = (lv: number, steps: number) => `${withHpPct(hpAt(t, lv, steps), proficiencyAt(t, undefined, lv, steps).hp)} HP`;
    expect(host.textContent).toContain(hp(REF_LEVEL, 0));

    // Raised to Legendary and to Lv 30: the stats are those of a wolf ascended that far, at that level.
    await slide(rarity, Number(rarity.max));
    await slide(level, 30);
    const steps = Number(rarity.max);
    expect(host.textContent).toMatch(/Rarity\s*legendary/i);
    expect(host.textContent).toContain(hp(30, steps));
    expect(host.textContent).toContain(`+${proficiencyAt(t, undefined, 30, steps).atk}%`);
    expect(host.textContent).toContain(`As ascended ${steps} times`);
  });
});
