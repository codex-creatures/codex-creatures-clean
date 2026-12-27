// lib/trials/chapter1/crypt.ts
// Chapter I, dungeon 3: The Crypt of the Fallen (Undead; three stages, one party, health carried down; the user's
// brief, 2026-12-26). 🧪 Claude's plans, foes and words. Each stage starts a lesson and its guardian tests it; the
// three together ask for one team that can last:
// 1. The Burial Chambers: the dead get back up (Corpsify). A forgiving first room, then the Crypt Keeper.
// 2. The Catacombs: endurance and move choice (Soul Snatch heals them as they hit; Enfeeble cripples), a risky
//    detour, then the Undead Knight, whose Countdown fells whoever's in front when it runs out: swap.
// 3. The King's Tomb: all of it at once, then the Hollow King, whose Curse spreads to whoever swaps in, and whose
//    Haunting Scream makes you swap. The secret: a lever behind the one outward-facing crown opens the barred pocket
//    in the reliquary next door (lib/dungeon/pocket.ts), its chest the king's grave goods.
// The thread: the crowned stone from the quarry was one of the crypt's seals (every crown faces inward, to keep the
// king in); someone had the bandits set it in the chapel floor, and the bells woke him. The last clue, on the
// throne's step, points at who paid: silver that smells of the marsh (the Toxic chapter, later).

import type { Layout } from "../../dungeon/layout";
import type { Room, SackItem } from "../../dungeon/run";
import { layoutFloorplan } from "../../dungeon/layout";
import { pocketIn } from "../../dungeon/pocket";
import { at, foe, fightRoom, room, scrollIn, side, up, type TrialStage } from "../stage";

const LEVEL = "hard" as const;

// ── 1. The Burial Chambers ─────────────────────────────────────────
// - the chapel (the start): pews facing the altar, the crowned stone set in the floor beside it (the cracked flags
//   round it: a fallen pillar's rubble), the gravedigger's shelf, torches lit;
// - the ossuary: a narrow bone store going down; two Rattlebones at the way on (they get back up: Corpsify);
// - the niches, off to the left (optional): burial niches, a Shambler keeping the mourners' chest;
// - the vigil hall: a long hall of candles; a Rattlebones and a Shambler at the way on;
// - the keeper's post (the guardian): the Crypt Keeper (Mr. Shadows), Dark Seal and Soul Snatch, and its own Corpsify.
const chapel = room("chapel", "start", 4, 29, 12, 5);     // floor x 9–30, y 59–66
const ossuary = room("ossuary", "tall", 10, 18, 5, 8);    // floor x 21–28, y 37–50
const niches = room("niches", "small", 2, 19, 7, 6);      // floor x 5–16, y 39–48
const vigil = room("vigil", "wide", 3, 11, 15, 5);        // floor x 7–34, y 23–30
const keeper = room("keeper", "boss", 5, 2, 11, 7);       // floor x 11–30, y 5–16
const KEEPER_CHEST: SackItem[] = [{ potion: "lesser" }, { potion: "lesser" }];

export const CRYPT_1: TrialStage = {
  id: "c1-crypt-1",
  name: "The Burial Chambers",
  layout: {
    w: 20, h: 36, start: "chapel", boss: "keeper", block: 2,
    rooms: { chapel, ossuary, niches, vigil, keeper },
    tunnels: [up(chapel, ossuary, 23), side(niches, ossuary, 42), up(ossuary, vigil, 24), up(vigil, keeper, 19)],
  },
  kinds: { ossuary: "easy", niches: "miniboss", vigil: "hard", keeper: "boss" },
  rooms: {
    ossuary: fightRoom("easy", [
      foe("rattlebones", 8, ["Strike", "Nibble", "Corpsify"]),
      foe("rattlebones", 8, ["Strike", "Smash", "Corpsify"]),
    ], LEVEL),
    niches: fightRoom("miniboss", [foe("shambler", 10, ["Strike", "Enfeeble", "Cursed Claw", "Corpsify"])], LEVEL, [{ potion: "potion" }, { potion: "lesser" }]),
    vigil: fightRoom("hard", [
      foe("rattlebones", 9, ["Strike", "Nibble", "Corpsify"]),
      foe("shambler", 9, ["Strike", "Cursed Claw", "Enfeeble", "Nibble"]),
    ], LEVEL),
    keeper: fightRoom("boss", [foe("mr_shadows", 11, ["Zap", "Dark Seal", "Soul Snatch", "Corpsify"], { name: "The Crypt Keeper", hpMult: 1.5 })], LEVEL, KEEPER_CHEST),
  },
  startAt: { x: 19, y: 65 },
  placements: [
    // The chapel: pews in rows facing the altar (chairs turned north), the altar table with its candle, the crowned stone
    // set in the cracked floor beside it, the gravedigger's shelf; torches lit.
    at("chapel:sconce:0", "sconce", "chapel", 11, 59, { wall: "north", start: "lit" }),
    at("chapel:sconce:1", "sconce", "chapel", 28, 59, { wall: "north", start: "lit" }),
    at("table:chapel", "table", "chapel", 15, 60, { holds: "candle" }),
    at("decor:chapel:0:0", "fallen-pillar", "chapel", 18, 60),
    at("shelf:chapel", "bookcase", "chapel", 30, 59),
    ...[0, 1, 2].flatMap((k) => [
      at(`chair:chapel:${k * 2}`, "chair", "chapel", 12 + k * 2, 63, { rot: 2 }),
      at(`chair:chapel:${k * 2 + 1}`, "chair", "chapel", 12 + k * 2, 65, { rot: 2, ...(k === 1 ? { tipped: true as const } : {}) }),
    ]),
    at("decor:chapel:1:0", "pots", "chapel", 30, 66),
    at("decor:chapel:1:1", "skull", "chapel", 9, 66),
    // The ossuary: bones heaped along its walls; the two at the way on.
    at("ossuary:sconce:0", "sconce", "ossuary", 22, 37, { wall: "north" }),
    at("decor:ossuary:0:0", "skull", "ossuary", 21, 44),
    at("decor:ossuary:0:1", "skull", "ossuary", 21, 46),
    at("decor:ossuary:0:2", "nest", "ossuary", 28, 47),
    at("decor:ossuary:1:0", "pots", "ossuary", 28, 39),
    at("ossuary:foe:0", "foe", "ossuary", 25, 38, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("ossuary:foe:1", "foe", "ossuary", 23, 42, { foe: { wait: 4 }, facing: Math.PI / 2 }),
    // The niches: urns and bones, one torch by the chest; its keeper shambles round it.
    at("niches:sconce:0", "sconce", "niches", 7, 39, { wall: "north", start: "lit" }),
    at("decor:niches:0:0", "pots", "niches", 5, 40),
    at("decor:niches:0:1", "pots", "niches", 5, 47),
    at("decor:niches:1:0", "skull", "niches", 15, 48),
    at("niches:foe:0", "foe", "niches", 10, 46, { foe: { walks: true, wait: 1 }, facing: Math.PI }),
    // The vigil hall: candles on the floor all along it (they light as you pass), torches at the top; two at the way on.
    at("vigil:sconce:0", "sconce", "vigil", 10, 23, { wall: "north", start: "lit" }),
    at("vigil:sconce:1", "sconce", "vigil", 30, 23, { wall: "north", start: "lit" }),
    ...[0, 1, 2, 3].map((k) => at(`vigil:candle:${k}`, "floor-candle", "vigil", 9 + k * 7, 29)),
    at("decor:vigil:0:0", "skull", "vigil", 7, 24),
    at("decor:vigil:0:1", "nest", "vigil", 34, 29),
    at("vigil:foe:0", "foe", "vigil", 20, 24, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("vigil:foe:1", "foe", "vigil", 15, 26, { foe: { wait: 3 }, facing: 0 }),
    // The keeper's post: the keeper's desk and shelf, bones by its door, standing torches up to it.
    at("keeper:sconce:0", "sconce", "keeper", 13, 5, { wall: "north" }),
    at("keeper:sconce:1", "sconce", "keeper", 28, 5, { wall: "north" }),
    at("shelf:keeper", "bookcase", "keeper", 25, 5),
    at("table:keeper", "table", "keeper", 13, 10, { holds: "candle" }),
    at("chair:keeper:0", "chair", "keeper", 13, 12, { rot: 2 }),
    at("decor:keeper:0:0", "skull", "keeper", 17, 16),
    at("decor:keeper:0:1", "skull", "keeper", 23, 16),
    at("decor:keeper:1:0", "pots", "keeper", 30, 15),
    ...[0, 1].flatMap((pair) => [
      at(`brazier:keeper:${pair}:0`, "standing-torch", "keeper", 18, 14 - pair * 3),
      at(`brazier:keeper:${pair}:1`, "standing-torch", "keeper", 22, 14 - pair * 3),
    ]),
    at("keeper:foe:0", "foe", "keeper", 20, 8, { foe: { waits: true }, facing: Math.PI / 2 }),
  ],
  life: {
    puddles: [{ x: 26, y: 63 }],
    holes: [{ x: 23, y: 59, from: 21 }],
    webs: [{ x: 9, y: 59, side: "left" }, { x: 5, y: 39, side: "left" }, { x: 7, y: 23, side: "left" }, { x: 30, y: 5, side: "right" }],
  },
  seed: 2026_12_03,
  required: ["ossuary", "vigil"],
  optional: ["niches"],
  lines: {
    chapel: "⛪ The old chapel. Set in the floor by the altar is a carved stone with a crown on it, and the flags round it have cracked.",
    ossuary: "🦴 The ossuary. The bones here don't stay down.",
    niches: "🕯️ Burial niches, and one tenant who never lay down.",
    vigil: "🕯️ The vigil hall. The candles are still lit, by no one living.",
    keeper: "🗝️ The keeper's post. Keys on the wall, and the keeper still on duty.",
  },
  shelves: {
    chapel: "📓 The gravedigger's book: “The night they set that stone in my floor, I heard it. Knocking under the flags, steady, like someone counting. The bell's rung on its own every night since.”",
    keeper: "📜 The keeper's roll: “Seals checked. All crowns facing in. All quiet.” The last line is from a long time ago.",
  },
  guardianLine: "🗝️ The Keeper falls, and its keys open a stair going down.",
  lesson: "The dead get back up: Corpsify brings a foe back at 55% if it's knocked out within a round. Hit it again before it stands, or save your big hit. Divine and Beast moves hit Undead for double and shrug off theirs.",
  levels: LEVEL,
};

// ── 2. The Catacombs ───────────────────────────────────────────────
// - the stair (the start): a small landing with a campfire still smouldering (rest here: it's the checkpoint's);
// - the tombs: an L-shaped hall of tombs, in at its bottom right, out at the top of its left arm; a Dustwraith and a
//   Shambler at the way on (Soul Snatch heals them; Haunting Scream makes you swap);
// - the bone pit, off to the right (optional, and risky): two foes keeping a cache of Healing Potions;
// - the passage: a long, low passage; three at the way on;
// - the Knight's hall (the guardian): the Undead Knight (the Pale Rider), Countdown fells whoever's in front when it runs out.
const stair = room("stair", "start", 8, 31, 8, 6);         // floor x 17–30, y 63–72
// An L, the top right cut away: its bottom bar x 7–30, y 47–52; its left arm x 7–12, y 39–52.
const tombs = room("tombs", "dog-leg", 3, 19, 13, 8, { cut: "ne", arm: 4 });
const bonepit = room("bonepit", "small", 19, 21, 7, 6);    // floor x 39–50, y 43–52
const passage = room("passage", "wide", 2, 11, 15, 5);     // floor x 5–32, y 23–30
const knight = room("knight", "boss", 4, 2, 11, 7);        // floor x 9–28, y 5–16
const KNIGHT_CHEST: SackItem[] = [{ potion: "lesser" }, { potion: "lesser" }];

export const CRYPT_2: TrialStage = {
  id: "c1-crypt-2",
  name: "The Catacombs",
  layout: {
    w: 27, h: 39, start: "stair", boss: "knight", block: 2,
    rooms: { stair, tombs, bonepit, passage, knight },
    tunnels: [up(stair, tombs, 24), side(tombs, bonepit, 48), up(tombs, passage, 9), up(passage, knight, 17)],
  },
  kinds: { tombs: "easy", bonepit: "miniboss", passage: "hard", knight: "boss" },
  rooms: {
    tombs: fightRoom("easy", [
      foe("dustwraith", 10, ["Zap", "Soul Snatch", "Haunting Scream", "Corpsify"]),
      foe("shambler", 10, ["Strike", "Enfeeble", "Cursed Claw", "Corpsify"]),
    ], LEVEL),
    bonepit: fightRoom("miniboss", [
      foe("dustwraith", 11, ["Zap", "Soul Snatch", "Dark Seal", "Curse"]),
      foe("rattlebones", 11, ["Strike", "Nibble", "Corpsify"]),
    ], LEVEL, [{ potion: "potion" }, { potion: "potion" }]),
    passage: fightRoom("hard", [
      foe("shambler", 11, ["Strike", "Nibble", "Cursed Claw", "Corpsify"]),
      foe("rattlebones", 11, ["Strike", "Nibble", "Corpsify"]),
      foe("dustwraith", 11, ["Shot", "Soul Snatch", "Enfeeble", "Dark Seal"]),
    ], LEVEL),
    knight: fightRoom("boss", [foe("pale_rider", 12, ["Strike", "Countdown", "Cursed Claw", "Soul Snatch"], { name: "The Undead Knight", hpMult: 1.5 })], LEVEL, KNIGHT_CHEST),
  },
  startAt: { x: 23, y: 71 },
  fire: { x: 19, y: 67 },
  placements: [
    // The stair: a small landing, the fire beside the way you came, a torch on its top wall.
    at("stair:sconce:0", "sconce", "stair", 19, 63, { wall: "north", start: "lit" }),
    at("decor:stair:0:0", "skull", "stair", 30, 72),
    at("decor:stair:0:1", "pots", "stair", 29, 64),
    // The tombs: tombs (fallen pillars) down the bar, bones by them; the two at the top of the arm.
    at("tombs:sconce:0", "sconce", "tombs", 18, 47, { wall: "north" }),
    at("tombs:sconce:1", "sconce", "tombs", 8, 39, { wall: "north" }),
    at("decor:tombs:0:0", "fallen-pillar", "tombs", 16, 52),
    at("decor:tombs:0:1", "fallen-pillar", "tombs", 20, 52),
    at("decor:tombs:0:2", "fallen-pillar", "tombs", 29, 52),
    at("decor:tombs:1:0", "skull", "tombs", 7, 52),
    at("decor:tombs:1:1", "nest", "tombs", 11, 45),
    at("tombs:foe:0", "foe", "tombs", 10, 40, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("tombs:foe:1", "foe", "tombs", 12, 47, { foe: { wait: 3 }, facing: 0 }),
    // The bone pit: bones everywhere, one torch over the cache; its two walk round it.
    at("bonepit:sconce:0", "sconce", "bonepit", 47, 43, { wall: "north", start: "lit" }),
    at("decor:bonepit:0:0", "skull", "bonepit", 40, 44),
    at("decor:bonepit:0:1", "skull", "bonepit", 41, 51),
    at("decor:bonepit:0:2", "nest", "bonepit", 49, 51),
    at("decor:bonepit:1:0", "skull", "bonepit", 50, 46),
    at("bonepit:foe:0", "foe", "bonepit", 43, 50, { foe: { walks: true, wait: 1 }, facing: Math.PI }),
    at("bonepit:foe:1", "foe", "bonepit", 47, 49, { foe: { walks: true, wait: 2 }, facing: 0 }),
    // The passage: low and long, the mason's shelf, crates of old tools; three at the way on.
    at("passage:sconce:0", "sconce", "passage", 7, 23, { wall: "north", start: "lit" }),
    at("passage:sconce:1", "sconce", "passage", 28, 23, { wall: "north" }),
    at("shelf:passage", "bookcase", "passage", 12, 23),
    at("decor:passage:0:0", "crates", "passage", 32, 30),
    at("decor:passage:0:1", "barrels", "passage", 31, 30),
    at("decor:passage:1:0", "skull", "passage", 5, 29),
    at("passage:foe:0", "foe", "passage", 18, 24, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("passage:foe:1", "foe", "passage", 14, 26, { foe: { wait: 4 }, facing: 0 }),
    at("passage:foe:2", "foe", "passage", 23, 26, { foe: { wait: 3 }, facing: Math.PI }),
    // The Knight's hall: banners of a dead house (bones), standing torches up to it.
    at("knight:sconce:0", "sconce", "knight", 11, 5, { wall: "north" }),
    at("knight:sconce:1", "sconce", "knight", 26, 5, { wall: "north" }),
    at("decor:knight:0:0", "fallen-pillar", "knight", 10, 10),
    at("decor:knight:0:1", "fallen-pillar", "knight", 27, 10),
    at("decor:knight:1:0", "skull", "knight", 15, 16),
    at("decor:knight:1:1", "skull", "knight", 21, 16),
    ...[0, 1].flatMap((pair) => [
      at(`brazier:knight:${pair}:0`, "standing-torch", "knight", 16, 14 - pair * 3),
      at(`brazier:knight:${pair}:1`, "standing-torch", "knight", 20, 14 - pair * 3),
    ]),
    at("knight:foe:0", "foe", "knight", 18, 8, { foe: { waits: true }, facing: Math.PI / 2 }),
  ],
  life: {
    puddles: [{ x: 26, y: 69 }, { x: 22, y: 27 }],
    holes: [{ x: 24, y: 47, from: 22 }],
    webs: [{ x: 30, y: 47, side: "right" }, { x: 39, y: 43, side: "left" }, { x: 32, y: 23, side: "right" }, { x: 9, y: 5, side: "left" }],
  },
  seed: 2026_12_04,
  required: ["tombs", "passage"],
  optional: ["bonepit"],
  lines: {
    stair: "🔥 A stair down, and an old campfire still smouldering. Rest while you can.",
    tombs: "⚰️ Tombs line the walls, each carved with a crown. Every crown faces inward, towards the deep.",
    bonepit: "☠️ A pit of bones, and two of them guarding a cache. A long way from help.",
    passage: "🕸️ The catacombs narrow. They've heard you coming.",
    knight: "🛡️ The Knight's hall. It stands where it was told to stand, a long time ago.",
  },
  shelves: {
    passage: "📜 A mason's note: “Crowns facing in. Not an honour: a warning. We built the doors to keep him in, and set the seal stone at the top, in the chapel floor.”",
  },
  guardianLine: "🛡️ The Knight kneels and doesn't rise. Behind it, the last stair down.",
  lesson: "The Knight's Countdown fells whoever's in front when it reaches zero: swap them out before it ends. Soul Snatch heals the dead as they hit, so a few big hits beat many small ones. Divine and Beast moves hit Undead for double.",
  levels: LEVEL,
};

// ── 3. The King's Tomb ─────────────────────────────────────────────
// - the antechamber (the start): a campfire burning that hasn't gone out, torches lit;
// - the processional: a long hall between tombs, every crown facing in but the last by the top wall, where the lever is;
//   a Dustwraith (Curse) and a Shambler at the way on;
// - the sepulchre, off to the left (optional): a side tomb, a Dustwraith keeping its chest;
// - the reliquary, off to the right (the secret): no foe, just iron bars across a corner and the king's grave goods
//   behind them. The processional's lever opens the gate;
// - the king's guard: a wide hall, three in rows at the way on;
// - the throne room (the guardian): the Hollow King (a Hexed Puppet), Curse, Haunting Scream and Corpsify.
const ante = room("ante", "start", 8, 33, 10, 5);              // floor x 17–34, y 67–74
const processional = room("processional", "tall", 10, 20, 6, 10); // floor x 21–30, y 41–58
const sepulchre = room("sepulchre", "small", 2, 22, 6, 6);     // floor x 5–14, y 45–54
const reliquary0 = room("reliquary", "big", 19, 21, 9, 8);     // floor x 39–54, y 43–56
const guard = room("guard", "wide", 4, 12, 17, 5);             // floor x 9–40, y 25–32
const throne = room("throne", "boss", 6, 2, 13, 8);            // floor x 13–36, y 5–18
const TOMB_TUNNELS = [up(ante, processional, 24), side(sepulchre, processional, 49), side(processional, reliquary0, 51), up(processional, guard, 25), up(guard, throne, 23)];
const BASE: Layout = { w: 30, h: 40, start: "ante", boss: "throne", block: 2, rooms: { ante, processional, sepulchre, reliquary: reliquary0, guard, throne }, tunnels: TOMB_TUNNELS };
// The barred pocket in the reliquary's top right corner (pocket.ts pocketIn: its floor, its wall of rock, its bars and
// gate, its chest), worked out once from the layout; its wall joins the room's inner rock.
export const RELIQUARY_POCKET = pocketIn(layoutFloorplan(BASE), BASE, "reliquary", "right")!;
const reliquary = { ...reliquary0, inner: [RELIQUARY_POCKET.wall] };
// The secret: the king's grave goods. 🧪
export const GRAVE_GOODS: SackItem[] = [{ potion: "greater" }, scrollIn("c1-crypt-3:reliquary", "tattered")];
const RELIQUARY: Room = { kind: "empty", done: true, pocket: RELIQUARY_POCKET, sack: GRAVE_GOODS };

export const CRYPT_3: TrialStage = {
  id: "c1-crypt-3",
  name: "The King's Tomb",
  layout: { ...BASE, rooms: { ...BASE.rooms, reliquary } },
  kinds: { processional: "easy", sepulchre: "miniboss", reliquary: "empty", guard: "hard", throne: "boss" },
  rooms: {
    processional: { ...fightRoom("easy", [
      foe("dustwraith", 12, ["Zap", "Curse", "Soul Snatch", "Corpsify"]),
      foe("shambler", 12, ["Strike", "Enfeeble", "Cursed Claw", "Corpsify"]),
    ], LEVEL), lever: "reliquary" },
    sepulchre: fightRoom("miniboss", [foe("dustwraith", 13, ["Shot", "Dark Seal", "Haunting Scream", "Corpsify"])], LEVEL, [{ potion: "potion" }, { potion: "lesser" }]),
    reliquary: RELIQUARY,
    guard: fightRoom("hard", [
      foe("rattlebones", 12, ["Strike", "Smash", "Corpsify"]),
      foe("shambler", 12, ["Strike", "Cursed Claw", "Enfeeble", "Nibble"]),
      foe("rattlebones", 12, ["Strike", "Nibble", "Corpsify"]),
    ], LEVEL),
    throne: fightRoom("boss", [foe("hexed_puppet", 13, ["Strike", "Curse", "Haunting Scream", "Corpsify"], { name: "The Hollow King", hpMult: 2 })], LEVEL, []),
  },
  startAt: { x: 26, y: 73 },
  fire: { x: 21, y: 70 },
  placements: [
    // The antechamber: its fire, torches lit, urns.
    at("ante:sconce:0", "sconce", "ante", 19, 67, { wall: "north", start: "lit" }),
    at("ante:sconce:1", "sconce", "ante", 32, 67, { wall: "north", start: "lit" }),
    at("decor:ante:0:0", "pots", "ante", 34, 68),
    at("decor:ante:0:1", "pots", "ante", 34, 73),
    at("decor:ante:1:0", "skull", "ante", 17, 74),
    // The processional: tombs (fallen pillars) down both sides, the lever by the top wall beside the last one; two at the way on.
    at("processional:sconce:0", "sconce", "processional", 29, 41, { wall: "north", start: "lit" }),
    ...[0, 1, 2].flatMap((k) => [
      at(`decor:processional:${k}:0`, "fallen-pillar", "processional", 22, 46 + k * 4),
      at(`decor:processional:${k}:1`, "fallen-pillar", "processional", 30, 46 + k * 4),
    ]),
    at("lever:processional", "lever", "processional", 22, 41),
    at("processional:foe:0", "foe", "processional", 26, 42, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("processional:foe:1", "foe", "processional", 25, 46, { foe: { wait: 4 }, facing: Math.PI / 2 }),
    // The sepulchre: urns and bones, one torch; its keeper walks round the chest.
    at("sepulchre:sconce:0", "sconce", "sepulchre", 7, 45, { wall: "north", start: "lit" }),
    at("decor:sepulchre:0:0", "pots", "sepulchre", 5, 46),
    at("decor:sepulchre:0:1", "skull", "sepulchre", 5, 54),
    at("decor:sepulchre:1:0", "pots", "sepulchre", 14, 45),
    at("sepulchre:foe:0", "foe", "sepulchre", 9, 52, { foe: { walks: true, wait: 1 }, facing: Math.PI }),
    // The reliquary: dark but for one torch, urns along the walls; the bars across its top right corner.
    at("reliquary:sconce:0", "sconce", "reliquary", 42, 43, { wall: "north", start: "lit" }),
    at("decor:reliquary:0:0", "pots", "reliquary", 39, 56),
    at("decor:reliquary:0:1", "pots", "reliquary", 54, 56),
    at("decor:reliquary:1:0", "skull", "reliquary", 45, 55),
    // The king's guard: in rows at the top; tombs along the bottom wall.
    at("guard:sconce:0", "sconce", "guard", 12, 25, { wall: "north", start: "lit" }),
    at("guard:sconce:1", "sconce", "guard", 37, 25, { wall: "north", start: "lit" }),
    at("decor:guard:0:0", "fallen-pillar", "guard", 12, 32),
    at("decor:guard:0:1", "fallen-pillar", "guard", 37, 32),
    at("decor:guard:1:0", "skull", "guard", 9, 30),
    at("guard:foe:0", "foe", "guard", 24, 26, { foe: { wait: 2 }, facing: Math.PI / 2 }),
    at("guard:foe:1", "foe", "guard", 20, 27, { foe: { wait: 3 }, facing: Math.PI / 2 }),
    at("guard:foe:2", "foe", "guard", 28, 27, { foe: { wait: 4 }, facing: Math.PI / 2 }),
    // The throne room: the king's table, his shelf, bones before the throne, standing torches up to him (three pairs).
    at("throne:sconce:0", "sconce", "throne", 15, 5, { wall: "north" }),
    at("throne:sconce:1", "sconce", "throne", 34, 5, { wall: "north" }),
    at("shelf:throne", "bookcase", "throne", 30, 5),
    at("table:throne", "table", "throne", 16, 10, { holds: "candle" }),
    at("chair:throne:0", "chair", "throne", 18, 10, { rot: 1, tipped: true }),
    at("decor:throne:0:0", "skull", "throne", 22, 18),
    at("decor:throne:0:1", "skull", "throne", 26, 18),
    at("decor:throne:1:0", "pots", "throne", 13, 18),
    at("decor:throne:1:1", "pots", "throne", 36, 18),
    ...[0, 1, 2].flatMap((pair) => [
      at(`brazier:throne:${pair}:0`, "standing-torch", "throne", 22, 16 - pair * 3),
      at(`brazier:throne:${pair}:1`, "standing-torch", "throne", 26, 16 - pair * 3),
    ]),
    at("throne:foe:0", "foe", "throne", 24, 8, { foe: { waits: true }, facing: Math.PI / 2 }),
  ],
  life: {
    puddles: [{ x: 29, y: 71 }, { x: 33, y: 29 }],
    holes: [{ x: 27, y: 67, from: 25 }],
    webs: [{ x: 17, y: 67, side: "left" }, { x: 5, y: 45, side: "left" }, { x: 39, y: 43, side: "left" }, { x: 40, y: 25, side: "right" }, { x: 13, y: 5, side: "left" }],
  },
  seed: 2026_12_05,
  required: ["processional", "guard"],
  optional: ["sepulchre"],
  lines: {
    ante: "🔥 The antechamber. A fire burns here that no one has fed.",
    processional: "👑 The processional. Every crown on every tomb faces inward. Every one but the last, by the top wall, which faces out.",
    sepulchre: "⚱️ A side tomb, and its guard still awake.",
    reliquary: "🔒 Iron bars across a corner, and behind them the king's grave goods. No lock you can see.",
    guard: "⚔️ The king's guard, in rows, still waiting for an order.",
    throne: "👑 The throne room. What sits on the throne is hollow, and it's wearing the crown.",
  },
  shelves: {
    throne: "🌿 On the throne's step: the bandits' silver, sticky and green, smelling of the marsh. Whoever paid them wanted the king awake.",
  },
  guardianLine: "👑 The Hollow King comes apart, and far above, the chapel bells stop.",
  lesson: "The Hollow King's Curse spreads to whoever comes in, and his Haunting Scream makes you swap: cure it (Cleansing Water) or keep one creature in and finish him. He gets back up once. Divine and Beast moves hit Undead for double.",
  levels: LEVEL,
};
