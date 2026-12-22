// lib/creatures/moveAbility.ts
// A move's ability in a word or two, for the codex snapshot (components/CodexMove.tsx;
// the user, 2026-11-13: a basic visual snapshot, the details behind its "?").
// Every effect kind needs a name here (the type checks it).

import type { MoveEffect, Skill } from "./creatureData";

const ABILITY: Record<MoveEffect["kind"], string> = {
  cripple: "Cripple", dash: "Haste", precise: "Precise", quick: "Strikes first",
  pounce: "Pounce", venom: "Venom", mirage: "Dodge", corpsify: "Rise again", barrage: "Hits every foe",
  seal: "No escape", meditate: "Energy", blessing: "Heal", soak: "Defence down", brace: "Block",
  empower: "Attack up", blood: "Blood pool",
  agility: "Agility up", weaken: "Attack down", smoke: "Hit and swap", lifesteal: "Life steal",
  chain: "Builds up", ward: "Status immunity", bleed: "Bleed", caltrops: "Caltrops", cleanse: "Cleanse",
  septic: "Bleed combo", execute: "Finisher", cloud: "Poison cloud", ignite: "Ignite cloud", forcepush: "Clears hazards",
  ambush: "Ambush", surge: "Magic up", poison: "Poison", implode: "Self-destruct", flamebody: "Burn attackers",
  gore: "Toxic weakness", recoil: "Recoil", slap: "Wipe buffs", charge: "Wind-up",
  burn: "Burn", fright: "Fear", bounce: "Hit and swap", curse: "Curse", sweep: "Knock aside",
  agilstrike: "Agility hit", slow: "Slow", spiritblade: "Pierces HP", feast: "Feast", lick: "Heal",
  reckless: "Risky hit", multihit: "Many hits", mark: "Mark", reflect: "Reflect", frostarmour: "Frost guard",
  soulswap: "Soul swap", backstab: "Backstab", brittle: "Brittle",
  bloodthirst: "Strikes the next", lifeswap: "Life swap", sniff: "Find weakness", substitute: "Pass buffs on", copycat: "Copy buffs",
  cull: "Kills feed it", focus: "More hits",
  judo: "Throw out", boomerang: "Lands later", harpoon: "Drag in", toxbomb: "Hits every foe", countdown: "Countdown",
};

// Its ability (a few kinds read differently by what they do), or none for a core move's plain hit.
// A plain move this strong or more reads "Big hit" (Big moves folded the old multipliers into power, 2026-12-12: Bone Javelin
// 75, Stalactite 115; the heavy core moves are 55).
export const BIG_HIT_POWER = 70;
export function abilityOf(m: Skill): string | undefined {
  const fx = m.effect;
  if (!fx) return (m.mult && m.mult > 1) || m.damage >= BIG_HIT_POWER ? "Big hit" : m.codexRarity ? "Plain hit" : undefined;
  if (fx.kind === "weaken" && fx.forceSwap) return "Scare off";
  if (fx.kind === "charge" && fx.kill) return "Deadly charge";
  return ABILITY[fx.kind];
}
