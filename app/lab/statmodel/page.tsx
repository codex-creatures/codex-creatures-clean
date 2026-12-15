"use client";
// app/lab/statmodel/page.tsx — 🧪 today's stats or the locked-identity model, side by side (the user, 2026-12-15: "would it
// be possible to have a toggle? So I can swap between the two", then "I need to be able to see my creatures, their stats,
// have a box of weapons and armour - use the same UI we already have ... Also I need to pick the team").
// A copy of a player's save (Testing's or Stix's, app/lab/brood/players.json), every creature at Lv 50 (ranked's level):
// tap one for the game's own creature window (its stats, the weapons and armour box, its moves), pick five, and fight a
// ranked rival's 5v5 Legendary team on the game's fight screen. "New stats" switches the rules to STAT_MODEL_RULES:
// fighterFor then builds every creature with lib/combat/statModel.ts, and defence divides damage. Changes live only on
// this page: nothing is saved, and no fight goes in the battle history.

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BattleView, usePlayableBattle, loadOwnedCreatures, rarityColor, type MemberInfo } from "@/components/BattleScreen";
import CreatureDetailModal from "@/components/CreatureDetailModal";
import CreaturePortrait from "@/components/CreaturePortrait";
import { gearMarks } from "@/components/CreatureMarks";
import { RIVALS, rivalTeam, rivalName, rivalFits, rivalCandidates, type Rival } from "@/lib/pvp/rivals";
import { fighterFor } from "@/lib/creatures/instance";
import { findCreatureTemplate } from "@/lib/creatures/creatureData";
import { chooseFighters, firstPicks } from "@/lib/pvp/duel";
import { makeFormat, duelLevel } from "@/lib/pvp/formats";
import { rivalBrain } from "@/lib/pvp/rivalMatch";
import { setCombatRules, LIVE_RULES, HIT_WHY } from "@/lib/combat/engine";
import { identityOf, STAT_MODEL_RULES } from "@/lib/combat/statModel";
import { loadSave, SLOT_FIELD, EQUIP_SLOTS, type Loadout, type EquipSlot } from "@/hooks/useGameState";
import { isCreatureDrop, isItemDrop, type CreatureOrItemDrop } from "@/lib/types";
import { weaponDrop, armorDrop } from "@/lib/drops";
import { ITEM_KEYS } from "@/lib/items/ceilings";
import { ARMOR_KEYS, ARMOR_SLOTS } from "@/lib/items/armor";
import PLAYERS from "@/app/lab/brood/players.json";

// Ranked's format, Lv 50: the level the model's numbers were tuned at.
const FORMAT = makeFormat({ size: 5, maxRarity: "legendary", level: 50, scaleUp: true });
const COPIES = PLAYERS as unknown as Record<string, Record<string, unknown> & { teams?: string[][] }>;
const GOLD = "#f1d9a0", MUTED = "#a89a80";
const BTN = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: "0 10px", background: on ? "#6b5420" : "#2a2622", color: GOLD, border: "1px solid #6b5a40", borderRadius: 6, fontSize: 13 });
type Mode = "today" | "new";
// (Their first full team: the biggest of their saved teams, the first on a tie.)
const firstTeam = (n: string) => (COPIES[n].teams ?? []).reduce<string[]>((best, t) => (t.length > best.length ? t : best), []).slice(0, FORMAT.size);
// A box of gear to build with (the user, 2026-12-16: "give me more items to choose from so I can build the creatures before
// I battle"): every weapon type and every armour piece, rolled fresh with the game's roller, so five creatures can each wear
// the same set.
const BOX: { rarity: "legendary" | "epic"; copies: number }[] = [{ rarity: "legendary", copies: 3 }, { rarity: "epic", copies: 2 }];
function gearBox(): CreatureOrItemDrop[] {
  const out: CreatureOrItemDrop[] = [];
  for (const { rarity, copies } of BOX) for (let i = 0; i < copies; i++) {
    for (const k of ITEM_KEYS) if (k !== "klutz_club") out.push(weaponDrop(k, rarity, "lab") as CreatureOrItemDrop);
    for (const k of ARMOR_KEYS) for (const slot of ARMOR_SLOTS) out.push(armorDrop(k, rarity, "lab", undefined, slot) as CreatureOrItemDrop);
  }
  return out;
}

// A rival's team, with its gear or bare (the user, 2026-12-16: "remove their items"), in the order the game brings it.
function rivalSide(r: Rival, bare: boolean) {
  const team = rivalTeam(r, FORMAT);
  if (!bare) return team;
  const cands = rivalCandidates(r, FORMAT).slice(0, team.fighters.length);
  return {
    fighters: cands.map((c) => fighterFor({ ...c.drop, level: duelLevel(c.drop.level ?? 1, FORMAT) }, findCreatureTemplate(c.drop.creatureId, c.drop.name)!, undefined, [], c.moves)),
    info: team.info.map((i) => ({ ...i, weaponName: undefined, armorName: undefined })),
  };
}

function StatModelLab() {
  const battle = usePlayableBattle(undefined, { history: false });
  const fits = RIVALS.filter((r) => rivalFits(r, FORMAT));
  const [who, setWho] = useState(COPIES.Testing ? "Testing" : Object.keys(COPIES)[0]);
  const [mode, setMode] = useState<Mode>("new");
  const [rivalId, setRivalId] = useState(fits.find((r) => r.id === "crag")?.id ?? fits[0]?.id);
  // The copy you're changing: its gear and moves (equipment), and your team of five.
  const save = useMemo(() => loadSave(COPIES[who]), [who]);
  const [equipment, setEquipment] = useState<Record<string, Loadout>>(() => save?.equipment ?? {});
  const [team, setTeam] = useState<string[]>(() => firstTeam(who));
  const [open, setOpen] = useState<string | null>(null);
  // Who plays them (the sims ran Master both sides), and whether they wear their gear.
  const [ai, setAi] = useState<"hard" | "master">("master");
  const [theirGear, setTheirGear] = useState(false);
  const [box, setBox] = useState<CreatureOrItemDrop[]>(gearBox);
  // A fresh box: everything in it comes off whoever wore it.
  const newBox = () => { const ids = new Set(box.map((b) => b.id)); setEquipment((prev) => Object.fromEntries(Object.entries(prev).map(([c, l]) => [c, { ...l,
    ...Object.fromEntries((["weaponId", "helmetId", "chestId", "legsId"] as const).map((k) => [k, l[k] && ids.has(l[k]!) ? undefined : l[k]])) }]))); setBox(gearBox()); };
  const stripAll = () => setEquipment((prev) => Object.fromEntries(Object.entries(prev).map(([c, l]) => [c, { moves: l.moves }])));
  const scrollMemo = useRef(0), tabMemo = useRef<"gear" | "moves">("gear");
  const pickPlayer = (n: string) => { setWho(n); setEquipment(loadSave(COPIES[n])?.equipment ?? {}); setTeam(firstTeam(n)); setOpen(null); };

  // The rules decide how every creature on this page is built, so they're set before anything is drawn; the game's own
  // come back when you leave.
  setCombatRules(mode === "new" ? STAT_MODEL_RULES : LIVE_RULES);
  // (The 🛠 Admin window: each hit notes why it was its size, on this page only.)
  useEffect(() => { HIT_WHY.on = true; return () => { setCombatRules(LIVE_RULES); HIT_WHY.on = false; HIT_WHY.last = undefined; }; }, []);

  const inv = useMemo(() => [...(save?.inventory ?? []), ...box], [save, box]);
  const items = inv.filter(isItemDrop) as CreatureOrItemDrop[];
  const raw = useMemo(() => ({ ...COPIES[who], inventory: inv, equipment }), [who, inv, equipment]);
  // (mode: the rules it's built under.)
  const owned = useMemo(() => loadOwnedCreatures(FORMAT.level, FORMAT.scaleUp, true, raw), [raw, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const equippedOn = useMemo(() => {
    const m = new Map<string, string>();
    for (const [cid, l] of Object.entries(equipment)) for (const s of EQUIP_SLOTS) { const id = l[SLOT_FIELD[s]]; if (id) m.set(id, cid); }
    return m;
  }, [equipment]);
  const names = useMemo(() => new Map(inv.filter(isCreatureDrop).map((c) => [c.id, c.name] as [string, string])), [inv]);
  // As the game's equipItem: an item can be on one creature only.
  const equip = (cid: string, slot: EquipSlot, itemId: string | null) => setEquipment((prev) => {
    const key = SLOT_FIELD[slot], next: Record<string, Loadout> = {};
    for (const [c, l] of Object.entries(prev)) next[c] = itemId && l[key] === itemId ? { ...l, [key]: undefined } : l;
    next[cid] = { ...next[cid], [key]: itemId ?? undefined };
    return next;
  });
  const toggle = (id: string) => setTeam((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= FORMAT.size ? t : [...t, id]));

  const rival = RIVALS.find((r) => r.id === rivalId) ?? fits[0];
  const start = () => {
    setCombatRules(mode === "new" ? STAT_MODEL_RULES : LIVE_RULES);
    const fresh = loadOwnedCreatures(FORMAT.level, FORMAT.scaleUp, true, raw);
    const mine = team.map((id) => fresh.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
    const theirs = chooseFighters(rivalSide(rival, !theirGear), firstPicks(FORMAT.size), FORMAT.size);
    battle.start({ A: mine.map((c) => c.fighter), B: theirs.fighters }, { A: mine as MemberInfo[], B: theirs.info as MemberInfo[] }, rivalBrain(ai),
      { title: `${who} v ${rivalName(rival)} (${mode === "new" ? "new stats" : "today"})` });
  };
  const m = battle.match, over = m && !battle.view && m.state.winner;
  const frame = (child: React.ReactNode) => (
    <main style={{ minHeight: "100vh", background: "#0a0a12", padding: 12, display: "flex", justifyContent: "center" }}>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>{child}</div>
      </div>
    </main>
  );

  if (m) return frame(
    <BattleView battle={battle} showEstimates={false} admin onQuit={() => battle.clear()}
      finishedActions={over && <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button className="pixel-btn" onClick={start}>{m.state.winner === "A" ? "Won! Again" : "Lost. Again"}</button>
        <button className="pixel-btn" onClick={() => battle.clear()}>Change</button>
      </div>} />
  );

  const idx = open ? owned.findIndex((c) => c.id === open) : -1, openCr = idx >= 0 ? (inv.find((d) => d.id === open) as CreatureOrItemDrop | undefined) : undefined;
  return frame(
    <div style={{ height: "100%", display: "flex", flexDirection: "column", color: GOLD, background: "#14110d" }}>
      {/* Top: whose copy, and which stats. */}
      <div style={{ padding: "8px 10px 4px", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {Object.keys(COPIES).map((n) => <button key={n} style={BTN(who === n)} onClick={() => pickPlayer(n)}>{n}</button>)}
        <span style={{ flex: 1 }} />
        <button style={BTN(mode === "today")} onClick={() => setMode("today")}>Today</button>
        <button style={BTN(mode === "new")} onClick={() => setMode("new")}>New stats</button>
      </div>
      <div className="pixel-font" style={{ padding: "0 10px 4px", fontSize: 12, color: MUTED, minHeight: 32 }}>
        All at Lv {FORMAT.level}. Tap a creature for its stats, gear and moves; ＋ puts it in your team. Nothing is saved.
      </div>
      <div style={{ padding: "0 10px 6px", display: "flex", gap: 6, alignItems: "center" }}>
        <span className="pixel-font" style={{ fontSize: 12, color: MUTED, flex: 1 }}>Gear box: {box.length} extra pieces (Legendary and Epic)</span>
        <button style={BTN(false)} onClick={newBox}>Reroll box</button>
        <button style={BTN(false)} onClick={stripAll}>Take all off</button>
      </div>
      {/* Your creatures. */}
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 8px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 8 }}>
          {owned.map((c) => {
            const at = team.indexOf(c.id), picked = at >= 0, full = team.length >= FORMAT.size, I = identityOf(c.creatureId ?? c.template.id);
            return (
              <div key={c.id} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "4px 2px", borderRadius: 8,
                background: picked ? "rgba(241,217,160,0.1)" : "none", boxShadow: picked ? `inset 0 0 0 2px ${GOLD}` : undefined }}>
                <button onClick={() => setOpen(c.id)} title={`${c.name}: stats, gear and moves`}
                  style={{ minWidth: 0, width: "100%", background: "none", border: "none", color: "white", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, cursor: "pointer", padding: 0 }}>
                  <span className="pixel-font" style={{ maxWidth: "100%", fontSize: 12, color: rarityColor(c.rarity), textAlign: "center", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.15, minHeight: 28 }}>{c.name}</span>
                  <CreaturePortrait creatureId={c.creatureId} title={c.name} style={{ filter: "drop-shadow(0 3px 0 rgba(0,0,0,0.6))" }} />
                  <span className="pixel-font" style={{ fontSize: 11, color: MUTED, visibility: mode === "new" ? "visible" : "hidden" }}>{I.atk.map((s) => s[0].toUpperCase() + s.slice(1, 3)).join("/")} · weak {I.allRound ? "-" : I.def[2].slice(0, 3)}</span>
                  <span className="pixel-font" style={{ fontSize: 11 }}>HP {c.fighter.maxHp}</span>
                </button>
                {gearMarks(equipment[c.id]) && <span title="Wearing gear" style={{ position: "absolute", top: 32, right: 4, fontSize: 11 }}>{gearMarks(equipment[c.id])}</span>}
                <button onClick={() => toggle(c.id)} disabled={!picked && full} aria-pressed={picked}
                  style={{ minHeight: 44, width: "100%", background: picked ? GOLD : "#2a2622", color: picked ? "#1a140c" : GOLD, border: "1px solid #6b5a40", borderRadius: 6, opacity: !picked && full ? 0.4 : 1 }}
                  className="pixel-font">{picked ? `Team ${at + 1} ✓` : "＋ Team"}</button>
              </div>
            );
          })}
        </div>
      </div>
      {/* Who plays them, and their gear. */}
      <div style={{ padding: "6px 8px 0", borderTop: "1px solid #3a3024", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span className="pixel-font" style={{ fontSize: 12, color: MUTED }}>AI</span>
        <button style={BTN(ai === "hard")} onClick={() => setAi("hard")}>Hard</button>
        <button style={BTN(ai === "master")} onClick={() => setAi("master")}>Master</button>
        <span style={{ flex: 1 }} />
        <span className="pixel-font" style={{ fontSize: 12, color: MUTED }}>Their gear</span>
        <button style={BTN(!theirGear)} onClick={() => setTheirGear(false)}>Off</button>
        <button style={BTN(theirGear)} onClick={() => setTheirGear(true)}>On</button>
      </div>
      {/* The dock: who you fight. */}
      <div style={{ padding: 8, display: "flex", gap: 6, alignItems: "center" }}>
        <select value={rival?.id} onChange={(e) => setRivalId(e.target.value)} aria-label="Rival"
          style={{ minHeight: 44, flex: 1, minWidth: 0, background: "#2a2622", color: GOLD, border: "1px solid #6b5a40", borderRadius: 6 }}>
          {fits.map((r) => <option key={r.id} value={r.id}>{rivalName(r)}</option>)}
        </select>
        <button className="pixel-btn" style={{ minHeight: 48 }} disabled={team.length < FORMAT.size} onClick={start}>
          {team.length < FORMAT.size ? `Pick ${FORMAT.size - team.length} more` : "Fight"}
        </button>
      </div>
      {openCr && (
        <CreatureDetailModal
          creature={{ ...openCr, level: FORMAT.level }}
          loadout={equipment[openCr.id]}
          weapons={items.filter((d) => d.itemCategory === "weapon")}
          armors={items.filter((d) => d.itemCategory === "armor")}
          equippedOn={equippedOn}
          creatureNameById={names}
          onEquip={(slot, itemId) => equip(openCr.id, slot, itemId)}
          onSetMoves={(moves) => setEquipment((prev) => ({ ...prev, [openCr.id]: { ...prev[openCr.id], moves } }))}
          position={{ index: idx, count: owned.length }}
          onPrev={() => setOpen(owned[(idx - 1 + owned.length) % owned.length].id)}
          onNext={() => setOpen(owned[(idx + 1) % owned.length].id)}
          scrollMemo={scrollMemo} tabMemo={tabMemo}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

export default dynamic(() => Promise.resolve(StatModelLab), { ssr: false });
