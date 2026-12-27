// lib/world/walkWorld.ts
// What's in a walkable run's rooms (docs/world-spec.md §5.4), when the walk
// screen opens: the foes where they start, the lab's decor, and the things to
// tap as the rooms stand now, with where you may walk round them. Pure: the
// walk screen (components/WalkView.tsx) and the phase-0 goldens
// (tests/walkBaseline.ts) both call it, so they can't drift apart.
//
// The wall torches, candles, the card witch's start, where each room's things
// stand and where its foes start are saved in the run (phases 2a and 2a′:
// lib/world/placements.ts; made by lib/world/place.ts in a new run, by
// lib/world/compat/v0.ts in one from before phase 2b). Still worked out from
// the run's seed each time: the lab's decor (seed + 707) and banners (808), and
// the game's puddles and mouse holes (909).
// The old rules' saved ones had 303 (foes), 404 (the witch), 505 (wall
// torches) and 606 (candles); the new rules give each room's pass its own.

import { roomCentre, floorsOf, stepRule, type Layout, type Progress } from "../dungeon/layout";
import type { Sconce, Candle } from "../dungeon/torch";
import { placeFloorLife, type RatHole, type CobWeb } from "../dungeon/decor";
import { spawnOf, parentOf, WAIT_FROM_TOP, type Foe } from "../dungeon/foes";
import { findPath, walkable, type CanStep } from "../dungeon/walk";
import { hasFight, fightContainer, type DungeonId, type Room } from "../dungeon/run";
import { waitsHere, bookcaseOf, type WalkRun } from "../dungeon/walkRun";
import { personLit, type Wanderer } from "../dungeon/people";
import { TUTORIAL_LIFE } from "../dungeon/tutorialRun";
import type { Campfire } from "../dungeon/campfire";
import type { DungeonMap } from "../dungeon/map";
import type { Floorplan, Pt } from "../dungeon/floorplan";
import { AROUND, objectDef, REACH_OBJECT, TAP_OBJECT } from "./objects";
import { panelAt } from "./grid";
import type { Placements } from "./placements";

// The walk screen's random numbers: a seeded stream (Park–Miller).
export function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
// What you've seen, saved as runs of [start, length] (WalkRun.known).
export const toRuns = (a: Uint8Array) => {
  const out: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] && !a[i - 1]) { let j = i; while (a[j]) j++; out.push(i, j - i); }
  return out;
};
export const fromRuns = (runs: number[] | undefined, size: number) => {
  const a = new Uint8Array(size);
  for (let k = 0; runs && k + 1 < runs.length; k += 2) a.fill(1, runs[k], Math.min(size, runs[k] + runs[k + 1]));
  return a;
};

export const centresOf = (layout: Layout) => Object.fromEntries(Object.values(layout.rooms).map((r) => [r.id, roomCentre(r)]));

// Every room, and a big room's second den (foes.ts spawnOf) where it has one.
export const roomIds = (layout: Layout, map: DungeonMap) => Object.keys(layout.rooms).sort().flatMap((id) => (map.nodes[spawnOf(id)] ? [id, spawnOf(id)] : [id]));

// The puddles and mouse holes the game draws (decor.ts placeFloorLife), clear of the things standing
// in the rooms (not the people who wander), the campfires, candles and wall torches.
export function placeFloorLifeOf(walk: WalkRun, plan: Floorplan, things: Thing[], candles: Candle[], sconces: Sconce[]): { puddles: Pt[]; holes: RatHole[]; webs: CobWeb[] } {
  // (Bones, pots and nests lying in a corner, world version 16, are walked over: a rat runs past them too.)
  if (walk.tutorial) return TUTORIAL_LIFE; // (its own, by hand: tutorialRun.ts)
  if (walk.trial) return walk.trial.life;   // (a Trials stage's, by hand too: lib/trials/stage.ts)
  const taken = [...things.filter((t) => !t.npc && !(t.inert && !t.solid)), ...(walk.fires ?? []), ...candles];
  return placeFloorLife(plan, taken, sconces, [walk.layout.start, walk.layout.boss], seeded(walk.seed + 909));
}

// How many foes a room has saved starts for (lib/world/compat/v0.ts), while
// it's still to beat: a waiting boss, or one for each of its enemies. A room
// that will only fight later (an ambush, once it's sprung) has them already,
// so its foes have somewhere to stand without anyone else's moving.
export const fightsLater = (r: Room) => r.kind === "encampment" && r.variant === "ambush" && !r.sprung;
export function foesToPlace(r: Room, dungeon: DungeonId): number {
  if (r.done || !(hasFight(r) || fightsLater(r))) return 0;
  return waitsHere(r, dungeon) ? 1 : r.enemies?.length ?? 0;
}

// A guarded chest's foes patrol close round it (foes.ts GUARD_REACH), all of
// them walking, instead of wandering the room (the user, 2026-11-09). A boss
// waiting at the top stays where it stands. Where they start is unchanged.
// A camp's foes guard its cages the same way, round the middle of the row
// (placed: where the cages stand; the user, 2026-11-09).
export function guarding(foes: Foe[], layout: Layout, room: (id: string) => Room | undefined, dungeon: DungeonId, placed?: Placements): Foe[] {
  return foes.map((f) => {
    const r = room(f.room);
    if (f.waits || !r || !hasFight(r) || r.done) return f;
    const cages = placed ? cageGuardSpot(placed, f.room, r) : undefined;
    if (cages) return { ...f, walks: true, guard: cages };
    if (fightContainer(r, dungeon) === "sack") return f;
    return { ...f, walks: true, guard: guardedSpot(layout, placed, f.room, r, dungeon), allRound: true }; // (sees all round: foes.ts)
  });
}

// A creature pack's foes (Room.pack, lib/dungeon/packs.ts) move about as one (foes.ts stepPack), so
// each is marked as the pack's and a walker (never busy: foeMoods). Not a boss waiting, nor a chest's
// guards (a pack keeping a chest guards it as any other room's foes do).
export function packed(foes: Foe[], room: (id: string) => Room | undefined): Foe[] {
  return foes.map((f) => (!f.waits && !f.guard && room(f.room)?.pack ? { ...f, pack: true as const, walks: true } : f));
}

// Where a camp's guards patrol: in front of the middle of its cages (a row along the top).
export function cageGuardSpot(placed: Placements, id: string, r: Room): Pt | undefined {
  const at = (r.cages ?? []).map((_, i) => placed.spot(`${id}#${i}`)).filter((q): q is Pt => !!q);
  if (at.length === 0) return undefined;
  const x = at.reduce((s, q) => s + q.x, 0) / at.length, y = Math.max(...at.map((q) => q.y));
  return { x: Math.round(x), y: Math.round(y) + 1 };
}

// Each fight room's foes, where they start: as saved in the run (lib/world/
// placements.ts), for the rooms still to beat, in the rooms' order. The same
// spots every time the screen opens, whatever's been beaten elsewhere (the foe
// fix, phase 2a′, the user, 2026-11-07); where they wander to is this visit's only.
export function foeStarts(placed: Placements, ids: string[], room: (id: string) => Room | undefined): Foe[] {
  return ids.flatMap((id) => {
    const r = room(id);
    return r && hasFight(r) && !r.done ? placed.foes.filter((f) => f.room === id) : [];
  });
}

// Something to tap, drawn where it lies: a room's chest, stash or treasure
// (at its middle), a beaten room's sack or chest, a pool, a large room's
// stores, a camp's cages (along its top; flag: "!" over one you can open), or
// someone in the room (the merchant, the librarian, the witch walking about).
// key: the room, or "<room>#<cage>". def: what it is (objects.ts), state:
// which of its pictures; solid and npc come from the definition.
export type Thing = { key: string; room: string; x: number; y: number; def: string; state?: string; open: boolean; solid: boolean;
  cage?: number; flag?: boolean; npc?: boolean; glow?: boolean; inert?: boolean; guarded?: boolean; deck?: true; golden?: true; money?: true /* a money stash's sack (run.ts MONEY_STASH) */;
  shelf?: true; lever?: true /* the lever that opens a sealed room (v20) */; vend?: true /* a room's vending machine (v24): `glow` while its light is on, `open` once sold out */; pocket?: true /* a barred pocket's chest (v25) */; bars?: true /* a barred pocket's bars or gate, shut: tapped, a line says a lever might open it */; pickup?: "dynamite" | "backpack" | "club"; empty?: true; turned?: true; crate?: number; box?: true;
  alcove?: true /* an open alcove's chest (v26) */; face?: 1 | 2 | 3 /* a chair turned (v26: 1 west, 2 north, 3 east; missing: south) */; tipped?: true /* a chair knocked over (v26) */ }; // crate: a storehouse's crate or barrel, to search (v16) // turned: a table end-on (v15) // golden: a golden chest (locked till a Gold Key opens it); inert: drawn, not tapped; guarded: opening it sets its guards on you; deck: a table's deck of cards (v13); shelf: a bookcase against a wall, to search (v14); pickup: a storehouse's find on its floor (v14); empty: an open chest with nothing left in it
const thingOf = (t: Omit<Thing, "solid" | "npc">): Thing => {
  const d = objectDef(t.def);
  return { ...t, solid: d.collision === "solid", ...(d.kind === "npc" ? { npc: true } : {}) };
};
const shut = (opened: boolean | undefined) => (opened ? "open" : "shut");
// (World version 14) What a run's saved placements say of a room's finds, for the screen (which never reads them itself):
// a codex in the bookcase against its wall; Klutz's dynamite lying on its floor (else it's among the crates).
export const shelfHasCodex = (walk: WalkRun | undefined, id: string) => !!walk?.placed?.some((i) => i.id === `shelf:${id}` && i.codex);
export const dynamiteOnFloor = (walk: WalkRun | undefined, id: string) => !!walk?.placed?.some((i) => i.id === `dynamite:${id}`);
// Where a placed thing stands (its subcell), by its id: for the labs, which mustn't read a run's placements themselves.
export const placedAt = (walk: WalkRun | undefined, id: string): { sx: number; sy: number } | undefined => { const i = walk?.placed?.find((p) => p.id === id); return i && { sx: i.sx, sy: i.sy }; };
// …and every one whose id starts so (a room's chairs, `chair:<room>:`), for the labs too.
export const placedLike = (walk: WalkRun | undefined, prefix: string): { id: string; sx: number; sy: number }[] => (walk?.placed ?? []).filter((p) => p.id.startsWith(prefix)).map((p) => ({ id: p.id, sx: p.sx, sy: p.sy }));
// Looted: opened, with nothing left in it. A chest stays, open and empty; a sack goes (the user, 2026-11-14).
const looted = (r: Room) => !!r.opened && (r.sack?.length ?? 0) === 0;
const emptied = (r: Room) => (looted(r) ? { empty: true as const } : {});

// Where a mini boss's or a boss's chest lies, there from the start for it to
// guard (the user, 2026-11-07): behind a boss waiting at the top of its room
// (beside it, a little behind, where a camp's cages stand along the top), else
// the room's middle. Worked out from the layout, the same every time.
export function guardedChestSpot(layout: Layout, id: string, r: Room, dungeon: DungeonId): Pt {
  const lr = layout.rooms[parentOf(id)];
  const centre = roomCentre(lr);
  if (!waitsHere(r, dungeon)) return centre;
  const top = floorsOf(lr).reduce((a, b) => (b.y < a.y ? b : a));
  const x = top.x + Math.floor(top.w / 2), y = Math.min(top.y + WAIT_FROM_TOP, top.y + top.h - 1);
  const at = r.cages ? { x: x + 2, y: y - 1 } : { x, y: y - 2 };
  const inStone = (lr.inner ?? []).some((q) => at.x >= q.x && at.x < q.x + q.w && at.y >= q.y && at.y < q.y + q.h);
  return at.y < top.y || inStone ? centre : at;
}
// (World version 11) A guarded storehouse's guard keeps the storehouse's own chest, where it was placed
// (the user, 2026-11-11): one chest, not a second in the middle that could stand on the first.
export function guardedSpot(layout: Layout, placed: Placements | undefined, id: string, r: Room, dungeon: DungeonId): Pt {
  const stores = r.kind === "storehouse" && (placed?.v ?? 0) >= 11 ? placed!.spot(`${id}:stores`) : undefined;
  return stores ?? guardedChestSpot(layout, id, r, dungeon);
}

// The things to tap, as the rooms stand now (`room`): each where it was placed
// (lib/world/placements.ts), the witch where she's got to, a beaten room's sack
// where it was dropped (else the room's middle, from the layout), a mini boss's
// or boss's chest where it guards it (shut; trying to open it before they're
// beaten sets them on you: the user, 2026-11-09).
// (World version 9) people who wander: each where they've got to (`people`, the sim's), a witch
// she's been played inert; a library's broken bookcases and its lectern; a campfire's stash.
export function thingsOf(layout: Layout, placed: Placements, ids: string[], room: (id: string) => Room | undefined, npcs: Foe[], spots: WalkRun["spots"], dungeon: DungeonId, people: Wanderer[] = []): Thing[] {
  const wanderers = people.flatMap((w): Thing[] => {
    const r = room(w.id);
    if (!r) return [];
    const def = w.kind === "witch" ? "witch" : `${w.kind}-walk`;
    return [thingOf({ key: w.id, room: w.id, x: Math.round(w.x), y: Math.round(w.y), def, open: false, ...(!personLit(w.kind, r) ? { inert: true } : {}) })];
  });
  return [...wanderers, ...ids.flatMap((id): Thing[] => {
    const r = room(id);
    if (!r) return [];
    const out: Thing[] = [];
    // A room's placed thing (`<room>:<key>`): one with no placement isn't there.
    const add = (key: string, t: Omit<Thing, "key" | "room" | "solid" | "npc" | "x" | "y">) => {
      const at = placed.spot(`${id}:${key}`);
      if (at) out.push(thingOf({ key: id, room: id, ...at, ...t }));
    };
    // (A chest room rolled golden, run.ts goldenChestRoom: drawn as the golden chest, with its glow.)
    if (r.kind === "chest" || r.kind === "treasure") add("chest", { def: "chest", state: shut(r.done), open: r.done, ...(r.done && (r.sack?.length ?? 0) === 0 ? { empty: true as const } : {}), ...(r.golden ? { golden: true as const } : {}) });
    else if ((r.kind === "stash" || (r.kind === "campfire" && r.sack)) && !looted(r)) add("sack", { def: "sack", state: shut(r.opened), open: !!r.opened, ...(r.money ? { money: true as const } : {}) });
    else if (r.kind === "library" && r.lectern) {
      add("lectern", { def: "lectern", open: false });
      for (let i = 0; placed.spot(`${bookcaseOf(id, i)}:bookcase`); i++) {
        const bid = bookcaseOf(id, i), b = room(bid), at = placed.spot(`${bid}:bookcase`)!;
        if (b) out.push(thingOf({ key: bid, room: bid, ...at, def: "bookcase", state: shut(b.opened), open: !!b.opened }));
      }
    }
    else if (r.kind === "pool") add("pool", { def: "pool", open: r.done, glow: !r.done });
    else if (r.kind === "cards") add("card-deck", { def: "card-deck", open: r.done });
    else if (r.kind === "merchant") add("merchant", { def: "merchant", open: false });
    else if (r.kind === "librarian" || (r.kind === "library" && r.librarian)) add("librarian", { def: "librarian", open: false });
    else if (r.kind === "witch") for (const n of npcs.filter((f) => f.room === id)) {
      // (Her game played out, she wanders on, with nothing more for you: the user, 2026-11-06.)
      const over = r.done || (!!r.witch && r.witch.state !== "playing");
      out.push(thingOf({ key: id, room: id, x: Math.round(n.x), y: Math.round(n.y), def: "witch", open: false, inert: over }));
    }
    // A large room's stores (a library's codexes lying about, a storehouse's crates), till a guard's beaten.
    // (A stockroom whose chest and crates couldn't be placed: its stores in one chest, as an old storehouse's.)
    if ((r.kind === "library" || r.kind === "storehouse" || r.kind === "stockroom") && r.sack && !r.crates && !hasFight(r) && !r.container && !(r.kind === "library" && looted(r))) {
      add("stores", { def: r.kind === "library" ? "sack" : "rickety-chest", state: shut(r.opened), open: !!r.opened, ...emptied(r) });
    }
    const guards = hasFight(r) || r.done ? fightContainer(r, dungeon) !== "sack" : false;
    if (guards && !r.done) {
      out.push(thingOf({ key: id, room: id, ...guardedSpot(layout, placed, id, r, dungeon), def: "loot-chest", state: "shut", open: false, guarded: true, ...(r.golden ? { golden: true as const } : {}) }));
    } else if (r.container && r.done && (r.container !== "sack" || !looted(r))) {
      // (Where you stood when they spotted you can be right beside a corner's crates: the loot is nudged off anything
      // solid in the room, toward its middle: clearSpot.)
      const lr = layout.rooms[parentOf(id)];
      const blockers = [...out.filter((t) => t.solid), ...(placed.decor ?? []).filter((d) => d.room === id).map((d) => placed.spot(d.id)!)];
      const at = guards ? guardedSpot(layout, placed, id, r, dungeon) : spots?.[id] ? clearSpot(spots[id], blockers, floorsOf(lr), roomCentre(lr)) : roomCentre(lr);
      out.push(thingOf({ key: id, room: id, ...at, def: r.container !== "sack" ? "loot-chest" : "loot-sack", state: shut(r.opened), open: !!r.opened, ...emptied(r), ...(r.golden ? { golden: true as const } : {}) }));
    }
    // (World version 14) A bookcase against the wall, to search once; a storehouse's finds on its floor, with a "!"
    // over each (behind its guard, while it has one).
    // (World version 20) The lever that opens a sealed room (vault.ts): pulled once, then it stays down.
    const lever = r.lever ? placed.spot(`lever:${id}`) : null;
    if (lever) out.push(thingOf({ key: `lever:${id}`, room: id, ...lever, def: "lever", state: r.pulled ? "down" : "up", open: !!r.pulled, lever: true, ...(r.pulled ? { inert: true as const } : {}) }));
    // (World version 25) A barred pocket (lib/dungeon/pocket.ts): its bars, its gate (open once the lever's pulled) and its chest
    // (seen through the bars; reached once the gate's open; its loot this room's sack).
    if (r.pocket) {
      const P = r.pocket, open = !!r.pocketOpen;
      P.bars.forEach((b, i) => {
        const gate = b.x === P.gate.x && b.y === P.gate.y;
        // (Shut, they can be tapped or walked up to: a line says a lever might open them. The user, 2026-12-07.)
        out.push(thingOf({ key: `bars:${id}:${i}`, room: id, x: b.x, y: b.y, def: gate ? (open ? "gate-open" : "gate") : "bars", state: gate && open ? "open" : "shut", open: gate && open,
          ...(open ? { inert: true as const } : { bars: true as const }) }));
      });
      out.push(thingOf({ key: id, room: id, ...P.chest, def: "chest", state: shut(r.opened), open: !!r.opened, pocket: true,
        ...(r.opened && (r.sack?.length ?? 0) === 0 ? { empty: true as const } : {}), ...(open ? {} : { inert: true as const }) }));
    }
    // (World version 26) An open alcove's small chest (lib/dungeon/alcove.ts): opened once; what it held is its own in the
    // room's sack (SackItem.find "alcove"), so it never mixes with the room's own chest or loot.
    const ac = (placed.v ?? 0) >= 26 ? r.alcove?.chest : undefined;
    if (ac) out.push(thingOf({ key: `alcove:${id}`, room: id, ...ac, def: "chest", state: shut(r.alcoveOpened), open: !!r.alcoveOpened, alcove: true,
      ...(r.alcoveOpened && !(r.sack ?? []).some((x) => x.find === "alcove") ? { empty: true as const } : {}) }));
    // (World version 24) The vending machine (lib/dungeon/vend.ts): tapped till it's sold out; its light's on once paid for.
    const vendor = r.vend ? placed.spot(`vendor:${id}`) : null;
    if (vendor) out.push(thingOf({ key: `vendor:${id}`, room: id, ...vendor, def: "vendor", state: r.vend!.sold ? "sold" : r.vend!.on ? "on" : "off", open: !!r.vend!.sold, vend: true, glow: !r.vend!.sold, ...(r.vend!.sold ? { inert: true as const } : {}) }));
    const shelf = placed.spot(`shelf:${id}`);
    if (shelf) out.push(thingOf({ key: `shelf:${id}`, room: id, ...shelf, def: "bookcase", state: shut(r.shelfSearched), open: !!r.shelfSearched, shelf: true }));
    // (World version 16) Groups of decor in its corners (in the way, nothing to use), and a storehouse's crates and barrels to search.
    for (const d of placed.decor ?? []) {
      if (d.room !== id) continue;
      const at = placed.spot(d.id)!, n = d.id.startsWith("crate:") ? Number(d.id.slice(d.id.lastIndexOf(":") + 1)) : undefined;
      // (World version 17) A corner crate to search: once searched it stands open.
      if (n === undefined && d.search) out.push(thingOf({ key: d.id, room: id, ...at, def: d.def, open: !!r.boxesSearched?.includes(d.id), box: true }));
      else if (n === undefined) out.push(thingOf({ key: d.id, room: id, ...at, def: d.def, open: false, inert: true, ...(d.rot ? { face: d.rot } : {}), ...(d.tipped ? { tipped: true as const } : {}) }));
      else if (r.crates) out.push(thingOf({ key: d.id, room: id, ...at, def: d.def, open: !!r.searched?.includes(n), crate: n }));
    }
    const guardedFind = hasFight(r) && !r.done;
    // (The first quest's run) Klutz's Club on the corridor's floor till you pick it up.
    for (const [what, there] of [["dynamite", !!r.dynamite], ["backpack", !!r.packOnFloor], ["club", r.quest === "club" && !r.done]] as const) {
      const at = there ? placed.spot(`${what}:${id}`) : undefined;
      if (at) out.push(thingOf({ key: `${what}:${id}`, room: id, ...at, def: what, open: false, pickup: what, flag: !guardedFind, ...(guardedFind ? { guarded: true } : {}) }));
    }
    // (World version 12) A table, as furniture: in the way, but nothing to use (inert: a tap by it walks).
    // (13) One with a deck of cards on it is the deck, to turn over, till it has been.
    const table = placed.spot(`table:${id}`), turned = placed.turned?.has(`table:${id}`) ? { turned: true as const } : {};
    if (table && placed.decks?.has(`table:${id}`) && !r.deckTaken) out.push(thingOf({ key: `table:${id}`, room: id, ...table, def: "card-deck", open: false, deck: true, ...turned }));
    else if (table) out.push(thingOf({ key: `table:${id}`, room: id, ...table, def: "table", open: false, inert: true, ...turned }));
    // A camp's cages, along its top: "!" over each you can open (its guards beaten, or none to see).
    // Till they're beaten, its guards are round them: trying one sets them on you, as a guarded chest does.
    r.cages?.forEach((cage, i) => {
      const q = placed.spot(`${id}#${i}`);
      const guarded = hasFight(r) && !r.done && !cage.opened;
      if (q) out.push(thingOf({ key: `${id}#${i}`, room: id, ...q, def: "cage", state: shut(cage.opened), cage: i, open: !!cage.opened, flag: !cage.opened && (!hasFight(r) || r.done), ...(guarded ? { guarded } : {}) }));
    });
    return out;
  })];
}

// Where a beaten room's loot lies: where you stood when its foes spotted you (`at`), unless that's within
// LOOT_CLEAR of something solid in the room (a corner's crates, a table): then a tile at a time toward the
// room's middle, to the first floor tile that's clear (the user, 2026-12-06: a chest dropped beside a crate
// stood half over it, and a tap opened either). None clear: where you stood, as before.
export const LOOT_CLEAR = 1.5; // tiles (centre to centre: the next tile over, straight or diagonal, is too close)
export function clearSpot(at: Pt, blockers: Pt[], floors: { x: number; y: number; w: number; h: number }[], centre: Pt): Pt {
  const clear = (p: Pt) => !blockers.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < LOOT_CLEAR);
  const onFloor = (p: Pt) => floors.some((f) => p.x >= f.x && p.x < f.x + f.w && p.y >= f.y && p.y < f.y + f.h);
  if (clear(at)) return at;
  let p = { ...at };
  for (let n = 0; n < 12 && (p.x !== centre.x || p.y !== centre.y); n++) {
    p = { x: p.x + Math.sign(centre.x - p.x), y: p.y + Math.sign(centre.y - p.y) };
    if (onFloor(p) && clear(p)) return p;
  }
  return at;
}

// The cells nothing may walk into: solid things, campfires, solid decor. (A
// thing off its panel's middle, from world version 4, blocks the panel it's in:
// the generator keeps each solid thing inside one.)
export const solidCells = (things: Thing[], fires: Campfire[], decor: { x: number; y: number; solid: boolean }[]) =>
  new Set([...things.filter((t) => t.solid), ...fires, ...decor.filter((d) => d.solid)].map((t) => `${panelAt(t.x)},${panelAt(t.y)}`));

// Where you may walk: what the forward rule allows (layout.ts stepRule), only
// where you've seen (known: null for the walking rules alone), and never into
// anything solid.
export function walkRule(layout: Layout, plan: Floorplan, p: Progress, known: Uint8Array | null, solid: Set<string>): CanStep {
  const forward = stepRule(layout, plan, p);
  return known
    ? (from, to) => forward(from, to) && known[to.y * plan.w + to.x] === 1 && !solid.has(`${to.x},${to.y}`)
    : (from, to) => forward(from, to) && !solid.has(`${to.x},${to.y}`);
}

// A thing has two positions (world-spec §8, "Using things in v4 runs"):
// - where it stands (t.x, t.y): its footprint's middle, where it's drawn, and
//   so where a tap lands on it. From world version 4 that may be off its
//   panel's middle (a chest at its panel's back, a sack in a corner);
// - the panel it's in (usedFrom): where it's used from while walking is on
//   panels. Walking is blocked there (solidCells), you walk up to a panel round
//   it (approach), you're in reach of it from there (inReach), and you must
//   have seen it to tap it (tappedThing). Never the position itself as a grid
//   cell: off a panel's middle it isn't one.
export const usedFrom = (t: Pt): Pt => ({ x: panelAt(t.x), y: panelAt(t.y) });

// How far a tap is from a thing as drawn (or from someone's body: they stand a
// cell tall), and whether that's close enough to tap it.
function tapDistance(t: Thing, q: Pt): number {
  const base = Math.hypot(t.x - q.x, t.y - q.y);
  return objectDef(t.def).interact?.tapBody ? Math.min(base, Math.hypot(t.x - q.x, t.y - 1 - q.y)) : base;
}
export const tapsThing = (t: Thing, q: Pt): boolean => !t.inert && tapDistance(t, q) <= (objectDef(t.def).interact?.tap ?? TAP_OBJECT);

// The thing a tap at q picks, of those you've seen (known: the seen-map, w
// across): the one drawn nearest the tap, so of two things in or by one panel
// it's the one you tapped (in the list's order on a tie). Undefined: none.
export function tappedThing(things: Thing[], q: Pt, known: Uint8Array, w: number): Thing | undefined {
  let best: Thing | undefined, bestD = Infinity;
  for (const t of things) {
    const p = usedFrom(t);
    if (!tapsThing(t, q) || known[p.y * w + p.x] !== 1) continue;
    const d = tapDistance(t, q);
    if (d < bestD) { best = t; bestD = d; }
  }
  return best;
}
// The thing a tap in the 3D view picks: its ray from the camera (`at(h)`: where it is at height h,
// in panels) can pass through a tall thing before it meets the floor behind it, so a tap on a stack
// of crates as drawn lands on them, not on the floor they hide. Tried from high to low (higher is
// nearer the camera), each thing only up to its own height; at height 0 it's tappedThing's floor tap.
// Above the floor the ray must pass through the thing itself (RAY_HIT of its centre), not the
// floor tap's looser TAP_OBJECT, or a tap on the floor behind a low sack would pick the sack.
export const RAY_STEP = 0.1; // u
export const RAY_HIT = 0.75;  // u
export function tappedOnRay(things: Thing[], at: (h: number) => Pt | null, known: Uint8Array, w: number): Thing | undefined {
  const top = Math.max(0, ...things.map((t) => objectDef(t.def).height ?? 0));
  for (let h = Math.floor(top / RAY_STEP) * RAY_STEP; h > 0; h -= RAY_STEP) {
    const q = at(h);
    if (!q) continue;
    let best: Thing | undefined, bestD = RAY_HIT;
    for (const t of things) {
      const p = usedFrom(t), d = Math.hypot(t.x - q.x, t.y - q.y);
      if (t.inert || (objectDef(t.def).height ?? 0) < h || known[p.y * w + p.x] !== 1 || d > bestD) continue;
      best = t; bestD = d;
    }
    if (best) return best;
  }
  const q = at(0);
  return q ? tappedThing(things, { x: Math.round(q.x), y: Math.round(q.y) }, known, w) : undefined;
}
// Close enough to use it: within its reach of the panel it's in.
export const inReach = (t: Thing, you: Pt) => {
  const p = usedFrom(t);
  return Math.hypot(p.x - you.x, p.y - you.y) <= (objectDef(t.def).interact?.reach ?? REACH_OBJECT);
};

// The shortest way from `from` up beside a thing (onto it, if it isn't
// solid), by its interaction points round the panel it's in; null if there's none.
// (A corner crate to search is decor, whose definition has no points, and placement reads
// `interact`, so it can't gain them there without moving old runs' decor: it's walked up to
// from round it, as everything you use is. The user, 2026-11-27: a click on one did nothing.)
export function approach(plan: Floorplan, t: Thing, from: Pt, can: CanStep): Pt[] | null {
  let best: Pt[] | null = null;
  const p = usedFrom(t);
  for (const { dx, dy } of objectDef(t.def).interact?.points ?? (t.box || t.bars ? AROUND : [])) {
    const n = { x: p.x + dx, y: p.y + dy };
    if ((dx || dy || !t.solid) && walkable(plan, n.x, n.y)) {
      const way = findPath(plan, from, n, can);
      if (way && (!best || way.length < best.length)) best = way;
    }
  }
  return best;
}
// The joystick's use button: the thing you're in reach of and have seen
// (unopened ones first, then the nearest), or undefined.
export function usableNear(things: Thing[], you: Pt, known: Uint8Array, w: number): Thing | undefined {
  let best: Thing | undefined, bestD = Infinity;
  for (const t of things) {
    const p = usedFrom(t);
    if (t.inert || !inReach(t, you) || known[p.y * w + p.x] !== 1) continue;
    const d = Math.hypot(p.x - you.x, p.y - you.y) + (t.open ? 100 : 0);
    if (d < bestD) { best = t; bestD = d; }
  }
  return best;
}
