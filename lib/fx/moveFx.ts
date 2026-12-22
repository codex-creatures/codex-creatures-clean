// lib/fx/moveFx.ts — which attack effect each move plays in a fight, its colour and size: the user's approved
// move effect map (2026-12-02). The effects are PixelLab game packs in public/sprites/fx/<name>/ (frames in
// clips.json, from scripts/fx-clips.mjs; shown in /lab/fx). Most are pale bone, tinted per move; a few keep
// their own colours. A move missing here plays its style's effect, so new moves always show something.

import CLIPS from "./clips.json";
import type { CombatClass } from "@/lib/creatures/creatureData";

export type FxName = keyof typeof CLIPS;
export type FxClip = { src: string; w: number; h: number; cols: number; frames: number; start: number; ox: number; oy: number };
export type FxPack = { fps: number; loop: boolean; whole: FxClip; projectile?: FxClip; impacts?: FxClip[]; line?: FxClip };
export const FX_PACKS = CLIPS as Record<FxName, FxPack>;

// How each effect plays. hit: on the target. self: on the one using the move. fly: its projectile flies from the
// attacker to the target, then its impacts play there (lob: in an arc). beam: its line stretched from the
// attacker to the target. drain: on the target, streaming off toward the attacker. ground: lies under a side
// while it lasts (loops).
export type FxMode = "hit" | "self" | "fly" | "lob" | "beam" | "drain" | "ground";
export const FX_MODE: Record<FxName, FxMode> = {
  slash: "hit", bite: "hit", claw: "hit", smash: "hit", stab: "hit", burst: "hit", hex: "hit", crack: "hit",
  stalactite: "hit", volley: "hit", caltrops: "hit", shove: "hit", scream: "hit", snare: "hit", lightning: "hit",
  shot: "fly", orb: "fly", spit: "fly", lob: "lob", beam: "beam", drain: "drain",
  aura: "self", guard: "self", shimmer: "self", poof: "self", wash: "self", blood_drip: "self", flames: "self",
  cloud: "ground", cloud_toxic: "ground", blood_pool: "ground",
  // The Brood Mother's (approved by the user, 2026-12-10).
  web_snare: "hit", spread_silk: "self", hatch_brood: "self", silk_floor: "ground",
};

// The colours, laid over the pale art by multiply (so the shading stays). Toxic is purple, as on the toxic move
// tablets (lib/sprites/moveSlab.ts). "own": the effect keeps its own colours (fire, water, smoke, blood).
export type FxTint = "plain" | "fire" | "frost" | "storm" | "toxic" | "ghost" | "holy" | "blood" | "nature" | "own";
export const FX_TINT: Record<FxTint, string | null> = {
  plain: null, own: null, fire: "#ff7a2a", frost: "#8fd3ff", storm: "#ffe35a", toxic: "#a070e0",
  ghost: "#8fe0c0", holy: "#ffd257", blood: "#e0383e", nature: "#6fcf5a",
};
// "Small", "Bigger" and "Biggest" on the map: the same art drawn smaller or larger.
export const FX_SIZE = { small: 0.75, big: 1.25, biggest: 1.5 } as const;

// then: a second effect straight after (on itself, or on the target), e.g. Vampiric Bite's drain.
export type MoveFx = { fx: FxName; tint: FxTint; size?: number; then?: { fx: FxName; tint: FxTint; on: "self" | "target"; size?: number } };
const m = (fx: FxName, tint: FxTint = "plain", size?: number, then?: MoveFx["then"]): MoveFx => ({ fx, tint, ...(size ? { size } : {}), ...(then ? { then } : {}) });
const { small, big, biggest } = FX_SIZE;

export const MOVE_FX: Record<string, MoveFx> = {
  // Core moves (every creature).
  Strike: m("smash", "plain", small), Smash: m("smash"), Rush: m("stab"),
  Shot: m("shot"), "Power Shot": m("shot", "plain", big), Quickshot: m("shot"),
  Zap: m("orb"), Blast: m("burst"), Blink: m("orb"),
  // Race moves.
  Pounce: m("claw"), "Rabid Bite": m("bite", "toxic"), Mirage: m("shimmer", "holy"), Corpsify: m("aura", "ghost"),
  Bombard: m("volley"), Erupt: m("burst", "fire"),
  // The user's 2026-12-05 codexes (drafts: the nearest of the approved effects, to review in /lab/fx).
  "Reckless Swing": m("slash", "plain", big), Barrage: m("volley", "plain", small), "Hunter's Mark": m("hex", "nature"),
  "Hail of Blades": m("slash", "holy"), Roar: m("scream"), "Ice Spike": m("stalactite", "frost"), Reflect: m("shimmer", "holy"),
  "Sun Blaze": m("burst", "fire", biggest), "Frost Armour": m("guard", "frost"), "Soul Swap": m("drain", "ghost", undefined, { fx: "aura", tint: "ghost", on: "self" }),
  Backstab: m("stab"), "Brittle Snap": m("crack", "frost"),
  // The user's 2026-12-13 codexes (drafts from the approved effects, to review in /lab/fx).
  Bloodthirst: m("bite", "blood"), "Life Swap": m("drain", "holy", undefined, { fx: "aura", tint: "holy", on: "self" }),
  "Smell Weakness": m("hex", "nature", small), Substitute: m("poof", "own"), Copycat: m("shimmer", "plain"),
  Cull: m("slash", "blood"), "Crystal Focus": m("aura", "frost"),
  // The user's 2026-12-22 codexes (drafts from the approved effects, to review in /lab/fx).
  "Fire Bolt": m("orb", "fire"), "Judo Throw": m("smash"), "Mud Bolt": m("lob", "nature"), "Bone Boomerang": m("lob"),
  "Conjure Cave-in": m("stalactite"), "Bone-barb Harpoon": m("shot", "plain", big), "Jungle Echo": m("scream", "nature"),
  "Venom Strike": m("orb", "toxic"), Toxbomb: m("lob", "toxic"), Judgement: m("smash", "plain", big), Countdown: m("hex", "ghost"),
  // Codexes: melee.
  Claw: m("claw"), "Cursed Claw": m("claw", "ghost"), Haemorrhage: m("claw", "blood"),
  "Vampiric Bite": m("bite", "blood", undefined, { fx: "drain", tint: "blood", on: "target" }),
  Nibble: m("bite", "plain", small), Feast: m("bite", "blood"),
  Whiplash: m("slash"), Ambush: m("slash"), "Leg Sweep": m("slash"), "Spirit Blade": m("slash", "holy"),
  Cripple: m("smash"), Headbutt: m("smash"), Slap: m("smash", "plain", small), Bounce: m("smash", "plain", small),
  "Mega Smash": m("smash", "plain", biggest), "Horn Rush": m("stab"), Implode: m("burst", "toxic"), Fissure: m("crack"),
  // Codexes: ranged.
  "Razor Arrows": m("shot"), "Obsidian Arrows": m("shot"), "Pin Down": m("shot"), "Crippling Shot": m("shot"),
  "Bolas Shot": m("shot"), "Bone Javelin": m("shot", "plain", big), "Blessed Bolt": m("shot", "holy"),
  "Poison Dart": m("shot", "toxic"), "Rock Toss": m("lob"), Stalactite: m("stalactite"),
  "Septic Shock": m("spit", "toxic"), "Flame Spit": m("spit", "fire"), "Leaching Vines": m("drain", "nature"), Impale: m("crack"),
  // Codexes: magic and utility.
  Smite: m("burst", "holy"), Emulate: m("burst", "fire"), "Force Push": m("shove"),
  "Voltage Surge": m("lightning", "storm", undefined, { fx: "aura", tint: "storm", on: "self" }),
  "Soul Snatch": m("drain", "ghost"), "Dark Seal": m("snare", "ghost"), "Haunting Scream": m("scream", "ghost"),
  Enfeeble: m("hex", "ghost"), Curse: m("hex", "ghost"), "Hobble Hex": m("hex"), "Nullifying Voice": m("scream", "holy"),
  "Corrosive Soak": m("spit", "toxic"), "Choking Smog": m("cloud_toxic", "own"), "Smoke Bomb": m("poof", "own"),
  "Blood Sacrifice": m("blood_drip", "own"), Caltrops: m("caltrops"),
  Meditate: m("aura"), Brace: m("guard"), "Lick Wounds": m("aura"), "Healing Blessing": m("aura", "holy"),
  "Divine Strength": m("aura", "holy"), "Arcane Channel": m("aura", "holy"), "Sureshot Blessing": m("aura", "holy"),
  "Crystal Armour": m("guard", "frost"), "Cleansing Water": m("wash", "own"), "Flame Body": m("flames", "own"),
  // Boss moves.
  "Club Smash": m("smash"), Backhand: m("smash", "plain", small), "Crushing Grip": m("smash"), Kick: m("smash"),
  Stomp: m("crack"), "Claw Rake": m("claw"), Snap: m("bite"), "Rending Bite": m("bite", "blood"),
  "Horn Jab": m("stab"), "Horn Charge": m("stab", "plain", biggest), "Labrys Cleave": m("slash"),
  Laser: m("beam"), "Eye Laser": m("beam", "fire"), "Searing Beam": m("beam", "fire", big),
  "Hex Bolt": m("orb", "ghost"), "Withering Curse": m("hex", "ghost"),
  "Acid Spit": m("spit", "toxic"), "Acid Torrent": m("spit", "toxic", big), "Toxic Breath": m("cloud_toxic", "own"),
  "Water Body": m("wash", "own"), Cleanse: m("aura"),
  "Venom Bite": m("bite", "toxic"), "Web Snare": m("web_snare"), "Leg Strike": m("stab"), "Hatch Brood": m("hatch_brood", "own"), "Spread Silk": m("spread_silk"), "Brood Bite": m("bite", "plain", small),
};

// A style's own effect, for a move not on the map.
export const STYLE_FX: Record<CombatClass, MoveFx> = { melee: m("smash"), ranged: m("shot"), magic: m("orb") };

export const moveFx = (move: { name: string; type: CombatClass }): MoveFx => MOVE_FX[move.name] ?? STYLE_FX[move.type];

// What lies under a side while it lasts (lib/combat/battle.ts ground effects): a poison cloud is the toxic
// cloud, Blood Sacrifice's pool and Haemorrhage's blood the blood pool (caltrops draw their own spikes).
export const GROUND_FX: Partial<Record<"cloud" | "blood" | "gore" | "silk", FxName>> = { cloud: "cloud_toxic", blood: "blood_pool", gore: "blood_pool", silk: "silk_floor" };

// How long an effect takes to play, in ms (a ground effect: one loop). A travelling one: its flight, then its
// impacts. The battle waits this long on the step, so effects play one at a time, in the order they happen.
export const FLIGHT_MS = 280;
export const LOB_MS = 460;
const clipMs = (c: FxClip, fps: number) => ((c.start + c.frames) / fps) * 1000;
export function fxMs(name: FxName): number {
  const p = FX_PACKS[name];
  const mode = FX_MODE[name];
  if ((mode === "fly" || mode === "lob") && p.impacts?.length) {
    const first = Math.min(...p.impacts.map((c) => c.start));
    return (mode === "lob" ? LOB_MS : FLIGHT_MS) + Math.max(...p.impacts.map((c) => clipMs({ ...c, start: c.start - first }, p.fps)));
  }
  if (mode === "beam" && p.line) return Math.max(clipMs(p.line, p.fps), ...(p.impacts ?? []).map((c) => clipMs(c, p.fps)));
  return clipMs(p.whole, p.fps);
}
// When a move's effect reaches its target (ms into the step): the target flinches then, not before.
export const HIT_MS = 120;
export function fxHitMs(name: FxName): number {
  const mode = FX_MODE[name];
  return mode === "fly" ? FLIGHT_MS : mode === "lob" ? LOB_MS : mode === "self" || mode === "ground" ? 0 : HIT_MS;
}
// A hit that sets a poison cloud alight (Flame Spit, Emulate: the attack event's ignited): once it lands, flames
// rise where the target stands, so it's plain the fire (not just the shot) is what hurts.
export const IGNITE_THEN: NonNullable<MoveFx["then"]> = { fx: "flames", tint: "own", on: "target", size: big };
export const withIgnite = (f: MoveFx, ignited?: boolean): MoveFx => (ignited ? { ...f, then: IGNITE_THEN } : f);
// A move's whole show: its effect and any second one after it.
export const moveFxMs = (f: MoveFx) => fxMs(f.fx) + (f.then ? fxMs(f.then.fx) : 0);
