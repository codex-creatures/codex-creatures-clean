// lib/creatures/racesV2.ts
// Combat V2 races (live since 2026-10-26). Seven races
// replace the class triangle: a move's race against the target's race(s)
// decides how well it lands (the chart and maths: lib/combat/raceChart.ts).
// Creatures can have one or two races.
//
// Everything here is a first draft for the sims: who belongs to which race,
// and which race each of today's moves counts as.

export type RaceV2 = "undead" | "divine" | "beast" | "underkin" | "geo" | "humanoid" | "toxic";

export const RACES_V2: RaceV2[] = ["undead", "divine", "beast", "underkin", "geo", "humanoid", "toxic"];

// Every species' race(s), by what it is and how it looks. Klutz and the
// boss parts have none for now: they take and deal neutral damage. So does the
// Baby Cyclops (the first quest's thief and the Encampment's chief; the user,
// 2026-11-20: "he is neutral": the first fight teaches your own race's match
// bonus, not what beats what).
export const SPECIES_RACES: Record<string, RaceV2[]> = {
  // Old Beast
  moss_wolf:        ["beast"],
  amber_wasp:       ["beast", "toxic"], // a venomous sting (the user, 2026-10-27)
  bellow_toad:      ["beast", "toxic"], // poison glands, always spitting
  dire_wolf:        ["beast", "divine"],  // the Mythiclaw (the user, 2026-11-26; was the Dire Wolf, Beast): still Beast's Epic first
  ironhide:         ["beast"],
  // Old Underkin
  cave_bat:         ["underkin"],
  rust_beetle:      ["underkin"],
  crystalback:      ["geo", "beast"],
  crystal_golem:    ["geo"],
  hollow_matriarch: ["underkin", "beast"],  // a cave spider (the user, 2026-10-26)
  // Old Etherial
  dust_sprite:      ["geo"],                // a wind spirit
  flicker_wisp:     ["divine"],
  veilstalker:      ["divine", "underkin"], // half out of phase (was Undead: that left Undead two Rares)
  the_watcher:      ["divine"],
  void_serpent:     ["divine", "beast"],
  // Old Undead
  rattlebones:      ["undead"],
  shambler:         ["undead", "toxic"], // rotting
  dustwraith:       ["undead", "geo"],      // a whirlwind with a grudge
  mr_shadows:       ["undead"],
  storm_phoenix:    ["undead", "beast"],    // the Skull Raven
  // Old Elvish
  thicket_archer:   ["humanoid"],
  leafblade_scout:  ["humanoid"],
  aurelius:         ["humanoid", "beast"],  // a centaur
  swamp_witch:      ["humanoid", "toxic"],
  sylvaran:         ["humanoid"],
  // New in Combat V2 (lib/creatures/rosterV2.ts)
  gleamling:        ["divine"],
  flame_imp:        ["geo", "divine"],
  thunderhead:      ["geo"],
  deep_angler:      ["underkin"],
  tunnel_wyrm:      ["underkin", "geo"],    // armoured in stone
  plague_rat:       ["toxic", "beast"],
  rotgut_fly:       ["toxic"],
  glob:             ["toxic"],
  dreadpox:         ["toxic", "undead"], // the user's: Undead and Toxic
  pale_rider:       ["undead", "humanoid"],   // the user: a rider, not a plague (so Toxic has no Legendary)
  // The user's picks (2026-11-26)
  skinwing:         ["beast"],
  gutsnout:         ["beast"],
  grub_keeper:      ["underkin"],
  mole_hag:         ["underkin", "beast"],
  gloom_gnome:      ["underkin"],
  cinder_husk:      ["geo", "humanoid"],     // the user, 2026-11-26: Geo, not Undead
  troglodyte_brute: ["underkin"],
  gravewarden:      ["humanoid"],
  hexed_puppet:     ["undead"],
  labyrinth_sprite: ["divine"],             // the user's, 2026-11-26
  // The user's two of 2026-12-05.
  mazziki:          ["beast"],
  tribal_marksman:  ["humanoid", "toxic"],
};

// A race for each of today's moves (the live rules' "drafted" mode). Moves
// not listed (the bosses') are neutral.
export const MOVE_RACES: Record<string, RaceV2> = {
  // Melee
  "Flick": "humanoid", "Jab": "humanoid", "Slash": "beast", "Hexblade": "undead", "Heavy Blow": "beast",
  "Crush": "geo", "Soul Rend": "undead", "Devastator": "beast",
  // Ranged
  "Pebble Shot": "underkin", "Stone Throw": "underkin", "Bolt": "humanoid", "Hex Arrow": "undead",
  "Piercing Shot": "humanoid", "Boulder Toss": "geo", "Cursed Volley": "undead", "Annihilator": "divine",
  // Magic
  "Spark": "geo", "Frost Shard": "geo", "Hex": "toxic", "Firebolt": "geo", "Ice Lance": "geo",
  "Fireball": "geo", "Soul Drain": "undead", "Starfall": "divine",
  // Learnable
  "Cripple": "beast", "Crippling Shot": "humanoid", "Dash Lash": "beast", // (Hobble Hex lands neutral: the user, 2026-11-16)
  "Quick Bolt": "humanoid", "Quickcast": "divine", "Precise Slice": "humanoid", "Precise Shot": "humanoid",
  "Seeker Spark": "geo",
  // Race moves
  "Pounce": "beast", "Rabid Bite": "toxic", "Mirage": "divine", "Corpsify": "undead", "Bombard": "humanoid", "Erupt": "geo",
};
