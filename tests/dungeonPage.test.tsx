// @vitest-environment happy-dom
// The Labyrinth screen (app/dungeon/page.tsx) played end to end, in a pretend browser, so its
// handlers are covered before they're moved out (the refactor's Stage 3). The real page runs
// with the real game state and saves; only the drawing is stood in for: the room's and the walk's
// canvases (DungeonRoomView, WalkView) and the battle itself (usePlayableBattle: a fight is won or
// lost at once, with the real battle state, so finishFight's XP, loot and HP run for real).
// Random numbers, ids and the clock are fixed, so a run plays the same every time: what's on
// screen and what's saved after each step is pinned in tests/golden/page/encampment.json.
// UPDATE_PAGE_GOLDEN=1 rewrites it: only for a change the user approved (world/persistence.md,
// "Reviewing goldens"). DUNGEON_PAGE=<path> runs another copy of the page against it.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { SAVE_KEY } from "@/lib/save";
import { CREATURE_TEMPLATES } from "@/lib/creatures/creatureData";
import { makeCreatureDrop } from "@/lib/creatures/summon";
import { waysOn } from "@/lib/dungeon/map";
import { runPosition, loadDungeon, saveDungeon, lootEntry, type DungeonRun } from "@/lib/dungeon/run";
import { startWalkRun } from "@/lib/dungeon/walkRun";
import { newWalkRun } from "@/lib/world/migrate";
import { toolDrop } from "@/lib/items/materials";
import { createBattle } from "@/lib/combat/battle";

// ── Stand-ins for what draws to a canvas, and for the battle ──────────────
const push = vi.fn();
// The Speed Scroll is shut in the game (run.ts SPEED_SCROLL_OPEN), but its code still plays any scroll run
// already under way in a save: the pinned runs below open it to keep playing it through.
const scroll = vi.hoisted(() => ({ open: true }));
vi.mock("@/lib/dungeon/run", async (orig) => {
  const real = await orig<typeof import("@/lib/dungeon/run")>();
  return { ...real, get SPEED_SCROLL_OPEN() { return scroll.open; } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: push, back: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/dungeon" }));
vi.mock("@/components/DungeonRoomView", () => ({
  default: ({ run, open, onGo, onObject, onFight }: { run: DungeonRun; open: boolean; onGo: (id: string) => void; onObject?: () => void; onFight?: () => void }) => (
    <div data-stub="room">
      {open && [...waysOn(run.map, runPosition(run))].sort((a, b) => a.x - b.x).map((w) => <button key={w.id} data-way={w.id} onClick={() => onGo(w.id)}>way {w.id}</button>)}
      {onObject && <button data-object onClick={onObject}>floor object</button>}
      {onFight && <button onClick={onFight}>⚔️ Fight!</button>}
    </div>
  ),
}));
vi.mock("@/components/WalkParts", () => ({
  WalkFirstMap: () => <div data-stub="walk-first-map" />, WalkMap: () => <div data-stub="walk-map" />,
}));
// The walk the game draws (3D, decision 38): stood in for, keeping what the page handed it.
const walkProps: { last: Record<string, unknown> | null } = { last: null };
vi.mock("@/components/WalkView3D", () => ({
  default: (p: Record<string, unknown>) => { walkProps.last = p; return <div data-stub="walk" />; },
}));
const outcome = { next: "A" as "A" | "B" };
vi.mock("@/components/BattleScreen", async (orig) => {
  const real = await orig<typeof import("@/components/BattleScreen")>();
  return {
    ...real,
    BattleView: ({ finishedActions }: { finishedActions?: React.ReactNode }) => <div data-stub="battle">{finishedActions}</div>,
    // The fight's over as soon as it starts: the losing side all knocked out.
    usePlayableBattle: (onChange: (m: import("@/components/BattleScreen").Match) => void) => {
      const [match, setMatch] = useState<import("@/components/BattleScreen").Match | null>(null);
      return {
        match, view: null,
        start: (teams: import("@/components/BattleScreen").Match["teams"], info: import("@/components/BattleScreen").Match["info"], level: string, opts: { startHp?: number[]; boss?: never; pair?: boolean; turnLimit?: number } = {}) => {
          const state = createBattle(teams.A, teams.B, { A: opts.startHp }, opts.boss, { pairB: opts.pair, turnLimit: opts.turnLimit });
          const loser = outcome.next === "A" ? "B" : "A";
          state.sides[loser].team.forEach((f) => { f.hp = 0; });
          state.winner = outcome.next;
          const m = { state, info, teams, level } as unknown as import("@/components/BattleScreen").Match;
          setMatch(m); onChange(m);
        },
        resume: (m: import("@/components/BattleScreen").Match) => setMatch(m),
        clear: () => setMatch(null),
      };
    },
  };
});

// ── Fixed randomness, ids and time ────────────────────────────────────────
let seed = 0;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let uid = 0;
beforeEach(() => {
  seed = 20261110; uid = 0; outcome.next = "A"; push.mockClear();
  vi.spyOn(Math, "random").mockImplementation(rand);
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => `00000000-0000-4000-8000-${String(++uid).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T12:00:00Z"));
  window.requestAnimationFrame = () => 0; // (the shows' counting animations stay on their first frame)
  localStorage.clear();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

// A player with three Common creatures, past Klutz's tutorial, and some gold.
function seedSave() {
  const commons = CREATURE_TEMPLATES.filter((t) => t.rarity === "common").slice(0, 3);
  const inventory = commons.map((t) => ({ ...makeCreatureDrop(t, "creature", ""), level: 4, xp: 0 }));
  localStorage.setItem(SAVE_KEY, JSON.stringify({ gold: 500, inventory, quest: { stage: "done" } }));
}
// …who has beaten the Encampment crawling, so Speed Scroll is open (run.ts scrollOpen).
function crawledIt() {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY)!);
  localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, labyrinth: { meta: { runs: 0, clears: 0, injuries: {}, bag: [], walkClears: [0] }, run: null } }));
}

// ── Driving the page ──────────────────────────────────────────────────────
const pagePath = process.env.DUNGEON_PAGE ? path.resolve(process.env.DUNGEON_PAGE) : "@/app/dungeon/page";
let root: Root | null = null, host: HTMLElement | null = null;
async function mount() {
  const Page = (await import(/* @vite-ignore */ pagePath)).default;
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<Page />); });
  await settle();
}
async function unmount() { await act(async () => root?.unmount()); host?.remove(); root = null; }
const settle = async () => { for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const text = () => (document.body.textContent ?? "").replace(/\s+/g, " ").trim();
const buttons = () => [...document.querySelectorAll("button")] as HTMLButtonElement[];
const find = (label: string | RegExp) => buttons().find((b) => !b.disabled && (typeof label === "string" ? (b.textContent ?? "").includes(label) : label.test(b.textContent ?? "")));
async function tap(label: string | RegExp | HTMLElement) {
  const b = typeof label === "object" && "click" in label ? label : find(label);
  if (!b) throw new Error(`no button "${String(label)}" on screen: ${text().slice(0, 300)}`);
  await act(async () => { b.click(); });
  await settle();
}
const tapIf = async (label: string | RegExp) => { const b = find(label); if (b) await tap(b); return !!b; };

// What's saved: a readable summary, and a hash of the whole save so any other change shows too.
function saved() {
  const raw = localStorage.getItem(SAVE_KEY) ?? "{}";
  const s = JSON.parse(raw);
  const lab = s.labyrinth ?? null, r = lab?.run;
  return {
    gold: s.gold,
    creatures: (s.inventory ?? []).filter((d: { dropType: string }) => d.dropType === "creature").map((d: { name: string; level?: number; xp?: number }) => `${d.name} Lv${d.level ?? 1} ${d.xp ?? 0}xp`),
    items: (s.inventory ?? []).filter((d: { dropType: string }) => d.dropType !== "creature").length,
    equipment: s.equipment ?? {},
    bag: lab?.meta?.bag ?? [],
    run: r ? { status: r.status, room: r.room, at: r.current?.kind ?? null, done: !!r.current?.done, opened: !!r.current?.opened, sack: r.current?.sack?.length ?? 0, hp: r.hp, got: r.got?.length ?? 0, floor: r.floor?.length ?? 0, loot: r.loot } : null,
    hash: createHash("sha1").update(raw).digest("hex"),
  };
}
type Step = { step: string; screen: string; save: ReturnType<typeof saved> };
const trace: Step[] = [];
const note = (step: string) => trace.push({ step, screen: text().slice(0, 1200), save: saved() });

// One Encampment run on the scroll map: pick the party, look at the map, go in, and take each
// room as it comes (fight and loot it, open what's there), equip a find, reload part-way, and go
// home at the end (the haul after the chief, or retreating if it ends early).
async function playEncampment() {
  crawledIt(); await mount(); note("entrance");
  await tap("📜 Speed Scroll"); // (Dungeon Crawling is the default)
  for (let i = 0; i < 3; i++) await tap(/^Lv \d/); // (each creature's button starts with its level)
  note("party picked");
  await tap(/Enter the Encampment/); note("entered: the map");
  await tap(/^Enter$/); note("inside");
  for (let room = 1; room <= 9; room++) {
    const run = loadDungeon().run!;
    if (run.status !== "exploring") break;
    const way = document.querySelector("button[data-way]") as HTMLButtonElement | null;
    if (!way) { note(`room ${room}: no way on`); break; }
    await tap(way);
    if (await tapIf(/^Leave (it|them)$/)) note(`room ${room}: left rare things behind`);
    note(`room ${room}: ${loadDungeon().run?.current?.kind ?? "?"}`);
    if (await tapIf("⚔️ Fight!")) {
      note(`room ${room}: fought`);
      await tap(/Collect your reward|Everything goes dark/); note(`room ${room}: fight over`);
      if (await tapIf(/^Loot$/)) { note(`room ${room}: loot open`); await tap("Take all"); note(`room ${room}: took all`); await tapIf("Done"); }
      else await tapIf(/^(Leave|Carry on)$/);
    }
    const object = document.querySelector("button[data-object]") as HTMLButtonElement | null;
    if (object) {
      await tap(object); note(`room ${room}: opened what's here`);
      if (await tapIf("Take all")) { note(`room ${room}: took all`); await tapIf("Done"); }
    }
    await tapIf("Take the gold");
    if (room === 2) { await unmount(); await mount(); note(`room ${room}: reloaded`); }
    // Equip the first piece of gear in the bag a creature is old enough for (lib/items/gearLevel.ts), through the bag and the
    // compare window; a piece that has to wait says so.
    await tapIf("🎒 Bag");
    const slots = [...document.querySelectorAll("button[aria-pressed][title]:not([aria-label^='Empty'])")] as HTMLElement[]; // (bag slots with something in them)
    for (const slot of slots) {
      if (!slot.isConnected) continue;
      await tap(slot);
      if (await tapIf(/^Equip on /)) { await tapIf(/^Equip$/); note(`room ${room}: equipped`); break; }
      if ([...document.querySelectorAll("button")].some((b) => /: needs Lv \d+$/.test(b.textContent ?? ""))) note(`room ${room}: a piece too rare to wear yet`);
      await tap(slot); // (tapped again: put back)
    }
    await tapIf("✕");
  }
  const run = loadDungeon().run;
  if (run?.status === "cleared") {
    note("cleared"); await tapIf("Continue"); note("the haul");
    if (await tapIf(/^Sort/)) { await tap("Take all"); note("haul: took all"); await tapIf("Done"); }
    await tapIf("🏠 Return to Den"); await tapIf(/^Return to Den$/);
  } else if (run?.status === "exploring") {
    await tap("🏃 Retreat"); await tap("Tap: leave"); note("retreated");
    await tap("Continue");
  } else { note(`run over: ${run?.status}`); await tapIf("Continue"); }
  note("home");
  await unmount();
}

// The first fight lost: knocked out, Klutz drags you back to the Den.
async function playDefeat() {
  outcome.next = "B";
  crawledIt(); await mount();
  await tap("📜 Speed Scroll");
  for (let i = 0; i < 3; i++) await tap(/^Lv \d/);
  await tap(/Enter the Encampment/);
  await tap(/^Enter$/); note("inside");
  for (let room = 1; room <= 6 && !find("⚔️ Fight!"); room++) {
    const way = document.querySelector("button[data-way]") as HTMLButtonElement | null;
    if (!way) break;
    await tap(way); await tapIf(/^Leave (it|them)$/);
    if (!find("⚔️ Fight!")) { const o = document.querySelector("button[data-object]") as HTMLButtonElement | null; if (o) { await tap(o); await tapIf("Done"); } }
  }
  await tap("⚔️ Fight!"); note("fought");
  await tap(/Everything goes dark/); note("knocked out");
  await tap("Continue"); note("home");
  await unmount();
}

// A walkable ("🔥 New") Encampment run: started, the scroll's first look, the walk (its canvas
// stood in for), a reload, and a retreat.
async function playWalk() {
  await mount();
  // (Dungeon Crawling, the default, and the Encampment)
  for (let i = 0; i < 3; i++) await tap(/^Lv \d/);
  await tap(/Enter the Encampment/);
  await act(async () => { await new Promise((r) => setTimeout(r, 120)); }); await settle(); // ("Lighting the torches…")
  note("the scroll's first look");
  await tap(/^Enter$/); note("walking");
  expect(document.querySelector("[data-stub='walk']")).not.toBeNull();
  // The 3D walk is handed everything it needs: the run, the rooms, the windows over it, and each callback.
  for (const k of ["walk", "map", "here", "room", "busy", "been", "cleared", "scroll", "team", "hp", "onScrollClose", "onEnter", "onSpotted", "onObject", "onCage", "onHeal", "onKeep"]) expect(walkProps.last?.[k], k).toBeDefined();
  expect(walkProps.last?.busy).toBe(false);
  await unmount(); await mount(); note("reloaded");
  await tap("🏃 Retreat"); await tap("Tap: leave"); note("retreated");
  await tap("Continue"); note("home");
  await unmount();
}

const GOLDEN = path.join(__dirname, "golden", "page", "dungeon.json");
const golden: Record<string, Step[]> = fs.existsSync(GOLDEN) ? JSON.parse(fs.readFileSync(GOLDEN, "utf8")) : {};
afterEach(() => {
  if (process.env.UPDATE_PAGE_GOLDEN === "1") { fs.mkdirSync(path.dirname(GOLDEN), { recursive: true }); fs.writeFileSync(GOLDEN, JSON.stringify(golden, null, 1) + "\n"); }
});
async function pinned(name: string, play: () => Promise<void>) {
  seedSave();
  trace.length = 0;
  await play();
  expect(push).toHaveBeenCalledWith("/");
  if (process.env.UPDATE_PAGE_GOLDEN === "1") golden[name] = [...trace];
  const want = golden[name];
  expect(want, `no golden for ${name}: run with UPDATE_PAGE_GOLDEN=1`).toBeDefined();
  expect(trace.map((s) => s.step)).toEqual(want.map((s) => s.step));
  trace.forEach((s, i) => expect(s, `${name}, step ${i}: ${s.step}`).toEqual(want[i]));
}

describe("the Labyrinth screen, played through (what's on screen and what's saved, step by step, as pinned)", () => {
  it("an Encampment run: a stash, fights won, loot, equipping, a reload, the chief, the haul, home", () => pinned("encampment", playEncampment));
  it("a fight lost: knocked out and home", () => pinned("defeat", playDefeat));
  it("a walkable run: started, the scroll, a reload, a retreat", () => pinned("walk", playWalk));
});

// People who wander (decision 39; world version 9): a Cyclops walk with its witches, merchant and
// librarian about. Talking to the merchant walks you "into" him (his cart's window); a locator
// opens the scroll, free, and works for the rest of the run; one for someone cut off says so and
// isn't used up; the library's lectern finds the librarian. (Not pinned: checked as it goes.)
describe("people who wander, on the Labyrinth screen", () => {
  it("talking to the merchant, a locator used and one refused, the lectern", async () => {
    seedSave();
    const ids = JSON.parse(localStorage.getItem(SAVE_KEY)!).inventory.map((d: { id: string }) => d.id);
    const run = { ...newWalkRun(startWalkRun(ids, ids, {}, 2, [], false, Math.random, 1)), inside: true };
    const walk = run.walk!, merchant = walk.people!.find((p) => p.kind === "merchant")!;
    // The merchant cut off (stopped for good), so a merchant map can't find him.
    const people = walk.people!.map((p) => (p.id === merchant.id ? { ...p, stopped: true as const } : p));
    // (A library with its lectern, should this run have none: the librarian's room made one.)
    const library = Object.keys(walk.layout.rooms).find((id) => run.map.nodes[id].kind === "library") ?? walk.people!.find((p) => p.kind === "librarian")!.room;
    run.map.nodes[library].kind = "library";
    walk.rooms[library] = { kind: "library", lectern: true, done: false };
    const ball = toolDrop("crystal_ball"), map = toolDrop("merchant_map");
    saveDungeon({ meta: { runs: 1, clears: 0, injuries: {}, bag: [lootEntry(ball.id), lootEntry(map.id)], loot: { [ball.id]: ball, [map.id]: map } },
      run: { ...run, walk: { ...walk, people } } });
    await mount();
    const props = () => walkProps.last as unknown as { onObject: (id: string, st: object) => void; scroll: boolean; busy: boolean; onTapClose?: () => void };
    const state = { at: walk.at, room: walk.room, line: walk.line, people };
    expect(props()).toBeTruthy();
    // Talking to him: you're "in" him, and his cart's window is up.
    await act(async () => { props().onObject(merchant.id, state); }); await settle();
    expect(runPosition(loadDungeon().run!)).toBe(merchant.id);
    expect(loadDungeon().run!.current?.kind).toBe("merchant");
    expect(text()).toContain("a merchant who smiles too much");
    // Nobody walks while it's up, but a tap on the map shuts it (and walks on: the walk's own doing).
    expect(props().busy).toBe(false);
    expect(props().onTapClose).toBeDefined();
    await act(async () => { props().onTapClose!(); }); await settle();
    expect(text()).not.toContain("a merchant who smiles too much");
    expect(props().onTapClose).toBeUndefined();
    // The merchant map: he's cut off, so it says so and stays in the bag.
    const use = async (name: string) => {
      await tap(/^🎒 Bag/);
      await tap(document.querySelector(`button[aria-label='${name}']`) as HTMLElement);
      await tap(/ Use it$/);
    };
    await use("Merchant Map");
    expect(text()).toContain("It appears that they are no longer here");
    expect(loadDungeon().meta.bag).toHaveLength(2);
    expect(props().scroll).toBe(false);
    // The crystal ball finds a witch: the scroll's out (no look spent), and it's tracked from now on.
    const looks = loadDungeon().run!.scrollLooks ?? 0;
    await use("Crystal Ball");
    expect(props().scroll).toBe(true);
    expect(loadDungeon().run!.walk!.tracking).toEqual(["crystal_ball"]);
    expect(loadDungeon().meta.bag).toEqual([lootEntry(map.id)]);
    expect(loadDungeon().run!.scrollLooks ?? 0).toBe(looks);
    // The library's lectern finds the librarian: tracked too, the scroll out.
    await tap(document.querySelector("button[aria-label='Close']") as HTMLElement ?? document.body);
    await act(async () => { props().onObject(library, state); }); await settle();
    expect(loadDungeon().run!.current?.kind).toBe("library");
    expect(loadDungeon().run!.walk!.tracking).toEqual(["crystal_ball", "librarian_locator"]);
    expect(props().scroll).toBe(true);
    await unmount();
  }, 60_000);
});

describe("the Speed Scroll, shut", () => {
  it("leaves no way to pick it at the entrance: every run is walked, and a dungeon that can't be yet says it's not open", async () => {
    scroll.open = false;
    try {
      seedSave(); crawledIt(); await mount();
      expect(text()).not.toContain("Speed Scroll");
      expect(find(/Enter the Encampment/)?.textContent).toContain("🔥");
      await unmount();
    } finally { scroll.open = true; }
  });
});

// World version 26: an open alcove's small chest, and a corner crate's
// find, on the real screen. Each opens a loot window of just its own finds, whether or not the room's own loot has been
// opened, and taking them leaves the room's own loot (and its "opened") as they were. (Not pinned: checked as it goes.)
describe("an open alcove's chest and a corner crate, on the Labyrinth screen", () => {
  it("each shows its own finds, apart from the room's own loot", async () => {
    seedSave();
    const ids = JSON.parse(localStorage.getItem(SAVE_KEY)!).inventory.map((d: { id: string }) => d.id);
    const run = { ...newWalkRun(startWalkRun(ids, ids, {}, 2, [], false, Math.random, 1, false, true, true, 26), 26), inside: true };
    const walk = run.walk!;
    // Two beaten dens, their own loot sacks left shut: one given an alcove with a chest, one to search a crate in.
    const [withAlcove, withCrate] = Object.keys(walk.rooms).filter((id) => walk.rooms[id].kind === "easy" && walk.layout.rooms[id]).slice(0, 2);
    const L = walk.layout.rooms[withAlcove], own = { gold: 7 };
    for (const id of [withAlcove, withCrate]) walk.rooms[id] = { ...walk.rooms[id], done: true, enemies: undefined, container: "sack", sack: [own], opened: false };
    walk.rooms[withAlcove] = { ...walk.rooms[withAlcove], alcove: { inside: { x: L.x, y: L.y, w: 4, h: 4 }, wall: { x: L.x + 4, y: L.y, w: 1, h: 4 }, side: "left", fill: "chest", chest: { x: L.x + 1.5, y: L.y + 0.2 } } };
    saveDungeon({ meta: { runs: 1, clears: 0, injuries: {}, bag: [], loot: {} }, run });
    await mount();
    type Props = { onAlcove: (id: string, st: object) => void; onBox: (id: string, key: string, st: object) => void };
    const props = () => walkProps.last as unknown as Props;
    const state = { at: walk.at, room: walk.room, line: walk.line, people: walk.people };
    // The alcove's chest: a chest room's finds, in a window of their own ("The chest"); the den's sack stays shut.
    await act(async () => { props().onAlcove(withAlcove, state); }); await settle();
    let c = loadDungeon().run!.current!;
    expect(runPosition(loadDungeon().run!)).toBe(withAlcove);
    expect(c.alcoveOpened).toBe(true);
    expect(c.opened).toBeFalsy();
    expect((c.sack ?? []).filter((x) => x.find === "alcove").length).toBeGreaterThan(0);
    expect(text()).toContain("The chest");
    await tap("Take all");
    c = loadDungeon().run!.current!;
    expect(c.sack).toContainEqual(own);              // the den's own loot, untouched
    expect(c.opened).toBeFalsy();
    // Opened again: it stays opened, and rolls nothing new.
    const after = (c.sack ?? []).length;
    await act(async () => { props().onAlcove(withAlcove, state); }); await settle();
    expect((loadDungeon().run!.current!.sack ?? []).length).toBe(after);
    // A corner crate in the other den: searched till one holds something (most hold nothing), its window shows though
    // the den's own sack was never opened (before 2026-12-08 the window waited on the room's container being open).
    let found = false;
    for (let k = 0; k < 40 && !found; k++) {
      await act(async () => { props().onBox(withCrate, `decor:${withCrate}:0:${k}`, state); }); await settle();
      found = (loadDungeon().run!.current!.sack ?? []).some((x) => x.find === "box");
    }
    expect(found).toBe(true);
    expect(loadDungeon().run!.current!.opened).toBeFalsy();
    expect(text()).toContain("The crates");
    await unmount();
  }, 60_000);
});

// An alcove's chest opened before its room's fight, its finds left in it: winning the fight adds the fight's loot to the
// room and keeps them (it used to put the fight's loot in their place, so they were lost; a corner crate's too).
describe("finds left in a room before its fight", () => {
  it("are still there once the fight's won", async () => {
    seedSave();
    const ids = JSON.parse(localStorage.getItem(SAVE_KEY)!).inventory.map((d: { id: string }) => d.id);
    const run = { ...newWalkRun(startWalkRun(ids, ids, {}, 2, [], false, Math.random, 1, false, true, true, 26), 26), inside: true };
    const walk = run.walk!;
    const id = Object.keys(walk.rooms).find((k) => walk.rooms[k].kind === "easy" && (walk.rooms[k].enemies?.length ?? 0) > 0 && walk.layout.rooms[k])!;
    const L = walk.layout.rooms[id];
    walk.rooms[id] = { ...walk.rooms[id], alcove: { inside: { x: L.x, y: L.y, w: 4, h: 4 }, wall: { x: L.x + 4, y: L.y, w: 1, h: 4 }, side: "left", fill: "chest", chest: { x: L.x + 1.5, y: L.y + 0.2 } } };
    saveDungeon({ meta: { runs: 1, clears: 0, injuries: {}, bag: [], loot: {} }, run });
    await mount();
    type Props = { onAlcove: (id: string, st: object) => void; onSpotted: (id: string, st: object) => void };
    const props = () => walkProps.last as unknown as Props;
    const state = { at: walk.at, room: walk.room, line: walk.line, people: walk.people };
    await act(async () => { props().onAlcove(id, state); }); await settle();
    const left = (loadDungeon().run!.current!.sack ?? []).filter((x) => x.find === "alcove");
    expect(left.length).toBeGreaterThan(0);
    await tap(document.querySelector("button[aria-label='Close']") as HTMLElement ?? document.body);
    // Its foes see you: the fight (won at once here).
    await act(async () => { props().onSpotted(id, state); }); await settle();
    await tap(/Collect your reward/); await settle();
    const c = loadDungeon().run!.current ?? loadDungeon().run!.walk!.rooms[id];
    expect(c.done).toBe(true);
    expect((c.sack ?? []).filter((x) => x.find === "alcove")).toEqual(left);
    expect((c.sack ?? []).some((x) => "gold" in x && !x.find)).toBe(true); // (and the fight's own loot)
    await unmount();
  }, 60_000);
});

// A barred pocket's chest opened (its gate open) after a corner crate in its room was searched and its find left: the
// find stays, beside the chest's loot (it used to be put out by it).
describe("a crate's find left in a barred pocket's room", () => {
  it("is still there once the pocket's chest is opened", async () => {
    seedSave();
    const ids = JSON.parse(localStorage.getItem(SAVE_KEY)!).inventory.map((d: { id: string }) => d.id);
    // (A run with a barred pocket: the first of a few the dice give that has one, so it doesn't hang on one roll of them.)
    let run = { ...newWalkRun(startWalkRun(ids, ids, {}, 2, [], false, Math.random, 1)), inside: true };
    for (let i = 0; i < 20 && !Object.values(run.walk!.rooms).some((r) => r.pocket); i++) run = { ...newWalkRun(startWalkRun(ids, ids, {}, 2, [], false, Math.random, 1)), inside: true };
    const walk = run.walk!;
    const host = Object.keys(walk.rooms).find((k) => walk.rooms[k].pocket)!;
    expect(host).toBeTruthy();
    const find = { potion: "lesser" as const, find: "box" as const };
    walk.rooms[host] = { ...walk.rooms[host], pocketOpen: true, sack: [find], boxesSearched: [`decor:${host}:0:0`] };
    saveDungeon({ meta: { runs: 1, clears: 0, injuries: {}, bag: [], loot: {} }, run });
    await mount();
    const props = () => walkProps.last as unknown as { onObject: (id: string, st: object) => void };
    await act(async () => { props().onObject(host, { at: walk.at, room: walk.room, line: walk.line, people: walk.people }); }); await settle();
    const c = loadDungeon().run!.current!;
    expect(c.opened).toBe(true);
    expect(c.sack).toContainEqual(find);
    expect((c.sack ?? []).some((x) => "gold" in x)).toBe(true); // (and the chest's own loot)
    await unmount();
  }, 60_000);
});
