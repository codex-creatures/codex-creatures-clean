"use client";
// app/lab/match/page.tsx — 🧪 you against the strongest ranked rival (the user, 2026-12-11: "duplicate the strongest AI in pvp
// and my testing roster so I can vs each other that way. open it to 5vs5 legendary"): your copied team (Testing's, or Stix's:
// app/lab/brood/players.json) against Crag's 5v5 Legendary team (lib/pvp/rivals.ts), played by Crag's own AI, on the game's
// fight screen, under Today's rules or the PvP lab's Big moves (app/lab/pvp/rules.ts toBigMoves). Both teams at the format's
// level, as a ranked match is. Built (page.tsx) so it can be played on the live site: it writes no saves and keeps no fight
// in the battle history.

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { BattleView, usePlayableBattle, loadOwnedCreatures, type MemberInfo } from "@/components/BattleScreen";
import { RIVALS, rivalTeam, rivalName } from "@/lib/pvp/rivals";
import { chooseFighters, firstPicks } from "@/lib/pvp/duel";
import { PVP_FORMATS } from "@/lib/pvp/formats";
import { RIVAL_PVP_AI } from "@/lib/pvp/rivalMatch";
import { toBigMoves, engineRulesFor } from "@/app/lab/pvp/rules";
import { setCombatRules, LIVE_RULES } from "@/lib/combat/engine";
import PLAYERS from "@/app/lab/brood/players.json";
import type { Fighter } from "@/lib/combat/engine";

const FORMAT = PVP_FORMATS["5v5-legendary"];
const RIVAL_ID = "crag"; // the strongest: a champion playing with the master AI, the toughest 5v5 Legendary team (2026-12-11)
const COPIES = PLAYERS as unknown as Record<string, Record<string, unknown> & { teams?: string[][] }>;
const BTN = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: "0 12px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });

// A copied player's first saved team, at the format's level.
function yourTeam(name: string): { fighters: Fighter[]; info: MemberInfo[] } {
  const raw = COPIES[name];
  const owned = loadOwnedCreatures(FORMAT.level, FORMAT.scaleUp, false, raw);
  const picks = (raw.teams?.[0] ?? []).map((id) => owned.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).slice(0, FORMAT.size);
  return { fighters: picks.map((c) => c.fighter), info: picks as MemberInfo[] };
}

function MatchLab() {
  const battle = usePlayableBattle(undefined, { history: false });
  const rival = RIVALS.find((r) => r.id === RIVAL_ID) ?? RIVALS[0];
  const [who, setWho] = useState(COPIES.Testing ? "Testing" : Object.keys(COPIES)[0]);
  const [big, setBig] = useState(true);
  // Big moves' engine rules (its stat ladders) while it's picked; the game's own come back when the lab closes.
  useEffect(() => { setCombatRules(big ? engineRulesFor("P150") : LIVE_RULES); return () => setCombatRules(LIVE_RULES); }, [big]);
  const start = () => {
    const mine = yourTeam(who), theirs = chooseFighters(rivalTeam(rival, FORMAT), firstPicks(FORMAT.size), FORMAT.size);
    const rules = (fs: Fighter[]) => fs.map((f) => (big ? toBigMoves({ ...f }) : { ...f }));
    battle.start({ A: rules(mine.fighters), B: rules(theirs.fighters) }, { A: mine.info, B: theirs.info as MemberInfo[] }, rival.ai ?? RIVAL_PVP_AI,
      { title: `${who} v ${rivalName(rival)} (${big ? "Big moves" : "Today"})` });
  };
  const m = battle.match, over = m && !battle.view && m.state.winner;

  if (m) return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", padding: 12, display: "flex", justifyContent: "center" }}>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          <BattleView battle={battle} showEstimates={false} onQuit={() => battle.clear()}
            finishedActions={over && <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button className="pixel-btn" onClick={start}>{m.state.winner === "A" ? "Won! Again" : "Lost. Again"}</button>
              <button className="pixel-btn" onClick={() => battle.clear()}>Change</button>
            </div>} />
        </div>
      </div>
    </main>
  );

  const theirs = rivalTeam(rival, FORMAT).info.slice(0, FORMAT.size);
  return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", color: "#f1d9a0", padding: 16, fontFamily: "sans-serif", maxWidth: 640 }}>
      <h1 className="pixel-font" style={{ fontSize: 20, margin: "0 0 6px" }}>You vs {rivalName(rival)}</h1>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 10px" }}>
        5v5 Legendary, both teams at Lv {FORMAT.level}. {rival.name} plays with the {rival.ai ?? RIVAL_PVP_AI} AI. Nothing is saved.
      </p>
      <div style={{ fontSize: 13, color: "#aaa", margin: "6px 0" }}>Your team (a copy of their first saved team):</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {Object.keys(COPIES).map((n) => <button key={n} style={BTN(who === n)} onClick={() => setWho(n)}>{n}</button>)}
      </div>
      <div style={{ fontSize: 13, color: "#aaa", margin: "6px 0" }}>Rules:</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <button style={BTN(!big)} onClick={() => setBig(false)}>Today</button>
        <button style={BTN(big)} onClick={() => setBig(true)}>Big moves</button>
      </div>
      <p style={{ fontSize: 12, color: "#888", margin: "0 0 12px" }}>
        {big ? "Moves' powers 5–150, HP ×1.5, races ×2 / ×0.5 (two races don't stack), stat changes stack (blessings 175 / 250 / 300%, weakens 60 / 40 / 20%) and go when a creature swaps out." : "The game as it is."}
      </p>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 12px" }}>
        {rival.name}&apos;s team: {theirs.map((i) => i.creatureId?.replace(/_/g, " ")).join(", ")}.
      </p>
      <button className="pixel-btn" style={{ minHeight: 48 }} onClick={start}>Fight {rival.name}</button>
    </main>
  );
}

export default dynamic(() => Promise.resolve(MatchLab), { ssr: false });
