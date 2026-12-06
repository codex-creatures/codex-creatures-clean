"use client";
// components/dungeon/VendingWindow.tsx
// The vending machine's window (lib/dungeon/vend.ts), over its room in a walked run. One shape throughout:
// a header with its three lights, a line of what it's doing, three fixed rows (the Reanimate Ritual, the
// Mystery Box, the potion) and a dock. Off: the rows are dim and the dock offers the coins to turn it on.
// On: each row has its price and a Buy. The ritual asks who to bring back, then who pays, in the same rows'
// space. Sold out: the lights are off and the rows say so.
// Each row says one line; the whole story is behind its "i" (the user, 2026-12-06: "reduce the text on items
// to stop over explaining"). Prices and your gold show the game's gold coin, not the 🪙 (Windows draws that
// one silver: the user, "the gold icon used to show currency on the vending machines is not the right gold").

import { useState } from "react";
import { createPortal } from "react-dom";
import PixelSprite from "@/components/PixelSprite";
import Help from "@/components/Help";
import { Coin } from "@/components/GoldCount";
import { VEND_POTION_SPRITES } from "@/lib/sprites/items";
import { VEND_ON, VEND_POTIONS, VEND_RITUAL, VEND_BOX, TRINKETS, RITUAL_COST, vendLit, type Vend } from "@/lib/dungeon/vend";

const GOLD = "#f1d9a0", MUTED = "rgba(255,255,255,0.55)", OFF = "rgba(255,255,255,0.3)";
export const VEND_LIGHTS = ["#b36cff", "#f1c343", "#4fa8ff"]; // purple, gold, blue: the machine's turning lights

type Who = { id: string; name: string; hp: number };
export default function VendingWindow({ vend, gold, bagFree, fallen, donors, onTurnOn, onRitual, onBox, onPotion, onClose }: {
  vend: Vend; gold: number; bagFree: boolean; fallen: Who[]; donors: Who[];
  onTurnOn: () => void; onRitual: (revive: string, donor: string) => void; onBox: () => void; onPotion: () => void; onClose: () => void;
}) {
  const [screen] = useState(() => (typeof document === "undefined" ? null : document.querySelector(".screen-scale")));
  // The ritual's two picks (null: the rows as usual).
  const [revive, setRevive] = useState<string | null>(null);
  const [picking, setPicking] = useState<"revive" | "donor" | null>(null);
  const lit = vendLit(vend), sold = !!vend.sold;
  const potion = VEND_POTIONS[vend.kind];
  const canRitual = lit && fallen.length > 0 && donors.length > 0 && gold >= vend.ritual;
  const canBox = lit && bagFree && gold >= vend.box;
  const canPotion = lit && gold >= vend.potion;

  const line = sold ? `Sold out. Its lights are off for good.`
    : !vend.on ? `It hums in the dark. A slot waits for ${VEND_ON} gold.${bagFree ? "" : " You'd need a free slot in your bag."}`
    : picking === "revive" ? "Who comes back?" : picking === "donor" ? `Who pays ${Math.round(RITUAL_COST * 100)}% of their health?`
    : "Its lights turn. Buy one thing: then they go out.";

  const row = (icon: React.ReactNode, name: string, price: number, desc: string, detail: string, can: boolean, onBuy: () => void, why?: string) => (
    <div className="stone-panel" style={{ padding: "8px 10px", display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center", opacity: lit ? 1 : 0.55 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <b style={{ color: lit ? GOLD : OFF, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{icon} {name}</b>
          <span className="pixel-font" style={{ fontSize: 12, color: lit ? GOLD : OFF, display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}><Coin size={12} /> {price}</span>
          <Help title={name} icon="i" label={`About the ${name}`}><p>{detail}</p></Help>
        </div>
        <div style={{ fontSize: 12, color: MUTED, marginTop: 2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 30 }}>{why && lit ? why : desc}</div>
      </div>
      <button className="pixel-btn" disabled={!can} onClick={onBuy} style={{ visibility: sold ? "hidden" : "visible" }}>Buy</button>
    </div>
  );
  const pick = (who: Who[], onPick: (id: string) => void) => (
    <div className="stone-panel" style={{ padding: "8px 10px", display: "grid", gap: 6, minHeight: 150 }}>
      {who.map((w) => (
        <button key={w.id} className="pixel-btn" onClick={() => onPick(w.id)} style={{ display: "flex", justifyContent: "space-between" }}>
          <span>{w.name}</span><span style={{ color: MUTED, fontSize: 12 }}>{Math.round(w.hp * 100)}% HP</span>
        </button>
      ))}
      <button className="chip" onClick={() => { setPicking(null); setRevive(null); }}>Back</button>
    </div>
  );

  const panel = (
    <div className="pop" style={{ position: "fixed", inset: 0, zIndex: 190, background: "rgba(4,5,9,0.72)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "6cqh 10px 10px" }}>
      <div role="dialog" aria-label="The vending machine" className="title-bar sheet-up"
        style={{ width: "100%", maxWidth: 440, padding: 10, display: "grid", gap: 8, userSelect: "none", WebkitUserSelect: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", gap: 5 }}>
            {VEND_LIGHTS.map((c, i) => (
              <span key={c} className={lit ? "vend-light" : undefined} style={{ width: 12, height: 12, borderRadius: 6, background: lit ? c : "#2a2d38", boxShadow: lit ? `0 0 8px ${c}` : "none", animationDelay: `${i * 0.4}s` }} />
            ))}
          </div>
          <b className="pixel-font" style={{ fontSize: 16, color: GOLD, flex: 1 }}>Vending Machine</b>
          <span className="pixel-font" style={{ fontSize: 13, color: GOLD, display: "inline-flex", alignItems: "center", gap: 5 }}><Coin size={13} /> {gold}</span>
        </div>
        <p style={{ fontSize: 13, color: "#d8d4c8", margin: 0, minHeight: 36, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{line}</p>

        {picking === "revive" ? pick(fallen, (id) => { setRevive(id); if (donors.length === 1) { onRitual(id, donors[0].id); setPicking(null); setRevive(null); } else setPicking("donor"); })
          : picking === "donor" && revive ? pick(donors, (id) => { onRitual(revive, id); setPicking(null); setRevive(null); })
          : (
            <div style={{ display: "grid", gap: 6 }}>
              {row("💀", VEND_RITUAL.name, vend.ritual, VEND_RITUAL.desc, VEND_RITUAL.detail,
                canRitual, () => { if (fallen.length === 1 && donors.length === 1) onRitual(fallen[0].id, donors[0].id); else setPicking("revive"); },
                fallen.length === 0 ? "Nobody of yours has fallen." : donors.length === 0 ? "Nobody's standing to pay for it." : undefined)}
              {row("🎁", VEND_BOX.name, vend.box, VEND_BOX.desc, VEND_BOX.detail, canBox, onBox, bagFree ? undefined : "Your bag is full.")}
              {row(<PixelSprite sprite={VEND_POTION_SPRITES[vend.kind]} scale={0.75} style={{ verticalAlign: "middle", marginRight: 4 }} />, potion.name, vend.potion, potion.desc, potion.detail, canPotion, onPotion)}
            </div>
          )}

        {sold && (
          <div style={{ fontSize: 12, color: MUTED, textAlign: "center" }}>
            You bought {vend.sold === "ritual" ? "the Reanimate Ritual" : vend.sold === "box" ? `the Mystery Box (${TRINKETS[vend.prize].icon} ${TRINKETS[vend.prize].name})` : `the ${potion.name}`}.
          </div>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          {!vend.on && !sold && <button className="pixel-btn" disabled={gold < VEND_ON || !bagFree} onClick={onTurnOn} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Coin size={13} /> Insert {VEND_ON} gold</button>}
          <button className="pixel-btn" onClick={onClose}>Walk away</button>
        </div>
      </div>
    </div>
  );
  return screen ? createPortal(panel, screen) : panel;
}
