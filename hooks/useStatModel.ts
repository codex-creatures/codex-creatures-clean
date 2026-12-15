// hooks/useStatModel.ts
// The New stats test switch (lib/statModelSwitch.ts), kept in step when it changes. Off until the page has loaded.

import { useSyncExternalStore } from "react";
import { readStatModel, STAT_MODEL_EVENT, writeStatModel } from "@/lib/statModelSwitch";

const subscribe = (on: () => void) => {
  window.addEventListener(STAT_MODEL_EVENT, on);
  return () => window.removeEventListener(STAT_MODEL_EVENT, on);
};

export function useStatModel(): boolean {
  return useSyncExternalStore(subscribe, () => readStatModel(window.localStorage), () => false);
}

export function setStatModel(on: boolean) {
  writeStatModel(window.localStorage, on);
  window.dispatchEvent(new Event(STAT_MODEL_EVENT));
}
