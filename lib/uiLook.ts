// lib/uiLook.ts
// The game's look (Settings → Look): "ember", the overhaul (the user,
// 2026-12-02: richer frames and flow, in the style of a pixel-art dungeon
// crawler), or "classic", the UI as it was. It's a CSS theme: app/ember.css
// restyles the same screens under html[data-look="ember"], so the Classic look
// is left exactly as it was and either can be picked at any time. Kept per
// device (not in the save), like Screen size. Ember is the default since the
// user approved it (2026-12-02, after a day on their phone); app/layout.tsx
// puts it on <html> for the first paint, and the boot script swaps in Classic
// where that's what the device picked.

export const UI_LOOK_KEY = "codex_creatures_look_v1";
export const UI_LOOKS = ["classic", "ember"] as const;
export type UiLook = (typeof UI_LOOKS)[number];
export const DEFAULT_LOOK: UiLook = "ember";
export const UI_LOOK_EVENT = "codex-ui-look"; // fired on window when it changes

type Store = Pick<Storage, "getItem" | "setItem">;

export const isUiLook = (v: unknown): v is UiLook => (UI_LOOKS as readonly unknown[]).includes(v);

export function readUiLook(store: Store): UiLook {
  try {
    const v = store.getItem(UI_LOOK_KEY);
    return isUiLook(v) ? v : DEFAULT_LOOK;
  } catch { return DEFAULT_LOOK; }
}

export function writeUiLook(store: Store, look: UiLook): UiLook {
  try { store.setItem(UI_LOOK_KEY, look); } catch { /* storage full or blocked: it still applies until reload */ }
  return look;
}

// Puts the look on <html> (what app/ember.css keys off).
export function applyUiLook(root: { dataset: DOMStringMap }, look: UiLook) {
  root.dataset.look = look;
}

// Run before the first paint (app/layout.tsx), so a page never flashes the other look.
export const UI_LOOK_BOOT = `try{var l=localStorage.getItem(${JSON.stringify(UI_LOOK_KEY)});document.documentElement.dataset.look=(l==="classic"||l==="ember")?l:${JSON.stringify(DEFAULT_LOOK)}}catch(e){}`;
