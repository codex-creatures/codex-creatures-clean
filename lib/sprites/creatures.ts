// lib/sprites/creatures.ts
// Creature sprites, keyed by creature id. Each scannable creature, Klutz and
// the bosses have PixelLab art (lib/sprites/art.ts, see ART_SIZES); their
// grid is a single dot, as there's no older drawing to fall back on.
// Creatures without art show a rune egg instead (see EGG).

import type { Sprite } from "./pixels";
import { withArt, artFor, type Anim } from "./art";

export const CREATURE_SPRITES: Record<string, Sprite> = {};

// PixelLab art for the roster (public/sprites/creatures/<id>.png), facing
// left unless listed in FACING_RIGHT. [width, height] of each image.
const ART_SIZES: Record<string, [number, number]> = {
  // The Cyclops (dungeon 1 boss), redrawn as the Baby Cyclops' parent: body, a hand, the eye.
  cyclops: [119, 118],
  cyclops_hand: [87, 80],
  cyclops_eye: [54, 88],
  moss_wolf: [82, 65],
  amber_wasp: [62, 55],
  bellow_toad: [90, 68],
  dire_wolf: [120, 128], // the Mythiclaw (2026-11-26; it kept the old Dire Wolf's id, which saves hold)
  ironhide: [122, 87],
  cave_bat: [60, 63], // the Cave Goblin (was the Cave Bat; the id stays for old saves)
  rust_beetle: [81, 68],
  crystalback: [85, 72],
  crystal_golem: [121, 117],
  hollow_matriarch: [124, 106],
  dust_sprite: [54, 50],
  flicker_wisp: [55, 38],
  veilstalker: [85, 83],
  the_watcher: [68, 81],
  void_serpent: [110, 96],
  // Combat V2's new species (lib/creatures/rosterV2.ts).
  flame_imp: [72, 73],
  glob: [78, 63],
  dreadpox: [83, 92],
  gleamling: [52, 58],
  labyrinth_sprite: [93, 120],
  // The user's two of 2026-12-05 (art/new-creatures-2026-12-05).
  mazziki: [108, 118],
  tribal_marksman: [95, 121],
  plague_rat: [64, 59],
  rotgut_fly: [62, 62],
  deep_angler: [75, 71],
  tunnel_wyrm: [107, 108],
  thunderhead: [107, 106],
  pale_rider: [105, 123],
  rattlebones: [70, 84],
  shambler: [73, 88],
  dustwraith: [84, 86],
  mr_shadows: [89, 95],
  storm_phoenix: [105, 113],
  thicket_archer: [81, 76],
  leafblade_scout: [73, 81],
  aurelius: [124, 118],
  swamp_witch: [86, 89],
  sylvaran: [71, 94],
  // The user's picks (2026-11-26): drawn on the Pale Rider's 128px canvas, so the same detail.
  skinwing: [124, 113],
  gutsnout: [117, 93],
  grub_keeper: [111, 104],
  mole_hag: [110, 118],
  gloom_gnome: [93, 103],
  cinder_husk: [97, 112],
  troglodyte_brute: [119, 112],
  gravewarden: [115, 120],
  hexed_puppet: [67, 117],
};
// Those drawn facing right (the rest face left). (The Leafblade Scout was listed
// here by mistake: it runs leftwards, so it turned its back on its foe: the user, 2026-11-24.)
const FACING_RIGHT = new Set(["mr_shadows"]);
// Those that float rather than stand: drawn hanging in the air, bobbing.
const FLOATERS = new Set(["flicker_wisp", "dust_sprite", "the_watcher", "dustwraith", "amber_wasp", "storm_phoenix", "gleamling", "rotgut_fly", "skinwing", "hexed_puppet", "labyrinth_sprite", "mr_shadows"]);


// Shown for creatures that don't have their own sprite yet.
export const EGG: Sprite = [
  "......................",
  "......................",
  "......................",
  "......................",
  "........iiiiii........",
  ".......iIIIIIIi.......",
  "......iIIIIIIIIi......",
  ".....iIIIIgIIIIIi.....",
  ".....iIIIggIIIIIi.....",
  "....iIIIIgIgIIIIIi....",
  "....iIIIIgIIgIIIIi....",
  "....iIIIIgggIIIIIi....",
  "....iIIIIIIIIIIIIi....",
  "....iiIIIIIIIIIIii....",
  ".....iiIIIIIIIIii.....",
  "......jiiiiiiiij......",
  ".......jjjjjjjj.......",
];

// Art redrawn under the same file name gets a new address (?v=), so phones fetch it at once: they keep art they've
// already downloaded (next.config.ts), and the old picture would show until it expired. Bump a number on each redraw.
// (The Mythiclaw took the Dire Wolf's id, and phones kept showing the wolf: the user, 2026-11-26.)
export const ART_REV: Record<string, number> = { dire_wolf: 2 };
export const creatureArtSrc = (id: string) => `/sprites/creatures/${id}.png${ART_REV[id] ? `?v=${ART_REV[id]}` : ""}`;

// The creatures' walks (the two-legged ones 2026-11-29, art/walks-2026-11; the rest 2026-12-20): 8 frames side by side, each
// WALK_FRAME px square, the creature's still sitting at [x, y] in each (where the frame was padded from it).
// PixMiniMax, from the still. Played while one walks in the Labyrinth (components/WalkView3D.tsx Upright).
export const WALK_FRAME = 128;
export const CREATURE_WALKS: Record<string, [x: number, y: number]> = {
  cave_bat: [34, 63], cinder_husk: [15, 14], crystal_golem: [3, 9], dreadpox: [22, 34],
  flame_imp: [28, 53], gloom_gnome: [17, 23], gravewarden: [6, 6], grub_keeper: [8, 22],
  leafblade_scout: [27, 45], mole_hag: [9, 8], plague_rat: [32, 67], rattlebones: [29, 42],
  shambler: [27, 38], swamp_witch: [21, 37], sylvaran: [28, 32], thicket_archer: [23, 50],
  thunderhead: [10, 20], troglodyte_brute: [4, 14], veilstalker: [21, 43],
  // The user's two of 2026-12-05 (art/new-creatures-2026-12-05/walk; the stills padded by pad.mjs).
  mazziki: [10, 6], tribal_marksman: [16, 3],
  // The rest (2026-12-20; art/walks-2026-12, each checked by a second reviewer): four- and many-legged gaits, the
  // legless ones' slither or ooze, and the fliers' and floaters' flap or drift with no up-and-down of their own.
  amber_wasp: [33, 69], aurelius: [2, 6], bellow_toad: [19, 56], crystalback: [21, 52], cyclops: [4, 6],
  deep_angler: [26, 53], dire_wolf: [4, 0], dust_sprite: [37, 74], dustwraith: [22, 38], flicker_wisp: [36, 86],
  gleamling: [38, 66], glob: [25, 61], gutsnout: [5, 31], hexed_puppet: [30, 7], hollow_matriarch: [2, 18],
  ironhide: [3, 37], labyrinth_sprite: [17, 4], moss_wolf: [23, 59], mr_shadows: [19, 29], pale_rider: [11, 1],
  rotgut_fly: [33, 62], rust_beetle: [23, 56], skinwing: [2, 7], storm_phoenix: [11, 11], the_watcher: [30, 43], tunnel_wyrm: [10, 16],
  void_serpent: [9, 28],
};
// Those that walk in another pose than their art, with their walk's own standing picture (walk/<id>-still.png, one
// frame) shown when they stop: the Mythiclaw walks on all fours, drawn reared (the user, 2026-12-20).
export const WALK_STILLS = new Set(["dire_wolf"]);
// Those that rear up as a fight opens (open/<id>.png, 8 frames, the still at [x, y], the last leading into the art):
// the Mythiclaw, from all fours (art/mythiclaw-rear-2026-12). Played by components/BattleScreen.tsx (useOpening).
export const CREATURE_OPENINGS: Record<string, [x: number, y: number]> = { dire_wolf: [4, 0] };
const walkOf = (id: string): Anim | undefined => {
  const at = CREATURE_WALKS[id];
  return at && { src: `/sprites/creatures/walk/${id}.png`, frames: 8, w: WALK_FRAME, h: WALK_FRAME, x: at[0], y: at[1],
    ...(WALK_STILLS.has(id) ? { still: `/sprites/creatures/walk/${id}-still.png` } : {}) };
};
const opensOf = (id: string): Anim | undefined => {
  const at = CREATURE_OPENINGS[id];
  return at && { src: `/sprites/creatures/open/${id}.png`, frames: 8, w: WALK_FRAME, h: WALK_FRAME, x: at[0], y: at[1] };
};

// Each one's art.
for (const [id, [w, h]] of Object.entries(ART_SIZES)) {
  const walk = walkOf(id), opens = opensOf(id);
  CREATURE_SPRITES[id] = withArt(["."], { src: creatureArtSrc(id), w, h, ...(FLOATERS.has(id) ? { floats: true } : {}), ...(FACING_RIGHT.has(id) ? { faces: "right" as const } : {}), ...(walk ? { walk } : {}), ...(opens ? { opens } : {}) });
}

// Klutz (69×85, with an 8-frame walk), drawn walking right.
CREATURE_SPRITES.klutz = withArt(["."], {
  src: "/sprites/creatures/klutz.png", w: 69, h: 85, faces: "right",
  walk: { src: "/sprites/creatures/klutz-walk.png", frames: 8, w: 96, h: 96, x: 13, y: 7 },
});

// The first quest's thief.
CREATURE_SPRITES.baby_cyclops = withArt(["."], { src: "/sprites/creatures/baby_cyclops.png?v=2", w: 74, h: 87 }); // (with his club since 2026-11-20; with the box before: art/cyclops-club/)

// The Hydra (the Deep Labyrinth's boss): one body with three heads, drawn
// whole (192×160) once for each mix of heads cut off. hydraSprite(down):
// down[i] for each head left to right (Spitter, Hex, Fang); the file name
// marks each cut head with a 1 (public/sprites/creatures/hydra).
export const HYDRA_HEADS = ["hydra_spitter", "hydra_hex", "hydra_fang"] as const;
const HYDRA_SPRITES = new Map<string, Sprite>();
export function hydraSprite(down: readonly boolean[] = []): Sprite {
  const key = HYDRA_HEADS.map((_, i) => (down[i] ? "1" : "0")).join("");
  if (!HYDRA_SPRITES.has(key)) HYDRA_SPRITES.set(key, withArt(["."], { src: `/sprites/creatures/hydra/hydra-${key}.png`, w: 192, h: 160 }));
  return HYDRA_SPRITES.get(key)!;
}
// (Each head on its own, as in a list of the boss's parts: the whole Hydra.)
for (const id of HYDRA_HEADS) CREATURE_SPRITES[id] = hydraSprite();
// (The whole beast, as its boss room names it: waiting at the top of a walked Deep Labyrinth.)
CREATURE_SPRITES.hydra = hydraSprite();

// Seen from behind, for your side of a fight (public/sprites/creatures/back,
// trimmed): three-quarter from behind, over the right shoulder, as it faces the foe. Only the
// user's approved ones; the rest show their usual art, mirrored. They're drawn looking away
// towards the foe, so count as facing right. (Redone 2026-11-27: art/back-views-2026-11.)
const BACK_SIZES: Record<string, [number, number]> = {
  amber_wasp: [55, 54], aurelius: [106, 124], bellow_toad: [83, 70], cave_bat: [54, 61],
  cinder_husk: [84, 115], crystal_golem: [118, 115], crystalback: [73, 74], deep_angler: [73, 69],
  dire_wolf: [106, 133], dreadpox: [82, 89], dust_sprite: [48, 50], dustwraith: [71, 82], flame_imp: [69, 73],
  flicker_wisp: [64, 41], gleamling: [56, 55], glob: [75, 62], gloom_gnome: [91, 102], gravewarden: [116, 120],
  grub_keeper: [111, 104], gutsnout: [100, 109], hexed_puppet: [67, 118], hollow_matriarch: [123, 105],
  ironhide: [119, 85], klutz: [85, 86], labyrinth_sprite: [99, 121], leafblade_scout: [48, 82], mazziki: [94, 117],
  mole_hag: [100, 117], moss_wolf: [62, 69], mr_shadows: [84, 94], pale_rider: [85, 127], plague_rat: [41, 69],
  rattlebones: [64, 88], rotgut_fly: [50, 73], rust_beetle: [84, 71], shambler: [51, 90], skinwing: [124, 110],
  storm_phoenix: [92, 121], swamp_witch: [85, 89], sylvaran: [69, 100], the_watcher: [65, 76],
  thicket_archer: [74, 76], thunderhead: [104, 105], tribal_marksman: [93, 122], troglodyte_brute: [115, 120], tunnel_wyrm: [106, 108],
  veilstalker: [74, 86], void_serpent: [111, 97],
};
export const BACK_SPRITES: Record<string, Sprite> = {};
for (const [id, [w, h]] of Object.entries(BACK_SIZES)) {
  const front = CREATURE_SPRITES[id];
  BACK_SPRITES[id] = withArt([...(front ?? EGG)], { src: `/sprites/creatures/back/${id}.png${ART_REV[id] ? `?v=${ART_REV[id]}` : ""}`, w, h, faces: "right", ...(front && artFor(front)?.floats ? { floats: true } : {}) });
}

// The sprite a creature shows in a fight: from behind on your side when it has one.
export const fightSprite = (id: string, yours: boolean): Sprite | undefined =>
  (yours ? BACK_SPRITES[id] : undefined) ?? CREATURE_SPRITES[id];

// The Minotaur (its own labyrinth's boss; the user's pick of the samples, 2026-11-21: art/minotaur-samples/minotaur-1.png, trimmed).
export const MINOTAUR_ART = "/sprites/creatures/minotaur.png";
CREATURE_SPRITES.minotaur = withArt(["."], { src: MINOTAUR_ART, w: 116, h: 118 });
// The Brood Mother and her spiderlings (the Abyss's boss; the user's pick of the samples, 2026-12-09: art/broodmother-samples
// mother-1.png and brood-1.png, trimmed).
CREATURE_SPRITES.brood_mother = withArt(["."], { src: "/sprites/creatures/brood_mother.png", w: 147, h: 119 });
CREATURE_SPRITES.brood_spiderling = withArt(["."], { src: "/sprites/creatures/brood_spiderling.png", w: 60, h: 57 });
