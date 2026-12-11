// lib/dungeon/vend.ts — the vending machine (the user, 2026-12-06; world version 24).
// A humming machine with purple, gold and blue lights turning, found in VEND_CHANCE of a walked run's
// rooms (any room, foes or not; the entrance VEND_START of the time), never in the boss's lair. Put
// VEND_ON gold in (you need a free slot in your bag) and it lights up with three things, each priced at
// random when the run is made (the price says nothing about what you get). You may buy one; then its
// light goes off for good:
// - The Reanimate Ritual: a knocked-out creature of yours comes back at full health, but hits
//   RITUAL_WEAKER less hard for the rest of the run; another of your creatures pays RITUAL_COST of its
//   max HP (never below 1 HP).
// - The Mystery Box: one of the TRINKETS, at equal odds, into your bag. It's this run's only: it's
//   gone when the run ends (run.ts endRun), never in the haul, and works only while it's in your bag.
// - A potion, shown before you pay, drunk on the spot: Frenzy (your creatures deal and take
//   FRENZY more for the rest of the run), a Full Heal (everyone standing back to full), or Extreme
//   Predijuice (the race chart flipped for the rest of the run, the user's 2026-12-12; it doubled the chart before: effective hits do
//   VEND_RACE.strong, resisted ones VEND_RACE.resisted, for your creatures and the foes alike).
// Rolled from the run's seed and each room's id (walkRun.ts startWalkRun), so nothing else the run
// rolls moves. Pure rules; the screen's side is app/dungeon/page.tsx (walkVend and the buys) and
// components/dungeon/VendingWindow.tsx; the machine is drawn in 3D in components/WalkView3D.tsx and
// placed by lib/world/place.ts pass 6h (`vendor:<room>`). The numbers marked 🧪 are Claude's.

import type { Drop, Rarity } from "../types";
import type { DungeonMap } from "./map";
import type { Room, DungeonMeta, DungeonRun, BagEntry } from "./run";
import { addXp, xpToNext, MAX_LEVEL } from "../creatures/levels";

type Rng = () => number;
// (run.ts's lootIdOf, kept here so run.ts can use this module without the two importing each other.)
const lootIdOf = (e: BagEntry): string | undefined => (e.startsWith("loot:") ? e.slice(5) : undefined);

export const VEND_CHANCE = 0.1;   // of rooms (the user)
export const VEND_START = 0.3;    // …the entrance (the user)
export const VEND_ON = 50;        // gold to turn it on (the user: "maybe 50")
// Each price: from `from` to `to` in steps of `step`, every step as likely (the user's ranges; the potion's 🧪).
export const VEND_PRICES = {
  ritual: { from: 100, to: 250, step: 25 },
  box:    { from: 100, to: 500, step: 50 },
  potion: { from: 100, to: 300, step: 50 },
} as const;
export const RITUAL_COST = 0.2;    // share of max HP the donor pays (the user)
export const RITUAL_WEAKER = 0.2;  // share of its damage the revived creature loses for the run (the user)
export const FRENZY = 0.3;         // Frenzy: more dealt, and more taken (the user)
export const VEND_RACE = { strong: 0.5, resisted: 2 }; // Reverse Predijuice: the race chart flipped (the user, 2026-12-12: "instead of doubling, it flips them"; it doubled the chart till then)
export const HORSESHOE_GOLD = 1.5; // the Lucky Horseshoe: gold from sacks, chests and stashes (the user: 50% extra)
export const GLASSES_PRECISE = 2;  // the Magnified Glasses: times the chance of a precise hit (the user: doubles)
export const SUNGLASSES_REACH = 0.7; // 🧪 the Enchanted Sunglasses: how far your torch reaches
export const HATS_SHARE = 0.25;    // 🧪 the Party Hats: each creature that didn't level up gets this share of its next level's XP
export const HATS_ROUNDS = 10;     // (a cap on celebrations following celebrations; the XP shrinks fast anyway)
export const NUGGET_PRICE = 500;   // the Golden Nugget sells for this at a merchant (the user)

export type VendPotion = "frenzy" | "heal" | "prejuice";
// desc: the one line on its row; detail: the whole story, behind the row's "i" (the user, 2026-12-06: "reduce the
// text on items to stop over explaining, just add an i button"). (The key `prejuice` stays: it's in saved runs and
// the sprite's name; the user renamed it Extreme Predijuice, 2026-12-06, and it became Reverse Predijuice, 2026-12-12.)
export const VEND_POTIONS: Record<VendPotion, { name: string; icon: string; desc: string; detail: string }> = {
  frenzy:   { name: "Frenzy Potion", icon: "🧪", desc: "Your creatures hit harder, and take more. This run.", detail: `Your creatures deal ${Math.round(FRENZY * 100)}% more damage, and take ${Math.round(FRENZY * 100)}% more, for the rest of this run.` },
  heal:     { name: "Full Heal Potion", icon: "⚗️", desc: "Everyone still standing, back to full health.", detail: "Every creature of yours still standing is healed to full health, on the spot." },
  prejuice: { name: "Reverse Predijuice", icon: "🍹", desc: "The race chart turns upside down, for everyone. This run.", detail: `For the rest of this run the race chart is flipped, for your creatures and the foes alike: what was effective does ×${VEND_RACE.strong}, what was resisted ×${VEND_RACE.resisted}.` },
};
// The machine's other two rows, the same way.
export const VEND_RITUAL = {
  name: "Reanimate Ritual", desc: "Donate health from an alive creature to reanimate a fallen one.",
  detail: `A knocked-out creature of yours comes back at full health, but hits ${Math.round(RITUAL_WEAKER * 100)}% less hard for the rest of this run. Another of your creatures, still standing, pays ${Math.round(RITUAL_COST * 100)}% of its max health for it (never below 1 HP). You pick who comes back, and who pays.`,
};
export const VEND_BOX = {
  name: "Mystery Box", desc: "Something for your bag. This run only.",
  detail: "One of seven trinkets, at equal odds: it goes in your bag and works from there, and it's gone when the run ends. The price says nothing about what's inside. No refunds.",
};
export const VEND_POTION_KEYS = Object.keys(VEND_POTIONS) as VendPotion[];

export type TrinketKey = "horseshoe" | "glasses" | "rock" | "hats" | "sunglasses" | "receipt" | "nugget";
export const TRINKETS: Record<TrinketKey, { name: string; icon: string; rarity: Rarity; desc: string }> = {
  horseshoe:  { name: "Lucky Horseshoe",      icon: "🧲", rarity: "rare",   desc: `${Math.round((HORSESHOE_GOLD - 1) * 100)}% more gold from sacks, chests and stashes while it's in your bag. This run only.` },
  glasses:    { name: "Magnified Glasses",    icon: "👓", rarity: "rare",   desc: "Your creatures land precise hits twice as often while these are in your bag. This run only." },
  rock:       { name: "Magical Rock",         icon: "🪨", rarity: "common", desc: "It does nothing. It takes up a slot. It can't be put down or sold. This run only." },
  hats:       { name: "Party Hats",           icon: "🎉", rarity: "rare",   desc: "When one of your creatures levels up, the others celebrate with extra XP of their own, which can set off another celebration. This run only." },
  sunglasses: { name: "Enchanted Sunglasses", icon: "🕶️", rarity: "rare",   desc: "Your torch reaches less far, but every chest in the dark sparkles where you can see it from other rooms. This run only." },
  receipt:    { name: "No Refunds Receipt",   icon: "🧾", rarity: "common", desc: "NO REFUNDS." },
  nugget:     { name: "Golden Nugget",        icon: "🪙", rarity: "epic",   desc: `Walk into a room and it tells you if you're hotter or colder to a golden chest. A merchant buys it for ${NUGGET_PRICE} gold. This run only.` },
};
export const TRINKET_KEYS = Object.keys(TRINKETS) as TrinketKey[];

// A machine, as saved in its room (Room.vend). `on`: it's been paid for; `sold`: what was bought (its light is off).
export type Vend = { ritual: number; box: number; potion: number; kind: VendPotion; prize: TrinketKey; on?: true; sold?: "ritual" | "box" | "potion" };
// What this run's buys did, kept on the run (DungeonRun.vend): the ritual's revived creatures (weaker for the run),
// the two run-long potions, and the nugget's last reading (rooms to the nearest golden chest).
export type VendEffects = { weakened?: string[]; frenzy?: true; prejuice?: true; nugget?: number };

// A price from a range: any step as likely as another.
export const rollPrice = (p: { from: number; to: number; step: number }, rng: Rng) => p.from + p.step * Math.floor(rng() * ((p.to - p.from) / p.step + 1));

// A room's machine, or none: VEND_CHANCE of rooms (the entrance VEND_START). Its prices, its potion and
// what's in its box are all settled now (from the run's seed and the room's id).
// `always`: one whatever the chance says (an alcove holding a machine: alcove.ts), its prices rolled the same way.
export function rollVend(start: boolean, rng: Rng, always = false): Vend | null {
  if (rng() >= (start ? VEND_START : VEND_CHANCE) && !always) return null;
  return {
    ritual: rollPrice(VEND_PRICES.ritual, rng), box: rollPrice(VEND_PRICES.box, rng), potion: rollPrice(VEND_PRICES.potion, rng),
    kind: VEND_POTION_KEYS[Math.floor(rng() * VEND_POTION_KEYS.length)], prize: TRINKET_KEYS[Math.floor(rng() * TRINKET_KEYS.length)],
  };
}

// The machines, added to a run's rooms (the entrance: `start`, the room record the run begins in, which may be
// none: then one is made for it, holding nothing but the machine). Never in the boss's lair.
export function addVendors(map: DungeonMap, rooms: Record<string, Room>, start: Room | null, seed: number, roll: (text: string) => Rng): { rooms: Record<string, Room>; start: Room | null } {
  const out = { ...rooms };
  for (const id of Object.keys(rooms).sort()) {
    if (id === map.boss) continue;
    const vend = rollVend(false, roll(`vend:${seed}:${id}`));
    if (vend) out[id] = { ...rooms[id], vend };
  }
  const atStart = rollVend(true, roll(`vend:${seed}:${map.start}`));
  return { rooms: out, start: atStart ? { ...(start ?? { kind: "entrance", done: true }), vend: atStart } : start };
}

// Its light is on: paid for and nothing bought yet.
export const vendLit = (v: Vend | undefined) => !!v && !!v.on && !v.sold;
// A thing bought: its light goes off.
export const vendSell = (v: Vend, what: NonNullable<Vend["sold"]>): Vend => ({ ...v, sold: what });

// ── The Reanimate Ritual ─────────────────────────────────────────────
// The party's knocked-out creatures (who it can revive), and the ones standing (who can pay for it).
export const ritualFallen = (run: DungeonRun) => run.party.filter((id) => (run.hp[id] ?? 1) <= 0);
export const ritualDonors = (run: DungeonRun) => run.party.filter((id) => (run.hp[id] ?? 1) > 0);
// Done: `revive` back at full, `donor` RITUAL_COST of its max HP down (never below 1 HP: `donorMaxHp` says what
// 1 HP is as a share), and `revive` weaker for the run.
export function ritual(run: DungeonRun, revive: string, donor: string, donorMaxHp: number): DungeonRun {
  const floor = donorMaxHp > 0 ? 1 / donorMaxHp : 0;
  const paid = Math.max(floor, (run.hp[donor] ?? 1) - RITUAL_COST);
  const weakened = [...new Set([...(run.vend?.weakened ?? []), revive])];
  return { ...run, hp: { ...run.hp, [revive]: 1, [donor]: paid }, vend: { ...(run.vend ?? {}), weakened } };
}

// ── The potions ──────────────────────────────────────────────────────
// Drunk at the machine: Frenzy and Prejuice last the run (on the run); the Full Heal is done at once.
export function drinkVend(run: DungeonRun, kind: VendPotion): DungeonRun {
  if (kind === "heal") return { ...run, hp: Object.fromEntries(Object.entries(run.hp).map(([id, h]) => [id, h > 0 ? 1 : h])) };
  return { ...run, vend: { ...(run.vend ?? {}), [kind]: true } };
}

// ── In a fight ───────────────────────────────────────────────────────
// What the run's buys do to a fighter of yours (`id`: which creature), and to a foe (Prejuice cuts both ways).
// Fighter.dealt and .taken multiply its damage (lib/combat/engine.ts calcDamage); .preciseMult its chance of a
// precise hit (battle.ts); .raceEffect stands in for the race chart's multipliers.
type Mods = { dealt?: number; taken?: number; preciseMult?: number; raceEffect?: { strong: number; resisted: number; noStack?: boolean } };
export function vendMods(run: DungeonRun, meta: DungeonMeta, id: string | undefined): Mods {
  const v = run.vend ?? {}, out: Mods = {};
  let dealt = 1;
  if (id && v.weakened?.includes(id)) dealt *= 1 - RITUAL_WEAKER;
  if (id && v.frenzy) { dealt *= 1 + FRENZY; out.taken = 1 + FRENZY; }
  if (dealt !== 1) out.dealt = dealt;
  if (id && hasTrinket(meta, "glasses")) out.preciseMult = GLASSES_PRECISE;
  if (v.prejuice) out.raceEffect = VEND_RACE;
  return out;
}

// ── The trinkets ─────────────────────────────────────────────────────
// One, as a thing for the bag (a consumable item carrying `trinket`; stowed like a tool: run.ts stowDrop).
export function trinketDrop(key: TrinketKey): Drop {
  const t = TRINKETS[key];
  return { id: crypto.randomUUID(), barcode: "", dropType: "item", itemCategory: "consumable", rarity: t.rarity, roll: 0, name: t.name, trinket: key, desc: t.desc, createdAt: new Date().toISOString() };
}
export const trinketOf = (d: Drop | undefined): TrinketKey | undefined => (d && d.dropType === "item" ? d.trinket : undefined);
// The trinkets in the bag (they work only from there).
export function trinketsIn(meta: Pick<DungeonMeta, "bag" | "loot">): TrinketKey[] {
  return (meta.bag ?? []).flatMap((e) => { const id = lootIdOf(e); const t = id ? trinketOf(meta.loot?.[id]) : undefined; return t ? [t] : []; });
}
export const hasTrinket = (meta: Pick<DungeonMeta, "bag" | "loot">, key: TrinketKey) => trinketsIn(meta).includes(key);
// A bag entry that's a trinket (and which).
export const trinketEntry = (meta: Pick<DungeonMeta, "loot">, e: BagEntry): TrinketKey | undefined => { const id = lootIdOf(e); return id ? trinketOf(meta.loot?.[id]) : undefined; };
// The run's over: the trinkets go (out of the bag, and out of the loot kept for it).
export function dropTrinkets<M extends Pick<DungeonMeta, "bag" | "loot">>(meta: M): M {
  const gone = new Set(Object.entries(meta.loot ?? {}).filter(([, d]) => trinketOf(d)).map(([id]) => id));
  if (gone.size === 0) return meta;
  const loot = Object.fromEntries(Object.entries(meta.loot ?? {}).filter(([id]) => !gone.has(id)));
  return { ...meta, bag: (meta.bag ?? []).filter((e) => { const id = lootIdOf(e); return !id || !gone.has(id); }), loot };
}
// What a merchant pays for one: the nugget's price; nothing for the rest (the rock can't be sold at all).
export const trinketOffer = (key: TrinketKey) => (key === "nugget" ? NUGGET_PRICE : 0);
// The rock can't be put down.
export const canLeave = (key: TrinketKey | undefined) => key !== "rock";

// The Lucky Horseshoe: gold taken out of a sack, chest or stash.
export const sackGold = (meta: Pick<DungeonMeta, "bag" | "loot">, gold: number) => (hasTrinket(meta, "horseshoe") ? Math.round(gold * HORSESHOE_GOLD) : gold);
// The Enchanted Sunglasses: how far your torch reaches, as a share of the usual.
export const torchDim = (meta: Pick<DungeonMeta, "bag" | "loot">) => (hasTrinket(meta, "sunglasses") ? SUNGLASSES_REACH : 1);

// The Party Hats: a fight's XP (`gains`, by creature id) with the celebrations added. Each round, every creature
// that went up a level sets off a celebration: the others (not maxed, and not up this round) get HATS_SHARE of
// their next level's XP; if that takes one of them up, there's another round, up to HATS_ROUNDS. Returns the gains
// with the celebrations in, and how many celebrations there were (0: nobody levelled, so no confetti).
export function partyHats(progress: Record<string, { level: number; xp: number }>, gains: Record<string, number>): { gains: Record<string, number>; celebrations: number } {
  const total: Record<string, number> = { ...gains };
  const now: Record<string, { level: number; xp: number }> = { ...progress };
  let round: Record<string, number> = { ...gains }, celebrations = 0;
  for (let n = 0; n < HATS_ROUNDS; n++) {
    const up: string[] = [];
    for (const [id, g] of Object.entries(round)) {
      if (!now[id] || g <= 0) continue;
      const p = addXp(now[id], g);
      if (p.level > now[id].level) up.push(id);
      now[id] = { level: p.level, xp: p.xp };
    }
    if (up.length === 0) break;
    celebrations++;
    round = {};
    for (const id of Object.keys(now)) {
      if (up.includes(id) || now[id].level >= MAX_LEVEL) continue;
      const bonus = Math.round(HATS_SHARE * xpToNext(now[id].level));
      round[id] = bonus;
      total[id] = (total[id] ?? 0) + bonus;
    }
  }
  return { gains: total, celebrations };
}

// The Golden Nugget: rooms from `from` to the nearest golden chest still shut (by the map's corridors), or null
// if there's none left. `room` gives each room's record (the one you're in is the run's `current`).
export function nuggetDistance(map: DungeonMap, from: string, room: (id: string) => Room | undefined): number | null {
  const golden = (id: string) => { const r = room(id); return !!r?.golden && !r.opened; };
  const seen = new Map<string, number>([[from, 0]]), queue = [from];
  while (queue.length) {
    const at = queue.shift()!;
    if (golden(at)) return seen.get(at)!;
    for (const n of map.nodes[at]?.links ?? []) if (!seen.has(n)) { seen.set(n, seen.get(at)! + 1); queue.push(n); }
  }
  return null;
}
// What the nugget says on walking into a room, against its last reading (none yet: just where you stand).
export function nuggetLine(now: number | null, last: number | undefined): string {
  if (now === null) return "🪙 The nugget lies cold and still: no golden chest left to find here.";
  if (now === 0) return "🪙 The nugget burns in your bag! A golden chest is in this room.";
  if (last === undefined) return now <= 2 ? "🪙 The nugget is warm. A golden chest isn't far." : "🪙 The nugget is cool. A golden chest is some way off.";
  return now < last ? "🪙 Hotter. The nugget warms in your bag." : now > last ? "🪙 Colder. The nugget cools." : "🪙 No warmer, no colder.";
}
