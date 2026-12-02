// hooks/useUiLook.ts
// The look picked in Settings (lib/uiLook.ts), kept in step when it changes.
// "classic" until the page has loaded in the browser. Setting it also puts it
// on <html>, where app/ember.css keys off it (the boot script in app/layout.tsx
// does the same before the first paint).

import { useSyncExternalStore } from "react";
import { applyUiLook, DEFAULT_LOOK, readUiLook, UI_LOOK_EVENT, writeUiLook, type UiLook } from "@/lib/uiLook";

const subscribe = (on: () => void) => {
  window.addEventListener(UI_LOOK_EVENT, on);
  return () => window.removeEventListener(UI_LOOK_EVENT, on);
};

export function useUiLook(): UiLook {
  return useSyncExternalStore(subscribe, () => readUiLook(window.localStorage), () => DEFAULT_LOOK);
}

export function setUiLook(look: UiLook) {
  writeUiLook(window.localStorage, look);
  applyUiLook(document.documentElement, look);
  window.dispatchEvent(new Event(UI_LOOK_EVENT));
}
