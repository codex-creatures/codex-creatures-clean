"use client";
// components/dungeon/PartyCard.tsx — one creature in a "who goes in" grid: its level and name, its picture, its races
// (or why it can't go), its gear mark, a health bar when hurt, and its place in the party. The Labyrinth's entrance
// (components/dungeon/Entrance.tsx) and the Trials' hall (components/trials/TrialsHall.tsx) both pick with it, so the
// two look and line up the same (the user, 2026-12-28).

import { RaceNames } from "@/components/RaceTag";
import CreaturePortrait from "@/components/CreaturePortrait";
import { gearMarks } from "@/components/CreatureMarks";
import { rarityColor, type OwnedCreature } from "@/components/BattleScreen";

// The grid they sit in: as many 104px columns as fit, taking whatever height is left (never under about two rows).
export const PARTY_GRID = { flex: "1 1 0", minHeight: 180, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", alignContent: "start", gap: 10, overflowY: "auto", overscrollBehavior: "contain" } as const;

export default function PartyCard({ c, equipment, slot, hp = 1, out = false, dim = false, locked = false, note, title, onClick }: {
  c: OwnedCreature; equipment: Parameters<typeof gearMarks>[0];
  slot: number;          // its place in the party (from 0), or -1: not picked
  hp?: number;           // its health, a share (a bar under it when hurt)
  out?: boolean;         // can't go (knocked out, or away): faded
  dim?: boolean;         // picked but not going (past the team size): its badge greyed
  locked?: boolean;      // can't be tapped
  note?: string;         // in place of its races (why it's away)
  title: string; onClick?: () => void;
}) {
  const picked = slot >= 0;
  return (
    <button onClick={onClick} disabled={locked} aria-pressed={picked} title={title}
      style={{
        position: "relative", minWidth: 0, padding: "6px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
        background: picked ? "rgba(241,217,160,0.1)" : "none", border: "none", borderRadius: 8,
        boxShadow: picked ? `inset 0 0 0 2px ${out || dim ? "#6b6350" : "#f1d9a0"}` : undefined,
        color: "white", cursor: locked ? "default" : "pointer", opacity: out ? 0.35 : 1,
      }}>
      <span className="pixel-font" style={{ maxWidth: "100%", fontSize: 12, color: rarityColor(c.rarity), textAlign: "center", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere", lineHeight: 1.15 }}>
        <span style={{ color: "#f1d9a0" }}>Lv {c.fighter.level ?? 1}</span> {c.name}
      </span>
      <CreaturePortrait creatureId={c.creatureId} title={c.name} style={{ filter: "drop-shadow(0 3px 0 rgba(0,0,0,0.6))" }} />
      <span className="pixel-font" style={{ fontSize: 11 }}>{note ?? <RaceNames races={c.template.races} />}</span>
      {gearMarks(equipment) && <span title="Wearing gear" style={{ position: "absolute", top: 20, right: 4, fontSize: 11 }}>{gearMarks(equipment)}</span>}
      {hp < 1 && (
        <span style={{ width: "80%", height: 4, background: "#1a0e0e", border: "1px solid #000" }}>
          <span style={{ display: "block", height: "100%", width: `${Math.max(0, hp) * 100}%`, background: hp > 0.5 ? "#5ee08a" : hp > 0.25 ? "#f5c542" : "#ff6b5e" }} />
        </span>
      )}
      {picked && (
        <span className="pixel-font" style={{ position: "absolute", top: 20, left: 4, minWidth: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, borderRadius: 10, background: out || dim ? "#6b6350" : "#f1d9a0", color: "#1a140c" }}>
          {slot + 1}
        </span>
      )}
    </button>
  );
}
