// lib/trials/chapter1/quarry.ts
// Chapter I, dungeon 1: The Abandoned Quarry (Geo; one stage). 🧪 Its plan, foes and words are Claude's (the user's
// brief, 2026-12-26: "teach players to break a durable defence with the tools they already own. End at the quarry
// foreman's station"; the story: an excavation broke through a sealed wall, and someone moved a stone bearing a royal crest).
//
// From the bottom up, each room a different shape and job:
// - the yard (the start): where the shifts gathered. Torches lit on its top wall, the tally shelf (its ledger says
//   what they found), a table with a candle and a chair knocked back, stacked crates and barrels in a corner;
// - the first cut: a tall cutting. A Dust Sprite and a Crystalback stand at the way up (you can't get past them);
//   rubble and a fallen pillar where the rock came down; Frost Armour (+50% defences for 2 rounds) is the lesson;
// - the breach, off the cut to the right (optional): where the dig broke through dressed stone into something older.
//   A Cinder Husk keeps the chest the workers left (potions and a scroll); one torch, so you see it from the tunnel and
//   can choose. Its Flame Body burns anything that hits it in melee;
// - the gallery: a long working room with two pillars of uncut rock. A Crystalback, a Flame Imp and a Dust Sprite at
//   the way up; torches along its top wall;
// - the foreman's station (the guardian): the foreman's desk, his shelf, standing torches lit a pair at a time up to
//   the Quarry Foreman, a Crystal Golem, waiting in front of his strongbox.

import type { Layout } from "../../dungeon/layout";
import type { SackItem } from "../../dungeon/run";
import { at, foe, fightRoom, room, scrollIn, side, up, type TrialStage } from "../stage";

const yard = room("yard", "start", 2, 28, 10, 5);     // floor x 5–22, y 57–64
const cut = room("cut", "tall", 3, 19, 6, 7);         // floor x 7–16, y 39–50
const breach = room("breach", "small", 12, 19, 7, 6); // floor x 25–36, y 39–48
const gallery = room("gallery", "wide", 2, 11, 11, 6, { inner: [{ x: 8, y: 26, w: 2, h: 2 }, { x: 19, y: 28, w: 2, h: 2 }] }); // floor x 5–24, y 23–32
const station = room("station", "boss", 2, 2, 10, 7); // floor x 5–22, y 5–16

const LAYOUT: Layout = {
  w: 21, h: 35, start: "yard", boss: "station", block: 2,
  rooms: { yard, cut, breach, gallery, station },
  tunnels: [up(yard, cut, 10), side(cut, breach, 42), up(cut, gallery, 12), up(gallery, station, 13)],
};

const LEVEL = "hard" as const;
const BREACH_CHEST: SackItem[] = [{ potion: "lesser" }, { potion: "lesser" }, scrollIn("c1-quarry:breach", "tattered")];

export const QUARRY: TrialStage = {
  id: "c1-quarry",
  name: "The Abandoned Quarry",
  layout: LAYOUT,
  kinds: { cut: "easy", breach: "miniboss", gallery: "hard", station: "boss" },
  rooms: {
    cut: fightRoom("easy", [
      foe("dust_sprite", 9, ["Flame Spit", "Erupt", "Frost Armour"]),
      foe("crystalback", 9, ["Flame Spit", "Ice Spike", "Frost Armour", "Erupt"]),
    ], LEVEL),
    breach: fightRoom("miniboss", [foe("cinder_husk", 11, ["Flame Spit", "Erupt", "Impale", "Flame Body"])], LEVEL, BREACH_CHEST),
    gallery: fightRoom("hard", [
      foe("crystalback", 10, ["Flame Spit", "Erupt", "Frost Armour", "Ice Spike"]),
      foe("flame_imp", 10, ["Flame Spit", "Erupt", "Flame Body", "Obsidian Arrows"]),
      foe("dust_sprite", 10, ["Flame Spit", "Erupt", "Frost Armour", "Ice Spike"]),
    ], LEVEL),
    station: fightRoom("boss", [foe("crystal_golem", 13, ["Flame Spit", "Erupt", "Impale", "Frost Armour"], { name: "The Quarry Foreman", hpMult: 2 })], LEVEL),
  },
  startAt: { x: 14, y: 63 },
  placements: [
    // The yard: its top wall lit; the tally shelf; the shift's table, a chair knocked back; crates and barrels stacked in a corner.
    at("yard:sconce:0", "sconce", "yard", 7, 57, { wall: "north", start: "lit" }),
    at("yard:sconce:1", "sconce", "yard", 15, 57, { wall: "north", start: "lit" }),
    at("shelf:yard", "bookcase", "yard", 19, 57),
    at("table:yard", "table", "yard", 18, 61, { holds: "candle" }),
    at("chair:yard:0", "chair", "yard", 16, 61, { rot: 3 }),
    at("chair:yard:1", "chair", "yard", 20, 62, { rot: 1, tipped: true }),
    at("decor:yard:0:0", "stacked-crates", "yard", 5, 58),
    at("decor:yard:0:1", "barrels", "yard", 6, 63),
    at("decor:yard:0:2", "crates", "yard", 5, 61),
    at("decor:yard:1:0", "pots", "yard", 22, 64),
    // The first cut: a torch either side of its way up (unlit till you pass), rubble where the rock fell, its two at the top.
    at("cut:sconce:0", "sconce", "cut", 8, 39, { wall: "north" }),
    at("cut:sconce:1", "sconce", "cut", 16, 39, { wall: "north" }),
    at("decor:cut:0:0", "fallen-pillar", "cut", 8, 46),
    at("decor:cut:0:1", "skull", "cut", 7, 48),
    at("decor:cut:1:0", "pots", "cut", 16, 50),
    at("cut:foe:0", "foe", "cut", 13, 40, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("cut:foe:1", "foe", "cut", 9, 42, { foe: { wait: 4 }, facing: 0 }),
    // The breach: broken stonework at its top, one torch by the chest; its guard keeps close round it.
    at("breach:sconce:0", "sconce", "breach", 33, 39, { wall: "north", start: "lit" }),
    at("decor:breach:0:0", "fallen-pillar", "breach", 27, 40),
    at("decor:breach:0:1", "skull", "breach", 26, 47),
    at("decor:breach:1:0", "pots", "breach", 36, 47),
    at("breach:foe:0", "foe", "breach", 30, 45, { foe: { walks: true, wait: 1 }, facing: Math.PI }),
    // The gallery: torches along its top wall lighting the way; stores in its far corners; three at the way up.
    at("gallery:sconce:0", "sconce", "gallery", 7, 23, { wall: "north", start: "lit" }),
    at("gallery:sconce:1", "sconce", "gallery", 20, 23, { wall: "north" }),
    at("decor:gallery:0:0", "store-crates", "gallery", 23, 31),
    at("decor:gallery:0:1", "store-barrels", "gallery", 23, 29),
    at("decor:gallery:1:0", "crates", "gallery", 5, 31),
    at("decor:gallery:1:1", "skull", "gallery", 6, 29),
    at("gallery:foe:0", "foe", "gallery", 14, 24, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("gallery:foe:1", "foe", "gallery", 11, 27, { foe: { wait: 3 }, facing: Math.PI / 2 }),
    at("gallery:foe:2", "foe", "gallery", 17, 26, { foe: { wait: 5 }, facing: Math.PI }),
    // The station: the foreman's desk and shelf, a chair knocked over, crates; standing torches up to him (a pair at a time).
    at("station:sconce:0", "sconce", "station", 7, 5, { wall: "north" }),
    at("station:sconce:1", "sconce", "station", 21, 5, { wall: "north" }),
    at("shelf:station", "bookcase", "station", 18, 5),
    at("table:station", "table", "station", 8, 9, { holds: "candle" }),
    at("chair:station:0", "chair", "station", 8, 11, { rot: 2 }),
    at("chair:station:1", "chair", "station", 6, 13, { tipped: true }),
    at("decor:station:0:0", "crates", "station", 22, 15),
    at("decor:station:0:1", "barrels", "station", 21, 16),
    at("decor:station:1:0", "skull", "station", 5, 16),
    ...[0, 1].flatMap((pair) => [
      at(`brazier:station:${pair}:0`, "standing-torch", "station", 12, 14 - pair * 3),
      at(`brazier:station:${pair}:1`, "standing-torch", "station", 16, 14 - pair * 3),
    ]),
    at("station:foe:0", "foe", "station", 14, 8, { foe: { waits: true }, facing: Math.PI / 2 }),
  ],
  life: {
    puddles: [{ x: 9, y: 60 }, { x: 12, y: 30 }],
    holes: [{ x: 11, y: 57, from: 10 }],
    webs: [{ x: 7, y: 39, side: "left" }, { x: 36, y: 39, side: "right" }, { x: 22, y: 5, side: "right" }],
  },
  seed: 2026_12_01,
  required: ["cut", "gallery"],
  optional: ["breach"],
  lines: {
    yard: "⛏️ The quarry's yard. Tools dropped where they were used, and a shelf with the tally ledger on it.",
    cut: "🪨 The first cut. Something here is made of the same stone as the walls.",
    breach: "🧱 Dressed stone, older than the quarry, broken through from this side. A crest has been chiselled off one block, and the block is gone.",
    gallery: "🔦 The gallery. The way up is guarded.",
    station: "🪑 The foreman's station. He never left.",
  },
  shelves: {
    yard: "📒 The tally ledger: “Third cut, day 41. Broke into old dressed stone. Foreman says leave it be. Two lads say the carved block with the crown on it would fetch a price.”",
    station: "📜 A note on the foreman's shelf: “Sold the crowned stone to the men with the cart. They asked what was behind the wall. Told them nothing. That's the truth.”",
  },
  guardianLine: "🪨 The foreman crumbles. Behind him, a cart track runs out of the quarry, towards the old road.",
  lesson: "Geo hides behind Frost Armour: hit hardest when it drops. Humanoid and Underkin moves hit Geo for double, and Geo's own moves land at half on them. Undead hits Geo hard too, but takes double back. Crystalbacks shrug off magic: melee and arrows break them.",
  levels: LEVEL,
};
