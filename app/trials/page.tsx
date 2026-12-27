"use client";
// app/trials/page.tsx
// The Trials (docs/design/trials.md): the Labyrinth's own screen (app/dungeon/page.tsx), which on this address plays the
// Trials' hall and stages from their own save fields. The Testing account only while they're built (lib/trials/access.ts):
// anyone else is sent home, whatever way they came.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import DungeonPage from "../dungeon/page";
import DenFrame from "@/components/DenFrame";
import { MUTED } from "@/components/BattleScreen";
import { useTrialsAccess } from "@/hooks/useTrialsAccess";
import { TRIALS_NAME } from "@/lib/trials/access";

export default function TrialsPage() {
  const access = useTrialsAccess();
  const router = useRouter();
  useEffect(() => { if (access === "no") router.replace("/"); }, [access, router]);
  if (access !== "yes") return <DenFrame title={TRIALS_NAME} icon="🌀"><p style={{ color: MUTED }}>{access === "no" ? "Not open yet." : "Loading…"}</p></DenFrame>;
  return <DungeonPage />;
}
