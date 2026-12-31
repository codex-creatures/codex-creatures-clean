// lib/trials/chapter1/outpost.ts
// Chapter I, dungeon 2: The Bandit Outpost (Humanoid; one stage). 🧪 Claude's plan, foes and words (the user's brief,
// 2026-12-26: "reward spotting which enemy to deal with first. A guarded supply room sits off the route to the captain";
// the story: the bandits hauled the crowned stone here, and a delivery note points to the old chapel and mentions
// knocking from below).
//
// From the bottom up:
// - the gate (the start): the palisade gate standing open, barrels and crates either side, cart ruts going in;
// - the yard: a card game left mid-hand at a table, chairs pushed back; a Leafblade Scout keeps the way up and a
//   Thicket Archer sits at the table. The archer's Hunter's Mark makes every Humanoid hit on its target 25% harder:
//   the lesson is which to drop first;
// - the stores, off the yard to the right (optional): stacked crates and barrels, kept by a Gravewarden (a slow, hard
//   wall: Caltrops hurt anything you swap in) round a chest of potions;
// - the barracks: an L-shaped room, in at its bottom left, out at the top of its right arm. Bunks' table and shelf
//   (the delivery note), a Thicket Archer, a Tribal Marksman and a Leafblade Scout: the marker again, with company;
// - the captain's hall (the guardian): his table and his papers, standing torches up to the Bandit Captain (Aurelius).

import type { Layout } from "../../dungeon/layout";
import type { SackItem } from "../../dungeon/run";
import { at, foe, fightRoom, room, scrollIn, side, up, type TrialStage } from "../stage";

const gate = room("gate", "start", 4, 30, 8, 5);      // floor x 9–22, y 61–68
const yard = room("yard", "big", 2, 20, 12, 7);       // floor x 5–26, y 41–52
const stores = room("stores", "small", 16, 20, 7, 6); // floor x 33–44, y 41–50
// An L, the top left cut away: its bottom bar x 5–24, y 27–32; its right arm x 19–24, y 19–32.
const barracks = room("barracks", "dog-leg", 2, 9, 11, 8, { cut: "nw", arm: 4 });
const hall = room("hall", "boss", 6, 2, 12, 6);       // floor x 13–34, y 5–14

const LAYOUT: Layout = {
  w: 25, h: 37, start: "gate", boss: "hall", block: 2,
  rooms: { gate, yard, stores, barracks, hall },
  tunnels: [up(gate, yard, 15), side(yard, stores, 44), up(yard, barracks, 7), up(barracks, hall, 22)],
};

const LEVEL = "hard" as const;
const STORES_CHEST: SackItem[] = [{ potion: "potion" }, { potion: "lesser" }, scrollIn("c1-outpost:stores", "tattered")];

export const OUTPOST: TrialStage = {
  id: "c1-outpost",
  name: "The Bandit Outpost",
  layout: LAYOUT,
  kinds: { yard: "easy", stores: "miniboss", barracks: "hard", hall: "boss" },
  rooms: {
    yard: fightRoom("easy", [
      foe("leafblade_scout", 11, ["Judo Throw", "Whiplash", "Bolas Shot", "Razor Arrows"]),
      foe("thicket_archer", 11, ["Judo Throw", "Hunter's Mark", "Razor Arrows", "Bombard"]),
    ], LEVEL),
    stores: fightRoom("miniboss", [foe("gravewarden", 14, ["Judo Throw", "Whiplash", "Caltrops", "Razor Arrows"])], LEVEL, STORES_CHEST),
    barracks: fightRoom("hard", [
      foe("thicket_archer", 14, ["Judo Throw", "Hunter's Mark", "Bombard", "Pin Down"]),
      foe("tribal_marksman", 14, ["Fire Bolt", "Razor Arrows", "Bolas Shot", "Barrage"]),
      foe("leafblade_scout", 14, ["Judo Throw", "Whiplash", "Razor Arrows", "Bombard"]),
    ], LEVEL),
    hall: fightRoom("boss", [foe("aurelius", 16, ["Hunter's Mark", "Bombard", "Razor Arrows", "Pin Down"], { name: "The Bandit Captain", hpMult: 3.6 })], LEVEL),
  },
  startAt: { x: 16, y: 67 },
  placements: [
    // The gate: torches either side on its top wall, lit; barrels and crates stacked by the gateposts.
    at("gate:sconce:0", "sconce", "gate", 11, 61, { wall: "north", start: "lit" }),
    at("gate:sconce:1", "sconce", "gate", 20, 61, { wall: "north", start: "lit" }),
    at("decor:gate:0:0", "barrels", "gate", 9, 62),
    at("decor:gate:0:1", "crates", "gate", 9, 64),
    at("decor:gate:1:0", "stacked-crates", "gate", 22, 63),
    at("decor:gate:1:1", "pots", "gate", 21, 68),
    // The yard: the card table with its chairs pushed back, one over; the scout at the way up, the archer at the table.
    at("yard:sconce:0", "sconce", "yard", 12, 41, { wall: "north", start: "lit" }),
    at("yard:sconce:1", "sconce", "yard", 23, 41, { wall: "north", start: "lit" }),
    at("table:yard", "table", "yard", 15, 47, { holds: "candle" }),
    at("chair:yard:0", "chair", "yard", 13, 47, { rot: 3 }),
    at("chair:yard:1", "chair", "yard", 17, 47, { rot: 1, tipped: true }),
    at("chair:yard:2", "chair", "yard", 15, 49, { rot: 2 }),
    at("decor:yard:0:0", "barrels", "yard", 5, 52),
    at("decor:yard:0:1", "crates", "yard", 7, 52),
    at("decor:yard:1:0", "skull", "yard", 26, 51),
    at("yard:foe:0", "foe", "yard", 8, 42, { foe: { wait: 3 }, facing: Math.PI / 2 }),
    at("yard:foe:1", "foe", "yard", 15, 45, { foe: { wait: 5 }, facing: Math.PI / 2 }),
    // The stores: crates and barrels stacked to the walls, one torch; its keeper walks round the chest in the middle.
    at("stores:sconce:0", "sconce", "stores", 42, 41, { wall: "north", start: "lit" }),
    at("decor:stores:0:0", "stacked-crates", "stores", 34, 41),
    at("decor:stores:0:1", "stacked-crates", "stores", 36, 41),
    at("decor:stores:1:0", "store-barrels", "stores", 44, 43),
    at("decor:stores:1:1", "store-crates", "stores", 43, 49),
    at("decor:stores:2:0", "barrels", "stores", 33, 50),
    at("stores:foe:0", "foe", "stores", 39, 48, { foe: { walks: true, wait: 1 }, facing: Math.PI }),
    // The barracks: the bunk table, the shelf with the note on it and a weapon rack in the bottom bar; three at the top of the arm.
    at("barracks:sconce:0", "sconce", "barracks", 8, 27, { wall: "north", start: "lit" }),
    at("barracks:sconce:1", "sconce-side", "barracks", 19, 23, { wall: "west" }),
    at("shelf:barracks", "bookcase", "barracks", 13, 27),
    at("rack:barracks", "weapon-rack", "barracks", 16, 27),
    at("table:barracks", "table", "barracks", 10, 30, { holds: "candle" }),
    at("chair:barracks:0", "chair", "barracks", 8, 30, { rot: 3 }),
    at("chair:barracks:1", "chair", "barracks", 12, 31, { rot: 1 }),
    at("decor:barracks:0:0", "crates", "barracks", 5, 32),
    at("decor:barracks:1:0", "pots", "barracks", 24, 31),
    at("decor:barracks:1:1", "skull", "barracks", 17, 32),
    at("barracks:foe:0", "foe", "barracks", 23, 20, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("barracks:foe:1", "foe", "barracks", 20, 24, { foe: { wait: 4 }, facing: Math.PI / 2 }),
    at("barracks:foe:2", "foe", "barracks", 17, 29, { foe: { wait: 3 }, facing: Math.PI }),
    // The hall: the captain's table and his papers, his weapon rack, barrels and crates in the corners, standing torches up to him.
    at("hall:sconce:0", "sconce", "hall", 16, 5, { wall: "north" }),
    at("hall:sconce:1", "sconce", "hall", 30, 5, { wall: "north" }),
    at("shelf:hall", "bookcase", "hall", 33, 5),
    at("rack:hall", "weapon-rack", "hall", 27, 5),
    at("table:hall", "table", "hall", 16, 9, { holds: "candle" }),
    at("chair:hall:0", "chair", "hall", 16, 11, { rot: 2 }),
    at("decor:hall:0:0", "barrels", "hall", 13, 14),
    at("decor:hall:0:1", "crates", "hall", 34, 14),
    at("decor:hall:1:0", "skull", "hall", 33, 10),
    ...[0, 1].flatMap((pair) => [
      at(`brazier:hall:${pair}:0`, "standing-torch", "hall", 21, 13 - pair * 3),
      at(`brazier:hall:${pair}:1`, "standing-torch", "hall", 25, 13 - pair * 3),
    ]),
    at("hall:foe:0", "foe", "hall", 23, 8, { foe: { waits: true }, facing: Math.PI / 2 }),
  ],
  life: {
    puddles: [{ x: 13, y: 64 }, { x: 20, y: 50 }],
    holes: [{ x: 18, y: 41, from: 16 }],
    webs: [{ x: 5, y: 41, side: "left" }, { x: 44, y: 41, side: "right" }, { x: 13, y: 5, side: "left" }],
  },
  seed: 2026_12_02,
  required: ["yard", "barracks"],
  optional: ["stores"],
  lines: {
    gate: "🪵 The outpost gate stands open. Cart ruts run in, cut deep by something heavy.",
    yard: "🃏 A card game, left mid-hand. Not all the players left the table.",
    stores: "📦 The bandits' stores, and their biggest keeping them.",
    barracks: "🛏️ The barracks. Someone's chalked a tally on the wall: days till payday.",
    hall: "⚔️ The captain's hall. He's been expecting someone, just not you.",
  },
  shelves: {
    barracks: "📜 A delivery note: “One carved stone, crowned. Take it to the old chapel and set it in the floor where the hooded one shows you. Half now, half on delivery.”",
    hall: "📒 The captain's log: “Delivered. The gravedigger came out white as chalk. Says there's knocking under the chapel floor. Told him that's his problem.”",
  },
  guardianLine: "⚔️ The captain yields. Pinned over his table, a map with one word on it: CHAPEL.",
  lesson: "Drop the marker first: a Thicket Archer's Hunter's Mark makes every Humanoid hit on its target 25% harder. Undead and Toxic moves hit Humanoids for double and take theirs at half; Beasts trade double both ways.",
  levels: LEVEL,
};
