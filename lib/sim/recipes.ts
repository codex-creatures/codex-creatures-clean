// lib/sim/recipes.ts — combos to test head on (docs/ai-sim-plan.md: "real synergies, not random teams"). Each is
// two parts; the sim plays the same team four ways (both parts, either, neither: those slots get the creature's next
// best moves), so a combo's worth is what it does beyond its parts'. solo: both parts on one creature.

import type { Skill } from "../creatures/creatureData";
import { isUtility } from "../creatures/creatureData";

export type Recipe = { id: string; solo?: boolean; a: (m: Skill) => boolean; b: (m: Skill) => boolean };
const kind = (...ks: string[]) => (m: Skill) => !!m.effect && ks.includes(m.effect.kind);
const named = (...ns: string[]) => (m: Skill) => ns.includes(m.name);
export const RECIPES: Recipe[] = [
  { id: "Pin a foe + a wound-up big hit", a: kind("seal"), b: kind("charge") },
  { id: "Pin a foe + poison cloud", a: kind("seal"), b: kind("cloud") },
  { id: "Poison cloud + Emulate sets it alight", a: kind("cloud", "implode"), b: kind("ignite") },
  { id: "Bleed or blood + Septic Shock", a: kind("bleed", "gore", "blood"), b: kind("septic") },
  { id: "Haemorrhage + poison or venom", a: kind("gore"), b: kind("venom", "poison", "cloud") },
  { id: "Hunter's Mark + Humanoid hits", a: kind("mark"), b: (m) => m.race === "humanoid" && !isUtility(m) },
  { id: "Brittle Snap + a big melee hit", a: kind("brittle"), b: named("Mega Smash", "Headbutt", "Reckless Swing") },
  { id: "Corrosive Soak + many small hits", a: kind("soak"), b: kind("multihit") },
  { id: "Caltrops + Backstab or a forced swap", a: kind("caltrops"), b: named("Backstab", "Haunting Scream") },
  { id: "Smoke Bomb or Bounce + a self-buffing attacker", a: kind("smoke", "bounce"), b: kind("empower", "surge") },
  { id: "Solo: attack blessing + many small hits", solo: true, a: kind("empower"), b: kind("multihit") },
  { id: "Solo: attack blessing + lifesteal", solo: true, a: kind("empower"), b: kind("lifesteal") },
  { id: "Solo tank: venom or poison + a heal", solo: true, a: kind("venom", "poison", "bleed"), b: kind("lick", "blessing") },
  { id: "Solo: Whiplash + Horn Rush", solo: true, a: kind("agility"), b: kind("agilstrike") },
];
