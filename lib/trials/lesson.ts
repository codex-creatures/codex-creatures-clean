// lib/trials/lesson.ts
// What went wrong, for a Trials stage's defeat screen (the user, 2026-12-26: "the test I care about most is whether,
// after losing in the crypt, I understand what went wrong and feel excited to try again with a better plan"). Read from
// the lost fight's log: which foe moves did the damage, how many times a foe got back up, how many rounds it lasted.
// Pure: the screen shows it beside the stage's own advice (TrialStage.lesson).

import type { BattleEvent } from "../combat/battle";
import { raceOfMove } from "../combat/raceChart";
import type { RaceV2 } from "../creatures/racesV2";

// hits: the foe moves that hurt you most, with their share of all the damage you took (biggest first, LESSON_HITS of
// them). rises: foes that came back from a knockout (Corpsify). rounds: how long the fight lasted. room: where it was.
export type TrialLoss = { room: string; rounds: number; hits: { move: string; by: string; share: number; race?: RaceV2 }[]; rises: number; damage: number };
export const LESSON_HITS = 3;

export function lossOf(log: BattleEvent[], room: string): TrialLoss {
  const byMove = new Map<string, { move: string; by: string; damage: number; race?: RaceV2 }>();
  let damage = 0, rises = 0, rounds = 0;
  for (const e of log) {
    if (e.type === "round") rounds = Math.max(rounds, e.round);
    // (Damage to your side: their hits, and the ticks of what they left on you.)
    if (e.type === "attack" && e.side === "B" && e.damage > 0) {
      damage += e.damage;
      const key = `${e.attacker}|${e.skill.name}`, was = byMove.get(key);
      const race = raceOfMove(e.skill) ?? undefined;
      byMove.set(key, { move: e.skill.name, by: e.attacker, damage: (was?.damage ?? 0) + e.damage, ...(race ? { race } : {}) });
    } else if (e.type === "effect" && e.side === "A" && !e.reflected && (e.kind === "poison" || e.kind === "bleed" || e.kind === "burn" || e.kind === "curse" || e.kind === "venom") && (e.damage ?? 0) > 0) {
      damage += e.damage!;
      const key = `|${e.kind}`, was = byMove.get(key);
      byMove.set(key, { move: TICK_NAMES[e.kind] ?? e.kind, by: "", damage: (was?.damage ?? 0) + e.damage! });
    } else if (e.type === "effect" && e.side === "B" && e.kind === "revive") rises++;
  }
  const hits = [...byMove.values()].sort((a, b) => b.damage - a.damage).slice(0, LESSON_HITS)
    .map((h) => ({ move: h.move, by: h.by, share: damage > 0 ? h.damage / damage : 0, ...(h.race ? { race: h.race } : {}) }));
  return { room, rounds, hits, rises, damage };
}

const TICK_NAMES: Record<string, string> = { poison: "Poison", bleed: "Bleeding", burn: "Burning", curse: "The curse", venom: "Venom" };
