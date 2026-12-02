// The look picked in Settings (lib/uiLook.ts): Ember by default, Classic kept as the toggle.
import { describe, expect, it } from "vitest";
import { applyUiLook, DEFAULT_LOOK, readUiLook, UI_LOOK_BOOT, UI_LOOK_KEY, writeUiLook } from "@/lib/uiLook";

const store = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, map: m };
};

describe("the look", () => {
  it("is Ember until a device picks Classic, and shrugs off anything odd", () => {
    expect(DEFAULT_LOOK).toBe("ember");
    expect(readUiLook(store())).toBe("ember");
    expect(readUiLook(store({ [UI_LOOK_KEY]: "classic" }))).toBe("classic");
    expect(readUiLook(store({ [UI_LOOK_KEY]: "neon" }))).toBe("ember");
    expect(readUiLook({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toBe("ember");
  });

  it("is written per device and put on <html> for app/ember.css", () => {
    const s = store();
    expect(writeUiLook(s, "classic")).toBe("classic");
    expect(s.map.get(UI_LOOK_KEY)).toBe("classic");
    const root = { dataset: {} as DOMStringMap };
    applyUiLook(root, "classic"); expect(root.dataset.look).toBe("classic");
    applyUiLook(root, "ember"); expect(root.dataset.look).toBe("ember");
  });

  it("boots the stored look before the first paint, Ember when there's none", () => {
    const run = (stored: string | null) => {
      const documentElement = { dataset: {} as DOMStringMap };
      const localStorage = { getItem: () => stored };
      new Function("localStorage", "document", UI_LOOK_BOOT)(localStorage, { documentElement });
      return documentElement.dataset.look;
    };
    expect(run(null)).toBe("ember");
    expect(run("classic")).toBe("classic");
    expect(run("whatever")).toBe("ember");
  });
});
