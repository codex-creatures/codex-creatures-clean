"use client";
// app/lab/statmodel/page.tsx — 🧪 today's stats or the locked-identity model, side by side (the user, 2026-12-15: "would it
// be possible to have a toggle? So I can swap between the two"). Your copied team (Testing's or Stix's, app/lab/brood/players.json)
// against a ranked rival's 5v5 Legendary team, both at Lv 50, on the game's fight screen. "New" rebuilds every fighter's
// stats with lib/combat/statModel.ts (identity locked, weapon flat, armour as a %, ~70% creature at Lv 50) and lets defence
// divide damage (CombatRules.divideK); moves, gear and rolls are the same in both. Writes no saves, keeps no battle history.

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { BattleView, usePlayableBattle, loadOwnedCreatures, type MemberInfo } from "@/components/BattleScreen";
import { RIVALS, rivalTeam, rivalName, rivalCandidates, rivalFits } from "@/lib/pvp/rivals";
import { chooseFighters, firstPicks } from "@/lib/pvp/duel";
import { makeFormat, duelLevel } from "@/lib/pvp/formats";
import { RIVAL_PVP_AI, rivalBrain } from "@/lib/pvp/rivalMatch";
import { aiName } from "@/lib/combat/thinkingAi";
import { setCombatRules, LIVE_RULES, type Fighter } from "@/lib/combat/engine";
import { toStatModel, identityOf, STAT_MODEL_RULES } from "@/lib/combat/statModel";
import { loadSave, armorPieces } from "@/hooks/useGameState";
import { isItemDrop, type CreatureOrItemDrop } from "@/lib/types";
import { findCreatureTemplate } from "@/lib/creatures/creatureData";
import PLAYERS from "@/app/lab/brood/players.json";

// Ranked's format, Lv 50: the level the model's numbers were tuned at.
const FORMAT = makeFormat({ size: 5, maxRarity: "legendary", level: 50, scaleUp: true });
const COPIES = PLAYERS as unknown as Record<string, Record<string, unknown> & { teams?: string[][] }>;
const BTN = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: "0 12px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
type Mode = "today" | "new";
const STYLE_WORD = { melee: "melee", ranged: "ranged", magic: "magic" } as const;

// A copied player's first saved team at the format's level, under either model.
function yourTeam(name: string, mode: Mode): { fighters: Fighter[]; info: MemberInfo[]; ids: string[] } {
  const raw = COPIES[name];
  const owned = loadOwnedCreatures(FORMAT.level, FORMAT.scaleUp, false, raw);
  const picks = (raw.teams?.[0] ?? []).map((id) => owned.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).slice(0, FORMAT.size);
  const save = loadSave(raw), inv = save?.inventory ?? [], equipment = save?.equipment ?? {};
  const items = new Map(inv.filter(isItemDrop).map((d) => [d.id, d as CreatureOrItemDrop]));
  const fighters = picks.map((c) => {
    if (mode === "today") return c.fighter;
    const drop = inv.find((d) => d.id === c.id) as CreatureOrItemDrop;
    return toStatModel(c.fighter, { ...drop, level: duelLevel(drop.level ?? 1, FORMAT) }, c.template, items.get(equipment[c.id]?.weaponId ?? ""), armorPieces(equipment[c.id], (id) => items.get(id)));
  });
  return { fighters, info: picks as MemberInfo[], ids: picks.map((c) => c.creatureId ?? c.template.id) };
}
// A rival's team under either model (the same picks and order the game uses).
function rivalSide(rivalId: string, mode: Mode): { fighters: Fighter[]; info: MemberInfo[] } {
  const r = RIVALS.find((x) => x.id === rivalId)!, team = rivalTeam(r, FORMAT);
  if (mode === "new") {
    const cands = rivalCandidates(r, FORMAT).slice(0, team.fighters.length);
    team.fighters = team.fighters.map((f, i) => {
      const c = cands[i], t = findCreatureTemplate(c.drop.creatureId, c.drop.name)!;
      return toStatModel(f, { ...c.drop, level: duelLevel(c.drop.level ?? 1, FORMAT) }, t, c.weapon, c.pieces);
    });
  }
  const chosen = chooseFighters(team, firstPicks(FORMAT.size), FORMAT.size);
  return { fighters: chosen.fighters, info: chosen.info as MemberInfo[] };
}

function StatModelLab() {
  const battle = usePlayableBattle(undefined, { history: false });
  const fits = RIVALS.filter((r) => rivalFits(r, FORMAT));
  const [who, setWho] = useState(COPIES.Testing ? "Testing" : Object.keys(COPIES)[0]);
  const [rivalId, setRivalId] = useState(fits.find((r) => r.id === "crag")?.id ?? fits[0]?.id);
  const [mode, setMode] = useState<Mode>("new");
  // The rules follow the switch while a fight is on; the game's own rules come back when you leave.
  useEffect(() => { setCombatRules(mode === "new" ? STAT_MODEL_RULES : LIVE_RULES); }, [mode]);
  useEffect(() => () => setCombatRules(LIVE_RULES), []);
  const rival = RIVALS.find((r) => r.id === rivalId) ?? fits[0];
  const start = () => {
    setCombatRules(mode === "new" ? STAT_MODEL_RULES : LIVE_RULES);
    const mine = yourTeam(who, mode), theirs = rivalSide(rival.id, mode);
    battle.start({ A: mine.fighters, B: theirs.fighters }, { A: mine.info, B: theirs.info }, rivalBrain(rival.ai ?? RIVAL_PVP_AI),
      { title: `${who} v ${rivalName(rival)} (${mode === "new" ? "new stats" : "today"})` });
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

  const mine = yourTeam(who, mode);
  return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", color: "#f1d9a0", padding: 16, fontFamily: "sans-serif", maxWidth: 640 }}>
      <h1 className="pixel-font" style={{ fontSize: 20, margin: "0 0 6px" }}>Stats: today or new</h1>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 10px" }}>
        5v5 Legendary, both teams at Lv {FORMAT.level}, same creatures, gear and moves either way. Nothing is saved.
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <button style={BTN(mode === "today")} onClick={() => setMode("today")}>Today</button>
        <button style={BTN(mode === "new")} onClick={() => setMode("new")}>New stats</button>
      </div>
      {mode === "new" && <p style={{ fontSize: 12, color: "#aaa", margin: "0 0 10px" }}>
        Each creature has a main, second and weak style and one weak defence; gear adds about 30% at Lv 50 (weapon flat,
        armour as a %); defence divides damage.
      </p>}
      <div style={{ fontSize: 13, color: "#aaa", margin: "6px 0" }}>Your team (a copy of their first saved team):</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        {Object.keys(COPIES).map((n) => <button key={n} style={BTN(who === n)} onClick={() => setWho(n)}>{n}</button>)}
      </div>
      <ul style={{ fontSize: 12, color: "#ccc", margin: "0 0 12px", paddingLeft: 18 }}>
        {mine.ids.map((id, i) => { const I = identityOf(id), f = mine.fighters[i];
          return <li key={i}>{f.name}: {mode === "new" ? `${I.atk.map((s) => STYLE_WORD[s]).join(" / ")}, weak to ${I.allRound ? "nothing" : I.def[2]} · ` : ""}HP {f.maxHp}</li>; })}
      </ul>
      <div style={{ fontSize: 13, color: "#aaa", margin: "6px 0" }}>Against ({aiName(rival.ai ?? RIVAL_PVP_AI)} AI):</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {fits.map((r) => <button key={r.id} style={BTN(rival.id === r.id)} onClick={() => setRivalId(r.id)}>{r.name}</button>)}
      </div>
      <button className="pixel-btn" style={{ minHeight: 48 }} onClick={start}>Fight {rival.name} ({mode === "new" ? "new stats" : "today"})</button>
    </main>
  );
}

export default dynamic(() => Promise.resolve(StatModelLab), { ssr: false });
