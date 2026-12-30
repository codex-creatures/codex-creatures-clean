// app/lab/props/props.ts — /lab/props's list of the Labyrinth's 3D things and where each stands, and what you
// do to walk (kept apart from PropsScene.tsx, so the page lists them without loading Three.js).

export const COLS = 5, GAP_X = 2.6, GAP_Z = 2.6;
// `group`: what's in the game, or a lab draft (the props brief, 2026-12-30): an improved version of one that's in the game,
// or a new one. A draft is drawn from its `recipe` (a flame on each wick; a wall's on a bit of wall, `mount` u up it).
export type PropGroup = "game" | "improved" | "new";
export type PropEntry = { id: string; name: string; where: string; group?: PropGroup; recipe?: string; flame?: [number, number]; mount?: number };
export const GROUPS: { group: PropGroup; title: string }[] = [
  { group: "game", title: "In the game" }, { group: "improved", title: "Improved (not in the game yet)" }, { group: "new", title: "New (not in the game)" },
];
// Every one, in the order they're laid out (row by row, COLS a row).
export const PROPS: PropEntry[] = [
  { id: "chest", name: "Treasure chest", where: "Chest rooms, mini bosses, the boss" },
  { id: "golden", name: "Golden chest", where: "1 in 10 mini bosses (a Gold Key opens it)" },
  { id: "stash", name: "Stash (sack)", where: "Stashes, by campfires" },
  { id: "money", name: "Money stash", where: "1 stash in 4: its gold grows with the dungeon" },
  { id: "store-crate", name: "Storehouse crate", where: "A storehouse's stores (searched)" },
  { id: "corner-crates", name: "Corner crates", where: "Rooms' corners (v17: searchable)" },
  { id: "stacked-crates", name: "Stacked crates", where: "A stockroom's stores (v18: searched)" },
  { id: "barrel", name: "Barrel", where: "Rooms' corners, a storehouse (searched)" },
  { id: "barrels", name: "Barrels (two)", where: "Rooms' corners" },
  { id: "pots", name: "Pots", where: "Rooms' corners (scenery)" },
  { id: "bookcase", name: "Bookcase", where: "Against rooms' walls, libraries" },
  { id: "broken", name: "Broken bookcase", where: "Libraries" },
  { id: "lectern", name: "Lectern", where: "Libraries" },
  { id: "table", name: "Table", where: "Rooms, now and then" },
  { id: "deck", name: "Deck of cards", where: "On a table, now and then" },
  { id: "cage", name: "Cage", where: "The Encampment's camp, encampment rooms" },
  { id: "dynamite", name: "Labyrinth Stone", where: "A storehouse's floor (glows till taken; the dynamite till 2026-11-19)" },
  { id: "campfire", name: "Campfire", where: "Campfire rooms" },
  { id: "gem", name: "Healing gem", where: "Pool rooms" },
  { id: "torch", name: "Standing torch", where: "The way to the boss" },
  { id: "candles", name: "Candles", where: "On the floor, on tables (lit as you come near)" },
  { id: "sconce", name: "Wall torch", where: "Rooms' top walls, tunnels' sides" },
  { id: "skull", name: "Skull and bones", where: "Rooms' corners, the crypt" },
  { id: "nest", name: "Nest", where: "Rooms' corners, the crypt" },
  { id: "backpack", name: "Backpack", where: "A storehouse's floor (taken)" },
  { id: "club", name: "Klutz's Club", where: "The first quest's corridor (glows till taken)" },
  // Improved: drafts beside the ones in the game, for the user to pick (the game still draws the ones above).
  { id: "candles-v2", name: "Candles v2", where: "Would replace: Candles", group: "improved", recipe: "dungeon-candles-v2", flame: [0.05, 0.09] },
  { id: "candles-v2b", name: "Candles: a pair on a dish", where: "Another candle group, for variety (one picked per spot)", group: "improved", recipe: "dungeon-candles-v2b", flame: [0.05, 0.09] },
  { id: "candles-v2c", name: "Candles: one in a holder", where: "Another candle group, for variety (one picked per spot)", group: "improved", recipe: "dungeon-candles-v2c", flame: [0.05, 0.09] },
  { id: "candles-v2d", name: "Candles: stubs", where: "Another candle group, for variety (one picked per spot)", group: "improved", recipe: "dungeon-candles-v2d", flame: [0.05, 0.09] },
  { id: "candles-v2e", name: "Candles: one knocked over", where: "Another candle group, for variety (one picked per spot)", group: "improved", recipe: "dungeon-candles-v2e", flame: [0.05, 0.09] },
  { id: "torch-v2", name: "Standing torch v2", where: "Would replace: Standing torch", group: "improved", recipe: "dungeon-standing-torch-v2", flame: [0.12, 0.2] },
  { id: "backpack-v2", name: "Backpack v2", where: "Would replace: Backpack", group: "improved", recipe: "dungeon-backpack-v2" },
  { id: "nest-bones", name: "Crypt nest: bones", where: "Would replace the Nest in the Trials' crypt", group: "improved", recipe: "dungeon-nest-bones" },
  { id: "nest-skulls", name: "Crypt nest: skulls", where: "Would replace the Nest in the Trials' crypt", group: "improved", recipe: "dungeon-nest-skulls" },
  // New: scenery for the user to pick from; nothing places them.
  { id: "brazier", name: "Iron brazier", where: "Any room; guard posts, the outpost, the crypt", group: "new", recipe: "new-brazier" },
  { id: "weapon-rack", name: "Weapon rack", where: "Guard posts, encampments, the outpost, the Knight's hall", group: "new", recipe: "new-weapon-rack" },
  { id: "sacks", name: "Sacks", where: "Storehouses, stockrooms, encampments, the quarry, the outpost", group: "new", recipe: "new-sacks" },
  { id: "firewood", name: "Firewood stack", where: "Encampments, campfires, dining rooms, the outpost, the quarry", group: "new", recipe: "new-firewood" },
  { id: "shield-helm", name: "Shield and helmet", where: "Any room's corner; guard posts, the crypt, the outpost", group: "new", recipe: "new-shield-helm" },
  { id: "rope", name: "Rope coil", where: "Storehouses, stockrooms, the quarry, the outpost", group: "new", recipe: "new-rope" },
  { id: "banner", name: "Banner", where: "Any room's top wall; the boss's room, guard posts, the Knight's hall", group: "new", recipe: "new-banner", mount: 1.75 },
  { id: "chains", name: "Chains and shackles", where: "Any room's top wall; cages, guard posts, the crypt", group: "new", recipe: "new-chains", mount: 1.3 },
  { id: "sarcophagus", name: "Sarcophagus", where: "The crypt (shut, or opened)", group: "new", recipe: "new-sarcophagus" },
  { id: "tombstones", name: "Tombstones", where: "The crypt, the catacombs", group: "new", recipe: "new-tombstones" },
];
export const groupOf = (p: PropEntry): PropGroup => p.group ?? "game";
export const ROWS = Math.ceil(PROPS.length / COLS);
// How far each one reaches from its middle, across and front to back (u), for walking round it.
export const REACH: Record<string, [number, number]> = {
  chest: [0.7, 0.5], golden: [0.7, 0.5], stash: [0.4, 0.4], money: [0.45, 0.45], "store-crate": [0.7, 0.5], "corner-crates": [0.75, 0.55], "stacked-crates": [0.75, 0.55],
  barrel: [0.4, 0.4], barrels: [0.85, 0.45], pots: [0.5, 0.45], bookcase: [0.8, 0.35], broken: [0.8, 0.35], lectern: [0.35, 0.3],
  table: [0.8, 0.45], deck: [0.8, 0.45], cage: [0.6, 0.6], dynamite: [0.25, 0.25], campfire: [0.5, 0.5], gem: [0.5, 0.5], torch: [0.15, 0.15],
  candles: [0.2, 0.2], sconce: [0.15, 0.3], skull: [0.25, 0.3], nest: [0.35, 0.3], backpack: [0.25, 0.2], club: [0.35, 0.2],
  "candles-v2": [0.2, 0.2], "candles-v2b": [0.2, 0.2], "candles-v2c": [0.25, 0.2], "candles-v2d": [0.22, 0.2], "candles-v2e": [0.2, 0.2], "torch-v2": [0.3, 0.3], "backpack-v2": [0.3, 0.2], "nest-bones": [0.35, 0.3], "nest-skulls": [0.35, 0.3],
  brazier: [0.32, 0.32], "weapon-rack": [0.55, 0.3], sacks: [0.42, 0.35], firewood: [0.34, 0.3], "shield-helm": [0.4, 0.3], rope: [0.42, 0.35],
  banner: [0.35, 0.15], chains: [0.3, 0.15], sarcophagus: [0.65, 0.65], tombstones: [0.48, 0.3],
};
export const spotOf = (i: number) => ({ x: (i % COLS - (COLS - 1) / 2) * GAP_X, z: Math.floor(i / COLS) * GAP_Z });

// Walking: the stick's push, a tapped spot to walk to, a prop to stand by; and where you are now, for the
// camera to follow. (Plain shared objects: the page and the scene both write them, outside React's state.)
export type WalkInput = { push: { x: number; y: number } | null; target: { x: number; z: number } | null; jump: number | null };
export const WALK_INPUT: WalkInput = { push: null, target: null, jump: null };
export const FOLLOW = { x: 0, z: 0, set: false };
