// lib/dungeon/packs.ts
// Creature packs (the user, 2026-11-29; the groups the user's own, 2026-12-02): creatures that
// belong together, standing in a room as a group. PACK_SHARE of the creature dens and lurking
// brutes' rooms that hold two or more foes are a pack's room (run.ts withPack, once the run is
// rolled, from its seed and the room's id, so nothing else the run rolls moves): each foe keeps
// the rarity it rolled (run.ts foeAt), but its species is picked from the pack's members at it.
// The same species twice is fine (three Shamblers; a Dustwraith and two Dust Sprites: the user,
// 2026-12-02), and a rarity the pack has nobody at is picked at random, as any other room's.
// Which pack: one of those with a member at the first foe's rarity, so a Labyrinth den (Commons)
// only ever meets a pack with a Common in it. In the dungeon a pack starts huddled
// (lib/world/place.ts, world version 22) and moves about as one (foes.ts stepPack).
import { CREATURE_BY_ID } from "../creatures/creatureData";
import type { Rarity } from "../types";
import type { DungeonId } from "./run";

export type Pack = { id: string; name: string; members: string[] };

// 🧪 Of the dens and brutes' rooms with 2+ foes, by dungeon: more the harder it is (the user, 2026-12-02;
// 25% everywhere till then). The Abyss isn't walked, so has none yet; its share is there for when it is.
// (The Abyss: every one, since it's walked: the user, 2026-12-09, "that labyrinth will only have the groups that patrol".)
export const PACK_SHARE: Record<DungeonId, number> = { 0: 0.15, 1: 0.25, 2: 0.35, 4: 0.45, 3: 1 };

export const PACKS: Pack[] = [
  { id: "forest",  name: "Forest Watch",   members: ["moss_wolf", "thicket_archer", "leafblade_scout", "aurelius", "gutsnout"] },
  { id: "dead",    name: "Restless Dead",  members: ["rattlebones", "shambler", "dustwraith", "mr_shadows", "hexed_puppet", "pale_rider"] },
  { id: "plague",  name: "Plague Brood",   members: ["plague_rat", "rotgut_fly", "glob", "dreadpox"] },
  { id: "diggers", name: "Deep Diggers",   members: ["cave_bat", "grub_keeper", "mole_hag", "gloom_gnome", "troglodyte_brute"] },
  { id: "stone",   name: "Living Stone",   members: ["crystalback", "crystal_golem", "rust_beetle", "tunnel_wyrm"] },
  { id: "spirits", name: "Bright Spirits", members: ["gleamling", "flicker_wisp", "the_watcher"] },
  { id: "dust",    name: "Dust Haunt",     members: ["dustwraith", "dust_sprite"] },
  { id: "embers",  name: "Deep Embers",    members: ["tunnel_wyrm", "cinder_husk", "labyrinth_sprite"] },
  { id: "herd",    name: "Wild Herd",      members: ["ironhide", "gutsnout", "skinwing", "moss_wolf"] },
  { id: "hunters", name: "Night Hunters",  members: ["dire_wolf", "veilstalker", "flame_imp", "deep_angler", "hollow_matriarch"] },
  { id: "coven",   name: "Swamp Coven",    members: ["swamp_witch", "dreadpox", "skinwing"] },
];

export const packById = (id: string): Pack | undefined => PACKS.find((p) => p.id === id);
// The pack's members at this rarity.
export const packMembers = (pack: Pack, rarity: Rarity): string[] => pack.members.filter((id) => CREATURE_BY_ID[id]?.rarity === rarity);
// The packs with somebody at this rarity.
export const packsAt = (rarity: Rarity): Pack[] => PACKS.filter((p) => packMembers(p, rarity).length > 0);
