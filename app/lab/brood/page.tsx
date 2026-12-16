"use client";
// app/lab/brood/page.tsx — 🧪 you against the Brood Mother (the user, 2026-12-09: "let me see the drafts in a lab of me vs
// the boss"), on the game's own fight screen (components/BattleScreen.tsx) and her own rules (lib/combat/bossAi.ts BROOD):
// copies of two players' teams (Stix and Testing: players.json, their creatures, gear, teams and move sets, copied from their
// cloud saves on 2026-12-10, the user: "can you not just create a copy that I can access anyway?"), your creatures from any
// save slot on this device (read, never written; the one you play stays as it is), or a test party; her grown by her brood's bites
// (lib/dungeon/run.ts broodGrowth: 0, +25% or +50%). Built (page.tsx) so it can be played on the live site: it writes no
// saves and keeps no fight in the battle history. Today's rules or V2, the New stats test (the user, 2026-12-17: "so I can use
// my current testing account in v2 to battle it"): under V2 every creature is built by lib/combat/statModel.ts, she's at her
// V2 level, and the 🛠 Admin window shows why each hit was its size.

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { BattleView, usePlayableBattle, loadOwnedCreatures, type MemberInfo, type OwnedCreature } from "@/components/BattleScreen";
import { bossTeam, broodGrown, BOSS_PARTS_OF } from "@/lib/creatures/bosses";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { makeEnemy, enemyFighter, bossLevel } from "@/lib/dungeon/run";
import { setCombatRules, LIVE_RULES, HIT_WHY, type Fighter } from "@/lib/combat/engine";
import { STAT_MODEL_RULES } from "@/lib/combat/statModel";
import { readSlots, slotGame } from "@/lib/saveSlots";
import PLAYERS from "./players.json";

// The copied players (a snapshot: refresh players.json from the cloud saves to bring them up to date).
const COPIES = PLAYERS as unknown as Record<string, Record<string, unknown> & { teams?: string[][] }>;

const TEAM = 5;
const GROWTH: [number, string][] = [[0, "As she starts"], [0.25, "+25% (bitten 25×)"], [0.5, "+50% (the most)"]];
const BTN = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: "0 12px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });

// A test party: Epics and Legendaries at her level in Legendary gear (what beat her half the time in sims).
function testParty(): { fighters: Fighter[]; info: MemberInfo[] } {
  const foes = Array.from({ length: TEAM }, (_, i) => makeEnemy(i % 2 ? "legendary" : "epic", "legendary", [], Math.random, bossLevel(3)));
  return { fighters: foes.map(enemyFighter), info: foes.map((e) => ({ rarity: CREATURE_BY_ID[e.creatureId].rarity, label: "Test party", creatureId: e.creatureId })) };
}
const hers: MemberInfo[] = BOSS_PARTS_OF.broodmother.map((p) => ({ rarity: CREATURE_BY_ID[p.id].rarity, label: p.label, weaponName: p.weaponName, armorName: p.armorName, creatureId: p.id }));

function BroodLab() {
  // Today's rules or V2: set as the page draws, so every creature (and her) is built under them.
  const [mode, setMode] = useState<"today" | "v2">("v2");
  setCombatRules(mode === "v2" ? STAT_MODEL_RULES : LIVE_RULES);
  useEffect(() => { HIT_WHY.on = mode === "v2"; }, [mode]);
  useEffect(() => () => { setCombatRules(LIVE_RULES); HIT_WHY.on = false; HIT_WHY.last = undefined; }, []);
  const battle = usePlayableBattle(undefined, { history: false });
  // Any save slot's creatures (the user, 2026-12-10: "using testing's team"): read from it, never switched to or written.
  const [slots] = useState(() => { try { return readSlots(localStorage); } catch { return null; } });
  // Where the creatures come from: "copy:<name>" (a copied player) or a save slot's id.
  const [slotId, setSlotId] = useState<string>(() => "copy:Testing");
  const rawOf = (id: string) => id.startsWith("copy:") ? COPIES[id.slice(5)]
    : slots && id !== slots.active ? slotGame(localStorage, slots, id)?.data.progress ?? undefined : undefined;
  const ownedOf = (id: string) => {
    const team = loadOwnedCreatures(undefined, true, false, rawOf(id));
    // Its saved team first (the creatures in its teams), then the rest, highest level first.
    return team.sort((a, b) => Number(b.roster) - Number(a.roster) || (b.fighter.level ?? 1) - (a.fighter.level ?? 1));
  };
  // Its first saved team, as it's set out (else the first five in its teams).
  const teamOf = (id: string, o: OwnedCreature[]) => {
    const first = ((rawOf(id) as { teams?: string[][] } | undefined)?.teams?.[0] ?? []).filter((x) => o.some((c) => c.id === x));
    return (first.length ? first : o.filter((c) => c.roster).map((c) => c.id)).slice(0, TEAM);
  };
  const [owned, setOwned] = useState<OwnedCreature[]>(() => ownedOf(slotId));
  const [mine, setMine] = useState<string[]>(() => teamOf(slotId, owned));
  const pickSlot = (id: string) => { const o = ownedOf(id); setSlotId(id); setOwned(o); setMine(teamOf(id, o)); };
  const [who, setWho] = useState<"mine" | "test">("mine");
  const [growth, setGrowth] = useState(0);
  // (A switch rebuilds the creatures under the new rules, keeping the picked team.)
  const pickMode = (m: "today" | "v2") => { setCombatRules(m === "v2" ? STAT_MODEL_RULES : LIVE_RULES); setMode(m); setOwned(ownedOf(slotId)); };
  const herLevel = bossTeam("broodmother", bossLevel(3))[0].level ?? bossLevel(3);
  const toggle = (id: string) => setMine((m) => (m.includes(id) ? m.filter((x) => x !== id) : m.length < TEAM ? [...m, id] : m));
  const start = () => {
    const party = who === "test" ? testParty() : (() => { const picked = mine.map((id) => owned.find((c) => c.id === id)!).filter(Boolean); return { fighters: picked.map((c) => c.fighter), info: picked as MemberInfo[] }; })();
    if (party.fighters.length === 0) return;
    battle.start({ A: party.fighters, B: broodGrown(bossTeam("broodmother", bossLevel(3)), "broodmother", growth) }, { A: party.info, B: hers }, "hard",
      { boss: "broodmother", title: "The Brood Mother (lab)" });
  };
  const m = battle.match, over = m && !battle.view && m.state.winner;

  if (m) return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", padding: 12, display: "flex", justifyContent: "center" }}>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          <BattleView battle={battle} showEstimates={false} admin={mode === "v2"} onQuit={() => battle.clear()}
            finishedActions={over && <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button className="pixel-btn" onClick={start}>{m.state.winner === "A" ? "Won! Again" : "Lost. Again"}</button>
              <button className="pixel-btn" onClick={() => battle.clear()}>Change team</button>
            </div>} />
        </div>
      </div>
    </main>
  );

  return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", color: "#f1d9a0", padding: 16, fontFamily: "sans-serif", maxWidth: 640 }}>
      <h1 className="pixel-font" style={{ fontSize: 20, margin: "0 0 6px" }}>You vs the Brood Mother</h1>
      <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 10px" }}>
        Her real fight, Lv {herLevel}: two spiderlings scuttle out every 2–3 of her attacks (six out at most, never running out; each one killed
        bursts on you, more if they die together), she poisons, snares (no swapping for 1–3 rounds), spreads silk (you slowed,
        her quickened, nothing else on the floor; fire burns it off), and heals from every spiderling bite. Nothing is saved.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
        <span style={{ fontSize: 13, color: "#aaa" }}>Rules:</span>
        <button style={BTN(mode === "today")} onClick={() => pickMode("today")}>Today</button>
        <button style={BTN(mode === "v2")} onClick={() => pickMode("v2")}>🧪 V2 (New stats)</button>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <button style={BTN(who === "mine")} onClick={() => setWho("mine")}>A player&apos;s team</button>
        <button style={BTN(who === "test")} onClick={() => setWho("test")}>A test party</button>
      </div>
      {/* The copied players, then the saves on this device and address. */}
      {who === "mine" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
          <span style={{ fontSize: 13, color: "#aaa" }}>Whose:</span>
          {Object.keys(COPIES).map((n) => <button key={n} style={BTN(slotId === `copy:${n}`)} onClick={() => pickSlot(`copy:${n}`)}>{n}</button>)}
          {slots?.slots.map((sl) => <button key={sl.id} style={BTN(slotId === sl.id)} onClick={() => pickSlot(sl.id)}>{sl.name} (this device{sl.id === slots.active ? ", playing" : ""})</button>)}
        </div>
      )}
      {who === "mine" && owned.length === 0 && <p style={{ fontSize: 13, color: "#aaa" }}>No creatures in this save.</p>}
      {who === "mine" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6, marginBottom: 10 }}>
          {owned.map((c) => (
            <button key={c.id} style={{ ...BTN(mine.includes(c.id)), textAlign: "left", padding: "4px 8px" }} onClick={() => toggle(c.id)}>
              Lv {c.fighter.level ?? 1} {c.name}
            </button>
          ))}
        </div>
      ) : <p style={{ fontSize: 13, color: "#aaa" }}>Five Epics and Legendaries at her level, in Legendary gear (they won half their fights in sims).</p>}
      <div style={{ fontSize: 13, color: "#aaa", margin: "6px 0" }}>Her brood&apos;s bites in the dungeon before you reach her:</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {GROWTH.map(([g, name]) => <button key={g} style={BTN(growth === g)} onClick={() => setGrowth(g)}>{name}</button>)}
      </div>
      <button className="pixel-btn" style={{ minHeight: 48 }} disabled={who === "mine" && mine.length === 0} onClick={start}>
        Fight her{who === "mine" ? ` (${mine.length}/${TEAM})` : ""}
      </button>
    </main>
  );
}

export default dynamic(() => Promise.resolve(BroodLab), { ssr: false });
