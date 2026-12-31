// lib/render3d/props3d.ts — 🧪 drafts of more things built in 3D, after the chest (chest3d.ts), for
// /lab/chest (the user, 2026-11-11): a library's bookcase and a stash's sack. Nothing in the game
// uses them yet. Units as chest3d.ts: x across, y up, z towards you; standing on y = 0, centred.

import { ART_PER_U, ART_PITCH } from "./chest3d";

// ── The bookcase: one box with PixelLab's flat faces, drawn square on screen at 48 a unit (as the
// chest's), so its size comes from the pictures: 1.25 wide, 2 tall, 0.5 deep. As tall as you look (the
// user, 2026-11-11: "at least our character high"): your sprite is drawn stretched to stand up, so on
// screen you're as tall as a thing about 2 units high, nearly a wall (the object's 1.4 is shorter).
export const BOOKCASE_V = 2; // (a new address when a picture changes: browsers keep sprites up to an hour)
export const BOOKCASE_FACES = {
  front: { src: `/sprites/props/bookcase3d/front.png?v=${BOOKCASE_V}`, w: 60, h: 48 },
  side: { src: `/sprites/props/bookcase3d/side.png?v=${BOOKCASE_V}`, w: 24, h: 48 },
  top: { src: `/sprites/props/bookcase3d/top.png?v=${BOOKCASE_V}`, w: 60, h: 21 },
};
// A broken one (the user, 2026-11-11: some of a library's bookcases, for variety): the same box and sides,
// its front broken (sagging shelves, books spilled), 54 × 44 (so a little smaller than a whole one).
export const BROKEN_BOOKCASE_FACES = {
  front: { src: `/sprites/props/bookcase3d/broken-front.png?v=1`, w: 54, h: 44 },
  side: BOOKCASE_FACES.side,
  top: BOOKCASE_FACES.top,
};
// Which of a library's bookcases are broken: about half, fixed for each by its id, so it never changes.
export function bookcaseBroken(id: string): boolean {
  let h = 0;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return ((h >>> 0) % 2) === 0;
}
export type BookcaseFaces = { front: { src: string; w: number; h: number }; side: { src: string; w: number; h: number }; top: { src: string; w: number; h: number } };
export function bookcaseArt(F: BookcaseFaces = BOOKCASE_FACES) {
  const up = ART_PER_U * Math.cos(ART_PITCH), flat = ART_PER_U * Math.sin(ART_PITCH);
  return { width: F.front.w / ART_PER_U, height: F.front.h / up, depth: F.top.h / flat };
}

// ── The sack: a bag's outline (radius, height) turned round its middle, with few sides so it stays
// chunky, like pixel art; a rope tied round its neck. 0.6 tall, as the object is.
export const SACK_SIDES = 8;       // 🧪 faces round it
export const SACK_TALL = 0.6;
export const SACK_V = 1;
export const SACK_CLOTH = { src: `/sprites/props/sack3d/burlap.png?v=${SACK_V}`, w: 48, h: 48 };
// From the bottom up: the base, the belly, in to the neck where it's tied, and the tuft above the tie.
const SACK_OUTLINE: [number, number][] = [
  [0, 0], [0.2, 0.005], [0.3, 0.08], [0.33, 0.2], [0.31, 0.31], [0.24, 0.4], [0.13, 0.46],
  [0.07, 0.49], [0.08, 0.52], [0.13, 0.57], [0.1, 0.6], [0, 0.59],
];
export const SACK_NECK = { y: 0.49, r: 0.075, rope: 0.022 }; // where the rope's tied, and its thickness
export const sackOutline = (): [number, number][] => SACK_OUTLINE.map(([r, y]) => [r, y]);

// The money stash's sack (the user, 2026-11-23: "the red with gold one", in 3D): the same sack in wine-red
// cloth (PixelLab: the burlap redyed), tied with a gold cord, a few gold coins on the floor at its foot, and,
// once it's open, a heap of them in its mouth.
export const MONEY_CLOTH = { src: "/sprites/props/sack3d/wine.png?v=1", w: 48, h: 48 };
export const MONEY_CORD = "#d9a92e";
export const MONEY_COIN = { r: 0.04, thick: 0.014, sides: 8, colour: "#f2c14a" };
// Coins by its foot: [x, z, lift, tilt] from its middle (a tilted one leans on the one under it).
export const MONEY_SPILL: [number, number, number, number][] = [[0.3, 0.2, 0, 0], [0.37, 0.13, 0, 0], [0.33, 0.165, 0.014, 0.35], [-0.31, 0.19, 0, 0], [0.12, 0.34, 0, 0]];
// The heap in its open mouth: a low mound at the neck, and a couple of coins on top of it.
export const MONEY_HEAP = { y: 0.5, r: 0.095, tall: 0.05 };

// Opened, the sack's neck is untied: the outline stops at the neck and flares a little into an open
// mouth (no tuft, no rope), so you can see it's been gone through, as the flat open picture showed.
const SACK_OPEN_OUTLINE: [number, number][] = [...SACK_OUTLINE.slice(0, 8), [0.11, 0.53], [0.13, 0.55]];
export const sackOpenOutline = (): [number, number][] => SACK_OPEN_OUTLINE.map(([r, y]) => [r, y]);

// ── The rickety table (world version 12, the user, 2026-11-11): a top slab on four legs, PixelLab's
// faces as the chest's (48 a unit, square on screen), as big as the chest (1.25 × 0.79 u: room on top
// for a candle and the deck), in the dungeon's palette and styled on the chest's faces. The front picture
// is the whole table seen from the front (the 2D view's picture of it): its edge band is the slab's front
// and sides, a front leg's column every leg, and what's below the slab (the cross brace, see-through
// between) stands between the front legs and the back ones. The deck of cards lies on top, face down,
// to one side, a candle (if there is one) to the other.
export const TABLE_V = 2;
export const TABLE_FACES = {
  front: { src: `/sprites/props/table3d/front.png?v=${TABLE_V}`, w: 60, h: 20, edge: [0, 5], leg: { x: [2, 8], y: [5, 20] }, across: [0, 60] },
  top: { src: `/sprites/props/table3d/top.png?v=${TABLE_V}`, w: 60, h: 33 },
  deck: { src: `/sprites/props/table3d/deck.png?v=${TABLE_V}`, w: 16, h: 20 },
};
export const DECK_TALL = 0.05; // u: the deck's thickness
export const LEG_IN = 2 / ART_PER_U; // u: each leg in from the slab's end (as the front picture has it)
export const DECK_AT = 0.28;         // u: the deck, right of the table's middle
export const CANDLE_AT = -0.3;       // u: a candle on a table, left of its middle (WalkView3D)
export function tableArt() {
  const F = TABLE_FACES, up = ART_PER_U * Math.cos(ART_PITCH), flat = ART_PER_U * Math.sin(ART_PITCH);
  const slab = (F.front.edge[1] - F.front.edge[0]) / up, legs = (F.front.leg.y[1] - F.front.leg.y[0]) / up;
  return {
    width: (F.front.across[1] - F.front.across[0]) / ART_PER_U, depth: F.top.h / flat, slab, legs, top: slab + legs,
    leg: (F.front.leg.x[1] - F.front.leg.x[0]) / ART_PER_U,
    deck: { width: F.deck.w / ART_PER_U, depth: F.deck.h / flat },
  };
}
// ── A chair (world version 26, the user, 2026-12-08: "a chair that can be found with a table"): a seat on four legs and a
// back of two posts and rails, every face a crop of the chair's own PixelLab pictures (props/chair3d: the chair from the
// front, and its seat from above; 🧪 samples A–C for the user to pick in /lab/chairs). Sized from those pixels at the
// props' density (the user: "the same px density"): ART_PER_U across, ART_PER_U × cos(ART_PITCH) up a face, × sin along
// a top, so nothing is stretched. The left post's and leg's columns serve both sides. Faces south (z +); the walk view
// turns it to face its table and tucks it CHAIR_TUCK towards it.
type Span = [number, number];
export type ChairFaces = {
  front: string; top: string;          // the pictures
  seat: { x: Span; y: Span };          // px: the seat's front edge in the front picture
  leg: { x: Span; y: Span };           // px: the left front leg
  post: { x: Span; y: Span };          // px: the left back post, above the seat
  rails: Span[]; railX: Span;          // px: the back rails' rows, and how far across they run
  topAt: { x: number; y: number };     // px: where the seat's planks start in the top picture
};
const CHAIR_V = 1;
const chairPics = (k: string) => ({ front: `/sprites/props/chair3d/${k}-front.png?v=${CHAIR_V}`, top: `/sprites/props/chair3d/${k}-top.png?v=${CHAIR_V}` });
export const CHAIR_SAMPLES = {
  a: { ...chairPics("a"), seat: { x: [4, 22], y: [13, 18] }, leg: { x: [5, 9], y: [18, 24] }, post: { x: [6, 9], y: [1, 13] }, rails: [[4, 6], [8, 10]], railX: [6, 20], topAt: { x: 1, y: 1 } },
  b: { ...chairPics("b"), seat: { x: [1, 19], y: [10, 15] }, leg: { x: [3, 6], y: [15, 22] }, post: { x: [2, 6], y: [0, 10] }, rails: [[1, 3], [5, 7]], railX: [2, 17], topAt: { x: 1, y: 1 } },
  c: { ...chairPics("c"), seat: { x: [7, 24], y: [15, 19] }, leg: { x: [8, 12], y: [19, 24] }, post: { x: [8, 12], y: [3, 15] }, rails: [[6, 8], [10, 12]], railX: [8, 23], topAt: { x: 1, y: 1 } },
} satisfies Record<string, ChairFaces>;
export type ChairSample = keyof typeof CHAIR_SAMPLES;
export const CHAIR_PICK: ChairSample = "a"; // the game's (the user, 2026-12-08: "go with A")
export const CHAIR_TUCK = 0.22;              // u: drawn this much nearer its table than its footprint's middle
// A chair's sizes from its pictures' pixels. The seat is as deep as its edge picture lets its sides be drawn unstretched.
export function chairArt(F: ChairFaces) {
  const up = ART_PER_U * Math.cos(ART_PITCH), flat = ART_PER_U * Math.sin(ART_PITCH), len = (s: Span) => s[1] - s[0];
  const seatPx = len(F.seat.x), deepRows = Math.min(18, Math.floor((seatPx * flat) / ART_PER_U));
  const seat = { w: seatPx / ART_PER_U, d: deepRows / flat, h: len(F.seat.y) / up, sidePx: Math.round((deepRows / flat) * ART_PER_U), topRows: deepRows };
  const legH = len(F.leg.y) / up, at = legH + seat.h;
  const mid = (F.seat.x[0] + F.seat.x[1]) / 2;
  return {
    seat: { ...seat, at }, leg: len(F.leg.x) / ART_PER_U, legH, legX: (mid - (F.leg.x[0] + F.leg.x[1]) / 2) / ART_PER_U,
    post: len(F.post.x) / ART_PER_U, postH: (F.seat.y[0] - F.post.y[0]) / up, postX: (mid - (F.post.x[0] + F.post.x[1]) / 2) / ART_PER_U,
    rails: F.rails.map((r) => ({ y: at + (F.seat.y[0] - (r[0] + r[1]) / 2) / up, h: len(r) / up })), railW: len(F.railX) / ART_PER_U, railD: 2 / ART_PER_U,
    back: at + (F.seat.y[0] - F.post.y[0]) / up,
  };
}
// The game's chair (for the fallen chair's lie, objects.ts CHAIR_TALL and the lab), with its tuck.
export const CHAIR = { ...chairArt(CHAIR_SAMPLES[CHAIR_PICK]), tuck: CHAIR_TUCK };

// The glow of the rarest card in a deck lying on a table (the user, 2026-11-11): its rarity's colour, out
// to half a candle's reach, half as bright.
export const DECK_GLOW = { share: 0.5, strength: 0.5 };
// …and on the table top round the deck: as wide as the deck is deep, but never past the table's edges (a
// wider disc hung in the air beside the table, glowing over the floor behind it).
export const deckGlowRadius = (t: ReturnType<typeof tableArt>) => Math.min(t.deck.depth, t.width / 2 - DECK_AT, t.depth / 2);

// ── In the game (the user, 2026-11-11: "getting the 3d items into the dungeon") ──
// Which objects the walk view draws in 3D instead of their flat pictures. Every chest is the treasure
// chest for now (the user, 2026-11-11): a storehouse's rickety one, and a mini boss's or boss's loot,
// till they get their own painted faces.
// A cards room's deck is drawn on a table (the user, 2026-11-11), in runs of every world version.
export type Prop3DKind = "chest" | "stash" | "bookcase" | "table" | "crate" | "chair";
// A storehouse's crates are the Materials Crate (the user, 2026-11-16), opened once searched.
export const PROPS_3D: Record<string, Prop3DKind> = { "store-crates": "crate", chest: "chest", "rickety-chest": "chest", "loot-chest": "chest", sack: "stash", "loot-sack": "stash", bookcase: "bookcase", table: "table", "card-deck": "table" };
export const prop3dOf = (def: string): Prop3DKind | undefined => PROPS_3D[def];

// The dungeon's props built in 3D by components/Decor3D.tsx (the user, 2026-11-17): a room's corner barrels,
// crates and pots, a storehouse's barrels, Klutz's dynamite on a storehouse floor, a library's lectern, a camp's cages.
// (2026-12-28) And from recipes (Decor3D FROM_RECIPE): skulls, nests, the backpack and Klutz's Club. (Fallen pillars were
// scrapped, the user, 2026-12-30: an old run that still has one shows a corner's crates there.)
export const DECOR_3D: Record<string, "barrel" | "barrels" | "crates" | "stack" | "pots" | "dynamite" | "lectern" | "cage" | "skull" | "nest" | "backpack" | "club" | "brazier" | "weapon-rack"> = {
  barrels: "barrels", "store-barrels": "barrel", crates: "crates", "stacked-crates": "stack", pots: "pots", dynamite: "dynamite", lectern: "lectern", cage: "cage",
  skull: "skull", nest: "nest", "fallen-pillar": "crates", backpack: "backpack", club: "club", "iron-brazier": "brazier", "weapon-rack": "weapon-rack",
};
// A room's corner barrels (the user, 2026-11-17: a single barrel and the pair): alone or two, by the thing's id
// (the same every time you see it), about half each; a storehouse's are single barrels (each searched).
export const barrelsOf = (key: string): "barrel" | "barrels" => {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 2 ? "barrel" : "barrels";
};
// The dynamite glows on the floor round it till it's picked up (the user, 2026-11-17: "highlighted when first
// found, to encourage them to loot"), as a deck's rarest card does.
export const DYNAMITE_GLOW = { colour: "#5fe0d0", radius: 0.7, strength: 0.55 }; // (the Labyrinth Stone's teal: it was the dynamite's orange)
// (The first quest's run, the user, 2026-11-20) Klutz's Club glows gold on the corridor's floor till you pick it up, so a new player spots it.
export const CLUB_GLOW = { colour: "#ffd27a", radius: 0.8, strength: 0.6 };

// The campaign's Gear Barrel (the user, 2026-11-16): BARREL.h tall, BARREL.r round at the middle (ends×
// that at the top and bottom), its staves (side.png) wrapped once round it, its open top packed with straw,
// and the weapons (items.png) standing up out of it, a little way in, as the game stands its pictures up.
export const BARREL = { side: "/sprites/props/barrel3d/side.png", top: "/sprites/props/barrel3d/top.png", items: "/sprites/props/barrel3d/items.png",
  h: 0.9, r: 0.36, ends: 0.86, itemsW: 0.75, itemsIn: 0.12 };

