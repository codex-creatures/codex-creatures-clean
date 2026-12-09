"use client";
// app/pool/page.tsx
// The healing pool in the Den: creatures hurt in the Labyrinth heal here,
// slowly, in real time. It starts as a soggy cave pool; upgrades come later.

import { useEffect, useState } from "react";
import DenFrame from "@/components/DenFrame";
import PixelSprite, { creatureSprite } from "@/components/PixelSprite";
import { loadOwnedCreatures, type OwnedCreature } from "@/components/BattleScreen";
import { gearMarks } from "@/components/CreatureMarks";
import { HEAL_AT_HOME, hoursToFull, loadDungeon, poolLevel, saveDungeon, bagItems, drinkInPool, isPotionEntry, type DungeonSave, type PotionKey } from "@/lib/dungeon/run";
import { useGameState } from "@/hooks/useGameState";
import { klutzStatus } from "@/lib/klutz";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";

const MUTED = "rgba(255,255,255,0.5)";

function duration(hours: number): string {
  const mins = Math.ceil(hours * 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export default function PoolPage() {
  const game = useGameState();
  const [lab, setLab] = useState<DungeonSave | null>(null);
  const [owned, setOwned] = useState<OwnedCreature[]>([]);
  const [now, setNow] = useState(() => Date.now());

  // Loading the save lets the pool catch up; then it ticks every minute.
  useEffect(() => {
    const tick = () => { const s = loadDungeon(); saveDungeon(s); setLab(s); setNow(Date.now()); };
    tick();
    setOwned(loadOwnedCreatures());
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!lab || !game.hydrated) return <DenFrame title="Healing Pool" icon="⛲"><p style={{ color: MUTED }}>Loading…</p></DenFrame>;

  // Klutz soaks here too after a hunt (on his own clock: lib/klutz.ts).
  const klutz = klutzStatus(game.klutz, game.klutzFighter.maxHp, now);
  const level = poolLevel(lab.meta);
  const injured = owned.filter((c) => lab.meta.injuries[c.id] !== undefined);
  const away = new Set(lab.run?.party ?? []);
  // The potions in your bag, to give a creature soaking here (the user, 2026-12-09).
  const potions = bagItems((lab.meta.bag ?? []).filter(isPotionEntry));
  const give = (id: string, key: PotionKey, maxHp: number) => {
    const s = loadDungeon(), next = { ...s, meta: drinkInPool(s.meta, id, key, maxHp) };
    saveDungeon(next); setLab(next);
  };

  return (
    <DenFrame title="Healing Pool" icon="⛲">
      <div className="stone-panel">
        <div className="pixel-font" style={{ fontSize: 17, color: "#9fd8d8" }}>{level.name}</div>
        <p style={{ fontSize: 13, color: "#c8c4b8", margin: "4px 0 0", lineHeight: 1.5 }}>
          {level.desc} Creatures hurt in the Labyrinth soak here and get back
          <b> {Math.round(level.healPerHour * 100)}% of their health an hour</b>. Upgrades to the pool will come later.
        </p>
        {/* (The user, 2026-11-20: no testing label; it stays like this a while.) */}
        {HEAL_AT_HOME && <p style={{ fontSize: 13, color: "#c8c4b8", margin: "6px 0 0" }}>Your creatures come home at full health, except from the Brood Mother: wounds from there heal here. Give them a potion to speed it up.</p>}
      </div>

      {klutz.kind === "healing" && (
        <div className="stone-panel" style={{ display: "flex", gap: 10, alignItems: "center", padding: 10, marginTop: 14 }}>
          <PixelSprite sprite={creatureSprite("klutz")} scale={2} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="pixel-font" style={{ color: "#f1d9a0", fontSize: 15 }}>Klutz</div>
            <div style={{ height: 8, background: "#0e0f14", marginTop: 4 }}>
              <div style={{ height: "100%", width: `${(klutz.hp / klutz.maxHp) * 100}%`, background: "#22c55e" }} />
            </div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>{klutz.hp}/{klutz.maxHp} HP · full in {duration((klutz.fullAt - now) / 3_600_000)}</div>
          </div>
        </div>
      )}

      {injured.length === 0 ? (
        klutz.kind !== "healing" && <p style={{ color: MUTED, marginTop: 16 }}>Nobody needs the pool right now. Everyone&apos;s at full health.</p>
      ) : (
        <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
          {injured.map((c) => {
            const hp = lab.meta.injuries[c.id];
            return (
              <div key={c.id} className="stone-panel" style={{ display: "flex", gap: 10, alignItems: "center", padding: 10 }}>
                <PixelSprite sprite={creatureSprite(c.template.id)} scale={2} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="pixel-font" style={{ color: RARITY_COLORS[c.rarity].text, fontSize: 15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    <span style={{ color: "#f1d9a0" }}>Lv {c.fighter.level ?? 1}</span> {c.name} <span style={{ fontSize: 12 }}>{gearMarks(game.equipment[c.id])}</span>
                  </div>
                  <div style={{ height: 8, background: "#0e0f14", marginTop: 4 }}>
                    <div style={{ height: "100%", width: `${hp * 100}%`, background: hp > 0.5 ? "#22c55e" : hp > 0.25 ? "#f5c542" : "#ef4444" }} />
                  </div>
                  <div style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>
                    {away.has(c.id) ? "Away in the Labyrinth" : `${Math.round(hp * 100)}% · full in ${duration(hoursToFull(lab.meta, hp))}`}
                  </div>
                </div>
                {/* A potion from the bag, one button a kind (its space kept while there's none to give). */}
                <div style={{ display: "flex", flexDirection: "column", gap: 4, visibility: potions.length && !away.has(c.id) ? "visible" : "hidden" }}>
                  {(potions.length ? potions : [{ key: "lesser" as PotionKey, icon: "🧪", name: "Lesser Potion", count: 0 }]).map((p) => (
                    <button key={p.key} className="chip" style={{ minHeight: 44, minWidth: 64 }} disabled={!potions.length || away.has(c.id)}
                      onClick={() => give(c.id, p.key, c.fighter.maxHp)} aria-label={`Give ${c.name} a ${p.name}`} title={p.name}>
                      {p.icon} ×{p.count}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DenFrame>
  );
}
