// lib/creatures/codexMoves.ts
// The 2026-11 codex moves: the user's 29 (names and what they do), with
// Claude's draft numbers and learners (by race and by how the creature looks;
// not race-locked). Simmed in two rounds (3v3 and 5v5, Lv 5–30) before they
// went in. They join SPECIAL_MOVES (creatureData.ts), so codexes of them
// come from scans, chests and librarians by their rarity. How each effect
// plays is in lib/combat/battle.ts.
//
// Big hits use a damage multiplier (mult), not big power: power counts for
// less and less as attack grows, a multiplier holds at every level.

import type { CombatClass, MoveEffect, Skill } from "./creatureData";
import type { RaceV2 } from "./racesV2";

type Rarity = NonNullable<Skill["codexRarity"]>;

// Horn Rush: the share of its agility it swings with. Spirit Blade: the share of the target's max HP each swing adds.
// The healing moves (the user, 2026-12-01): Leaching Vines' share of its damage, Feast's of the fallen foe's max HP,
// Lick Wounds' of its own max HP.
export const LEACHING_VINES = 0.3;
export const FEAST_HEAL = 0.3;
export const LICK_HEAL = 0.3;
export const HORN_RUSH_AGILITY = 0.6;
export const SPIRIT_BLADE = { share: 0.1, boss: 0.05 }; // (6% and 3% till 2026-12-12: the user's Big moves)
// The 2026-12-05 moves' numbers (🧪 Claude's; see docs/design/combat.md "The 2026-12 codex moves").
export const RECKLESS_SWING = { hit: 0.7, selfShare: 0.5 };   // chance to land; a miss costs this share of the would-be hit
export const BARRAGE_ODDS = [0.5, 0.3, 0.1, 0.05];            // a 4th, 5th, 6th and 7th hit, each rolled only if the last landed
export const HUNTERS_MARK = { bonus: 0.25, rounds: 5, bossRounds: 3 };
export const FROST_ARMOUR = { guard: 0.5, rounds: 2, burst: 10 }; // defences up by guard for rounds; then a power-burst ranged hit
export const BACKSTAB_MULT = 3; // (2.5 till 2026-12-12: the user's Big moves)
export const BRITTLE_BONUS = 0.5;
// The 2026-12-13 moves' numbers (🧪 Claude's draft; see docs/design/combat.md "The 2026-12-13 codex moves").
export const SUBSTITUTE_SHARE = 0.5; // the share of each stat change the one coming in takes on
export const CULL_GAIN = 0.5;        // melee attack and agility added a knockout
// The 2026-12-22 moves' numbers (🧪 Claude's draft, the user's power and energy; see docs/design/combat.md "The 2026-12-22 codex moves").
export const FIRE_BOLT_IGNITE = 0.1;                             // its chance to set a cloud under the target alight
export const BOOMERANG_ROUNDS = { min: 2, max: 5 };              // rounds till it lands
export const TOXBOMB = { within: 2, tick: 0.1, minRounds: 3, maxRounds: 5, tailMin: 1, tailMax: 2 }; // Implode's cloud
export const COUNTDOWN_FROM = 3;
type Extra = Partial<Skill>;

// A move that lands as its own race (asRace), and is that race's codex (race).
const move = (name: string, type: CombatClass, race: RaceV2 | undefined, damage: number, energyCost: number,
  codexRarity: Rarity, effect: MoveEffect | undefined, learners: string[] | undefined, desc: string, extra: Extra = {}): Skill => ({
  name, type, damage, energyCost, dmgType: "force", codexRarity, desc,
  ...(effect ? { effect } : {}), ...(learners ? { learners } : {}), ...(race ? { race, asRace: race } : {}), ...extra,
});
// No damage: the "utility" moves (a style only for the tablet's mark).
const utility = (name: string, race: RaceV2 | undefined, energyCost: number, codexRarity: Rarity, effect: MoveEffect, learners: string[] | undefined, desc: string, extra: Extra = {}) =>
  move(name, "magic", race, 0, energyCost, codexRarity, effect, learners, desc, extra);

// Who can read each codex, and some rarities and races, are the user's v2
// codex review (2026-11-16), over Claude's drafts.

export const CODEX_MOVES_2026: Skill[] = [
  move("Whiplash", "melee", "humanoid", 30, 35, "common", { kind: "agility", gain: 0.5 },
    ["moss_wolf", "amber_wasp", "bellow_toad", "dire_wolf", "cave_bat", "rust_beetle", "hollow_matriarch", "veilstalker", "the_watcher", "void_serpent", "mr_shadows", "storm_phoenix", "thicket_archer", "leafblade_scout", "aurelius", "sylvaran", "flame_imp", "thunderhead", "deep_angler", "plague_rat", "rotgut_fly", "pale_rider", "cinder_husk", "gravewarden", "gutsnout", "hexed_puppet", "skinwing"],
    "Then +50% agility until it swaps out. Doesn't stack."),
  utility("Nullifying Voice", "divine", 35, "uncommon", { kind: "weaken", style: "magic", loss: 0.5 },
    ["bellow_toad", "crystalback", "crystal_golem", "dust_sprite", "flicker_wisp", "veilstalker", "the_watcher", "void_serpent", "dustwraith", "mr_shadows", "storm_phoenix", "swamp_witch", "gleamling", "flame_imp", "thunderhead", "dreadpox", "cinder_husk", "hexed_puppet", "skinwing", "labyrinth_sprite"],
    "The target's magic attack drops to 60% until it leaves the field, then 40% and 20% if it's hit again."),
  move("Smoke Bomb", "magic", "geo", 15, 35, "rare", { kind: "smoke" },
    ["ironhide", "cave_bat", "rust_beetle", "crystalback", "crystal_golem", "dust_sprite", "veilstalker", "dustwraith", "mr_shadows", "leafblade_scout", "swamp_witch", "flame_imp", "thunderhead", "tunnel_wyrm", "dreadpox", "cinder_husk", "gloom_gnome", "mole_hag", "labyrinth_sprite", "tribal_marksman"],
    "Goes first: a small hit, then it swaps out. The one coming in takes their hit.", { cooldown: 3 }),
  move("Vampiric Bite", "melee", "underkin", 60, 45, "uncommon", { kind: "lifesteal", share: 0.3 },
    ["ironhide", "cave_bat", "hollow_matriarch", "veilstalker", "void_serpent", "shambler", "swamp_witch", "deep_angler", "tunnel_wyrm", "plague_rat", "glob", "cinder_husk", "hexed_puppet", "skinwing", "tribal_marksman"],
    "Heals 30% of the damage it does."),
  // (Up to 10 times in a row, +100%: the user, 2026-11-20; it was 5, +50%.)
  move("Nibble", "melee", "undead", 20, 20, "common", { kind: "chain", step: 0.1, cap: 1 },
    ["moss_wolf", "dire_wolf", "ironhide", "cave_bat", "rust_beetle", "crystalback", "hollow_matriarch", "veilstalker", "void_serpent", "rattlebones", "shambler", "mr_shadows", "swamp_witch", "flame_imp", "deep_angler", "tunnel_wyrm", "plague_rat", "glob", "hexed_puppet", "mole_hag", "skinwing", "pale_rider", "mazziki"],
    "+10% each time in a row (up to 10 times: +100%). Stacks with Perfectionist."),
  utility("Crystal Armour", "divine", 35, "common", { kind: "ward", rounds: 3 },
    ["bellow_toad", "ironhide", "rust_beetle", "crystalback", "crystal_golem", "hollow_matriarch", "the_watcher", "void_serpent", "mr_shadows", "storm_phoenix", "aurelius", "swamp_witch", "sylvaran", "gleamling", "flame_imp", "thunderhead", "tunnel_wyrm", "pale_rider", "cinder_husk", "labyrinth_sprite", "mazziki"],
    "Clears its status effects, and none can touch it for 3 rounds (no cripple, poison, bleed, clouds).", { self: true, cooldown: 5 }),
  // (A sure bleed, so a slow one: 6% a round since 2026-11-25; Razor Arrows is the 10% gamble.)
  move("Obsidian Arrows", "ranged", "geo", 50, 50, "rare", { kind: "bleed", chance: 1, tick: 0.06 },
    ["crystalback", "crystal_golem", "hollow_matriarch", "flicker_wisp", "storm_phoenix", "thicket_archer", "leafblade_scout", "aurelius", "sylvaran", "flame_imp", "thunderhead", "pale_rider", "cinder_husk", "tribal_marksman"],
    "The target bleeds 6% of its max HP a round until it leaves the field. Undead don't bleed."),
  move("Bone Javelin", "ranged", "underkin", 75, 40, "rare", undefined,
    ["cave_bat", "hollow_matriarch", "rattlebones", "shambler", "storm_phoenix", "thicket_archer", "aurelius", "sylvaran", "deep_angler", "pale_rider", "troglodyte_brute"],
    "A heavy throw for its energy.", { cooldown: 3 }),
  utility("Caltrops", "humanoid", 35, "epic", { kind: "caltrops", entry: 0.1 }, // (Epic since 2026-11-24, the user: they last the whole fight)
    ["ironhide", "cave_bat", "crystal_golem", "hollow_matriarch", "rattlebones", "thicket_archer", "leafblade_scout", "aurelius", "sylvaran", "flame_imp", "tunnel_wyrm", "dreadpox", "pale_rider", "gravewarden", "grub_keeper", "tribal_marksman"],
    "Under the foes for the rest of the fight: each creature that comes in loses 10% of its max HP."),
  utility("Cleansing Water", "geo", 35, "common", { kind: "cleanse" },
    ["bellow_toad", "crystalback", "crystal_golem", "flicker_wisp", "mr_shadows", "swamp_witch", "gleamling", "thunderhead", "deep_angler", "glob", "dreadpox", "gravewarden", "mole_hag", "labyrinth_sprite", "mazziki"],
    "Your whole team is cured of venom, poison, burns and bleed; any cloud or blood under your team washes away.", { self: true, cooldown: 3 }),
  move("Septic Shock", "ranged", "toxic", 50, 40, "rare", { kind: "septic", mult: 2 },
    ["amber_wasp", "bellow_toad", "hollow_matriarch", "the_watcher", "void_serpent", "shambler", "mr_shadows", "storm_phoenix", "swamp_witch", "plague_rat", "rotgut_fly", "glob", "dreadpox", "hexed_puppet", "tribal_marksman"],
    "Double damage if the target is bleeding or blood lies under it."),
  move("Smite", "magic", "divine", 55, 45, "epic", { kind: "execute", below: 0.3, bonus: 1 }, // (power 80, +50% till 2026-12-16: the user, "lower smites base power but make it do double damage when the target is below 30% hp")
    ["crystalback", "crystal_golem", "flicker_wisp", "the_watcher", "dustwraith", "mr_shadows", "swamp_witch", "sylvaran", "gleamling", "flame_imp", "thunderhead", "pale_rider", "gravewarden", "labyrinth_sprite"],
    "Double damage if the target is below 30% HP."),
  utility("Haunting Scream", "undead", 40, "legendary", { kind: "weaken", loss: 0.5, rounds: 5, forceSwap: 0.7 },
    ["dustwraith", "mr_shadows", "tunnel_wyrm", "dreadpox", "pale_rider", "cinder_husk", "hexed_puppet"],
    "70%: the target flees for a random teammate. If not, all its attacks drop to 60% for 5 rounds (40%, then 20%, again).", { cooldown: 5 }),
  move("Mega Smash", "melee", "beast", 150, 45, "epic", { kind: "charge" },
    ["moss_wolf", "bellow_toad", "dire_wolf", "ironhide", "rust_beetle", "crystalback", "crystal_golem", "hollow_matriarch", "the_watcher", "void_serpent", "aurelius", "thunderhead", "gravewarden", "gutsnout", "troglodyte_brute", "mazziki"],
    "Winds up for a turn, then the biggest hit there is (free, and it still regains energy)."),
  move("Soul Snatch", "magic", "undead", 65, 45, "rare", { kind: "lifesteal", share: 0.3 },
    ["hollow_matriarch", "dust_sprite", "flicker_wisp", "veilstalker", "the_watcher", "dustwraith", "mr_shadows", "swamp_witch", "flame_imp", "thunderhead", "dreadpox", "pale_rider", "cinder_husk", "gloom_gnome", "hexed_puppet"],
    "Heals 30% of the damage it does."),
  utility("Choking Smog", "toxic", 55, "legendary", { kind: "cloud", tick: 0.1, minRounds: 5, maxRounds: 7, tailMin: 1, tailMax: 3 }, 
    ["bellow_toad", "crystal_golem", "the_watcher", "void_serpent", "mr_shadows", "swamp_witch", "plague_rat", "glob", "dreadpox"],
    "A poison cloud under the foes for 5–7 rounds: 10% max HP a round to the one out, and 1–3 rounds more after. Toxic are immune."),
  // The user's answer to Caltrops (2026-11-24): a weak magic hit that shoves the hazards off your side of the field.
  move("Force Push", "magic", "geo", 10, 35, "rare", { kind: "forcepush", burst: 0.1 },
    ["crystalback", "crystal_golem", "dust_sprite", "flicker_wisp", "the_watcher", "dustwraith", "mr_shadows", "swamp_witch", "gleamling", "thunderhead", "tunnel_wyrm", "sylvaran", "troglodyte_brute", "mazziki"],
    "A small hit that shoves any caltrops or cloud off your side; caltrops are hurled at the target for 10% of its max HP."),
  move("Emulate", "magic", "geo", 60, 40, "rare", { kind: "ignite", mult: 2 },
    ["crystalback", "crystal_golem", "dust_sprite", "flicker_wisp", "the_watcher", "dustwraith", "mr_shadows", "swamp_witch", "gleamling", "flame_imp", "thunderhead", "dreadpox", "cinder_husk", "gloom_gnome"],
    "Double damage if a cloud lies under the target's team: it goes up in flames, for one more tick of it."),
  move("Ambush", "melee", "underkin", 50, 40, "uncommon", { kind: "ambush", bonus: 0.5 },
    ["moss_wolf", "dire_wolf", "cave_bat", "hollow_matriarch", "veilstalker", "void_serpent", "deep_angler", "tunnel_wyrm", "plague_rat", "pale_rider", "cinder_husk", "hexed_puppet", "mole_hag", "skinwing", "tribal_marksman"],
    "Always goes first. +50% damage if the target is at full HP."),
  move("Voltage Surge", "magic", "geo", 40, 45, "rare", { kind: "surge", gain: 0.25 },
    ["crystalback", "crystal_golem", "dust_sprite", "flicker_wisp", "the_watcher", "dustwraith", "mr_shadows", "storm_phoenix", "swamp_witch", "gleamling", "flame_imp", "thunderhead", "dreadpox", "cinder_husk"],
    "Then +25% magic damage until it swaps out; each use adds 25% more, up to +100%."),
  move("Poison Dart", "ranged", "toxic", 25, 35, "common", { kind: "poison", chance: 0.7, tick: 0.05, minRounds: 3, maxRounds: 5 },
    ["amber_wasp", "bellow_toad", "cave_bat", "hollow_matriarch", "veilstalker", "the_watcher", "void_serpent", "storm_phoenix", "thicket_archer", "leafblade_scout", "swamp_witch", "sylvaran", "deep_angler", "rotgut_fly", "glob", "dreadpox", "gloom_gnome", "skinwing", "labyrinth_sprite", "tribal_marksman"],
    "70% chance to poison: 5% max HP a round for 3–5 rounds. Toxic are immune."),
  move("Bolas Shot", "ranged", "humanoid", 20, 45, "uncommon", { kind: "cripple", chance: 0.7 },
    ["cave_bat", "hollow_matriarch", "storm_phoenix", "thicket_archer", "leafblade_scout", "aurelius", "sylvaran", "rotgut_fly", "pale_rider", "gravewarden", "mole_hag", "troglodyte_brute", "tribal_marksman"],
    "70% chance to cripple for 3–5 rounds: slower, and may stumble and lose an attack."),
  utility("Enfeeble", "undead", 40, "uncommon", { kind: "cripple", chance: 1, minRounds: 3, maxRounds: 3 },
    ["crystalback", "crystal_golem", "the_watcher", "shambler", "dustwraith", "mr_shadows", "swamp_witch", "thunderhead", "dreadpox", "pale_rider", "hexed_puppet", "mole_hag"],
    "Cripples the target for 3 rounds: slower, and may stumble and lose an attack.", { cooldown: 5 }),
  move("Implode", "melee", "toxic", 140, 40, "epic", { kind: "implode", tick: 0.1, minRounds: 3, maxRounds: 5, tailMin: 1, tailMax: 3 },
    ["bellow_toad", "crystal_golem", "the_watcher", "gleamling", "flame_imp", "thunderhead", "plague_rat", "rotgut_fly", "glob", "dreadpox"],
    "Goes last. If it lives to act: a huge hit, it falls, and a poison cloud lies under the foes for 3–5 rounds."),
  utility("Flame Body", "geo", 35, "rare", { kind: "flamebody", reflect: 0.3, rounds: 3 },
    ["ironhide", "rust_beetle", "crystalback", "crystal_golem", "dust_sprite", "dustwraith", "gleamling", "flame_imp", "thunderhead", "tunnel_wyrm", "glob", "cinder_husk", "gloom_gnome", "gravewarden", "mazziki"],
    "Burns away the cloud under your team. For 3 rounds, melee attackers take 30% of their hit.", { self: true, cooldown: 5 }),
  move("Haemorrhage", "melee", "underkin", 35, 40, "rare", { kind: "gore", rounds: 4, amp: 0.5 },
    ["cave_bat", "rust_beetle", "hollow_matriarch", "veilstalker", "void_serpent", "rattlebones", "mr_shadows", "storm_phoenix", "deep_angler", "tunnel_wyrm", "pale_rider", "skinwing", "troglodyte_brute"],
    "Blood under the foes for 4 rounds: toxic damage on them is +50%. A cloud soaks it up and grows stronger. Not Undead."),
  move("Fissure", "melee", "geo", 45, 45, "epic", { kind: "barrage" },
    ["ironhide", "rust_beetle", "crystalback", "crystal_golem", "dust_sprite", "dustwraith", "mr_shadows", "swamp_witch", "flame_imp", "thunderhead", "tunnel_wyrm", "dreadpox", "cinder_husk"],
    "Splits the ground under every foe on the field."),
  move("Headbutt", "melee", undefined, 115, 40, "common", { kind: "recoil", share: 0.35 },
    ["moss_wolf", "amber_wasp", "bellow_toad", "dire_wolf", "ironhide", "cave_bat", "rust_beetle", "crystal_golem", "hollow_matriarch", "veilstalker", "the_watcher", "void_serpent", "rattlebones", "shambler", "storm_phoenix", "thicket_archer", "leafblade_scout", "aurelius", "thunderhead", "deep_angler", "tunnel_wyrm", "plague_rat", "rotgut_fly", "glob", "pale_rider", "gravewarden", "grub_keeper", "gutsnout", "troglodyte_brute", "mazziki"],
    "A big hit, but it takes 35% of the damage itself."),
  move("Slap", "melee", undefined, 30, 35, "common", { kind: "slap", chance: 0.7 }, 
    ["bellow_toad", "cave_bat", "crystal_golem", "hollow_matriarch", "veilstalker", "rattlebones", "shambler", "mr_shadows", "thicket_archer", "leafblade_scout", "aurelius", "swamp_witch", "sylvaran", "thunderhead", "plague_rat", "dreadpox", "pale_rider", "gloom_gnome", "grub_keeper", "hexed_puppet", "mole_hag", "troglodyte_brute", "mazziki"],
    "70% chance to wipe the target's stat changes (boosts, soaks, weakens)."),
  move("Razor Arrows", "ranged", "humanoid", 50, 40, "uncommon", { kind: "bleed", chance: 0.25, tick: 0.1 },
    ["hollow_matriarch", "veilstalker", "storm_phoenix", "thicket_archer", "leafblade_scout", "aurelius", "sylvaran", "pale_rider", "gravewarden", "tribal_marksman"],
    "25% chance the target bleeds 10% of its max HP a round until it leaves the field. Undead don't bleed."),

  // The user's third batch (2026-11-19): moves, learners and rules all theirs. "Usual damage"
  // is the core moves' rate (half a power per energy); numbers not yet simmed.
  move("Flame Spit", "ranged", "geo", 20, 20, "common", { kind: "burn", chance: 0.05, tick: 0.05, minRounds: 3, maxRounds: 5 },
    ["rust_beetle", "tunnel_wyrm", "dust_sprite", "flame_imp", "crystalback", "crystal_golem", "thunderhead", "gleamling", "flicker_wisp", "rotgut_fly", "cinder_husk", "gutsnout", "mole_hag", "labyrinth_sprite", "tribal_marksman"],
    "5% chance to burn: 5% max HP a round for 3–5 rounds. Burning puts out bleeding. Geo are immune."),
  move("Cursed Claw", "melee", "undead", 55, 40, "uncommon", { kind: "fright", chance: 0.1 },
    ["dire_wolf", "ironhide", "cave_bat", "veilstalker", "shambler", "mr_shadows", "dreadpox", "pale_rider", "cinder_husk", "gloom_gnome", "hexed_puppet"],
    "If it strikes first, 10% chance the target is struck with fear and loses its attack."),
  move("Claw", "melee", "beast", 30, 20, "common", undefined,
    ["moss_wolf", "dire_wolf", "ironhide", "cave_bat", "rust_beetle", "deep_angler", "hollow_matriarch", "flame_imp", "crystalback", "crystal_golem", "veilstalker", "rattlebones", "shambler", "storm_phoenix", "plague_rat", "dreadpox", "cinder_husk", "gutsnout", "hexed_puppet", "mole_hag", "skinwing", "labyrinth_sprite", "mazziki"],
    "A plain claw."),
  // Divine's basic hit (the user, 2026-11-20: name, style, rarity and energy; the power is Claude's, a 30-energy
  // plain hit's 15). A new player's Divine starter knows it.
  move("Blessed Bolt", "ranged", "divine", 50, 30, "uncommon", undefined,
    ["flicker_wisp", "veilstalker", "the_watcher", "void_serpent", "gleamling", "flame_imp", "labyrinth_sprite"],
    "A plain bolt of holy light."),
  // Underkin's basic hit (the user, 2026-11-20: a new player's Underkin starter knows it; the name is Claude's).
  move("Rock Toss", "ranged", "underkin", 30, 20, "common", undefined,
    ["cave_bat", "rust_beetle", "hollow_matriarch", "veilstalker", "deep_angler", "tunnel_wyrm", "cinder_husk", "gravewarden", "grub_keeper", "gutsnout", "troglodyte_brute", "tribal_marksman"],
    "A plain thrown rock."),
  // Smoke Bomb's numbers, but it doesn't go first, and the player picks who comes in.
  move("Bounce", "melee", "beast", 15, 35, "rare", { kind: "bounce" },
    ["moss_wolf", "amber_wasp", "bellow_toad", "dire_wolf", "ironhide", "rust_beetle", "hollow_matriarch", "veilstalker", "storm_phoenix", "leafblade_scout", "aurelius", "plague_rat", "pale_rider", "gutsnout", "troglodyte_brute", "mazziki"],
    "A small hit, then it swaps out to a teammate you pick. The one coming in takes their hit.", { cooldown: 3 }),
  move("Stalactite", "ranged", "underkin", 115, 45, "epic", undefined,
    ["ironhide", "rust_beetle", "tunnel_wyrm", "crystalback", "crystal_golem", "thunderhead", "void_serpent", "storm_phoenix", "troglodyte_brute"],
    "A plain big hit."),
  utility("Curse", "undead", 45, "legendary", { kind: "curse", power: 6, minRounds: 2, maxRounds: 3, spread: 0.6 },
    ["the_watcher", "dustwraith", "mr_shadows", "swamp_witch", "dreadpox", "hexed_puppet", "tribal_marksman"],
    "A small magic hit each round for 2–3 rounds. Each swap-out, 60% it passes to a benched teammate. 3-round cooldown.", { cooldown: 3 }),

  // The user's Mythiclaw moves (2026-11-26): names, rarities, races and what they do the user's; the numbers
  // Claude's, simmed. Learners are Claude's draft for the user's tick chart.
  // Horn Rush swings with 60% of its agility for its attack: geared agility runs 1.6–1.8× melee attack on every
  // creature (tanks too), so the whole of it would hit about twice as hard as any melee move.
  move("Horn Rush", "melee", "beast", 60, 40, "rare", { kind: "agilstrike", share: HORN_RUSH_AGILITY },
    ["dire_wolf", "gutsnout", "crystal_golem", "crystalback", "flame_imp", "ironhide", "mole_hag", "rust_beetle", "tunnel_wyrm"],
    "Melee, but it swings with its agility, not its attack: the faster it is, the harder it hits."),
  move("Leg Sweep", "melee", undefined, 35, 30, "common", { kind: "slow", chance: 0.3, loss: 0.3, rounds: 3 },
    ["dire_wolf", "moss_wolf", "hollow_matriarch", "veilstalker", "rattlebones", "mr_shadows", "thicket_archer", "leafblade_scout", "sylvaran", "crystal_golem", "deep_angler", "tunnel_wyrm", "plague_rat", "gutsnout", "grub_keeper", "mole_hag", "cinder_husk", "troglodyte_brute", "gravewarden", "hexed_puppet", "bellow_toad", "cave_bat", "dreadpox", "flame_imp", "gloom_gnome", "shambler", "swamp_witch", "the_watcher", "void_serpent", "mazziki"],
    "30% chance the target loses 30% of its agility for 3 rounds."),
  move("Spirit Blade", "melee", "divine", 30, 45, "epic", { kind: "spiritblade", share: SPIRIT_BLADE.share, bossShare: SPIRIT_BLADE.boss, swings: 3 },
    ["veilstalker", "mr_shadows", "aurelius", "pale_rider", "gravewarden", "crystal_golem", "hexed_puppet", "leafblade_scout", "storm_phoenix", "sylvaran", "thunderhead"],
    "+10% of the target's max HP through armour (5% on a boss). Locked in for 3 rounds (paid once) unless it swaps out."),

  // The user's healing moves (2026-12-01): names, races, rarity (Lick Wounds) and what they do the user's; the numbers
  // and the other rarities Claude's, simmed. Learners are the user's ticks (2026-12-01, the tick chart claude.ai/artifact/LMAtWKQgfCmLpN73onRiVz).
  move("Leaching Vines", "ranged", "geo", 50, 40, "uncommon", { kind: "lifesteal", share: LEACHING_VINES },
    ["bellow_toad", "crystal_golem", "hollow_matriarch", "the_watcher", "swamp_witch", "gleamling", "thunderhead", "dreadpox", "grub_keeper", "mole_hag", "gloom_gnome", "hexed_puppet", "labyrinth_sprite", "mazziki", "tribal_marksman"],
    "Heals 30% of the damage it does."),
  // (60 energy since 2026-12-06, the user: at 50 it out-hit Vampiric Bite for less and carried the bigger heal; dearer, it's kept for the finish.)
  move("Feast", "melee", "beast", 70, 45, "uncommon", { kind: "feast", share: FEAST_HEAL },
    ["moss_wolf", "dire_wolf", "cave_bat", "hollow_matriarch", "veilstalker", "void_serpent", "shambler", "mr_shadows", "storm_phoenix", "deep_angler", "tunnel_wyrm", "plague_rat", "dreadpox", "pale_rider", "skinwing", "gutsnout", "mole_hag", "troglodyte_brute", "hexed_puppet", "mazziki"],
    "If it knocks the target out, it heals 30% of the target's max HP."),
  utility("Lick Wounds", "beast", 35, "common", { kind: "lick", heal: LICK_HEAL },
    ["moss_wolf", "bellow_toad", "dire_wolf", "ironhide", "cave_bat", "rust_beetle", "crystalback", "void_serpent", "shambler", "plague_rat", "glob", "skinwing", "gutsnout", "grub_keeper", "mole_hag", "mazziki"],
    "Heals 30% of its max HP and stops its bleeding. 5-round cooldown.", { cooldown: 5, self: true }),

  // The user's 2026-12-05 codex moves (docs/codex-moves-2026-12-draft.md): names, styles, races, rarities and what
  // they do the user's; the numbers Claude's, on the usual curve (half a power per energy; a multiplier for big
  // hits). Learners are the user's ticks (2026-12-05, the tick chart claude.ai/artifact/McU1x7yexTrZ1NGJEDrLH8;
  // Hunter's Mark kept Claude's draft list). The Mazziki and the Tribal Marksman were ticked too: they join
  // these lists when they're in the game.
  move("Reckless Swing", "melee", "beast", 125, 40, "uncommon", { kind: "reckless", hit: RECKLESS_SWING.hit, selfShare: RECKLESS_SWING.selfShare },
    ["amber_wasp", "aurelius", "bellow_toad", "cave_bat", "cinder_husk", "deep_angler", "dire_wolf", "flame_imp", "gravewarden", "grub_keeper", "gutsnout", "hollow_matriarch", "ironhide", "leafblade_scout", "mole_hag", "moss_wolf", "plague_rat", "rattlebones", "shambler", "thunderhead", "troglodyte_brute", "tunnel_wyrm", "veilstalker", "void_serpent", "mazziki"],
    "A big swing, but only 70% to land. A miss costs it half of what the swing would have done."),
  // (Hits on one target: 3 sure, then 50% a 4th, 30% a 5th, 10% a 6th, 5% a 7th, stopping at the first miss: 3.67 on average.)
  move("Barrage", "ranged", "humanoid", 20, 45, "rare", { kind: "multihit", min: 3, max: 7, odds: BARRAGE_ODDS },
    ["aurelius", "crystal_golem", "crystalback", "hollow_matriarch", "leafblade_scout", "rotgut_fly", "storm_phoenix", "sylvaran", "the_watcher", "thicket_archer", "thunderhead", "tribal_marksman"],
    "3 to 7 small hits in a row: 3 for sure, then 50% a 4th, 30% a 5th, 10% a 6th, 5% a 7th."),
  utility("Hunter's Mark", "humanoid", 30, "common", { kind: "mark", bonus: HUNTERS_MARK.bonus, rounds: HUNTERS_MARK.rounds, bossRounds: HUNTERS_MARK.bossRounds },
    ["thicket_archer", "leafblade_scout", "aurelius", "gravewarden", "swamp_witch", "sylvaran", "cinder_husk", "pale_rider", "hollow_matriarch", "veilstalker", "the_watcher", "mole_hag"],
    "Marks the target: Humanoid hits on it do +25% for 5 rounds (3 on a boss)."),
  move("Hail of Blades", "melee", "divine", 20, 40, "rare", { kind: "multihit", min: 2, max: 5 },
    ["cave_bat", "cinder_husk", "deep_angler", "dire_wolf", "flame_imp", "gravewarden", "ironhide", "leafblade_scout", "pale_rider", "shambler", "storm_phoenix", "sylvaran", "thicket_archer", "thunderhead", "troglodyte_brute", "veilstalker"],
    "2 to 5 small hits in a row, any count as likely."),
  utility("Roar", "beast", 30, "common", { kind: "weaken", loss: 0.5, minRounds: 2, maxRounds: 4 },
    ["amber_wasp", "aurelius", "bellow_toad", "cave_bat", "cinder_husk", "crystal_golem", "crystalback", "deep_angler", "dire_wolf", "dustwraith", "flame_imp", "glob", "gravewarden", "grub_keeper", "gutsnout", "hexed_puppet", "ironhide", "labyrinth_sprite", "mole_hag", "moss_wolf", "pale_rider", "plague_rat", "shambler", "skinwing", "storm_phoenix", "swamp_witch", "troglodyte_brute", "tunnel_wyrm", "veilstalker", "void_serpent", "mazziki"],
    "The target's attacks drop to 60% for 2–4 rounds, then 40% and 20% if it's roared at again. 5-round cooldown.", { cooldown: 5 }),
  move("Ice Spike", "ranged", "geo", 60, 35, "uncommon", undefined,
    ["crystal_golem", "crystalback", "deep_angler", "dire_wolf", "dust_sprite", "flicker_wisp", "gleamling", "rust_beetle", "storm_phoenix", "sylvaran", "the_watcher", "thicket_archer", "thunderhead", "tunnel_wyrm", "tribal_marksman"],
    "A plain hit of ice."),
  utility("Reflect", "divine", 35, "rare", { kind: "reflect", rounds: 1 },
    ["crystal_golem", "crystalback", "dreadpox", "dust_sprite", "flame_imp", "flicker_wisp", "gleamling", "gloom_gnome", "hexed_puppet", "labyrinth_sprite", "mole_hag", "mr_shadows", "swamp_witch", "sylvaran", "the_watcher", "thunderhead", "mazziki"],
    "Goes first. This round, any status aimed at it lands on whoever sent it (a cloud's breath too). 3-round cooldown.", { self: true, cooldown: 3 }),
  move("Sun Blaze", "magic", "geo", 140, 40, "rare", { kind: "charge" },
    ["cinder_husk", "crystal_golem", "crystalback", "dire_wolf", "dust_sprite", "dustwraith", "flame_imp", "flicker_wisp", "gleamling", "sylvaran", "the_watcher", "thunderhead", "mazziki"],
    "Charges for a turn, then one huge hit (free, and it still regains energy)."),
  utility("Frost Armour", "geo", 30, "common", { kind: "frostarmour", guard: FROST_ARMOUR.guard, rounds: FROST_ARMOUR.rounds, burst: FROST_ARMOUR.burst },
    ["crystal_golem", "crystalback", "dust_sprite", "gloom_gnome", "gravewarden", "gutsnout", "ironhide", "mole_hag", "rust_beetle", "thunderhead", "tunnel_wyrm", "mazziki"],
    "Its defences are +50% for 2 rounds; then the armour shatters on the foe in front for a small ranged hit. 5-round cooldown.", { self: true, cooldown: 5 }),
  utility("Soul Swap", "divine", 45, "epic", { kind: "soulswap" },
    ["crystal_golem", "dreadpox", "dustwraith", "gloom_gnome", "hexed_puppet", "ironhide", "labyrinth_sprite", "mole_hag", "mr_shadows", "sylvaran", "the_watcher", "thunderhead"],
    "Trades soul stones with the target until the fight ends (one with no stone gives nothing)."),
  move("Backstab", "melee", "underkin", 20, 20, "common", { kind: "backstab", mult: BACKSTAB_MULT },
    ["aurelius", "cave_bat", "cinder_husk", "crystal_golem", "deep_angler", "dire_wolf", "dreadpox", "flame_imp", "gloom_gnome", "gravewarden", "grub_keeper", "hexed_puppet", "hollow_matriarch", "ironhide", "labyrinth_sprite", "leafblade_scout", "mole_hag", "moss_wolf", "pale_rider", "plague_rat", "rattlebones", "rust_beetle", "skinwing", "swamp_witch", "sylvaran", "the_watcher", "thicket_archer", "troglodyte_brute", "veilstalker", "tribal_marksman"],
    "A small hit, 3× on a target swapping out this turn: it strikes before the swap."),
  move("Brittle Snap", "magic", "geo", 40, 35, "uncommon", { kind: "brittle", bonus: BRITTLE_BONUS },
    ["crystal_golem", "crystalback", "dire_wolf", "dust_sprite", "dustwraith", "flame_imp", "flicker_wisp", "gleamling", "gloom_gnome", "hexed_puppet", "ironhide", "labyrinth_sprite", "rust_beetle", "sylvaran", "the_watcher", "thunderhead", "mazziki"],
    "The target turns brittle: the next melee hit on it does +50%, and clears it."),
  // The user's 2026-12-13 codex moves (docs/codex-moves-2026-12-13-draft.md): names, styles, races, rarities, what
  // they do, the learners and the power and energy the user's (the tick chart claude.ai/artifact/TePMUaa3yJW2wgKzyRHZFP;
  // Cull's 3-round cooldown); the rest of the numbers Claude's draft (🧪).
  move("Bloodthirst", "melee", "underkin", 35, 40, "rare", { kind: "bloodthirst" },
    ["cave_bat", "cinder_husk", "deep_angler", "dire_wolf", "glob", "gravewarden", "grub_keeper", "gutsnout", "hollow_matriarch", "leafblade_scout", "mole_hag", "moss_wolf", "pale_rider", "plague_rat", "shambler", "skinwing", "storm_phoenix", "troglodyte_brute", "tunnel_wyrm", "veilstalker", "void_serpent"],
    "If it knocks the foe out, the same swing hits the next one as it comes in."),
  utility("Life Swap", "divine", 35, "rare", { kind: "lifeswap" },
    ["dreadpox", "flame_imp", "flicker_wisp", "gleamling", "hexed_puppet", "labyrinth_sprite", "mazziki", "mole_hag", "mr_shadows", "pale_rider", "swamp_witch", "the_watcher", "tribal_marksman"],
    "Trades HP % with the target. Once a fight; not with a boss.", { once: true }),
  utility("Smell Weakness", "beast", 20, "common", { kind: "sniff" },
    ["amber_wasp", "aurelius", "bellow_toad", "cave_bat", "cinder_husk", "crystal_golem", "crystalback", "deep_angler", "dire_wolf", "dreadpox", "dust_sprite", "dustwraith", "flame_imp", "flicker_wisp", "gleamling", "glob", "gloom_gnome", "gravewarden", "grub_keeper", "gutsnout", "hexed_puppet", "hollow_matriarch", "ironhide", "labyrinth_sprite", "leafblade_scout", "mazziki", "mole_hag", "moss_wolf", "mr_shadows", "pale_rider", "plague_rat", "rattlebones", "rotgut_fly", "rust_beetle", "shambler", "skinwing", "swamp_witch", "sylvaran", "the_watcher", "thicket_archer", "thunderhead", "tribal_marksman", "troglodyte_brute", "tunnel_wyrm", "veilstalker", "void_serpent"],
    "Sniffs out which of the target's three defences is lowest, for the rest of the fight."),
  utility("Substitute", "humanoid", 35, "common", { kind: "substitute", share: SUBSTITUTE_SHARE },
    ["crystalback", "dreadpox", "glob", "gravewarden", "gutsnout", "hexed_puppet", "ironhide", "mazziki", "mole_hag", "plague_rat", "rattlebones", "rust_beetle", "tunnel_wyrm"],
    "Swaps to a teammate you pick, who comes in with half of each stat change it had (150% → 125%).", { self: true }),
  utility("Copycat", "beast", 35, "epic", { kind: "copycat" },
    ["amber_wasp", "aurelius", "bellow_toad", "cave_bat", "cinder_husk", "crystal_golem", "crystalback", "deep_angler", "dire_wolf", "dreadpox", "dust_sprite", "dustwraith", "flame_imp", "flicker_wisp", "gleamling", "glob", "gloom_gnome", "gravewarden", "grub_keeper", "gutsnout", "hexed_puppet", "hollow_matriarch", "ironhide", "labyrinth_sprite", "leafblade_scout", "mazziki", "mole_hag", "moss_wolf", "mr_shadows", "pale_rider", "plague_rat", "rattlebones", "rotgut_fly", "rust_beetle", "shambler", "skinwing", "storm_phoenix", "swamp_witch", "sylvaran", "the_watcher", "thicket_archer", "thunderhead", "tribal_marksman", "troglodyte_brute", "tunnel_wyrm", "veilstalker", "void_serpent"],
    "Goes first. Copies each of the target's stat increases that beats its own, till it swaps out."),
  move("Cull", "melee", "underkin", 55, 40, "rare", { kind: "cull", gain: CULL_GAIN },
    ["cave_bat", "cinder_husk", "deep_angler", "dire_wolf", "dreadpox", "flame_imp", "gloom_gnome", "gravewarden", "grub_keeper", "hollow_matriarch", "leafblade_scout", "mole_hag", "pale_rider", "rattlebones", "storm_phoenix", "sylvaran", "the_watcher", "tribal_marksman", "troglodyte_brute", "tunnel_wyrm", "veilstalker", "void_serpent"],
    "A knockout: +50% melee attack and agility, kill on kill, till it swaps out. 3-round cooldown.", { cooldown: 3 }),
  utility("Crystal Focus", "geo", 30, "uncommon", { kind: "focus" },
    ["amber_wasp", "aurelius", "cave_bat", "cinder_husk", "crystal_golem", "crystalback", "deep_angler", "dire_wolf", "dust_sprite", "flame_imp", "gravewarden", "gutsnout", "hexed_puppet", "hollow_matriarch", "ironhide", "labyrinth_sprite", "leafblade_scout", "moss_wolf", "pale_rider", "rattlebones", "rotgut_fly", "shambler", "skinwing", "storm_phoenix", "sylvaran", "the_watcher", "thicket_archer", "thunderhead", "tribal_marksman", "troglodyte_brute", "veilstalker"],
    "Its multi-hit moves land more hits till it swaps out.", { self: true }),
  // The user's 2026-12-22 codex moves (the draft doc claude.ai/artifact/45bq1XFWnFdyKhSbGuhDzQ): names, styles, races,
  // rarities, what they do, the power and energy, and the learners the user's (the tick chart
  // claude.ai/artifact/QvqxCzmEFfkbb6ufnbo2dc; Judgement melee, the user); the rest Claude's draft (🧪).
  move("Fire Bolt", "magic", "humanoid", 40, 30, // (45 till 2026-12-23, the user: it out-hit Brittle Snap against Master)
    "uncommon", { kind: "ignite", mult: 2, chance: FIRE_BOLT_IGNITE },
    ["cinder_husk", "crystalback", "dustwraith", "flame_imp", "flicker_wisp", "gleamling", "gloom_gnome", "mazziki", "mole_hag", "storm_phoenix", "swamp_witch", "thunderhead", "tribal_marksman", "tunnel_wyrm"],
    "10% chance to set a poison cloud under the target alight: this hit doubles, and the cloud burns away."),
  move("Judo Throw", "melee", "humanoid", 25, 30, "common", { kind: "judo" },
    ["cave_bat", "gloom_gnome", "gravewarden", "grub_keeper", "leafblade_scout", "sylvaran", "thicket_archer", "tribal_marksman", "veilstalker"],
    "Goes last. Then it throws the target out, and a random teammate of theirs comes in."),
  move("Mud Bolt", "magic", "underkin", 30, 20, "common", undefined,
    ["bellow_toad", "cave_bat", "crystal_golem", "crystalback", "dust_sprite", "dustwraith", "gloom_gnome", "grub_keeper", "gutsnout", "hexed_puppet", "labyrinth_sprite", "mazziki", "mole_hag", "plague_rat", "rust_beetle", "shambler", "thunderhead", "tribal_marksman", "troglodyte_brute", "tunnel_wyrm"],
    "A plain hit of mud."),
  move("Bone Boomerang", "ranged", "underkin", 80, 40, "uncommon", { kind: "boomerang", minRounds: BOOMERANG_ROUNDS.min, maxRounds: BOOMERANG_ROUNDS.max },
    ["cave_bat", "cinder_husk", "dreadpox", "grub_keeper", "pale_rider", "rattlebones", "storm_phoenix", "sylvaran", "tribal_marksman", "troglodyte_brute"],
    "No hit now: it lands 2–5 rounds later on whoever is in front, as hard as it was thrown. Several can be in the air."),
  move("Conjure Cave-in", "magic", "underkin", 80, 45, "epic", { kind: "seal", rounds: 1, chance: 1 },
    ["crystalback", "dustwraith", "gloom_gnome", "hexed_puppet", "ironhide", "labyrinth_sprite", "mazziki", "mole_hag", "mr_shadows", "the_watcher", "thunderhead", "tunnel_wyrm"],
    "A big hit, and the target can't swap out next round. 2-round cooldown.", { cooldown: 2 }),
  move("Bone-barb Harpoon", "ranged", "underkin", 75, 45, "legendary", { kind: "harpoon" },
    ["cave_bat", "gravewarden", "grub_keeper", "hollow_matriarch", "moss_wolf", "pale_rider", "rattlebones", "storm_phoenix", "sylvaran", "tribal_marksman", "troglodyte_brute"],
    "Drags a random foe off their bench and into the fight (the one in front goes back), then hits it. 2-round cooldown.", { cooldown: 2 }),
  move("Jungle Echo", "magic", "beast", 35, 30, "common", { kind: "chain", step: 0.1, cap: 1 },
    ["amber_wasp", "aurelius", "bellow_toad", "crystalback", "dire_wolf", "dreadpox", "flame_imp", "gloom_gnome", "grub_keeper", "gutsnout", "hollow_matriarch", "ironhide", "mazziki", "mole_hag", "moss_wolf", "plague_rat", "skinwing", "tribal_marksman", "tunnel_wyrm", "veilstalker", "void_serpent"],
    "+10% each time in a row (up to 10 times: +100%)."),
  move("Venom Strike", "magic", "toxic", 45, 35, "uncommon", { kind: "poison", chance: 0.05, tick: 0.05, minRounds: 3, maxRounds: 5 },
    ["bellow_toad", "dreadpox", "gloom_gnome", "grub_keeper", "mazziki", "mr_shadows", "plague_rat", "rotgut_fly", "shambler", "swamp_witch", "the_watcher", "tribal_marksman", "void_serpent"],
    "5% chance to poison the target: 5% of its max HP a round for 3–5 rounds."),
  move("Toxbomb", "magic", "toxic", 35, 40, "rare", { kind: "toxbomb", within: TOXBOMB.within },
    ["bellow_toad", "dreadpox", "glob", "gloom_gnome", "grub_keeper", "hexed_puppet", "hollow_matriarch", "labyrinth_sprite", "leafblade_scout", "mazziki", "mole_hag", "plague_rat", "rotgut_fly", "swamp_witch", "the_watcher", "tribal_marksman", "void_serpent"],
    "Hits every foe on the field. One it hit that faints within 2 rounds leaves a poison cloud under its team. 3-round cooldown.", { cooldown: 3 }),
  move("Judgement", "melee", "undead", 85, 40, "rare", undefined,
    ["crystal_golem", "dreadpox", "gravewarden", "ironhide", "pale_rider", "troglodyte_brute", "tunnel_wyrm"],
    "A huge blow. 4-round cooldown.", { cooldown: 4 }),
  utility("Countdown", "undead", 25, "rare", { kind: "countdown", from: COUNTDOWN_FROM },
    ["hexed_puppet", "labyrinth_sprite", "pale_rider"],
    "Starts a count of 3 on the foes' side; each Countdown (from any of yours) takes 1 off. At 0, the foe in front faints. Not a boss."),
];
