"use client";
// components/GameScreen.tsx
// The game's one screen: always the same size, like a handheld's display.
// On a phone it fills the screen; on a laptop it's a borderless portrait
// screen, the full height of the window, in the middle. Nothing
// makes the page taller: a long list scrolls inside its own panel, and
// sheets and modals open inside the screen (it's their containing block,
// and the size for cqw/cqh units). See .game-screen in globals.css.
// The dev tools (/lab) skip it and use the whole window.
//
// Screen size (Settings, lib/uiScale.ts): everything inside is laid out on a
// smaller (or bigger) screen and then drawn scaled up to fill this one, so
// it all grows together and still fits.

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useUiScale } from "@/hooks/useUiScale";
import PlayClock from "@/components/PlayClock";
import CloudSync from "@/components/CloudSync";
import DuelInbox from "@/components/DuelInbox";
import FriendOnline from "@/components/FriendOnline";
import TourOverlay from "@/components/TourOverlay";
import { needsTitle, STARTED_KEY } from "@/lib/saveSlots";
import { useStatModel } from "@/hooks/useStatModel";
import { statModelRoute } from "@/lib/statModelSwitch";
import { setCombatRules, LIVE_RULES, HIT_WHY } from "@/lib/combat/engine";
import { STAT_MODEL_RULES } from "@/lib/combat/statModel";

export default function GameScreen({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const scale = useUiScale();
  // The title screen first (lib/saveSlots.ts needsTitle). The page stays
  // blank until that's checked, so it can't load (and save) a game before
  // the title screen has picked one.
  // (Once a save is picked, that holds for the rest of the visit.)
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (started) return;
    let picked = true;
    try { picked = window.sessionStorage.getItem(STARTED_KEY) !== null; } catch {}
    if (picked) setStarted(true);
    else if (needsTitle(path, false)) router.replace("/start");
  }, [path, router, started]);
  // The New stats test (lib/statModelSwitch.ts): set as the page draws, so every creature on it is built under the same
  // rules. The Labyrinth's page sets its run's own, and the labs theirs.
  const statModel = useStatModel();
  if (statModelRoute(path)) setCombatRules(statModel ? STAT_MODEL_RULES : LIVE_RULES);
  // …and while it's on, every fight's 📜 Log is the 🛠 Admin window, why each hit was its size (the user, 2026-12-17).
  if (!path.startsWith("/lab")) HIT_WHY.on = statModel;
  if (path.startsWith("/lab")) return <>{children}</>;
  const show = started || !needsTitle(path, false);
  return (
    <div className="game-shell">
      {/* (No press-and-hold menu anywhere in the game, the user 2026-11-19, except in a text box: holding picks things up.) */}
      <div className="game-screen" onContextMenu={(e) => { if (!(e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) e.preventDefault(); }}>
        {/* .screen-safe: the screen inside the phone's notch and side insets (absolutely placed, so its size is
            always known: on an iPhone, percentage heights down a chain of flex boxes came out short, leaving a
            void under the dock; the user, 2026-12-02). --ui-scale: so lengths measured outside the scaling (the
            phone's safe areas) can be undone inside it. */}
        <div className="screen-safe">
          <div className="screen-scale" style={scale === 1 ? { ["--ui-scale" as string]: 1 }
            : { ["--ui-scale" as string]: scale, width: `calc(100% / ${scale})`, height: `calc(100% / ${scale})`, transform: `scale(${scale})` }}>
            <div className="screen-body">{show ? children : null}</div>
            <PlayClock />
            <CloudSync />
            {show && <DuelInbox />}
            {show && path !== "/start" && <FriendOnline />}
            {show && path !== "/start" && <TourOverlay />}
          </div>
        </div>
      </div>
    </div>
  );
}
