// lib/trials/stage.ts
// The Trials' stages (docs/design/trials.md): fixed, hand-made walkable dungeons, the same for every player, built the
// way the first quest's run is (lib/dungeon/tutorialRun.ts): a layout, its rooms and every placement written by hand,
// saved at one world version (TRIALS_WORLD_V) as made, so the generator's changes never move them.
//
// A stage is a run of its own (a DungeonRun with `walk.trial`), made fresh from its data each time you enter it, with
// what you've already done laid over it: a container you've opened stays empty (and its guard gone), your party comes in
// with the health it had at the stage's entrance (its checkpoint, lib/trials/progress.ts).
// Pure rules and data helpers, no drawing.

import type { DungeonMap, MapNode } from "../dungeon/map";
import type { Layout, LayoutRoom, Tunnel } from "../dungeon/layout";
import type { Instance } from "../world/objects";
import type { RatHole, CobWeb } from "../dungeon/decor";
import type { Pt } from "../dungeon/floorplan";
import type { Campfire } from "../dungeon/campfire";
import type { DungeonRun, Enemy, Room, RoomKind, SackItem } from "../dungeon/run";
import type { CreatureProficiency } from "../creatures/creatureData";
import type { RaceV2 } from "../creatures/racesV2";
import type { AiLevel } from "../combat/thinkingAi";
import { CREATURE_BY_ID } from "../creatures/creatureData";
import { SPECIES_RACES } from "../creatures/racesV2";
import { CAMPFIRE_HEAL } from "../dungeon/campfire";
import { roomCentre } from "../dungeon/layout";
import { SCROLLS, type ScrollKind } from "../creatures/levels";
import { scrollDesc } from "../drops";

// The world version every Trials stage is saved at (its placements are written here by hand, so they never change with
// the generator; this only says which kinds of things a placement may be). Never raise it for an existing stage.
export const TRIALS_WORLD_V = 27;

// Tiles a block, in every stage (layout.ts BLOCK).
export const B = 2;
const S = 3; // subcells a tile (lib/world/grid.ts SUBCELLS)

// A thing where it stands, in tiles (the middle of a panel); turned into subcells for the saved placements.
export const at = (id: string, def: string, room: string, x: number, y: number, extra: Partial<Instance> = {}): Instance =>
  ({ id, def, room, sx: x * S, sy: y * S, ...extra });

// A room, in blocks (walls included), as layout.ts has them.
export const room = (id: string, shape: string, x: number, y: number, w: number, h: number, extra: Partial<LayoutRoom> = {}): LayoutRoom =>
  ({ id, shape, x, y, w, h, block: B, ...extra });

// A tunnel up from `lower` to `upper`, its 3 tiles across starting at tile column x: from the upper room's bottom wall
// to the lower one's top wall, their door rows included (as tutorialRun.ts's).
export function up(lower: LayoutRoom, upper: LayoutRoom, x: number): Tunnel {
  const y = (upper.y + upper.h) * B - 1;
  return { key: `${lower.id}-${upper.id}`, a: lower.id, b: upper.id, up: true, rect: { x, y, w: 3, h: lower.y * B - y + 1 } };
}
// A tunnel sideways from `left` to `right`, its 3 tiles across starting at tile row y.
export function side(left: LayoutRoom, right: LayoutRoom, y: number): Tunnel {
  const x = (left.x + left.w) * B - 1;
  return { key: `${left.id}-${right.id}`, a: left.id, b: right.id, up: false, rect: { x, y, w: right.x * B - x + 1, h: 3 } };
}

// A foe, fixed: its species, level and moves as written (a Trials foe, `fixed`: no level spread, no extra codex move,
// lib/dungeon/run.ts enemyFighter), its species' own proficiency. name: what the fight calls it (a guardian's title).
export function foe(creatureId: string, level: number, moves: string[], extra: Partial<Enemy> = {}): Enemy {
  const t = CREATURE_BY_ID[creatureId];
  if (!t) throw new Error(`trials: no creature ${creatureId}`);
  return { creatureId, proficiency: { ...(t.proficiency as CreatureProficiency) }, moves, gear: [], level, fixed: true, ...extra };
}

// What a stage is. Everything a run needs, plus the Trials' own parts: what each room is for and what it tells you.
export type TrialStage = {
  id: string;                  // stable, never shown (a container's id is `${id}:${room}`)
  name: string;                // "The Burial Chambers"
  layout: Layout;
  kinds: Record<string, RoomKind>; // each room's kind on the scroll (the start's is "entrance")
  rooms: Record<string, Room>; // every room but the start, as it is the first time
  startRoom?: Room;            // the start's own room, if it holds anything
  startAt: Pt;                 // where you stand as you come in
  placements: Instance[];   // everything standing in it, by hand (saved as the run's `placed`)
  life: { puddles: Pt[]; holes: RatHole[]; webs: CobWeb[] };
  fire?: Pt;                   // a campfire in the first room (the crypt's stages 2 and 3), its tile
  seed: number;                // where foes look and who's busy (foes.ts foeMoods): fixed, so the same every time
  required: string[];          // the rooms whose fight you can't get past (the guardian's not in it)
  optional: string[];          // the rooms with a fight you can walk past
  // What it tells you: a line as you first walk into a room, and what a searched bookcase (`shelf:<room>`) says.
  lines?: Record<string, string>;
  shelves?: Record<string, string>;
  guardianLine?: string;       // said once its guardian falls
  lesson: string;              // the defeat screen's advice: what the stage asks of you
  levels: AiLevel;             // how well its foes play
};

export type TrialMarker = { chapter: string; dungeon: string; stage: string; expedition: string; life: TrialStage["life"] };

// The container in a room (a guard's chest, a guardian's chest), by a stable id.
export const containerId = (stage: string, room: string) => `${stage}:${room}`;

// Made fresh from its data: the party at the given health (a share of max HP each; 0 knocked out), what's been opened
// before left empty and unguarded (and the room done), and the marker that ties it to its expedition.
export function startTrialStage(stage: TrialStage, chapter: string, dungeon: string, expedition: string, team: string[], hp: Record<string, number>, opened: ReadonlySet<string> = new Set()): DungeonRun {
  const map = stageMap(stage);
  const rooms: Record<string, Room> = {};
  for (const [id, r] of Object.entries(stage.rooms)) {
    const taken = opened.has(containerId(stage.id, id)) && id !== stage.layout.boss;
    // (An optional guard's chest you've already emptied: the room stands beaten, its chest open and empty. The secret's
    // barred pocket: its gate open, its chest empty.)
    rooms[id] = !taken ? structuredClone(r) : r.pocket ? { ...structuredClone(r), sack: [], opened: true, pocketOpen: true }
      : { ...r, done: true, sack: [], opened: true, container: "chest" };
  }
  const fires: Campfire[] = stage.fire ? [{ room: stage.layout.start, ...stage.fire, left: CAMPFIRE_HEAL }] : [];
  return {
    id: crypto.randomUUID(), runNumber: 0, startedAt: new Date().toISOString(),
    party: [...team], team: [...team], hp: Object.fromEntries(team.map((id) => [id, hp[id] ?? 1])),
    room: 0, map, path: [map.start], cleared: stage.startRoom ? [] : [map.start], current: stage.startRoom ? structuredClone(stage.startRoom) : null,
    loot: [], status: "exploring", inside: true,
    walk: {
      layout: stage.layout, rooms, seed: stage.seed, at: stage.startAt, room: map.start, line: null, fires,
      v: TRIALS_WORLD_V, placed: stage.placements, trial: { chapter, dungeon, stage: stage.id, expedition, life: stage.life },
    },
  };
}

// The scroll: a node per room at its middle, linked by its tunnels, each of its kind. No lair to find (map.quest:
// a stage's end isn't a Labyrinth clear, run.ts wonAtTop), so its guardian's room shows as you reach it.
export function stageMap(stage: TrialStage): DungeonMap {
  const nodes: Record<string, MapNode> = {};
  for (const r of Object.values(stage.layout.rooms)) {
    nodes[r.id] = { id: r.id, ...roomCentre(r), kind: r.id === stage.layout.start ? "entrance" : stage.kinds[r.id] ?? "empty", links: [] };
  }
  for (const t of stage.layout.tunnels) { nodes[t.a].links.push(t.b); nodes[t.b].links.push(t.a); }
  return { h: stage.layout.h * B, start: stage.layout.start, boss: stage.layout.boss, nodes, quest: true };
}

// The stage's runs carry their marker; anything else isn't a Trials run.
export const trialOf = (run: Pick<DungeonRun, "walk"> | null | undefined): TrialMarker | undefined => run?.walk?.trial;

// The fights in a stage: every room with foes, and its guardian.
export const fightRooms = (stage: TrialStage) => [...stage.required, ...stage.optional, stage.layout.boss];

// The foes' races in a stage (every one of them should be its dungeon's race).
export const stageRaces = (stage: TrialStage): RaceV2[][] =>
  fightRooms(stage).flatMap((id) => (stage.rooms[id]?.enemies ?? []).map((e) => e.races ?? speciesRaces(e.creatureId)));
const speciesRaces = (id: string): RaceV2[] => SPECIES_RACES[id] ?? [];

// A room of foes standing their ground (none walk), in its order.
export const fightRoom = (kind: RoomKind, enemies: Enemy[], level: AiLevel, sack?: SackItem[]): Room =>
  ({ kind, enemies, level, gold: 0, done: false, ...(sack ? { sack } : {}) });

// A scroll lying in a container, its id fixed by where it lies (the container is opened once, ever, so there's only
// ever one), made without rolling anything: a stage's data never rolls or draws an id as it loads.
export const scrollIn = (where: string, kind: ScrollKind): SackItem => ({
  gear: { id: `trials:${where}:${kind}`, barcode: "", dropType: "item", itemCategory: "consumable", rarity: SCROLLS[kind].rarity, roll: 0,
    name: SCROLLS[kind].name, scroll: kind, desc: scrollDesc(kind), createdAt: "2026-12-26T00:00:00.000Z" },
});
