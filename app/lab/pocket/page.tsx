"use client";
// app/lab/pocket/page.dev.tsx — 🧪 the lever and the barred pocket it opens (lib/dungeon/pocket.ts, world version 25),
// two ways. "Models": the lever and a stretch of bars with the gate, on their own, built from their recipes
// (lib/props/recipes/lever*.json, pocket-*.json) by the game's own code, turned freely, pulled and opened with a button.
// "In the game": the game's own 3D view (components/WalkView3D.tsx) on a made-up Labyrinth run held in memory: jump to
// the lever's room or the pocket's, pull the lever (the button, or walk up to it and tap it) and see the gate swing
// open, then walk in and open the chest. Everything's shown as seen. Nothing is saved.
// Built (page.tsx, the user, 2026-12-07: "let me see it ... live"), so it can be looked at on a deployed copy; it writes no saves.
// Three.js is loaded on this page only.

import { useMemo, useState, useRef } from "react";
import dynamic from "next/dynamic";
import { newWalkRun } from "@/lib/world/migrate";
import { startWalkRun, walkInto, walkKeep, walkRoom } from "@/lib/dungeon/walkRun";
import { dungeonOf, type DungeonRun, type Room } from "@/lib/dungeon/run";
import { pocketLoot } from "@/lib/dungeon/pocket";
import { panelOfSubcell } from "@/lib/world/grid";
import { placedAt } from "@/lib/world/walkWorld";
import type { Light } from "./PocketModels";


const PocketModels = dynamic(() => import("./PocketModels"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });
const WalkView3D = dynamic(() => import("@/components/WalkView3D"), { ssr: false, loading: () => <p style={{ color: "#888", padding: 16 }}>Loading Three.js…</p> });

const TEAM = [
  { id: "a", name: "Moss Wolf", rarity: "uncommon" as const, creatureId: "moss_wolf", maxHp: 60 },
  { id: "b", name: "Amber Wasp", rarity: "common" as const, creatureId: "amber_wasp", maxHp: 40 },
  { id: "c", name: "Moss Wolf", rarity: "common" as const, creatureId: "moss_wolf", maxHp: 50 },
];
const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const startRun = (seed: number) => startWalkRun(["a", "b", "c"], ["a", "b", "c"], { a: 1, b: 1, c: 1 }, 1, [{}, {}], false, seeded(seed), 1);
const rollRun = (seed: number) => newWalkRun(startRun(seed));
// "One room" (the user, 2026-12-07: "all one room, with lever and with the cage"): the run's lever moved, before anything's
// placed, onto the wall of the pocket's own room, so the game's own placement puts it on that room's top wall beside the bars.
// (Lab only: in a run the lever is rooms away.) Null if the lever won't fit there, or lands more than NEAR tiles from the
// bars (in a wide room it can land in the dark at the far end, and the two don't read as one scene).
const NEAR = 3;
function rollOneRoom(seed: number): DungeonRun | null {
  const start = startRun(seed), p = findPair(start);
  if (!p) return null;
  const run = newWalkRun(withRoom(withRoom(start, p.lever, (x) => ({ ...x, lever: undefined })), p.host, (x) => ({ ...x, lever: p.host })));
  const lever = placedAt(run.walk, `lever:${p.host}`), bars = walkRoom(run, p.host)?.pocket?.bars.map((b) => b.x);
  if (!lever || !bars) return null;
  const x = panelOfSubcell(lever.sx), gap = Math.max(Math.min(...bars) - x, x - Math.max(...bars), 0);
  return gap <= NEAR ? run : null;
}

// Where the lever and the pocket are in a run (null if this run has none).
function findPair(run: DungeonRun): { lever: string; host: string } | null {
  const rooms: Record<string, Room | undefined> = { ...run.walk?.rooms, [run.path[run.path.length - 1]]: run.current ?? undefined };
  const lever = Object.keys(rooms).find((id) => rooms[id]?.lever);
  return lever && rooms[lever]?.lever ? { lever, host: rooms[lever]!.lever! } : null;
}
// Where to stand: two tiles out in front of the pocket's gate (the lever's room: its middle, startIn).
function standBy(run: DungeonRun, id: string): { x: number; y: number } | undefined {
  const r = walkRoom(run, id);
  if (r?.pocket) return { x: r.pocket.gate.x, y: r.pocket.gate.y + 2 };

}
// The first run from `seed` on that has a lever and pocket (`one`: both in the pocket's room).
function rollWithPocket(seed: number, one = false): { run: DungeonRun; seed: number } {
  for (let s = seed; s < seed + 200; s++) {
    const run = one ? rollOneRoom(s) : rollRun(s), p = run && findPair(run);
    if (!run) continue;
    // (Both rooms cleared of foes, so standing in them never starts a fight.)
    if (p) return { run: withRoom(withRoom(run, p.lever, (x) => ({ ...x, done: true, enemies: undefined })), p.host, (x) => ({ ...x, done: true })), seed: s };
  }
  return { run: rollRun(seed), seed };
}
// A change to one room, wherever it's kept (where you are, or the rest of the run).
function withRoom(run: DungeonRun, id: string, f: (r: Room) => Room): DungeonRun {
  if (id === run.path[run.path.length - 1] && run.current) return { ...run, current: f(run.current) };
  const r = run.walk?.rooms[id];
  return r && run.walk ? { ...run, walk: { ...run.walk, rooms: { ...run.walk.rooms, [id]: f(r) } } } : run;
}

export default dynamic(() => Promise.resolve(PocketLab), { ssr: false });

function PocketLab() {
  const [one, setOne] = useState(true); // the lever in the pocket's own room (rollOneRoom), or rooms away as in a run
  // (From seed 13: the first whose lever lands by the bars, so the page opens without rolling runs that don't fit.)
  const [first] = useState(() => rollWithPocket(13, true));
  const [seed, setSeed] = useState(first.seed);
  const [run, setRun] = useState<DungeonRun>(first.run);
  const [n, setN] = useState(0); // (a jump or a new run: the view starts afresh)
  const [startIn, setStartIn] = useState<string | undefined>(() => findPair(first.run)?.host);
  const [startAt, setStartAt] = useState(() => { const p = findPair(first.run); return p ? standBy(first.run, p.host) : undefined; });
  const [log, setLog] = useState<string[]>([]);
  // As the game does on a pull (app/dungeon/page.tsx walkLever): its line over the screen, and the scroll out at the pocket.
  const [note, setNote] = useState<string | null>(null);
  const [scrollOut, setScrollOut] = useState(false);
  const [view, setView] = useState<"models" | "game">("game");
  // The models' own state (apart from the run's): pulled, the light on them, the background, wireframe, the camera.
  const [mPulled, setMPulled] = useState(false);
  const [light, setLight] = useState<Light>("torch");
  const [bg, setBg] = useState("#1a1a1f");
  const [wire, setWire] = useState(false);
  const [gameAngle, setGameAngle] = useState(true);
  const [reset, setReset] = useState(0);
  const say = (s: string) => setLog((l) => [s, ...l].slice(0, 5));
  const pair = useMemo(() => findPair(run), [run]);
  const room = pair ? walkRoom(run, pair.lever) : undefined, host = pair ? walkRoom(run, pair.host) : undefined;
  const pulled = !!room?.pulled;
  const here = run.path[run.path.length - 1];

  const jump = (id: string) => rebuild(() => { setRun((r) => walkInto(r, id)); setStartIn(id); setStartAt(standBy(run, id)); setN((k) => k + 1); });
  const pull = (down: boolean) => {
    if (!pair) return;
    setRun((r) => withRoom(withRoom(r, pair.lever, (x) => ({ ...x, pulled: down || undefined })), pair.host, (x) => ({ ...x, pocketOpen: down || undefined })));
    say(down ? "⚙️ The lever grinds down: the gate swings open." : "Lever back up, gate shut.");
    if (down) { setNote(one ? "⚙️ The lever grinds down. Iron bars clank: a gate swings open. It's on your scroll." : "⚙️ The lever grinds down. Far off, iron bars clank: a gate swings open. It's on your scroll."); setTimeout(() => setScrollOut(true), 1200); }
    else setNote(null);
  };
  // A new run (`from`: the seed to start looking at; `asOne`: which kind), opened in the pocket's room.
  // Building a run takes seconds (longer on a phone) and holds the page still, so a line says so first, and the work
  // starts once it's shown (the user, 2026-12-07: pressing one "went to a dead screen").
  // It stays up till the new view has been drawing a while (its second onStats, half a second in: its first frames are
  // still black while its pictures load).
  // (`busy`: "waiting" while the run's built, when the old view still reports; then how many reports the new one has made.)
  const [building, setBuilding] = useState(false);
  const busy = useRef<"waiting" | number | null>(null);
  const drawn = () => { if (typeof busy.current === "number" && ++busy.current >= 2) { busy.current = null; setBuilding(false); } };
  const rebuild = (work: () => void) => {
    if (busy.current) return;
    busy.current = "waiting"; setBuilding(true); setNote(null); setScrollOut(false);
    setTimeout(() => { work(); busy.current = 0; }, 150); // (time for the line to show before the page is held up)
  };
  const roll = (from: number, asOne: boolean) => rebuild(() => {
    const next = rollWithPocket(from, asOne), p = findPair(next.run);
    setSeed(next.seed); setRun(next.run); setStartIn(p?.host); setStartAt(p ? standBy(next.run, p.host) : undefined); setN((k) => k + 1);
  });
  const another = () => roll(seed + 1, one);
  const kind = (asOne: boolean) => { setOne(asOne); roll(seed, asOne); };
  const openChest = (id: string) => {
    if (!pair || id !== pair.host) { say(`Tapped ${id}'s ${run.map.nodes[id]?.kind}`); return; }
    setRun((r) => withRoom(r, id, (x) => (x.opened ? x : { ...x, opened: true, sack: pocketLoot(1, 12, Math.random) })));
    say("🗝️ The chest behind the bars creaks open.");
  };
  const shut = () => { if (pair) { setRun((r) => withRoom(r, pair.host, (x) => ({ ...x, opened: undefined, sack: undefined }))); say("Chest shut again."); } };

  const btn = (on: boolean) => ({ minHeight: 44, padding: "0 12px", background: on ? "#6b5420" : "#2a2622", color: "#f1d9a0", border: "1px solid #6b5a40", borderRadius: 6 });
  return (
    <main style={{ minHeight: "100vh", background: "#0a0a12", color: "#eee", padding: 12, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 240px", maxWidth: 340, display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className="pixel-font" style={{ fontSize: 20, color: "#f1d9a0", margin: 0 }}>The lever and the pocket</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={btn(view === "models")} onClick={() => setView("models")}>Models</button>
          <button style={btn(view === "game")} onClick={() => setView("game")}>In the game</button>
        </div>
        {view === "models" ? <>
          <p style={{ fontSize: 13, opacity: 0.75, margin: 0 }}>The lever, then bars, the gate and bars, built from their recipes. Drag to turn, scroll or pinch to zoom, right-drag to slide.</p>
          <button style={btn(mPulled)} onClick={() => setMPulled(!mPulled)}>{mPulled ? "Push the lever back up" : "Pull the lever"}</button>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(["white", "torch", "dim"] as Light[]).map((l) => <button key={l} style={btn(light === l)} onClick={() => setLight(l)}>{l === "white" ? "Plain" : l === "torch" ? "Torchlit" : "Dim"}</button>)}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[["#1a1a1f", "Dark"], ["#808080", "Grey"]].map(([c, n]) => <button key={c} style={btn(bg === c)} onClick={() => setBg(c)}>{n}</button>)}
            <button style={btn(wire)} onClick={() => setWire(!wire)}>Wireframe</button>
            <button style={btn(gameAngle)} onClick={() => { setGameAngle(!gameAngle); setReset((k) => k + 1); }}>Game&apos;s angle</button>
            <button style={btn(false)} onClick={() => setReset((k) => k + 1)}>Reset view</button>
          </div>
        </> : <>
        <p style={{ fontSize: 13, opacity: 0.75, margin: 0 }}>A made-up Labyrinth run (seed {seed}). Tap to walk, or WASD. Everything&apos;s shown as seen. Nothing is saved.</p>
        {pair ? <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={btn(one)} onClick={() => kind(true)}>One room</button>
            <button style={btn(!one)} onClick={() => kind(false)}>Two rooms</button>
          </div>
          {!one && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={btn(here === pair.lever)} onClick={() => jump(pair.lever)}>Lever&apos;s room</button>
            <button style={btn(here === pair.host)} onClick={() => jump(pair.host)}>Pocket&apos;s room</button>
          </div>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={btn(pulled)} onClick={() => pull(!pulled)}>{pulled ? "Push the lever back up" : "Pull the lever"}</button>
            {host?.opened && <button style={btn(false)} onClick={shut}>Shut the chest</button>}
          </div>
        </> : <p>No lever in this run.</p>}
        <button style={btn(false)} onClick={another}>Another run</button>
        <p style={{ fontSize: 12, opacity: 0.6, margin: 0 }}>Once the gate&apos;s open, walk in and tap the chest to open it (twice a mini boss&apos;s loot).</p>
        <div style={{ fontSize: 12, opacity: 0.75 }}>{log.map((l, i) => <div key={i}>{l}</div>)}</div>
        </>}
      </div>
      {view === "models" ? (
        <div style={{ position: "relative", flex: "1 1 360px", maxWidth: 720, aspectRatio: "1 / 1", borderRadius: 8, overflow: "hidden", border: "1px solid #333" }}>
          <PocketModels pulled={mPulled} light={light} bg={bg} wire={wire} reset={reset} game={gameAngle} />
        </div>
      ) : (
      <div className="game-screen" style={{ height: "calc(100dvh - 24px)", width: "min(100%, calc((100dvh - 24px) * 9 / 16))", border: "1px solid #333" }}>
        <div className="screen-scale" style={{ position: "relative" }}>
          {building && (
            <div className="pixel-font" style={{ position: "absolute", inset: 0, zIndex: 7, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(10,10,18,0.85)", color: "#f1d9a0", fontSize: "4.5cqw" }}>
              Building a run…
            </div>
          )}
          <WalkView3D key={n} walk={run.walk!} map={run.map} dungeon={dungeonOf(run)} here={here} room={(id) => walkRoom(run, id)} busy={false}
                been={run.path} cleared={run.cleared} scroll={scrollOut} onScrollClose={() => setScrollOut(false)} team={TEAM} hp={run.hp}
                goal={pair && host?.pocketOpen && !host.opened ? pair.host : undefined} seen={pair ? [pair.host] : undefined}
                onEnter={(id, st) => setRun((r) => walkInto(walkKeep(r, st), id))} onSpotted={(id) => say(`Seen by ${id}'s foes (no fights here)`)}
                onObject={openChest} onCage={() => {}} onHeal={() => {}} onKeep={(st) => setRun((r) => walkKeep(r, st))}
                onLever={() => { if (!pulled) pull(true); }} onBars={() => setNote("Hmm... Looks like a lever might have opened this.")} seeAll startIn={startIn} startAt={startAt} onStats={drawn} />
          {note && (
            <div onClick={() => setNote(null)} className="pixel-font" style={{ position: "absolute", left: "4cqw", right: "4cqw", top: "3cqh", zIndex: 6, padding: "2cqh 3cqw",
              background: "rgba(20,16,12,0.92)", border: "1px solid #6b5a40", borderRadius: 6, color: "#f1d9a0", fontSize: "3.6cqw", lineHeight: 1.35 }}>{note}</div>
          )}
        </div>
      </div>
      )}
    </main>
  );
}
