"use client";
// hooks/useTrialsAccess.ts
// May this player go into the Trials (lib/trials/access.ts)? "checking" while the account's being read; with no online
// settings it's known at once (no), so nothing re-draws. The Supabase module is loaded only when there are online
// settings to use (on first need, not with the screen): a copy with none, and every test, never loads it.

import { useEffect, useState } from "react";
import { readOnlineConfig } from "@/lib/online/config";
import { TRIALS_OPEN_LOCALLY, trialsAccessFor, type TrialsAccess } from "@/lib/trials/access";

// (Written out in full so Next.js can fill them in at build time, as lib/online/client.ts has them.)
const online = () => readOnlineConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_KEY).ok;

export function useTrialsAccess(): TrialsAccess {
  const [access, setAccess] = useState<TrialsAccess>(() => (TRIALS_OPEN_LOCALLY ? "yes" : online() ? "checking" : "no"));
  useEffect(() => {
    if (access !== "checking") return;
    let live = true;
    (async () => {
      const [{ onlineClient }, { readAccount }] = await Promise.all([import("@/lib/online/client"), import("@/lib/online/account")]);
      const client = onlineClient();
      const a = client ? await readAccount(client) : null;
      if (live) setAccess(trialsAccessFor(a));
    })().catch(() => { if (live) setAccess("no"); });
    return () => { live = false; };
  }, [access]);
  return access;
}
