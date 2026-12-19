// hooks/useAdminLog.ts
// The 🛠 Admin fight log toggle (lib/statModelSwitch.ts), kept in step when it changes. Off until the page has loaded.

import { useSyncExternalStore } from "react";
import { readAdminLog, ADMIN_LOG_EVENT, writeAdminLog } from "@/lib/statModelSwitch";

const subscribe = (on: () => void) => {
  window.addEventListener(ADMIN_LOG_EVENT, on);
  return () => window.removeEventListener(ADMIN_LOG_EVENT, on);
};

export function useAdminLog(): boolean {
  return useSyncExternalStore(subscribe, () => readAdminLog(window.localStorage), () => false);
}

export function setAdminLog(on: boolean) {
  writeAdminLog(window.localStorage, on);
  window.dispatchEvent(new Event(ADMIN_LOG_EVENT));
}
