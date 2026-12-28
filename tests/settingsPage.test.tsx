// @vitest-environment happy-dom
// Settings' save buttons on their screen: Start new game asks first, over the screen (a Sheet), so the question can't
// open out of sight below the page as it did on a phone (the user, 2026-12-28), and a yes starts the new game.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/settings" }));
vi.mock("@/components/DenFrame", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLElement;
const button = (text: string, inside: ParentNode = document) =>
  [...inside.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) as HTMLButtonElement | undefined;

beforeEach(async () => {
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  const { default: Settings } = await import("@/app/settings/page");
  root = createRoot(host);
  await act(async () => { root.render(<Settings />); });
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("Settings' Start new game", () => {
  it("asks in a window over the screen, and Cancel puts it away", async () => {
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => { button("🌱 Start new game")!.click(); });
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute("aria-label")).toBe("Start a new game?");
    expect(getComputedStyle(dialog.parentElement!).position).toBe("fixed");
    await act(async () => { button("Cancel", dialog)!.click(); });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("starts the new game on a yes, saying so by the buttons", async () => {
    vi.useFakeTimers();
    try {
      await act(async () => { button("🌱 Start new game")!.click(); });
      const dialog = document.querySelector('[role="dialog"]')!;
      await act(async () => { button("Start new game", dialog)!.click(); });
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      const status = [...document.querySelectorAll('[role="status"]')].find((s) => s.textContent?.includes("New game started"));
      expect(status).toBeDefined();
      expect(status!.closest(".stone-panel")?.parentElement?.textContent).toContain("Start new game"); // (in the save panel)
    } finally { vi.useRealTimers(); }
  });
});
