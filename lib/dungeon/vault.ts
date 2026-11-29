// lib/dungeon/vault.ts — the lever and its sealed room (the user, 2026-11-28; world version 20).
// A mini quest in every walked Labyrinth run (not the Encampment, not the first quest's run):
// - A lever on the top wall of one of the first rooms (LEVER_DEPTH: rooms 1–5 in; placed as `lever:<room>`
//   by lib/world/place.ts pass 6g, off the doors and wall torches).
// - A sealed room deeper in (VAULT_DEPTH: rooms 10–14), on the other side of the dungeon from the
//   lever (lever on the left half, sealed room on the right, and the other way round), so you have
//   to cross over to reach it. It's there whether or not you pull the lever: its doorways are
//   blocked with rubble (torch.ts shutPlan/rubbleOf, `sealed`) and the scroll shows it with a
//   padlock. Pulling the lever opens it and shows it on the scroll.
// - Inside: a mini boss at the dungeon's strongest level for a non-boss (its maxLevel), guarding a
//   chest a tier above a mini boss's: its usual finds plus VAULT_DROPS weapons and armour one
//   rarity above the mini boss's gear (vaultDrops), and VAULT_GOLD gold.
// Rolled once, as the run starts (walkRun.ts startWalkRun), from the run's seed, so nothing else the
// run rolls moves. Pure rules; the screen's side is app/dungeon/page.tsx (walkLever) and
// components/WalkView3D.tsx (the lever, drawn in 3D). The numbers are 🧪 (Claude's, for the user to judge).

import type { Drop, Rarity } from "../types";
import type { Layout } from "./layout";
import type { DungeonMap } from "./map";
import { roomDepth } from "./walkRooms";
import { makeRoom, DUNGEONS, MINIBOSS_GOLD, GOLDEN_LEGENDARY_FROM, type DungeonId, type Room } from "./run";
import { weaponDrop, armorDrop } from "../drops";
import { ITEM_KEYS, type ItemKey } from "../items/ceilings";
import { ARMOR_KEYS, type ArmorKey } from "../items/armor";
import { enchanted, CHEST_ENCHANT } from "../items/enchantments";
import { RARITIES } from "../items/gear";
import { seeded } from "../creatures/soulStones";

export const LEVER_DEPTH: [number, number] = [1, 5];    // rooms in where the lever can be
export const VAULT_DEPTH: [number, number] = [10, 14];  // …and the sealed room
export const VAULT_DROPS: Partial<Record<DungeonId, number>> = { 1: 3, 2: 4, 3: 5, 4: 5 }; // 🧪 its chest's extra gear
export const VAULT_GOLD = 3;                             // 🧪 times a mini boss's gold
// The kinds of room that can hold the lever (an ordinary room you'll pass through), and that can be
// made into the sealed room (never a large room, a boss, a second den or a library's bookcase).
const LEVER_KINDS = new Set(["easy", "hard", "treasure", "stash", "chest", "pool", "campfire"]);
const VAULT_KINDS = new Set(["easy", "hard", "treasure", "stash", "chest", "pool", "campfire", "miniboss", "witch", "cards", "merchant"]);

type Rng = () => number;
const centreX = (layout: Layout, id: string) => { const r = layout.rooms[id]; return r.x + r.w / 2; };

// The rooms you can still walk to from a room: sideways both ways, up tunnels up only.
export function reachableFrom(layout: Layout, from: string): Set<string> {
  const out = new Set([from]), todo = [from];
  while (todo.length) {
    const id = todo.pop()!;
    for (const t of layout.tunnels) {
      const next = t.a === id ? t.b : !t.up && t.b === id ? t.a : null;
      if (next && !out.has(next)) { out.add(next); todo.push(next); }
    }
  }
  return out;
}

// Where the lever and the sealed room go, or null if this layout has no pair that fits. The lever: a
// room LEVER_DEPTH in; the sealed room: VAULT_DEPTH in, in the other half of the dungeon from the
// lever, reachable from it, the furthest across of those (ties by the seed).
export function pickVault(map: DungeonMap, layout: Layout, rooms: Record<string, Room>, rng: Rng): { lever: string; vault: string } | null {
  const mid = layout.w / 2, depth = (id: string) => roomDepth(map, id);
  const ids = Object.keys(layout.rooms).filter((id) => id !== map.start && id !== map.boss && rooms[id] && !rooms[id].vault).sort();
  const levers = ids.filter((id) => LEVER_KINDS.has(rooms[id].kind) && depth(id) >= LEVER_DEPTH[0] && depth(id) <= LEVER_DEPTH[1]);
  for (const lever of shuffled(levers, rng)) {
    const left = centreX(layout, lever) < mid, reach = reachableFrom(layout, lever);
    const vaults = ids.filter((id) => VAULT_KINDS.has(rooms[id].kind) && reach.has(id) && (centreX(layout, id) < mid) !== left
      && depth(id) >= VAULT_DEPTH[0] && depth(id) <= VAULT_DEPTH[1]);
    if (!vaults.length) continue;
    const far = (id: string) => Math.abs(centreX(layout, id) - centreX(layout, lever));
    const best = Math.max(...vaults.map(far)), top = vaults.filter((id) => far(id) >= best - 2);
    return { lever, vault: top[Math.floor(rng() * top.length)] };
  }
  return null;
}
function shuffled<T>(list: T[], rng: Rng): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// The sealed room, rolled: a mini boss's room at the dungeon's strongest non-boss level, never a golden
// chest (it has its own), with VAULT_GOLD times the gold.
export function vaultRoom(depth: number, dungeon: DungeonId, rng: Rng): Room {
  const r = makeRoom("miniboss", rng, depth, dungeon);
  const max = DUNGEONS[dungeon].maxLevel;
  return { ...r, golden: undefined, vault: true, gold: (r.gold ?? MINIBOSS_GOLD[0]) * VAULT_GOLD, enemies: r.enemies?.map((e) => ({ ...e, level: max })) };
}

// A run's lever and sealed room, added to its rooms (from the run's seed: nothing else it rolls moves).
// The lever's room keeps what it was, with `lever` naming the room it opens.
export function addVault(map: DungeonMap, layout: Layout, rooms: Record<string, Room>, seed: number, dungeon: DungeonId): Record<string, Room> {
  const rng = seeded(`vault:${seed}`), pick = pickVault(map, layout, rooms, rng);
  if (!pick) return rooms;
  map.nodes[pick.vault] = { ...map.nodes[pick.vault], kind: "miniboss" };
  return { ...rooms, [pick.lever]: { ...rooms[pick.lever], lever: pick.vault }, [pick.vault]: vaultRoom(roomDepth(map, pick.vault), dungeon, rng) };
}

// The rooms still sealed: each sealed room whose lever hasn't been pulled.
export const sealedRooms = (ids: string[], room: (id: string) => Room | undefined): string[] =>
  ids.filter((id) => room(id)?.vault && !room(id)?.unsealed);

// Its chest's extra gear: VAULT_DROPS weapons and armour (a third weapons, as a chest's), each one
// rarity above the mini boss's gear here (as the dungeon's foe bands give it), now and then two
// (the band's own step up); Legendary only from GOLDEN_LEGENDARY_FROM on, as a golden chest's.
export function vaultDrops(dungeon: DungeonId, depth: number, rng: Rng = Math.random): Drop[] {
  const bands = DUNGEONS[dungeon].foes, [, gear, stepUp] = (bands.find((b) => depth <= b.upTo) ?? bands[bands.length - 1]).miniboss;
  const top = dungeon >= GOLDEN_LEGENDARY_FROM ? RARITIES.length - 1 : RARITIES.indexOf("epic");
  return Array.from({ length: VAULT_DROPS[dungeon] ?? 3 }, () => {
    const rarity: Rarity = RARITIES[Math.min(top, RARITIES.indexOf(gear) + 1 + (rng() < stepUp ? 1 : 0))];
    const key = (list: readonly string[]) => list[Math.floor(rng() * list.length)];
    return enchanted(rng() < 1 / 3 ? weaponDrop(key(ITEM_KEYS) as ItemKey, rarity) : armorDrop(key(ARMOR_KEYS) as ArmorKey, rarity), CHEST_ENCHANT, rng);
  });
}

// Which way the sealed room lies from the lever's room, in words, for the line when it's pulled.
export const vaultSide = (layout: Layout, lever: string, vault: string) => (centreX(layout, vault) > centreX(layout, lever) ? "east" : "west");
