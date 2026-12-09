"use client";
// app/lab/brood/page.dev.tsx — 🧪 dev only: the Brood Mother's lair (components/BossStage.tsx BroodBody) drawn from a real
// fight state (lib/combat/bossAi.ts BROOD): her alone, then with two, three or four spiderlings out. To judge the layout;
// nothing is saved.

import { useMemo, useState } from "react";
import BossStage from "@/components/BossStage";
import { createBattle } from "@/lib/combat/battle";
import { bossTeam } from "@/lib/creatures/bosses";
import { BROOD } from "@/lib/combat/bossAi";
import { makeEnemy, enemyFighter } from "@/lib/dungeon/run";

export default function BroodLab() {
  const [out, setOut] = useState(4);
  const side = useMemo(() => {
    const A = [enemyFighter(makeEnemy("epic", "epic", [], Math.random, 26))];
    const s = createBattle(A, bossTeam("broodmother", 26), {}, "broodmother");
    const B = s.sides.B;
    BROOD.SLOTS.forEach((i, n) => { if (n < out) { B.team[i].hidden = false; B.team[i].hp = Math.round(B.team[i].maxHp * (1 - n * 0.2)); } });
    B.team[BROOD.MOTHER].hp = Math.round(B.team[BROOD.MOTHER].maxHp * 0.7);
    return B;
  }, [out]);
  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 12px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", padding: 12, display: "flex", gap: 12, flexWrap: "wrap" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignContent: "flex-start", maxWidth: 220 }}>
        {[0, 2, 3, 4].map((n) => <button key={n} style={btn(out === n)} onClick={() => setOut(n)}>{n} out</button>)}
      </div>
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          <div style={{ position: "absolute", inset: "10% 0 30% 0" }}>
            <BossStage side={side} fx={null} target={BROOD.MOTHER} onTarget={() => {}} />
          </div>
        </div>
      </div>
    </main>
  );
}
