// lib/creatures/bosses.ts
// Dungeon bosses as teams of fighters. Their numbers live here as the
// boss's natural "gear" (their proficiencies are 0, so these are exact).
// How they behave and change phase: lib/combat/bossAi.ts.

import { CREATURE_BY_ID } from "./creatureData";
import { buildFighter } from "../combat/loadout";
import { combatRules, type Fighter } from "../combat/engine";
import { foeToStatModel, STAT_TUNING } from "../combat/statModel";
import { REF_LEVEL } from "./levels";
import type { BossKind } from "../combat/bossAi";

type Stats = Record<string, number>;
type Part = {
  id: string; name: string; label: string; weapon: Stats; armor: Stats; stance?: Fighter["stance"];
  weaponName: string; armorName: string; // shown where your creatures show their gear
  weakTo?: Fighter["cls"]; // its weak spot (Fighter.weakTo)
  minion?: true;           // not made tougher by BOSS_TOUGHER's HP (the Brood Mother's spiderlings)
};

// Team order matters (see CYCLOPS in bossAi.ts): body, hand, hand, eye.
// Armour is on the full-set scale (defence counts at a third: ARMOR_DEFENCE_WEIGHT).
export const CYCLOPS_PARTS: Part[] = [
  { id: "cyclops", name: "Cyclops", label: "Boss · Melee Tank", weaponName: "Tree-trunk club", armorName: "Stone-hard hide",
    weapon: { melee: 28, magic: 22 }, armor: { mDef: 114, rDef: 54, magDef: 54, agility: 78 } },
  { id: "cyclops_hand", name: "Left Hand", label: "Boss · Skirmisher", weaponName: "Hooked nails", armorName: "Calloused skin",
    weapon: { melee: 22 }, armor: { mDef: 60, rDef: 42, magDef: 42, agility: 180 } },
  { id: "cyclops_hand", name: "Right Hand", label: "Boss · Skirmisher", weaponName: "Hooked nails", armorName: "Calloused skin",
    weapon: { melee: 22 }, armor: { mDef: 60, rDef: 42, magDef: 42, agility: 180 } },
  { id: "cyclops_eye", name: "Eye", label: "Boss · Floating Caster", weaponName: "Its own glare", armorName: "Glassy lens",
    weapon: { magic: 26 }, armor: { mDef: 108, rDef: 54, magDef: 72, agility: 132 }, stance: "float" },
];

// The Hydra (the Deep Labyrinth's boss; see HYDRA in bossAi.ts): its three
// heads, left to right. Every head has the same defences, and each takes
// WEAK_SPOT damage from the style that beat its own in the old triangle
// (magic beats melee, melee beats ranged, ranged beats magic); nothing is
// resisted (the user, 2026-10-30). 🧪 Claude's numbers, set against the
// Warden's pack they replaced. The order matches its
// art (the user, 2026-11-04): the Spitter on the left, the Hex in the middle,
// the Fang on the right.
export const HYDRA_PARTS: Part[] = [
  { id: "hydra_spitter", name: "Spitter Head", label: "Boss · Ranged", weaponName: "Acid glands", armorName: "Scaled neck",
    weapon: { ranged: 38 }, armor: { mDef: 70, rDef: 70, magDef: 70, agility: 95 }, weakTo: "melee" },
  { id: "hydra_hex", name: "Hex Head", label: "Boss · Magic", weaponName: "Glowing eyes", armorName: "Scaled neck",
    weapon: { magic: 38 }, armor: { mDef: 70, rDef: 70, magDef: 70, agility: 80 }, weakTo: "ranged" },
  { id: "hydra_fang", name: "Fang Head", label: "Boss · Melee", weaponName: "Hooked fangs", armorName: "Scaled neck",
    weapon: { melee: 40 }, armor: { mDef: 70, rDef: 70, magDef: 70, agility: 85 }, weakTo: "magic" },
];

// The Minotaur (its own labyrinth's boss, between the Hydra and the Abyss; see
// MINOTAUR in bossAi.ts): one fighter, built to outlast five. 🧪 Claude's numbers,
// by sim (docs/design/labyrinth.md).
export const MINOTAUR_PARTS: Part[] = [
  { id: "minotaur", name: "Minotaur", label: "Boss · Melee Brute", weaponName: "Great labrys", armorName: "Bull hide",
    weapon: { melee: 42 }, armor: { mDef: 96, rDef: 84, magDef: 72, agility: 90 } },
];

// How much tougher than their parts above each boss fights (the user, 2026-12-02: "make the bosses much
// harder… because how much loot they provide, that should be the true test"; a Lv 21 Pale Rider alone was
// one-shotting the Hydra, and the Minotaur hit like a Nibble). hp multiplies every part's HP; damage, every
// hit it lands. 🧪 to play-test: 1 and 1 is the bosses as they were. Only their damage is up (the user,
// 2026-12-02): the Minotaur's HP was raised before and Cleanse makes big damage hard, and the Hydra should be
// something of a damage race; the Cyclops is balanced as it is. Sims (tests/bossSim.test.ts, a Lv 21 Legendary and two Epics in Epic gear, the
// hard AI; 20 to 25 fights each), the party's wins at 1× / 1.25× / 1.5× / 2× both: the Hydra 92% / 48% /
// 24% / 0%, the Minotaur (five of them) 70% / 50% / 20% / 0%. (1.5× damage alone: 60% at both.)
// The Brood Mother (the Abyss's boss; see BROOD in bossAi.ts): her, then her four spiderling slots, hatched as she fights.
// 🧪 Claude's numbers, by sim (docs/design/labyrinth.md): she's built like the Minotaur, her spiderlings quick and brittle.
const SPIDERLING: Part = { id: "brood_spiderling", name: "Spiderling", label: "Brood · Biter", weaponName: "Tiny fangs", armorName: "Soft shell",
  weapon: { melee: 10 }, armor: { mDef: 40, rDef: 40, magDef: 40, agility: 150 }, minion: true };
export const BROOD_PARTS: Part[] = [
  { id: "brood_mother", name: "Brood Mother", label: "Boss · Melee Brute", weaponName: "Venom fangs", armorName: "Chitin plate",
    weapon: { melee: 40 }, armor: { mDef: 90, rDef: 90, magDef: 80, agility: 85 } },
  SPIDERLING, SPIDERLING, SPIDERLING, SPIDERLING, SPIDERLING, SPIDERLING, // (six out at once: the user, 2026-12-10)
];

export const BOSS_TOUGHER: Record<BossKind, { hp: number; damage: number }> = {
  cyclops:  { hp: 1, damage: 1 },
  hydra:    { hp: 1, damage: 1.5 },
  minotaur: { hp: 1, damage: 1.5 },
  broodmother: { hp: 1, damage: 1 }, // (the user: "a lot of HP": her build has the most of any boss, 1,878 at Lv 26 to the Minotaur's 1,543, and her brood can grow her +50%; ×2 won no fights in sims, 2026-12-09)
};

// The parts of each boss, in team order.
export const BOSS_PARTS_OF: Record<BossKind, Part[]> = { cyclops: CYCLOPS_PARTS, hydra: HYDRA_PARTS, minotaur: MINOTAUR_PARTS, broodmother: BROOD_PARTS };

// The Brood Mother grown by her brood's bites in the Abyss (lib/dungeon/run.ts broodGrowth): her max HP (and HP) up by
// `share`; her spiderlings as they were. Any other boss as it is.
export function broodGrown(team: Fighter[], kind: BossKind, share: number): Fighter[] {
  if (kind !== "broodmother" || share <= 0) return team;
  return team.map((f, i) => {
    if (i !== 0) return f;
    const hp = Math.round(f.maxHp * (1 + share));
    return { ...f, hp, maxHp: hp, hpMult: (f.hpMult ?? 1) * (1 + share) };
  });
}

// level: how strong it is (the Labyrinth's CYCLOPS_LEVEL; missing = REF_LEVEL). tougher: BOSS_TOUGHER's (a sim's own to compare).
export function bossTeam(kind: BossKind, level?: number, tougher = BOSS_TOUGHER[kind]): Fighter[] {
  return BOSS_PARTS_OF[kind].map((p) => {
    // (🧪 New stats: the boss under the locked-identity model too, its gear read as Legendary, a few levels up: STAT_TUNING.bossLevels.)
    const model = !!combatRules().divideK, lvl = model ? (level ?? REF_LEVEL) + (STAT_TUNING.bossLevels[kind] ?? 0) : level;
    const f0 = buildFighter(CREATURE_BY_ID[p.id], p.weapon, p.armor, undefined, undefined, undefined, undefined, lvl);
    // (Past Lv 50 too: buildFighter stops at 50, so its level is put back for the screen and the level scale.)
    const f = model ? { ...foeToStatModel(f0, CREATURE_BY_ID[p.id], lvl ?? REF_LEVEL, undefined, { stats: p.weapon }, { stats: p.armor }), level: lvl } : f0;
    // (and under the model its own HP × STAT_TUNING.bossHp, if any: not its brood's)
    const hpMul = p.minion ? 1 : tougher.hp * (model ? STAT_TUNING.bossHp[kind] ?? 1 : 1), hp = Math.round(f.maxHp * hpMul);
    // (every move its species has, past the 4 slots: the Cyclops's and the Minotaur's 5, with Cleanse; each hit × its damage)
    const skills = CREATURE_BY_ID[p.id].skills.map((s) => (tougher.damage === 1 || s.damage <= 0 ? s : { ...s, mult: (s.mult ?? 1) * tougher.damage }));
    return { ...f, name: p.name, stance: p.stance ?? "neutral", ...(p.weakTo ? { weakTo: p.weakTo } : {}), skills,
      ...(hpMul === 1 ? {} : { hp, maxHp: hp, hpMult: (f.hpMult ?? 1) * hpMul }) };
  });
}
