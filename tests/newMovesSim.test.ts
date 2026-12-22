// The 2026-12-22 codex moves against their peers, both sides played by the Master AI (the user, 2026-12-22: "make
// sure they are in line"). Off unless NEW_MOVES_SIM is set: NEW_MOVES_SIM='{"moves":["Toxbomb"],"games":20,"out":"sims/x.json"}'.
// Each game: the same three of the new move's learners on both sides, Lv 30, the same gear; one side has the new move in
// its fourth slot, the other a peer (an older codex of the same rarity and style); sides alternate. It counts wins and how
// often each side's Master AI picks the move in that slot.
import { describe, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createBattle, type BattleState } from "../lib/combat/battle";
import { buildFighter } from "../lib/combat/loadout";
import { playBattle } from "../lib/pvp/rivalMatch";
import { CREATURE_BY_ID, MOVE_BY_NAME, SPECIAL_MOVES, type Skill } from "../lib/creatures/creatureData";
import { codexRarityOf } from "../lib/drops";

const job = process.env.NEW_MOVES_SIM ? JSON.parse(process.env.NEW_MOVES_SIM) as { moves: string[]; games: number; out: string; level?: number; peer?: string } : null;
export const NEW_MOVES = ["Fire Bolt", "Judo Throw", "Mud Bolt", "Bone Boomerang", "Conjure Cave-in", "Bone-barb Harpoon", "Jungle Echo", "Venom Strike", "Toxbomb", "Judgement", "Countdown"];
const RANK = ["common", "uncommon", "rare", "epic", "legendary"];

// The style's heavy core move: a yardstick every damaging move is measured against too.
const HEAVY: Record<string, string> = { melee: "Smash", ranged: "Power Shot", magic: "Blast" };
// Up to three older codexes of its rarity and style (the nearest in energy); none: a rarity down, then up.
export function peersOf(name: string): string[] {
  const m = MOVE_BY_NAME[name], util = m.damage <= 0;
  const at = RANK.indexOf(codexRarityOf(name)!);
  for (const r of [at, at - 1, at + 1, at - 2, at + 2].filter((x) => x >= 0 && x < RANK.length)) {
    const pool = SPECIAL_MOVES.filter((p) => !NEW_MOVES.includes(p.name) && codexRarityOf(p.name) === RANK[r] && !p.self && (util ? p.damage <= 0 : p.damage > 0 && p.type === m.type));
    if (pool.length) return [...pool.sort((a, b) => Math.abs(a.energyCost - m.energyCost) - Math.abs(b.energyCost - m.energyCost) || a.name.localeCompare(b.name)).slice(0, 3).map((p) => p.name), ...(util ? [] : [HEAVY[m.type]])];
  }
  return util ? [] : [HEAVY[m.type]];
}

const GEAR = { weapon: { melee: 20, ranged: 20, magic: 20 }, armour: { mDef: 5, rDef: 5, magDef: 5 } };
function team(ids: string[], slot4: string, level: number) {
  return ids.map((id) => {
    const t = CREATURE_BY_ID[id];
    const moves = buildFighter(t, GEAR.weapon, GEAR.armour, undefined, undefined, undefined, undefined, level).skills.map((s: Skill) => s.name).filter((n) => n !== slot4).slice(0, 3);
    return buildFighter(t, GEAR.weapon, GEAR.armour, [...moves, slot4], undefined, undefined, undefined, level);
  });
}
// Its moves used (a hit, or a boomerang thrown), and how many of them were this one.
const picks = (st: BattleState, side: "A" | "B", move: string) => {
  const uses = st.log.flatMap((e) => (e.type === "attack" && e.side === side ? [e.skill.name] : e.type === "effect" && e.side === side && e.text.startsWith("throws ") ? [e.text.slice(7).split(" — ")[0]] : []));
  return { used: uses.filter((n) => n === move).length, of: uses.length };
};

describe.skipIf(!job)("the 2026-12-22 codex moves against their peers (Master AI both sides)", () => {
  it("plays them", () => {
    const level = job!.level ?? 30, rows: unknown[] = [];
    for (const name of job!.moves) {
      const learners = MOVE_BY_NAME[name].learners!;
      for (const peer of peersOf(name).filter((p) => !job!.peer || p === job!.peer)) {
        let wins = 0, draws = 0, mineUsed = 0, mineOf = 0, peerUsed = 0, peerOf = 0;
        for (let g = 0; g < job!.games; g++) {
          const ids = [0, 1, 2].map((i) => learners[(g * 3 + i * 7) % learners.length]);
          const flip = g % 2 === 1, newSide = flip ? "B" : "A", peerSide = flip ? "A" : "B";
          const A = team(ids, flip ? peer : name, level), B = team(ids, flip ? name : peer, level);
          const end = playBattle(createBattle(A, B), "master", "master");
          if (end.winner === newSide) wins++; else if (end.winner === "draw" || !end.winner) draws++;
          const a = picks(end, newSide, name), b = picks(end, peerSide, peer);
          mineUsed += a.used; mineOf += a.of; peerUsed += b.used; peerOf += b.of;
        }
        const row = { move: name, peer, games: job!.games, winRate: (wins + draws / 2) / job!.games, draws, usedShare: mineOf ? mineUsed / mineOf : 0, peerUsedShare: peerOf ? peerUsed / peerOf : 0 };
        rows.push(row);
        console.log(JSON.stringify(row));
      }
    }
    mkdirSync(path.dirname(job!.out), { recursive: true });
    writeFileSync(job!.out, JSON.stringify(rows, null, 1));
  }, 24 * 3600 * 1000);
});
