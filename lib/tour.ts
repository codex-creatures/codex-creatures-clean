// lib/tour.ts
// Klutz's tours: once you've opened his box (lib/quest.ts, the "stash"
// stage) he offers the basics, which end in your Storehouse with the box's
// gear (so the quest goes on) offering the other two (the user, 2026-12-01:
// one choice, not five). All of them again any time from his page. There
// are three, plus all three in a row (TOURS):
// - basics: round the Den, what each place is for, in a line each;
// - combat: how fights work (races and their colours, a move's style and
//   energy, the race chart), with pictures in Klutz's bubble;
// - items: how gear rolls and how a creature's %s boost it, ending in your
//   Inventory with the gear from his box.
// Each step lights up one thing on one screen (TourOverlay) with a line from
// Klutz; tapping anywhere goes on to the next, moving to the next step's
// screen if it's another one.
//
// Where you are in it is kept in the save (its own field, so the main save
// doesn't overwrite it): leave halfway and it carries on where you were.
//
// target: a data-tour="…" mark on that screen ("den-<OBJ id>" is a place's
// label in the Den, lit up by the Den itself); none, and Klutz just talks.
// show: a picture in his bubble (TourOverlay draws it).
// offer: buttons on that step to go straight on to another tour.

import { OBJ, type ObjId } from "./den3d/objects";
import { readSave, writeSaveField } from "./save";
import { MATCH_BONUS, RACE_EFFECT } from "./combat/raceChart";
import { ENERGY_REGEN, MAX_ENERGY } from "./combat/engine";
import { STEADY_MAX_ENERGY } from "./creatures/creatureData";
import { SWAP_ENERGY_RESTORE } from "./combat/battle";
import { GEAR_LEVEL } from "./items/gearLevel";
import { RARITY_BUDGETS } from "./items/budgets";

export type TourPicture = "races" | "tablets" | "styles" | "flip" | "energy" | "chart";
export type TourStep = { path: string; target?: string; say: string; show?: TourPicture; offer?: TourId[] };
export type TourId = "basics" | "combat" | "items" | "full";

const den = (id: number) => `den-${id}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

// ── The basics: round the Den ─────────────────────────────────────
const BASICS: TourStep[] = [
  { path: "/", say: "This is the Den: your home. Tap anything in here to go there. I'll show you round. Tap anywhere to carry on." },
  { path: "/", target: "dock", say: "Down here: into the Labyrinth, or scan a barcode. Your materials are up top." },

  // The scanner
  { path: "/", target: "scan-button", say: "The scanner. Scan a real barcode (a cereal box, a book, anything) and it cracks open a Code Cache: creatures, gear or potions." },
  { path: "/scan", target: "altar-progress", say: "How much of the world you've discovered, and your explorer level, which fights raise." },
  { path: "/scan", target: "scan", say: "Tap here to scan with your camera. Every barcode holds something different, and it's the same thing for every player." },
  { path: "/scan", target: "scan-mode", say: "Looting opens caches straight away. Storage keeps them here, unopened, for later." },
  { path: "/scan", target: "altar-window", say: "Your finds land here. The brighter the colour, the rarer: common, uncommon, rare, epic, legendary." },

  // The Soul Altar
  { path: "/", target: den(OBJ.altar), say: "The Soul Altar. Summon 3 cards of a creature into the real thing, and give up creatures of a kind to raise one of them a rarity." },

  // The Pit
  { path: "/", target: den(OBJ.pit), say: "The Pit. Your creatures live here." },
  { path: "/pit", target: "tabs", say: "Creatures: everyone you own. ★ Teams: line-ups saved for the Labyrinth (add one from its window). Cards: collect 3 of a creature to summon it at the Soul Altar." },
  { path: "/pit", target: "grid", say: "Tap a creature to see its level, stats and moves, and to put weapons and armour on it." },
  { path: "/pit", target: "parts", say: "Items flips to your gear, so you can kit them out without leaving." },

  // The bag: not in the Den (the new Den, 2026-11-18), packed at the Labyrinth's entrance each run.
  // (Still two steps, so a tour saved halfway carries on at the same place.)
  { path: "/", target: den(OBJ.arch), say: "Your bag's packed at the Labyrinth's door, on its Bag tab, every run: whatever you pack comes in with you." },
  { path: "/", target: den(OBJ.arch), say: "Pack potions to heal between rooms, and spare gear to swap in. Room's tight, and anything you find down there needs a free slot to come home." },

  // Around the Den
  { path: "/", target: den(OBJ.chest), say: "Your Storehouse: every weapon, piece of armour and potion you own. The gear from my box is in there." },
  { path: "/", target: den(OBJ.cage), say: "The cage. Creatures I catch wait in here for you: keep them, or let them go." },
  { path: "/", target: den(OBJ.crate), say: "My cabin. What I bring back from hunting waits in my crate in there, with my kit and the tales of my trips." },

  // Klutz
  { path: "/", target: den(OBJ.klutz), say: "And that's me! Lend me some gear and I'll hunt in the Labyrinth for you." },
  { path: "/klutz", say: "Gear me up here and send me off. I hunt till something beats me, then come home with creatures for the cage and gear for my crate. I level up too." },

  { path: "/", target: den(OBJ.pool), say: "The healing pool. Hurt creatures rest up in here." },
  { path: "/", target: den(OBJ.bookcase), say: "The bookcase holds codexes. Read one to a creature to teach it a new move." },
  { path: "/", target: den(OBJ.quests), say: "The quest board: quests to take on, and how you rank against other players." },
  { path: "/", target: den(OBJ.scroll), say: "The Bestiary & Rules: every creature you've met, and how fights work. Stuck? Look there, or tap any ? for help." },

  // The Labyrinth
  { path: "/", target: den(OBJ.arch), say: "The Labyrinth. Start with the Encampment: rooms of fights, chests and merchants, and a chief at the end. Beat it and the rest opens up." },
  { path: "/", target: den(OBJ.arch), say: "Your team's HP carries from room to room, so bring potions. Knocked out, and I drag you home, but what's left on the floors is lost." },
];
// The basics end at the box's gear, in the Storehouse (looking moves the first quest on), with the other two offered.
const BASICS_END: TourStep[] = [
  { path: "/", target: den(OBJ.chest), say: "That's the basics! The gear from my box is in your Storehouse. Let's have a look." },
  { path: "/chest", target: "grid", say: "Here it is. Want to know how fights or gear work? Pick one, or tap anywhere and I'll see you at my cabin.", offer: ["combat", "items"] },
];

// ── Combat ────────────────────────────────────────────────────────
const COMBAT: TourStep[] = [
  { path: "/", target: den(OBJ.arch), say: "Now, fights. In the Labyrinth your team of 3 takes on theirs, one creature out on each side. Each turn you pick a move, swap, or use an item." },
  { path: "/", show: "races", say: "Every creature has a race (some have two), and every race has its own colour. Learn the colours: they're the key to every fight." },
  { path: "/", show: "tablets", say: "Moves are stone tablets. A creature's own moves are grey: neutral, they land the same on everyone. Codex moves are cut in their race's colour." },
  { path: "/", show: "styles", say: "The mark carved behind the name is the move's style. An impact is melee, an arrow is ranged, a bolt is magic." },
  { path: "/", show: "styles", say: "The style picks the stats: a melee move uses your melee attack against their melee defence. Same for ranged and magic." },
  { path: "/", show: "flip", say: "Tap the i on a tablet for its details: its power, its cost and what it does. Go on, try it! (Tap anywhere else to carry on.)" },
  { path: "/", show: "energy", say: `The number in the corner is its energy (⚡) cost. Everyone starts a fight on ${MAX_ENERGY}, and gets ${ENERGY_REGEN} back after every attack.` },
  { path: "/", show: "energy", say: `So big moves need a turn or two of saving up. Every creature keeps a cheap move (${STEADY_MAX_ENERGY} or less), so it can always attack.` },
  { path: "/", show: "chart", say: `The race chart. Your move's race down the side, theirs along the top. ▲ is effective: +${pct(RACE_EFFECT.strong - 1)} damage. ▼ is resisted: −${pct(1 - RACE_EFFECT.resisted)}.` },
  { path: "/", show: "chart", say: `A codex move of your creature's own race does +${pct(MATCH_BONUS - 1)} more. Against two races both count: weak to both is a double weakness.` },
  { path: "/", say: `Losing a matchup? Swap. It uses your turn and the one coming in takes their hit, but the one going out gets back ${pct(SWAP_ENERGY_RESTORE)} of its missing energy.` },
  { path: "/", say: "Who goes first? Swaps and items, then attacks: quick moves first, then whoever has more agility." },
  { path: "/", target: den(OBJ.scroll), say: "It's all written up in the Bestiary & Rules." },
  { path: "/guide", target: "race-chart", say: "The race chart lives here, and in every fight behind the ▲▼ button. Mix your team's races, so one foe can't beat you all." },
];

// ── Items ─────────────────────────────────────────────────────────
const b = RARITY_BUDGETS;
const ITEMS: TourStep[] = [
  { path: "/", target: den(OBJ.chest), say: "Now, gear. It all lives in your Storehouse. Let's look." },
  { path: "/chest", target: "tabs", say: "Weapons, armour and potions, each in its own box; codexes go on the bookcase. Boxes fill up, so sell what you don't need." },
  { path: "/chest", target: "grid", say: "Here's the gear from my box. Tap a piece to see its stats." },
  { path: "/chest", target: "grid", say: `Every piece rolls its stats when it's found. Rarer gear has more points to share out: common ${b.common}, uncommon ${b.uncommon}, rare ${b.rare}, epic ${b.epic}, legendary ${b.legendary}.` },
  { path: "/chest", target: "grid", say: `But rarer gear waits for a stronger creature: rare from Lv ${GEAR_LEVEL.rare}, epic ${GEAR_LEVEL.epic}, legendary ${GEAR_LEVEL.legendary}. Keep it till then.` },
  { path: "/chest", target: "grid", say: "What it is decides where the points tend to go: a scythe leans to melee, a bow to ranged, a staff to magic. Two of the same can still roll quite differently." },
  { path: "/chest", target: "grid", say: "Armour comes as a helmet, chest and legs: defences, HP and agility. Wear all 3 of one kind for a set bonus." },
  { path: "/chest", say: "Now the clever bit. Every creature has stats of its own, from its species and level. A weapon adds its points on top." },
  { path: "/chest", say: "Armour adds a % of the creature's own: a point of defence on a sturdy creature counts for more than on a frail one." },
  { path: "/chest", say: "So the right piece on the right creature counts: a melee weapon on a melee fighter, heavy armour on a tank. A creature's stats are in the Pit." },
  { path: "/chest", target: "sell", say: "Sell Mode turns what you don't need into gold." },
  { path: "/chest", say: "To put gear on: go to the Pit, tap your creature, and tap one of its slots. That's the tour! Ask me again any time." },
];

export const TOURS: Record<TourId, TourStep[]> = {
  basics: [...BASICS, ...BASICS_END],
  combat: COMBAT,
  items: ITEMS,
  full: [...BASICS, ...COMBAT, ...ITEMS],
};
// Klutz's page: the choice, in this order.
export const TOUR_CHOICES: { id: TourId; label: string }[] = [
  { id: "basics", label: "🏠 The basics" },
  { id: "combat", label: "⚔️ Combat" },
  { id: "items", label: "🛡️ Items" },
  { id: "full", label: "🗺️ The full tour" },
];

// ── Where you are in it (the save's "tour" field) ──────────────────
// (A save from before there were several tours has no id: the full one.)
export const TOUR_FIELD = "tour";
type TourSave = { step: number; id?: TourId };
export type TourAt = { id: TourId; step: number };

export function tourAt(save: Record<string, unknown> = readSave()): TourAt | null {
  const t = save[TOUR_FIELD] as TourSave | undefined;
  const id: TourId = t?.id && t.id in TOURS ? t.id : "full";
  return t && typeof t.step === "number" && t.step >= 0 && t.step < TOURS[id].length ? { id, step: t.step } : null;
}
// The step you're on, or undefined.
export const stepOf = (at: TourAt | null): TourStep | undefined => (at ? TOURS[at.id][at.step] : undefined);
export const startTour = (id: TourId = "full") => writeSaveField(TOUR_FIELD, { step: 0, id });
export const endTour = () => writeSaveField(TOUR_FIELD, undefined);
// On to the next step (the last one ends it).
export function nextTourStep() {
  const at = tourAt();
  if (at === null || at.step + 1 >= TOURS[at.id].length) endTour();
  else writeSaveField(TOUR_FIELD, { step: at.step + 1, id: at.id });
}
// The Den place lit up at this step, if it's one.
export const tourDenTarget = (at: TourAt | null): ObjId | undefined => {
  const t = stepOf(at)?.target;
  return t?.startsWith("den-") ? (Number(t.slice(4)) as ObjId) : undefined;
};
