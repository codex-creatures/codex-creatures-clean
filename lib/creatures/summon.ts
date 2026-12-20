// lib/creatures/summon.ts
// Creature cards and summoning.
//
// When a barcode gives a creature, you usually get a CARD of it (its rolled
// %s and moves shown on the card); REAL_CREATURE_CHANCE of the time you get
// the creature itself. Three cards of the same creature can be summoned:
// - "choose": pick one of the three; the creature has exactly that card's
//   %s, moves and soul stone (no new roll);
// - "random": a brand-new roll, for when you like none of them.
// The three cards are used up either way.

import type { CreatureOrItemDrop } from "../types";
import { defaultMoveNames, findCreatureTemplate, type CreatureTemplate } from "./creatureData";
import { rollCreature, type CreatureRoll } from "./creatureRoll";
import { soulStoneOf } from "./soulStones";
import { MOVE_SET, PCT_SET, STYLE_SET } from "./instance";
import { summonedVariant } from "./variants";

export const REAL_CREATURE_CHANCE = 0.2;
export const CARDS_TO_SUMMON = 3;

type Rng = () => number;

// A creature or card drop for a species, with its own roll.
// A birth roll's version: 3 since the even roll (2026-12-21; 2 was the uneven roll of 2026-12-18). A card without it is
// re-rolled once on load, and so is a creature born with the uneven roll (ROLL_V2_FROM, hooks/useGameState.ts).
export const CARD_ROLL_V = 3;
export const ROLL_V2_FROM = "2026-12-17T21:00:00Z";
export function makeCreatureDrop(
  t: CreatureTemplate, kind: "creature" | "card", barcode: string, roll: CreatureRoll = rollCreature(t),
): CreatureOrItemDrop {
  return {
    id: crypto.randomUUID(),
    barcode,
    dropType: kind,
    creatureId: t.id,
    rarity: t.rarity,
    roll: 0,
    name: t.name,
    desc: t.flavour,
    proficiency: roll.proficiency,
    rollV: CARD_ROLL_V,
    moves: roll.moves,
    moveSet: MOVE_SET,
    styleSet: STYLE_SET,
    pctSet: PCT_SET,
    soulStone: roll.soulStone ?? null,
    createdAt: new Date().toISOString(),
  };
}

// The creature a barcode's creature outcome gives this player.
export function creatureOrCard(t: CreatureTemplate, barcode: string, rng: Rng = Math.random): CreatureOrItemDrop {
  return makeCreatureDrop(t, rng() < REAL_CREATURE_CHANCE ? "creature" : "card", barcode, rollCreature(t, rng));
}

// Returns the summoned creature, or throws if the cards can't be summoned.
// keepId = the card to become the creature ("choose"); null = "random".
export function summonFromCards(cards: CreatureOrItemDrop[], keepId: string | null, rng: Rng = Math.random): CreatureOrItemDrop {
  if (cards.length !== CARDS_TO_SUMMON) throw new Error(`Summoning needs ${CARDS_TO_SUMMON} cards`);
  if (cards.some((c) => c.dropType !== "card")) throw new Error("Only cards can be summoned");
  if (new Set(cards.map((c) => c.creatureId)).size !== 1) throw new Error("All three cards must be the same creature");
  const t = findCreatureTemplate(cards[0].creatureId, cards[0].name);
  if (!t) throw new Error("Unknown creature");

  const variant = summonedVariant(cards, keepId);
  const look = (d: CreatureOrItemDrop): CreatureOrItemDrop => (variant ? { ...d, variant } : d);
  if (keepId === null) return look(makeCreatureDrop(t, "creature", cards[0].barcode, rollCreature(t, rng)));
  const keep = cards.find((c) => c.id === keepId);
  if (!keep) throw new Error("The chosen card isn't one of the three");
  return look(makeCreatureDrop(t, "creature", keep.barcode, {
    proficiency: keep.proficiency ?? t.proficiency,
    moves: keep.moves ?? defaultMoveNames(t),
    soulStone: soulStoneOf(keep, t),
  }));
}
