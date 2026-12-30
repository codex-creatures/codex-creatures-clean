"use client";
// components/WalkView3D.tsx
// The walk view the game draws (the user, 2026-11-10, decision 38): both walkable dungeons, "New:
// the Encampment" and "New: the Cyclops", on the Labyrinth screen in place of the room view, in
// Stone mode with decision 37's picks (GAME_VIEW); /lab/three tries its other modes.
// The same walk as the 2D view (components/WalkView.tsx, kept until this one has been played),
// set up by the same code (hooks/useWalkPlay.ts: the run's layout, saved placements and the
// frame-by-frame sim, lib/world/walkSim.ts), and handing the screen the same callbacks: onEnter,
// onSpotted, onObject, onCage, onHeal, onKeep (WalkView's header says what each is). The stick,
// the campfire window and the scroll are WalkView's own. Only the drawing is new.
// It's drawn with Three.js (React Three Fiber): the floor and wall blocks as real geometry
// (lib/render3d/dungeon3d.ts), today's kit art as their textures, sharp (no smoothing), lit by
// real lights (your torch, and the nearest burning torches, candles and campfires), with no
// tints or washes over the picture. Creatures, people and things stand upright in the world as
// sprites, lit by the same lights. What you've never seen stays black (the sim's `known`).
// "Stone" (?geo=stone) is the materials-and-lighting experiment on the settled geometry: the grey
// mode's carved rock with flat stand-in textures and no Three.js lights at all, its light taken
// from the sim's light reach (lib/render3d/stone.ts).

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { Pt } from "@/lib/dungeon/floorplan";
import * as THREE from "three";
import { roomAt } from "@/lib/dungeon/walk";
import { torchReach, rubbleOf, showsRubble, fireInSight, thingLight, TORCH_RADIUS, SCONCE_RADIUS, CANDLE_RADIUS, FALL_TIME, DUST_TIME, SHAKE_TIME, type Rubble } from "@/lib/dungeon/torch";
import { CAMPFIRE_LIGHT } from "@/lib/dungeon/campfire";
import { ALARM_LIGHT, FADE_TIME } from "@/lib/dungeon/foes";
import { FACINGS8, facingOf, facing8, STRIDE, type Facing8 } from "@/lib/dungeon/tileArt";
import { deckRarity, type Room } from "@/lib/dungeon/run";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import { isPerson, locate, personOf, PERSON_LIGHT } from "@/lib/dungeon/people";
import type { LocatorKey } from "@/lib/items/materials";
import type { Layout, Progress } from "@/lib/dungeon/layout";
import { placeFloorLifeOf, type Thing } from "@/lib/world/walkWorld";
import type { RatHole, CobWeb } from "@/lib/dungeon/decor";
import { torchThere, type WalkSim, type Frame } from "@/lib/world/walkSim";
import { paintDissolve } from "./pixelDissolve";
import { objectDef, artOf, FOE_U, FOE_SIZE5_U, NPC_U, BOSS_SCALE, CHIEF_SCALE } from "@/lib/world/objects";
import { sizeHeight } from "@/lib/creatures/sizes";
import { WALK_TILES, WALK_HERO8, WALK_BOB, WALK_WITCH, KIT_LIGHTS, KIT_PX, FLOOR_LIFE } from "@/lib/sprites/walk";
import { useWalkPlay, type WalkPlayProps } from "@/hooks/useWalkPlay";
import { Stick, Warmth, WalkScroll } from "@/components/WalkParts";
import { CREATURE_SPRITES } from "@/lib/sprites/creatures";
import { artFor, type Anim } from "@/lib/sprites/art";
import { MERCHANT, LIBRARIAN } from "@/lib/sprites/props";
import { dungeonCells, shadeOf, WALL_HEIGHT, DEFAULT_PITCH, uprightStretch, rockHeights, carvedMesh, oneWayDoors, ROCK_MARGIN, type CarvedMesh } from "@/lib/render3d/dungeon3d";
import { prop3dOf, bookcaseBroken, CHAIR, type ChairFaces, CANDLE_AT, DECOR_3D, DYNAMITE_GLOW, CLUB_GLOW, barrelsOf } from "@/lib/render3d/props3d";
import { Prop3D, ChairAs, CHAIR_FALL, Campfire, HealingGem, Glow, GLOW_TEX, PROP_LEAN, type Tint } from "@/components/Props3D";
import { Decor3D, flamesOf, candleGroup } from "@/components/Decor3D";
import { PropRecipe3D, FIELD } from "@/components/PropRecipe3D";
import { recipeOf } from "@/lib/props/recipes/load";
import { flame, torchFlame, breath, moteAt, moteGlow, dripAt, DUST, DRIP } from "@/lib/render3d/ambience";
import { GLINT_VERT, GLINT_FRAG, RIPPLE, glintNumbers, ratAt, ratBolt, ratHidesFrom, RAT_FLEE } from "@/lib/render3d/puddle";
import { tileVariants, TILE_ART, labWallVariants, wallTiles, LAB_WALLS, LAB_WALL_ART } from "@/lib/render3d/tiles";
import { seeded } from "@/lib/world/walkWorld";
import { texelsPerU, pixelScale, lightField, lightAt, shadeAt, seenField, SUB, WINDOW, type LightField, type Light3D, type PixelMode, type TexelMode } from "@/lib/render3d/stone";

// What the lab can change, to compare. `grey` is the geometry experiment (world/rendering.md §4.8):
// solid rock in flat grey under one plain light, no art; `lean` (orthographic's side-wall candidate)
// leans everything outwards with its height and its distance across from you; `fov` is the
// perspective camera's; `south` and `wall` shape the rock; `unseen` is how places you haven't
// found show: as solid rock, carved but black (as the 2D view does), or carved and shown (to judge).
// `stone` (with `grey`'s geometry) is the materials-and-lighting experiment: `density` art pixels a
// unit; `kit`, which stand-in art (kit F, drawn at 48 a unit, or kit A, at 32); `texels`, laid
// square on screen or on the surface (stone.ts); `light`, smooth, in steps, or steps dithered;
// `fade`, what you've seen fading into the unexplored black or a hard edge. `pixels`: stone.ts.
export type View3D = { pitch: number; perspective: boolean; pixels: PixelMode; shadows: boolean; across: number;
  grey: boolean; lean: number; fov: number; south: "full" | "low"; wall: number; unseen: "rock" | "black" | "shown";
  stone: boolean; density: number; kit: "f" | "a"; texels: TexelMode; light: "smooth" | "stepped" | "dither"; fade: boolean };
// (`across` and `scale`: the units across the screen as drawn, and screen pixels to each canvas pixel.)
export type Stats3D = { fps: number; calls: number; triangles: number; lights: number; across: number; scale: number };

const KIT = WALK_TILES[0].kit!;        // kit F, the game's walls
const ART_PER_U = 48;                  // the kit's art pixels a unit across (KitArt.size.px)
const HOLD_DRAG = 10;                  // 🧪 px a held finger moves before you follow it (less, and it's a tap)
const LIGHT_POOL = 8;                  // 🧪 real lights besides your torch, given to the nearest lit ones (a fixed number: changing it recompiles shaders)
const AMBIENT = 0.5;                   // 🧪 how much of a remembered, unlit place you still see (a cool, dim light)
const CHAIR_YAW = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // a chair's turn (Thing.face: south, west, north, east) as its yaw
const TORCH = { colour: "#ffc68a", power: 34, height: 1.8, decay: 1.6 }; // 🧪 your torch: a bright core, then falling off
const FIRE = { colour: "#ffa255", power: 22, height: 1.3, decay: 1.6 }; // 🧪 wall torches, candles, campfires
// A light's own flicker (ambience.ts flame), from where it is: the same light flickers its own way all visit.
const flameSeed = (l: { x: number; y: number }) => l.x * 31.7 + l.y * 17.3;

// Textures, loaded once and drawn sharp: one art pixel stays one block of colour.
const TEXTURES = new Map<string, THREE.Texture>();
export function texture(src: string): THREE.Texture {
  let t = TEXTURES.get(src);
  if (!t) {
    t = new THREE.TextureLoader().load(src);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    TEXTURES.set(src, t);
  }
  return t;
}
// A copy of a texture showing part of it (a hero sheet's frame, the face rows of the north wall).
function part(src: string, ox: number, oy: number, rx: number, ry: number): THREE.Texture {
  const t = texture(src).clone();
  t.repeat.set(rx, ry); t.offset.set(ox, oy); t.needsUpdate = true;
  return t;
}

// What the game draws (the user, 2026-11-10: decision 36's geometry, decision 37's picks): B, the
// orthographic camera at 60° with the lean, 2.25 u walls, a low south rim, unfound places black;
// Stone at 48 art pixels a unit, kit F's stand-ins laid square on screen, art pixels at 15 across,
// smooth light and the fade into the unexplored. (/lab/three's Stone starts on the same.)
export const GAME_VIEW: View3D = { pitch: Math.PI / 3, perspective: false, pixels: "art", shadows: false, across: 15,
  grey: true, lean: 0.03, fov: 20, south: "low", wall: WALL_HEIGHT, unseen: "black",
  stone: true, density: 48, kit: "f", texels: "screen", light: "smooth", fade: true };

export default function WalkView3D({ view = GAME_VIEW, onStats, been, cleared, lit, seen, goal, onScrollClose, sparkle = false, chairArt, labWalls, ...play }: WalkPlayProps & {
  sparkle?: boolean;
  chairArt?: ChairFaces;               // the lab: which chair art sample to draw (/lab/chairs; missing: the game's)
  labWalls?: LabWalls;                 // the lab: the lab-only wall tiles on its top walls (/lab/walls, tiles.ts labWallVariants; missing: none, as the game)                   // the Enchanted Sunglasses (lib/dungeon/vend.ts): every shut chest sparkles, in the dark too
  been: string[];                      // rooms you've stood in (the scroll's marks)
  cleared: string[];                   // …and the ones finished (crossed out)
  lit?: string[]; seen?: string[];     // rooms a flare or a clairvoyance scroll showed (the run's)
  goal?: string;                       // a room the scroll points you to (WalkScroll goal: a pocket a pulled lever opened)
  onScrollClose: () => void;
  view?: View3D;                       // the lab: another way to draw it
  onStats?: (s: Stats3D) => void;      // the lab: how it's running
}) {
  const W = useWalkPlay(play);
  const { sim, plan } = W, { scroll, team } = play;
  // The camera (for taps: the scene keeps it here), and the fade into a fight over the picture.
  const camera = useRef<THREE.Camera | null>(null);
  const dark = useRef<HTMLCanvasElement>(null);
  const frame = useRef<Frame | null>(null);
  // The puddles and mouse holes, from the run's seed (decor.ts placeFloorLife): worked out once, as the walk is (useWalkPlay).
  // …and which tiles show a variant of themselves (lib/render3d/tiles.ts), from the seed + 910, the same every time;
  // and the top walls' own tiles (a carved face, roots…: tiles.ts wallTiles), from the seed + 931, after them.
  const [life] = useState((): FloorLifeSpots => {
    const l = placeFloorLifeOf(play.walk, plan, W.things(), sim.candles, sim.sconces), tiles = tileVariants(plan, l, seeded(play.walk.seed + 910));
    const torches = sim.sconces.filter((c) => !c.wall || c.wall === "top");
    return { ...l, tiles, walls: wallTiles(plan, tiles.face, seeded(play.walk.seed + 931), torches) };
  });

  // A finger held down: once it's dragged past HOLD_DRAG px, you walk toward the floor under it, worked out
  // every frame (the camera follows you, so a finger held still near the edge keeps you walking that way).
  const pad = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: number; x0: number; y0: number; x: number; y: number; drag: boolean; at: string } | null>(null);
  const following = () => {
    const h = held.current, el = pad.current;
    if (!h?.drag || !el) return;
    const spot = floorAt(el, h.x, h.y);
    if (!spot || `${spot.x},${spot.y}` === h.at) return;
    h.at = `${spot.x},${spot.y}`;
    W.holdAt(spot);
  };

  // Each frame: walk on (the stick's push up the screen is 1 / sin(pitch) of floor), then the picture follows.
  const step = (now: number) => {
    following();
    const F = frame.current = W.step(now, 1 / Math.sin(view.pitch));
    const A = F.alarm;
    if (dark.current) paintDissolve(dark.current, A && A.fadeAt !== null ? Math.min(1, (now - A.fadeAt) / (FADE_TIME * 1000)) : 0); // (pixelDissolve.ts)
  };

  // A tap: the floor under it (where the ray from the camera meets the floor), as the 2D view's tapCell.
  // (Measured from the box as drawn, so Settings → Screen size's scaling doesn't throw it off.)
  const floorAt = (el: HTMLElement, clientX: number, clientY: number): Pt | null => {
    const cam = camera.current;
    if (!cam) return null;
    const box = el.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), cam);
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return p ? { x: Math.round(p.x), y: Math.round(p.z) } : null;
  };
  // …and the ray itself: where it is at a thing's height h (in units; drawn uprightStretch times as tall), in panels
  // unrounded, for tapping tall things as drawn.
  const rayAt = (el: HTMLElement, clientX: number, clientY: number) => {
    const cam = camera.current;
    if (!cam) return undefined;
    const box = el.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), cam);
    return (h: number): Pt | null => {
      const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h * uprightStretch(view.pitch)), new THREE.Vector3());
      return p ? { x: p.x, y: p.z } : null;
    };
  };
  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    const spot = floorAt(e.currentTarget, e.clientX, e.clientY);
    held.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, drag: false, at: spot ? `${spot.x},${spot.y}` : "" };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (spot) W.tapAt(spot, rayAt(e.currentTarget, e.clientX, e.clientY));
  };
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const h = held.current;
    if (!h || h.id !== e.pointerId) return;
    h.x = e.clientX; h.y = e.clientY;
    if (Math.hypot(h.x - h.x0, h.y - h.y0) > HOLD_DRAG) h.drag = true;
  };
  const letGo = (e: React.PointerEvent<HTMLDivElement>) => { if (held.current?.id === e.pointerId) held.current = null; };

  return (
    <div style={{ position: "relative", flex: 1, minHeight: 0, width: "100%", height: "100%", background: "#000" }}>
      <div ref={pad} onPointerDown={tap} onPointerMove={drag} onPointerUp={letGo} onPointerCancel={letGo} style={{ position: "absolute", inset: 0, touchAction: "none" }}>
        {/* (Sized by its own layout box, not as drawn: Settings → Screen size scales the screen, and the drawn
            size, scaled again, made the picture too big, pinned top-left, with you off its middle.) */}
        <Canvas key={view.perspective ? "p" : "o"} resize={{ offsetSize: true }} orthographic={!view.perspective} flat shadows={view.shadows ? "basic" : false}
          gl={{ antialias: false, powerPreference: "high-performance" }} onCreated={({ gl }) => { gl.info.autoReset = false; /* (counted by hand: read, then reset, each frame) */ }}
          style={{ position: "absolute", inset: 0, background: "#000", imageRendering: "pixelated", touchAction: "none" }}>
          <World sim={sim} live={W.live} layout={W.layout} progress={W.progress} sealed={W.sealed} closed={W.closed} view={view} step={step} things={W.things} room={play.room} sparkle={sparkle} chairArt={chairArt} labWalls={labWalls}
            busy={play.busy} frame={frame} cameraRef={camera} onStats={onStats} life={life} />
        </Canvas>
      </div>
      <canvas ref={dark} aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", imageRendering: "pixelated", pointerEvents: "none", zIndex: 2 }} />
      {!scroll && <Stick onPush={W.push} />}
      {W.warming && !scroll && <Warmth team={team} warming={W.warming} />}
      {scroll && <WalkScroll map={play.map} layout={W.layout} plan={plan} known={sim.known} trail={sim.trail} progress={W.progress} cuts={sim.cuts}
        been={been} here={roomAt(plan, sim.me)} at={sim.me} cleared={cleared} lit={lit} seen={seen} locked={W.sealed} goal={goal} onClose={onScrollClose} dungeon={play.dungeon}
        people={tracked(play.walk.tracking, sim, W.layout, W.live, W.progress, play.room)} />}
    </div>
  );
}

// Who your locators find now (people.ts locate), each once, to show on the scroll where they stand.
function tracked(kinds: LocatorKey[] | undefined, sim: WalkSim, layout: Layout, live: WalkSim["live"], p: Progress, room: (id: string) => Room | undefined) {
  const people = sim.people.map(personOf);
  const found = (kinds ?? []).flatMap((k) => { const q = locate(k, people, sim.me, layout, live, p, room); return q ? [q] : []; });
  return found.filter((q, i) => found.findIndex((o) => o.id === q.id) === i);
}

// ── The world, in the scene ───────────────────────────────────────────────
function World({ sim, live, layout, progress, sealed, closed, view, step, things, room, busy, frame, cameraRef, onStats, life, sparkle = false, chairArt, labWalls }: {
  sim: WalkSim; live: WalkSim["live"]; layout: Layout; progress: Progress; sealed: string[]; closed: Uint8Array; view: View3D; step: (now: number) => void; sparkle?: boolean; chairArt?: ChairFaces; labWalls?: LabWalls;
  things: () => Thing[]; room: (id: string) => Room | undefined; busy: boolean; frame: React.RefObject<Frame | null>;
  cameraRef: React.RefObject<THREE.Camera | null>; onStats?: (s: Stats3D) => void; life: FloorLifeSpots;
}) {
  const { size, setDpr } = useThree();
  const cells = useMemo(() => dungeonCells(live), [live]);
  const floorRef = useRef<THREE.InstancedMesh>(null), wallRef = useRef<THREE.InstancedMesh>(null);
  const stretch = uprightStretch(view.pitch);

  // Materials: the kit's floor, its north face (the rows under the cap) on a block's sides, its cap on top.
  const mats = useMemo(() => {
    const lambert = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map });
    const face = part(KIT.north, 0, 0, 1, (KIT.size.north - KIT.size.cap) / KIT.size.north);
    return { floor: lambert(texture(KIT.floor)), walls: [face, face, texture(KIT.cap), face, face, face].map(lambert) };
  }, []);
  const floorGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  const wallGeo = useMemo(() => new THREE.BoxGeometry(1, WALL_HEIGHT, 1), []);

  // Lay the blocks out (again when a tunnel falls in).
  useEffect(() => {
    const m = new THREE.Matrix4();
    cells.floor.forEach((p, i) => floorRef.current?.setMatrixAt(i, m.makeTranslation(p.x, 0, p.y)));
    cells.walls.forEach((p, i) => wallRef.current?.setMatrixAt(i, m.makeTranslation(p.x, WALL_HEIGHT / 2, p.y)));
    for (const r of [floorRef, wallRef]) if (r.current) { r.current.instanceMatrix.needsUpdate = true; r.current.computeBoundingSphere(); }
  }, [cells]);

  // Pixels: the screen's own, or one canvas pixel to each art pixel (blown up, sharp: stone.ts `pixelScale`).
  // (Grey has no art, so always the screen's own.)
  const density = view.stone ? view.density : ART_PER_U;
  const pix = pixelScale(view.grey && !view.stone ? "device" : view.pixels, density, view.across, size.width, window.devicePixelRatio || 1);
  useEffect(() => { setDpr(pix.dpr); }, [pix.dpr, setDpr]);
  // With art pixels the camera moves in whole canvas pixels (1 / density a unit across, and up the
  // screen 1 / (density · sin pitch) of floor), so the art doesn't crawl as you walk.
  const snapped = view.pixels !== "device" && !view.perspective && !(view.grey && !view.stone);
  const centre = useRef({ x: 0, z: 0 });
  const field = useRef<LightField | null>(null); // (Stone: the light grid, for the sprites standing in it)
  const fade = useRef<Float32Array | null>(null); // (Stone: what you've seen, faded, a tile: the same, as the floor is dimmed)

  const torch = useRef<THREE.PointLight>(null);
  const pool = useRef<(THREE.PointLight | null)[]>([]);
  const hero = useRef<THREE.Mesh>(null);
  // You: the 8-way hero (WALK_HERO8), the view nearest the way you're heading (the sim's smoothed
  // heading, tileArt.ts facing8); standing, the way the sim turns you (to face a foe that's seen you).
  const heroTex = useMemo(() => Object.fromEntries(FACINGS8.map((d) => [d, texture(`${WALK_HERO8.dir}/${d}.png`)])) as Record<Facing8, THREE.Texture>, []);
  const way = useRef<{ f: Facing8; was: string }>({ f: "south", was: "south" });
  const [, redraw] = useState(0); // (the sprites' list, shown again now and then)
  const last = useRef({ shadeAt: 0, known: -1, statsAt: 0, frames: 0, listAt: 0 });

  useFrame((state) => {
    const now = performance.now(), camera = state.camera;
    cameraRef.current = camera;
    step(now);
    // The camera on you, from the south, at the pitch.
    const zs = density * Math.sin(view.pitch);
    centre.current = snapped ? { x: Math.round(sim.me.x * density) / density, z: Math.round(sim.me.y * zs) / zs } : { x: sim.me.x, z: sim.me.y };
    // A tunnel falling in shakes the picture a moment (as the 2D view's SHAKE_PX, about 3 art pixels).
    const shook = (now - sim.shakeAt) / 1000, shake = shook < SHAKE_TIME ? SHAKE_U * (1 - shook / SHAKE_TIME) : 0;
    const target = new THREE.Vector3(centre.current.x + (shake ? (Math.random() * 2 - 1) * shake : 0), 0, centre.current.z + (shake ? (Math.random() * 2 - 1) * shake : 0));
    const back = new THREE.Vector3(0, Math.sin(view.pitch), Math.cos(view.pitch));
    if (camera instanceof THREE.OrthographicCamera) {
      camera.position.copy(target).addScaledVector(back, 60);
      camera.zoom = size.width / pix.across;
    } else if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = view.fov;
      const halfW = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * (size.width / size.height));
      camera.position.copy(target).addScaledVector(back, view.across / 2 / Math.tan(halfW));
    }
    camera.near = 0.1; camera.far = 200;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    // The 3D things lean as the rock does, about the camera's centre (Props3D).
    PROP_LEAN.uLean.value = view.grey ? view.lean : 0; PROP_LEAN.uCx.value = centre.current.x;
    // Your torch, held up.
    torch.current?.position.set(sim.me.x + 0.25, TORCH.height, sim.me.y - 0.1); // (held up beside you, not in front of your face)
    if (torch.current) torch.current.intensity = TORCH.power * torchFlame(now / 1000);
    // The nearest lit lights you've seen get the pool's real lights.
    const lit = litLights(sim, live, layout, frame.current, closed, things());
    pool.current.forEach((pl, i) => {
      if (!pl) return;
      const l = lit[i];
      pl.intensity = l ? FIRE.power * flame(now / 1000, flameSeed(l)) : 0; // (each its own flicker: ambience.ts)
      if (l) { pl.position.set(l.x, FIRE.height, l.y); pl.distance = l.r * 1.4; }
    });
    // What you've seen: black where you never have.
    const seen = view.grey ? -1 : sim.known.reduce((n, k) => n + k, 0);
    if (!view.grey && seen !== last.current.known && now - last.current.shadeAt > 150) {
      last.current.known = seen; last.current.shadeAt = now;
      const s = shadeOf(live, sim.known), c = new THREE.Color();
      cells.floor.forEach((p, i) => floorRef.current?.setColorAt(i, c.setScalar(s[p.y * live.w + p.x])));
      cells.walls.forEach((p, i) => wallRef.current?.setColorAt(i, c.setScalar(s[p.y * live.w + p.x])));
      for (const r of [floorRef, wallRef]) if (r.current?.instanceColor) r.current.instanceColor.needsUpdate = true;
    }
    // You: your sheet's frame for the way you face, standing up on your feet.
    if (hero.current) {
      const moving = sim.me.path.length > 0 && !busy, W8 = way.current;
      if (moving) W8.f = facing8(sim.heading.x, sim.heading.y, W8.f);
      else if (sim.facing !== W8.was) W8.f = sim.facing;
      W8.was = sim.facing;
      (hero.current.material as THREE.MeshBasicMaterial).map = heroTex[W8.f];
      const w = WALK_HERO8.cell / KIT_PX, h = w * stretch, below = (1 - WALK_HERO8.feet / WALK_HERO8.cell) * h;
      // (A step's bob, two a stride, while there's no walk yet.)
      const bob = moving ? Math.abs(Math.sin((sim.walked / STRIDE) * Math.PI * 2)) * WALK_BOB : 0;
      hero.current.scale.set(w, h, 1);
      hero.current.position.set(sim.me.x, h / 2 - below + bob, sim.me.y + 0.05);
      // Stone: tinted by the light where you stand, as everything else is (the user, 2026-11-14: you
      // looked pasted on, always full bright). Your own torch lights you, so you still read clearly.
      if (view.stone) (hero.current.material as THREE.MeshBasicMaterial).color.copy(stoneShade(field.current, fade.current, live.w, sim.me.x, sim.me.y));
    }
    if (now - last.current.listAt > 120) { last.current.listAt = now; redraw((n) => n + 1); }
    // How it's running.
    last.current.frames++;
    if (onStats && now - last.current.statsAt > 500) {
      onStats({ fps: Math.round((last.current.frames * 1000) / (now - last.current.statsAt || 1)), calls: state.gl.info.render.calls, triangles: state.gl.info.render.triangles, lights: lit.length, across: pix.across, scale: pix.scale });
      last.current.frames = 0; last.current.statsAt = now;
    }
    state.gl.info.reset();
  });

  const others = { sim, live, layout, progress, sealed, frame, things: things(), room, stretch, closed, sparkle, chairArt };
  if (view.stone) return (
    <>
      <StoneRock sim={sim} live={live} layout={layout} view={view} closed={closed} frame={frame} centre={centre} fieldRef={field} fadeRef={fade} life={life} things={things} labWalls={labWalls} />
      {/* You: tinted by the light where you stand (the world's useFrame). */}
      <mesh ref={hero} raycast={() => null}><planeGeometry /><meshBasicMaterial alphaTest={0.5} side={THREE.DoubleSide} /></mesh>
      <FloorLife life={life} sim={sim} live={live} closed={closed} stretch={stretch} pitch={view.pitch} shade={(x, y) => stoneShade(field.current, fade.current, live.w, x, y)} tiled={view.kit === "f"} />
      <Motes sim={sim} field={field} things={others.things} />
      <Sprites {...others} shade={(x, y) => stoneShade(field.current, fade.current, live.w, x, y)} />
    </>
  );
  if (view.grey) return (
    <>
      <ambientLight intensity={GREY_LIGHT.ambient} />
      <directionalLight position={GREY_LIGHT.from} intensity={GREY_LIGHT.sun} />
      <GreyRock sim={sim} live={live} layout={layout} view={view} />
      <mesh ref={hero} raycast={() => null}><planeGeometry /><meshBasicMaterial alphaTest={0.5} side={THREE.DoubleSide} /></mesh>
      <Sprites {...others} sconces={false} />
    </>
  );
  return (
    <>
      <ambientLight color="#8a93b8" intensity={AMBIENT} />
      <pointLight ref={torch} color={TORCH.colour} intensity={TORCH.power} distance={TORCH_RADIUS * 1.6} decay={TORCH.decay} castShadow={view.shadows} shadow-mapSize={[512, 512]} />
      {Array.from({ length: LIGHT_POOL }, (_, i) => <pointLight key={i} ref={(l) => { pool.current[i] = l; }} color={FIRE.colour} intensity={0} decay={FIRE.decay} />)}
      <instancedMesh key={`f${cells.floor.length}`} ref={floorRef} args={[floorGeo, mats.floor, cells.floor.length]} receiveShadow raycast={() => null} />
      <instancedMesh key={`w${cells.walls.length}`} ref={wallRef} args={[wallGeo, mats.walls, cells.walls.length]} castShadow receiveShadow raycast={() => null} />
      {/* You, unlit: the player always reads clearly, whatever the light. */}
      <mesh ref={hero} raycast={() => null}><planeGeometry /><meshBasicMaterial alphaTest={0.5} side={THREE.DoubleSide} /></mesh>
      <FloorLife life={life} sim={sim} live={live} closed={closed} stretch={stretch} pitch={view.pitch} />
      <Sprites {...others} />
    </>
  );
}

// The lit lights to draw, nearest you first: wall torches, candles and campfires wherever you've seen
// them, in sight or not, unless cut off behind you (the user, 2026-11-12: a lit torch in a room you've
// explored stays lit round the corner; drawing only, the sim counts their light only while you can
// see them); and, while in sight, the foes that have seen you (lit up like your torch: the sim's
// ALARM_LIGHT) and the people carrying a light.
// The tunnels up drawn fallen in from where you are (dungeon3d.ts oneWayDoors): their wall torches go with them.
const shownShut = (sim: WalkSim, live: WalkSim["live"], layout: Layout) => new Set(oneWayDoors(layout, live, sim.me, roomAt(sim.plan, sim.me)).map((d) => d.key));
function litLights(sim: WalkSim, live: WalkSim["live"], layout: Layout, F: Frame | null, closed: Uint8Array, things: Thing[] = []): { x: number; y: number; r: number; cool?: boolean }[] {
  const gone = shownShut(sim, live, layout);
  const at = (l: { x: number; y: number }) => Math.round(l.y) * live.w + Math.round(l.x);
  const kept = (l: { x: number; y: number }) => sim.known[at(l)] === 1 && !closed[at(l)];
  return [
    ...[
      ...sim.sconces.filter((c) => c.lit && torchThere(sim, c) && !gone.has(c.room)).map((c) => ({ x: c.x, y: c.y - (c.wall === "top" || !c.wall ? 0.4 : 0), r: SCONCE_RADIUS })),
      ...sim.candles.filter((c) => c.lit).map((c) => ({ x: c.x, y: c.y, r: CANDLE_RADIUS })),
      ...sim.fires.map((f) => ({ x: f.x, y: f.y, r: f.left > 0 ? CAMPFIRE_LIGHT : CAMPFIRE_LIGHT / 2 })),
      // (World version 24) A vending machine's own light (cool: its colour), a lever's glowing knob (torch.ts thingLight).
      ...things.flatMap((q) => { const r = thingLight(q); return r ? [{ x: q.x, y: q.y + (q.def === "vendor" ? 0.3 : 0), r, ...(q.def === "vendor" ? { cool: true } : {}) }] : []; }),
    ].filter(kept),
    ...[
      ...(F?.alarmed ?? []).map((f) => ({ x: f.x, y: f.y, r: ALARM_LIGHT })),
      ...(F?.peopleLit ?? []).map((w) => ({ x: w.x, y: w.y, r: PERSON_LIGHT })),
    ].filter((l) => sim.lightNow[at(l)]),
  ].sort((a, b) => Math.hypot(a.x - sim.me.x, a.y - sim.me.y) - Math.hypot(b.x - sim.me.x, b.y - sim.me.y));
}

// Things, foes and wall torches: upright pictures, sized from their definitions (lib/world/objects.ts).
// `shade` (Stone): the colour of the light where each stands, as there are no Three.js lights to light them.
// As the 2D view (lib/render/scene.ts): things you've seen (people only while lit, unless solid), a
// pool as the healing gem (dark once used), a "!" over each cage you can open; foes while lit, or all of a room that's seen you,
// with a "!" over each; the card witch walking about, and the people who wander; campfires and candles; rubble where a tunnel fell.
// Foes, the witch and the people follow the sim every frame (the list itself is shown again now and then).
export const FLAME_COLOUR = "#ffd27a";
const GEM_UP = 1.3;                    // u: a "!" over the healing gem
const SHAKE_U = 0.09;                  // u: the picture's shake as a tunnel falls in (the 2D view's 3 art pixels at 32 a unit)
const RUBBLE = { colours: ["#5b5560", "#6f6872", "#48434d"], size: 0.22, drop: 3 }; // the 2D view's stones; fallen from `drop` u up
function Sprites({ sim, live, layout, progress, sealed = [], frame, things, room, stretch, closed, sconces = true, shade, sparkle = false, chairArt }: {
  sim: WalkSim; live: WalkSim["live"]; layout: Layout; progress: Progress; sealed?: string[]; frame: React.RefObject<Frame | null>; things: Thing[]; closed: Uint8Array;
  room: (id: string) => Room | undefined; stretch: number; sconces?: boolean; shade?: (x: number, y: number) => THREE.Color; sparkle?: boolean; chairArt?: ChairFaces;
}) {
  const seen = (x: number, y: number) => sim.known[Math.round(y) * live.w + Math.round(x)] === 1;
  const lightNow = (x: number, y: number) => sim.lightNow[Math.round(y) * live.w + Math.round(x)] === 1;
  // A lit flame glows wherever you've seen it, round a corner too (the user, 2026-11-12); cut off behind
  // you, it's as dark as what's round it.
  const glows = (lit: boolean, x: number, y: number) => lit && seen(x, y) && !closed[Math.round(y) * live.w + Math.round(x)];
  const A = frame.current?.alarm ?? sim.alarm;
  const out: React.ReactNode[] = [];
  for (const t of things) {
    // (World version 24) The Enchanted Sunglasses: a shut chest sparkles wherever it is, seen or not, lit or not.
    if (sparkle && (t.def === "chest" || t.def === "loot-chest") && !t.open && !t.empty && !lightNow(t.x, t.y)) out.push(<Sparkle key={`*${t.key}`} x={t.x} y={t.y} />);
    if (!seen(t.x, t.y) || (t.npc && !lightNow(t.x, t.y) && !t.solid)) continue;
    const d = objectDef(t.def), a = artOf(d, t.state ?? (t.open ? "open" : "shut"));
    // (Someone who wanders the dungeon, world version 9, followed by their id; a room's witch by her room.)
    const person = isPerson(t.key) ? () => sim.people.find((q) => q.id === t.key) : undefined;
    const witch = t.def === "witch" ? person ?? (() => sim.npcs.find((n) => n.room === t.room)) : undefined;
    if (witch?.()) { out.push(<Witch key={t.key} find={witch} stretch={stretch} shade={shade} />); continue; }
    // (World version 20) The lever that opens a sealed room, on the wall behind its spot; a "!" over it till it's pulled.
    if (t.def === "lever") {
      out.push(<BigLever key={t.key} x={t.x} y={t.y - 0.5} down={t.open} stretch={stretch} colour={shade && (() => shade(t.x, t.y))} />);
      if (!t.open && lightNow(t.x, t.y)) out.push(<Mark key={`!${t.key}`} at={() => t} up={LEVER.pivot[1] + LEVER.top * Math.cos(LEVER.up) + 0.3} />);
      continue;
    }
    // (World version 25) A barred pocket's bars and gate (lib/dungeon/pocket.ts): iron in 3D across its front, the walls'
    // height (PocketBars); the gate keeps one key, so it swings open rather than being drawn anew.
    if (t.def === "bars" || t.def === "gate" || t.def === "gate-open") {
      out.push(<PocketBars key={t.key} x={t.x} y={t.y} gate={t.def !== "bars"} open={t.def === "gate-open"} stretch={stretch} colour={shade && (() => shade(t.x, t.y))} />);
      continue;
    }
    // (World version 24) A room's vending machine (lib/dungeon/vend.ts), on its footprint; a "!" over it till it's sold out.
    if (t.def === "vendor") {
      out.push(<group key={t.key} position={[t.x, 0, t.y]}><VendingMachine on={!!t.glow} sold={t.open} stretch={stretch} colour={shade && (() => shade(t.x, t.y))} /></group>);
      if (!t.open && lightNow(t.x, t.y)) out.push(<Mark key={`!${t.key}`} at={() => t} up={VENDOR.h + 0.4} />);
      continue;
    }
    // (World version 26) A chair at a table (place.ts THEMES): turned to face it and drawn tucked in towards it; one knocked
    // over lies as CHAIR_FALL says (Props3D ChairAs; both ways in /lab/chairs).
    if (t.def === "chair") {
      const yaw = CHAIR_YAW[t.face ?? 0], cx = t.x + Math.sin(yaw) * CHAIR.tuck, cz = t.y + Math.cos(yaw) * CHAIR.tuck;
      out.push(<group key={t.key} position={[cx, 0, cz]} rotation={[0, yaw, 0]}>
        <ChairAs fall={t.tipped ? CHAIR_FALL : "up"} colour={shade && (() => shade(t.x, t.y))} faces={chairArt} />
      </group>);
      continue;
    }
    if (!a) continue;
    const b = d.visual.bounds, w = b.left + b.right, h = (b.up + b.down) * stretch;
    const walking = person && STROLLS[t.def] && artFor(STROLLS[t.def]);
    if (person && walking) {
      out.push(<Stroller key={t.key} find={() => person() ?? { ...t, facing: Math.PI, path: [] }} art={walking} w={w} stretch={stretch} shade={shade} />);
      continue;
    }
    // A chest, a stash's sack, a bookcase or a table: built in 3D, standing on its footprint (Props3D): where
    // the thing stands is already its footprint's middle (placements.ts spotOf). A cards room's table has
    // the deck on it till it's turned over, glowing the colour of its rarest card while it's in your sight.
    // The dungeon's props built in 3D (Decor3D): barrels, corner crates (open once searched), pots, the
    // dynamite (glowing till it's taken), a library's lectern.
    const decor = t.def === "barrels" ? barrelsOf(t.key) : DECOR_3D[t.def];
    if (decor) {
      out.push(<group key={t.key} position={[t.x, 0, t.y]}><Decor3D kind={decor} stretch={stretch} colour={shade && (() => shade(t.x, t.y))} open={(!!t.box || decor === "cage" || decor === "stack") && t.open} /></group>);
      if (decor === "dynamite") out.push(<group key={`glow:${t.key}`} position={[t.x, 0, t.y]}><Glow colour={DYNAMITE_GLOW.colour} radius={DYNAMITE_GLOW.radius} strength={DYNAMITE_GLOW.strength} /></group>);
      // (The first quest's run) Klutz's Club glows gold on the corridor's floor till it's picked up.
      if (decor === "club") out.push(<group key={`glow:${t.key}`} position={[t.x, 0, t.y]}><Glow colour={CLUB_GLOW.colour} radius={CLUB_GLOW.radius} strength={CLUB_GLOW.strength} /></group>);
      if (t.flag && lightNow(t.x, t.y)) out.push(<Mark key={`!${t.key}`} at={() => t} up={b.up * stretch + 0.25} />);
      continue;
    }
    const kind = prop3dOf(t.def);
    if (kind) {
      const deck = t.def === "card-deck" && !t.open, rarest = deck ? deckRarity(room(t.room)?.deck) : undefined;
      const glow = rarest && fireInSight(live, t, sim.me) ? RARITY_COLORS[rarest].text : undefined;
      out.push(<group key={t.key} position={[t.x, 0, t.y]} rotation={[0, t.turned ? Math.PI / 2 : 0, 0]}><Prop3D kind={kind} open={t.open} colour={shade && (() => shade(t.x, t.y))} deck={deck} glow={glow} broken={kind === "bookcase" && !t.shelf && bookcaseBroken(t.key)} empty={!!t.empty} golden={!!t.golden} money={!!t.money} /></group>);
      if (t.flag && lightNow(t.x, t.y)) out.push(<Mark key={`!${t.key}`} at={() => t} up={b.up * stretch + 0.25} />);
      continue;
    }
    // A pool is the healing gem (Props3D, the user, 2026-11-12), in the middle of its footprint: glowing full
    // bright till you've drunk from it (dark as the room round it if it's cut off behind you), then dark.
    if (t.def === "pool") {
      const shine = glows(!t.open, t.x, t.y) ? (shade ? new THREE.Color(1, 1, 1) : undefined) : shade && (() => shade(t.x, t.y));
      out.push(<group key={t.key} position={[t.x, 0, t.y]}><HealingGem used={t.open} colour={shade && (() => shade(t.x, t.y))} shine={shine} /></group>);
      if (t.flag && lightNow(t.x, t.y)) out.push(<Mark key={`!${t.key}`} at={() => t} up={GEM_UP} />);
      continue;
    }
    out.push(<Upright key={t.key} src={a.src} x={t.x} y={t.y} w={w} h={h} below={b.down * stretch} colour={shade && (() => shade(t.x, t.y))} />);
    if (t.flag && lightNow(t.x, t.y)) out.push(<Mark key={`!${t.key}`} at={() => t} up={b.up * stretch + 0.25} />);
  }
  for (const f of sim.foes) {
    const alarmed = !!A && f.room === A.room;
    if (!lightNow(f.x, f.y) && !alarmed) continue;
    const r = room(f.room), e = r?.enemies?.[f.index];
    const sprite = r?.boss ? CREATURE_SPRITES[r.boss] : e && CREATURE_SPRITES[e.creatureId], a = sprite && artFor(sprite);
    if (!a) continue;
    // Each stands as tall as its size (lib/creatures/sizes.ts); a waiting boss keeps its own bigger height.
    const tall = (r?.boss ? FOE_U * BOSS_SCALE : FOE_SIZE5_U * sizeHeight(e!.creatureId) * (f.waits ? CHIEF_SCALE : 1)) * stretch, wd = (tall / stretch) * (a.w / a.h);
    // (The sim swaps a foe for a moved copy each step: find it again by its room and place in it.)
    const now = () => sim.foes.find((g) => g.room === f.room && g.index === f.index) ?? f;
    // Busy (foes.ts moods) till it's seen you: asleep, slumped and breathing slowly, its "z"s rising; or
    // rummaging, stooping to the floor now and then.
    const mood = alarmed ? undefined : f.mood, phase = f.index * 1.37 + f.x;
    const pose = mood === "sleep" ? () => ({ sy: SLEEP_POSE.sy + SLEEP_POSE.breathe * Math.sin((performance.now() / 1000) * SLEEP_POSE.rate + phase) })
      : mood === "rummage" ? () => { const g = now(), d = stoop(performance.now() / 1000 + phase); return { sy: 1 - RUMMAGE_POSE.dip * d, dx: RUMMAGE_POSE.lean * d * (Math.cos(g.facing) > 0.1 ? 1 : -1) }; }
      : undefined;
    out.push(<Upright key={`foe:${f.room}:${f.index}`} src={a.src} x={f.x} y={f.y} w={wd} h={tall} below={0} colour={shade && (() => { const g = now(); return shade(g.x, g.y); })}
      follow={() => { const g = now(); return { x: g.x, y: g.y, flip: (Math.cos(g.facing) > 0.1) !== (a.faces === "right"), moving: g.path.length > 0 }; }} pose={pose}
      walk={a.walk && { anim: a.walk, artW: a.w, artH: a.h }} />);
    if (mood === "sleep") out.push(<Snore key={`z:${f.room}:${f.index}`} at={now} up={tall * SLEEP_POSE.sy} phase={phase} />);
    if (alarmed) out.push(<Mark key={`!foe:${f.room}:${f.index}`} at={now} up={tall + 0.25} pop={A!.at} />);
  }
  for (const f of sim.fires) {
    if (!seen(f.x, f.y)) continue;
    // A fire glows whatever's round it: drawn full bright while it burns, its embers lit as the rest. Built in
    // 3D (Props3D Campfire, the user, 2026-11-11), in the middle of its 2 × 2 footprint, its flames only while it burns.
    const burns = f.left > 0, mid = 1 / (2 * SUB);
    out.push(<group key={`fire:${f.room}`} position={[f.x - mid, 0, f.y - mid]}>
      <Campfire lit={burns} colour={glows(burns, f.x, f.y) ? (shade ? new THREE.Color(1, 1, 1) : undefined) : shade && (() => shade(f.x, f.y))} />
    </group>);
  }
  for (const c of sim.candles) {
    if (!seen(c.x, c.y)) continue;
    if (c.chain !== undefined) {
      // A boss's standing torch: built in 3D (Decor3D, its recipe), one flame on its bowl when lit.
      const on = glows(c.lit, c.x, c.y);
      out.push(
        <group key={c.id} position={[c.x, 0, c.y]}>
          <Decor3D kind="standing-torch" stretch={stretch} colour={on ? (shade ? new THREE.Color(1, 1, 1) : undefined) : shade && (() => shade(c.x, c.y))} />
          {on && flamesOf("standing-torch").map(([fx, fy, fz], i) => (
            <mesh key={i} raycast={() => null} position={[fx, fy + 0.09, fz + 0.02]} scale={[0.1, 0.18, 1]}>
              <planeGeometry /><meshBasicMaterial color={FLAME_COLOUR} />
            </mesh>
          ))}
        </group>,
      );
      continue;
    }
    // Candles, built in 3D (Decor3D: one of the candle groups, by the spot), a flame on each wick when lit.
    // (One on a table, world version 12, stands on its top: `high` up, to the left of its middle.)
    const on = glows(c.lit, c.x, c.y);
    // (On a table turned end-on, a quarter turn round: its left is to the south.)
    const up = c.high ?? 0, cy = up ? (c.turned ? c.y - CANDLE_AT : c.y + 0.05) : c.y, cx = up ? (c.turned ? c.x + 0.05 : c.x + CANDLE_AT) : c.x, group = candleGroup(c.id);
    out.push(
      <Mounted key={c.id} x={cx} y={0} up={up}>
        <group position={[0, 0, cy]}>
          <Decor3D kind="candles" recipe={group} stretch={stretch} colour={on ? (shade ? new THREE.Color(1, 1, 1) : undefined) : shade && (() => shade(c.x, c.y))} />
          {on && flamesOf("candles", group).map(([fx, fy, fz], i) => (
            <mesh key={i} raycast={() => null} position={[fx, fy + 0.045, fz + 0.02]} scale={[0.05, 0.09, 1]}>
              <planeGeometry /><meshBasicMaterial color={FLAME_COLOUR} />
            </mesh>
          ))}
        </group>
      </Mounted>,
    );
  }
  for (const r of rubbleOf(sim.plan, layout, progress, sealed).filter(showsRubble)) {
    if (!sim.falls.has(r.key) && !r.tiles.some((q) => sim.known[q.y * live.w + q.x])) continue; // never seen: just rock
    out.push(<RubbleHeap key={r.key} sim={sim} r={r} shade={shade} />);
  }
  // (A tunnel up's top door, seen from above, is plain rock: the carved mesh shuts it, dungeon3d.ts
  // oneWayDoors. Its rubble heap looked like a broken placeholder: the user, 2026-11-11.)
  const gone = shownShut(sim, live, layout);
  for (const c of sconces ? sim.sconces : []) {
    if (!seen(c.x, c.y) || !torchThere(sim, c) || gone.has(c.room)) continue;
    const side = c.wall === "left" ? -1 : c.wall === "right" ? 1 : 0;
    // Built in 3D (Decor3D, its recipe): its plate on the wall, the torch leaning out into the room.
    const x = c.x + side * 0.49, z = side ? c.y : c.y - 0.49, rot = side ? -side * (Math.PI / 2) : 0;
    out.push(
      <Mounted key={c.id} x={x} y={z} up={1.05} rotation={rot}>
        <Decor3D kind="sconce" stretch={stretch} colour={shade && (() => shade(c.x, c.y))} />
        {/* (Turned back to face you: on a side wall it stood edge-on, a sliver.) */}
        {glows(c.lit, c.x, c.y) && flamesOf("sconce").map(([fx, fy, fz], i) => (
          <mesh key={i} raycast={() => null} position={[fx, fy + 0.1, fz]} rotation={[0, -rot, 0]} scale={[0.14, 0.2, 1]}><planeGeometry /><meshBasicMaterial color="#ffd27a" /></mesh>
        ))}
      </Mounted>,
    );
  }
  return <>{out}</>;
}

// Floor life (decor.ts placeFloorLife; the user, 2026-11-14): puddles on the floor, and mouse holes at
// the foot of rooms' top walls, each with a rat that runs along the wall into it now and then. Drawn
// where you've seen them (the rat only while it's in the light), as dark as the place round them
// (`shade`, Stone), with your torch's glint on the water and ripples as you walk through it
// (lib/render3d/puddle.ts). Nothing here is saved or in anyone's way.
// The lab's own walls (/lab/walls): which of tiles.ts LAB_WALLS (by place; missing: all) and on what share of the top walls.
export type LabWalls = { kinds?: number[]; share?: number };
type FloorLifeSpots = { puddles: Pt[]; holes: RatHole[]; webs: CobWeb[]; tiles?: ReturnType<typeof tileVariants>; walls?: Uint8Array };
const RAT_LONG = 0.6;                  // u: the rat, nose to tail (the lab's)
const HOLE_U = 0.5;                    // u: the mouse hole across (its 24 px cut)
// tiled: the holes are in the walls' own tiles (Stone, kit F: lib/render3d/tiles.ts), not pictures on them, and half a tile along.
function FloorLife({ life, sim, live, closed, stretch, pitch, shade, tiled = false }: { life: FloorLifeSpots; sim: WalkSim; live: WalkSim["live"]; closed: Uint8Array;
  stretch: number; pitch: number; shade?: (x: number, y: number) => THREE.Color; tiled?: boolean }) {
  const seen = (p: Pt) => sim.known[p.y * live.w + p.x] === 1;
  return (
    <>
      {life.puddles.filter(seen).map((p) => <Puddle key={`puddle:${p.x},${p.y}`} at={p} sim={sim} pitch={pitch} shine={!closed[p.y * live.w + p.x]} colour={shade && (() => shade(p.x, p.y))} />)}
      {life.holes.filter(seen).map((h, i) => <RatRun key={`rat:${h.x},${h.y}`} hole={h} phase={i * 2.7} sim={sim} live={live} stretch={stretch} shade={shade} tiled={tiled} />)}
    </>
  );
}

// A puddle laid flat (its picture square on screen: as deep as it's tall ÷ sin pitch), and its glint over it.
function Puddle({ at, sim, pitch, shine, colour }: { at: Pt; sim: WalkSim; pitch: number; shine: boolean; colour?: () => THREE.Color }) {
  const [pw, ph] = FLOOR_LIFE.puddleSize, w = pw / ART_PER_U, d = ph / ART_PER_U / Math.sin(pitch);
  const base = useRef<THREE.MeshBasicMaterial>(null);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: GLINT_VERT, fragmentShader: GLINT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { map: { value: texture(FLOOR_LIFE.puddle) }, uLight: { value: new THREE.Vector3() }, uColour: { value: new THREE.Color(TORCH.colour) }, uTime: { value: 0 },
      uStep: { value: new THREE.Vector3(at.x, at.y, -99) }, ...Object.fromEntries(Object.entries(glintNumbers(pitch)).map(([k, v]) => [k, { value: v }])) },
  }), [at.x, at.y, pitch]);
  useEffect(() => () => mat.dispose(), [mat]);
  // (Its uniforms change each frame through a ref: React's rules keep the memo itself unchanged.)
  const live = useRef(mat), last = useRef({ drip: 0, step: -RIPPLE.step });
  // Where the next drip lands (picked ahead, so its drop can be seen falling there first: ambience.ts dripAt).
  const spot = () => ({ x: at.x + (Math.random() - 0.5) * w * 0.5, z: at.y + (Math.random() - 0.5) * d * 0.4 });
  const next = useRef<{ x: number; z: number } | null>(null), drop = useRef<THREE.Mesh>(null);
  useEffect(() => { live.current = mat; }, [mat]);
  useFrame((state) => {
    if (base.current && colour) base.current.color.copy(colour());
    const u = live.current.uniforms, now = state.clock.elapsedTime, step = u.uStep.value as THREE.Vector3, me = sim.me;
    u.uLight.value.set(me.x + 0.25, TORCH.height, me.y - 0.1); // (your torch, held up beside you)
    u.uTime.value = now;
    const inIt = Math.abs(me.x - at.x) < w * 0.4 && Math.abs(me.y - at.y) < d * 0.4;
    const n = (next.current ??= spot());
    if (inIt && me.path.length > 0 && now - last.current.step > RIPPLE.step) { step.set(me.x, me.y, now); last.current.step = last.current.drip = now; }
    else if (now - last.current.drip > RIPPLE.every) { step.set(n.x, n.z, now); last.current.drip = now; next.current = spot(); }
    // The drop on its way down to the next drip (falling faster as it goes).
    const fall = dripAt(RIPPLE.every - (now - last.current.drip)), m = drop.current, to = next.current;
    if (m) { m.visible = shine && fall !== null; if (fall !== null) m.position.set(to.x - at.x, DRIP.from * (1 - fall * fall), to.z - at.y); }
  });
  return (
    <group position={[at.x, 0.01, at.y]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[w, d]} />
        {colour
          ? <meshBasicMaterial ref={base} map={texture(FLOOR_LIFE.puddle)} transparent alphaTest={0.1} depthWrite={false} color={colour()} />
          : <meshLambertMaterial map={texture(FLOOR_LIFE.puddle)} transparent alphaTest={0.1} depthWrite={false} />}
      </mesh>
      {shine && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} material={mat} raycast={() => null}><planeGeometry args={[w, d]} /></mesh>}
      <mesh ref={drop} visible={false} raycast={() => null} scale={[1 / ART_PER_U, 3 / ART_PER_U, 1]}><planeGeometry /><meshBasicMaterial color={DROP_COLOUR} transparent opacity={0.85} depthWrite={false} /></mesh>
    </group>
  );
}

// A drop falling into a puddle: a speck of water, pale against the dark (ambience.ts dripAt).
const DROP_COLOUR = "#cfe3ff";

// Dust hanging in the air round you (ambience.ts moteAt), one art pixel each, seen only where it's lit:
// each as bright as the light where it floats (Stone's light grid), brightest by you and fading to your
// light's edge (moteGlow), warm, added over the picture.
// In front of a lit vending machine the specks take its light instead (vendorBeamAt, the colour it's giving off just then:
// vendorGlowNow), seen there whether or not your torch reaches (the user, 2026-12-06).
const DUST_COLOUR = new THREE.Color("#ffdcae");
function Motes({ sim, field, things = [] }: { sim: WalkSim; field: React.RefObject<LightField | null>; things?: Thing[] }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DUST.count * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(DUST.count * 3), 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(() => {
    const f = field.current, t = performance.now() / 1000, reach = torchReach(sim.flareLeft, sim.dim);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute, col = geo.getAttribute("color") as THREE.BufferAttribute;
    const machines = things.filter((q) => q.def === "vendor" && !q.open), tint = machines.length ? vendorGlowNow(t) : null;
    for (let i = 0; i < DUST.count; i++) {
      const m = moteAt(i, t, sim.me.x, sim.me.y), b = f ? Math.min(1, lightAt(f, m.x, m.z)) * moteGlow(Math.hypot(m.x - sim.me.x, m.z - sim.me.y), reach) : 0;
      pos.setXYZ(i, m.x, m.y, m.z);
      let r = DUST_COLOUR.r * b, g = DUST_COLOUR.g * b, bl = DUST_COLOUR.b * b;
      if (tint) for (const q of machines) {
        const a = vendorBeamAt(m.x, m.z, q.x, q.y) * VENDOR_BEAM.dust;
        if (a > 0) { r = Math.max(r, tint.r * a); g = Math.max(g, tint.g * a); bl = Math.max(bl, tint.b * a); }
      }
      col.setXYZ(i, r, g, bl);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  });
  return <points geometry={geo} raycast={() => null} frustumCulled={false}><pointsMaterial size={1} sizeAttenuation={false} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} /></points>;
}

// A mouse hole on the wall's foot, and its rat: from `from` along the wall to the hole, in, out of sight a while, and again.
function RatRun({ hole, phase, sim, live, stretch, shade, tiled = false }: { hole: RatHole; phase: number; sim: WalkSim; live: WalkSim["live"]; stretch: number;
  shade?: (x: number, y: number) => THREE.Color; tiled?: boolean }) {
  const rat = useRef<THREE.Group>(null), ratMat = useRef<THREE.MeshBasicMaterial>(null), holeMat = useRef<THREE.MeshBasicMaterial>(null);
  const hx = hole.x + (tiled ? 0.5 : 0); // (the wall's tile has its hole half a tile along: tiles.ts)
  const run = Math.abs(hx - hole.from), dir = Math.sign(hx - hole.from) || 1;
  const face = hole.y - 0.5, lane = face + 0.45, [rw, rh] = FLOOR_LIFE.ratSize, h = HOLE_U * stretch;
  // (Its own clock, nudged after it bolts so it hides from there; and the bolt under way.)
  const shift = useRef(phase), bolt = useRef<{ from: number; at: number } | null>(null);
  useFrame((state) => {
    if (holeMat.current && shade) holeMat.current.color.copy(shade(hole.x, hole.y));
    const g = rat.current;
    if (!g) return;
    const now = state.clock.elapsedTime;
    let r = bolt.current ? ratBolt(bolt.current.from, now - bolt.current.at, run) : ratAt(now + shift.current, run);
    if (!bolt.current && r && r.into === 0 && Math.hypot(sim.me.x - (hole.from + dir * r.along), sim.me.y - hole.y) < RAT_FLEE) {
      bolt.current = { from: r.along, at: now }; // (you came near: it runs for it)
    } else if (bolt.current && !r) {
      bolt.current = null;
      shift.current = ratHidesFrom(run) - now;
      r = null;
    }
    const x = r ? hole.from + dir * r.along : hx;
    g.visible = !!r && sim.lightNow[hole.y * live.w + Math.round(x)] === 1;
    if (!r) return;
    if (r.into === 0) { g.position.set(x, 0.02, lane); g.rotation.y = dir * (Math.PI / 2); }
    else { g.position.set(hx, 0.02, lane - r.into * 0.45); g.rotation.y = Math.PI; }
    if (ratMat.current && shade) ratMat.current.color.copy(shade(x, hole.y));
  });
  return (
    <>
      {!tiled && <Mounted x={hole.x} y={face + 0.01} up={h / 2}>
        <mesh raycast={() => null} scale={[HOLE_U, h, 1]}><planeGeometry />{shade
          ? <meshBasicMaterial ref={holeMat} map={texture(FLOOR_LIFE.hole)} alphaTest={0.5} />
          : <meshLambertMaterial map={texture(FLOOR_LIFE.hole)} alphaTest={0.5} />}</mesh>
      </Mounted>}
      <group ref={rat} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[RAT_LONG * (rw / rh), RAT_LONG]} />
          {shade
            ? <meshBasicMaterial ref={ratMat} map={texture(FLOOR_LIFE.rat)} transparent alphaTest={0.5} />
            : <meshLambertMaterial map={texture(FLOOR_LIFE.rat)} transparent alphaTest={0.5} />}
        </mesh>
      </group>
    </>
  );
}

// Something mounted `up` u high at (x, y) (a wall torch, a candle on a table), its children placed from
// there: it moves across with the lean at that height (PROP_LEAN, the rock's and the 3D things'), every
// frame, so it stays on its wall or table as you walk, instead of drifting off it. The picture itself
// stays upright (flat sprites don't lean: world/rendering.md).
export function Mounted({ x, y, up, rotation = 0, children }: { x: number; y: number; up: number; rotation?: number; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => { if (group.current) group.current.position.x = x + PROP_LEAN.uLean.value * (x - PROP_LEAN.uCx.value) * up; });
  return <group ref={group} position={[x, up, y]} rotation={[0, rotation, 0]}>{children}</group>;
}

// A picture standing upright at (x, y) on the floor, facing the camera's way (south), lit by the
// lights, or (`colour`, Stone) tinted by the light where it stands.
// `follow`: where it stands now (and whether it's turned round), read every frame, for one that walks.
// `pose`: how far it's squashed down (sy, a share of its height) and nudged across (dx, u) this frame: a foe asleep or rummaging.
// `walk`: its walk (an 8-frame sheet, the still at [x, y] in each frame; `art`: the still's own px size), played
// while `follow` says it's moving: a whole frame drawn, placed so the still in it sits where the still would.
export function Upright({ src, x, y, w, h, below, colour, follow, pose, walk }: { src: string; x: number; y: number; w: number; h: number; below: number; colour?: Tint;
  follow?: () => { x: number; y: number; flip?: boolean; moving?: boolean }; pose?: () => { sy: number; dx?: number };
  walk?: { anim: Anim; artW: number; artH: number } }) {
  const mesh = useRef<THREE.Mesh>(null);
  const frames = useMemo(() => walk && Array.from({ length: walk.anim.frames }, (_, i) => part(walk.anim.src, i / walk.anim.frames, 0, 1 / walk.anim.frames, 1)), [walk]);
  useFrame(() => {
    const m = mesh.current, at = follow?.();
    if (m && typeof colour === "function") (m.material as THREE.MeshBasicMaterial).color.copy(colour());
    if (!m || !at) return;
    const p = pose?.(), sy = p?.sy ?? 1, flip = at.flip ? -1 : 1, mat = m.material as THREE.MeshBasicMaterial;
    // (One with its walk's own standing picture shows that when it stops, placed as a walk frame.)
    if (walk && frames && (at.moving || walk.anim.still)) {
      // (Units per art pixel, from the still's width; the frame's middle and foot row against the still's.)
      const A = walk.anim, k = w / walk.artW, fw = A.w * k, fh = A.h * (h / walk.artH);
      const cx = (A.w / 2 - (A.x + walk.artW / 2)) * k, feet = (A.h - A.y - walk.artH) * (h / walk.artH);
      const tex = at.moving ? frames[Math.floor((performance.now() / 1000) * WALK_FPS) % A.frames] : texture(A.still!);
      if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
      m.position.set(at.x + flip * cx + (p?.dx ?? 0), (fh * sy) / 2 - feet - below, at.y + 0.05);
      m.scale.set(flip * fw, fh * sy, 1);
      return;
    }
    const still = texture(src);
    if (mat.map !== still) { mat.map = still; mat.needsUpdate = true; }
    const hh = h * sy;
    m.position.set(at.x + (p?.dx ?? 0), hh / 2 - below, at.y + 0.05);
    m.scale.set(flip * w, hh, 1);
  });
  return (
    <mesh ref={mesh} raycast={() => null} position={[x, h / 2 - below, y + 0.05]} scale={[w, h, 1]}>
      <planeGeometry />
      {colour
        ? <meshBasicMaterial map={texture(src)} alphaTest={0.5} side={THREE.DoubleSide} color={typeof colour === "function" ? colour() : colour} />
        : <meshLambertMaterial map={texture(src)} alphaTest={0.5} side={THREE.DoubleSide} />}
    </mesh>
  );
}

// A wall torch's picture on its wall, lit by the lights, or (`colour`, Stone) tinted by the light in front of it, each frame.
export function Sconce({ w, h, colour }: { w: number; h: number; colour?: () => THREE.Color }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => { if (mat.current && colour) mat.current.color.copy(colour()); });
  return (
    <mesh raycast={() => null} position={[0, 0, 0.01]} scale={[w, h, 1]}><planeGeometry />{colour
      ? <meshBasicMaterial ref={mat} map={texture(KIT_LIGHTS.torch)} alphaTest={0.5} color={colour()} />
      : <meshLambertMaterial map={texture(KIT_LIGHTS.torch)} alphaTest={0.5} />}</mesh>
  );
}

// The card witch walking about her room (a sheet like the hero's: still, then her walk; south, east
// and north, west being east turned round), facing the way she goes, at NPC_U tall.
function Witch({ find, stretch, shade }: { find: () => { x: number; y: number; facing: number; path: unknown[] } | undefined; stretch: number; shade?: (x: number, y: number) => THREE.Color }) {
  const mesh = useRef<THREE.Mesh>(null);
  const S = WALK_WITCH, cols = S.frames + 1, rows = 3;
  const frames = useMemo(() => Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => part(S.sheet, col / cols, 1 - (row + 1) / rows, 1 / cols, 1 / rows))), [S.sheet, cols]);
  const size = (NPC_U / S.tall) * S.cell, below = ((S.cell - S.feet) / S.cell) * size * stretch;
  useFrame(() => {
    const m = mesh.current, n = find();
    if (!m || !n) return;
    const face = facingOf(Math.cos(n.facing), Math.sin(n.facing), "south");
    const col = n.path.length > 0 ? 1 + (Math.floor(performance.now() / 130) % S.frames) : 0;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.map = frames[["south", "east", "north"].indexOf(face === "west" ? "east" : face)][col];
    if (shade) mat.color = shade(n.x, n.y);
    m.scale.set(face === "west" ? -size : size, size * stretch, 1);
    m.position.set(n.x, (size * stretch) / 2 - below, n.y + 0.05);
  });
  return <mesh ref={mesh} raycast={() => null}><planeGeometry /><meshBasicMaterial alphaTest={0.5} side={THREE.DoubleSide} /></mesh>;
}

// The merchant and the librarian walking the dungeon (decision 39): their walk (the tavern's: 8 frames,
// PixMiniMax) while they move, their still while they stop, drawn `w` u wide (the still's width), feet
// on the floor; the art faces left, so it's mirrored heading right.
const STROLLS: Record<string, Parameters<typeof artFor>[0]> = { "merchant-walk": MERCHANT, "librarian-walk": LIBRARIAN };
const STROLL_FPS = 9; // walk frames a second (the tavern's)
const WALK_FPS = 9;   // …and a creature's (lib/sprites/creatures.ts CREATURE_WALKS)
export function Stroller({ find, art, w, stretch, shade }: { find: () => { x: number; y: number; facing: number; path: unknown[] }; art: NonNullable<ReturnType<typeof artFor>>;
  w: number; stretch: number; shade?: (x: number, y: number) => THREE.Color }) {
  const mesh = useRef<THREE.Mesh>(null);
  const walk = art.walk!;
  const frames = useMemo(() => Array.from({ length: walk.frames }, (_, i) => part(walk.src, i / walk.frames, 0, 1 / walk.frames, 1)), [walk.src, walk.frames]);
  useFrame(() => {
    const m = mesh.current, n = find();
    if (!m) return;
    const k = w / art.w, moving = n.path.length > 0, right = Math.cos(n.facing) > 0.1, flip = right ? -1 : 1;
    const mat = m.material as THREE.MeshBasicMaterial;
    // The still's own size, or a whole walk frame with the still where it sits in it.
    const [fw, fh, cx, feet] = moving ? [walk.w * k, walk.h * k, (walk.w / 2 - (walk.x + art.w / 2)) * k, (walk.h - walk.y - art.h) * k] : [w, art.h * k, 0, 0];
    const tex = moving ? frames[Math.floor((performance.now() / 1000) * STROLL_FPS) % walk.frames] : texture(art.src);
    if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    if (shade) mat.color = shade(n.x, n.y);
    m.scale.set(flip * fw, fh * stretch, 1);
    m.position.set(n.x + flip * cx, (fh / 2 - feet) * stretch, n.y + 0.05);
  });
  return <mesh ref={mesh} raycast={() => null}><planeGeometry /><meshBasicMaterial alphaTest={0.5} side={THREE.DoubleSide} /></mesh>;
}

// A "!" over something (a foe that's seen you, a cage you can open), bobbing; popping up from `pop` (ms).
const MARK = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t || typeof document === "undefined") return t;
    const c = document.createElement("canvas");
    c.width = 32; c.height = 48;
    const g = c.getContext("2d");
    if (!g) return null;
    g.font = "bold 44px sans-serif"; g.textAlign = "center"; g.textBaseline = "bottom";
    g.lineWidth = 5; g.strokeStyle = "#1a0e05"; g.fillStyle = "#ffd23f";
    g.strokeText("!", 16, 46); g.fillText("!", 16, 46);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
})();
export function Mark({ at, up, pop }: { at: () => { x: number; y: number }; up: number; pop?: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = mesh.current, p = at(), now = performance.now();
    if (!m) return;
    const k = pop === undefined ? 1 : Math.min(1, (now - pop) / 150);
    m.position.set(p.x, up + 0.12 * Math.abs(Math.sin(now / (pop === undefined ? 200 : 120))), p.y + 0.1);
    m.scale.set(0.35 * k, 0.52 * k, 1);
  });
  return <mesh ref={mesh} raycast={() => null} renderOrder={2}><planeGeometry /><meshBasicMaterial map={MARK()} transparent depthTest={false} /></mesh>;
}

// A foe asleep (foes.ts moods): slumped to sy of its height, breathing by `breathe` at `rate`; its "z"s
// rising from its head (SNORE: how many at once, seconds each takes to rise `up` u, drifting `drift` u
// across). Rummaging: a stoop every `every` seconds lasting `time`, down by `dip`, leaning `lean` u. 🧪
const SLEEP_POSE = { sy: 0.86, breathe: 0.025, rate: 1.7 };
const SNORE = { count: 3, rise: 2.4, up: 0.7, drift: 0.25, size: 0.22 };
const RUMMAGE_POSE = { every: 2.6, time: 0.8, dip: 0.12, lean: 0.06 };
const stoop = (t: number) => { const p = ((t % RUMMAGE_POSE.every) + RUMMAGE_POSE.every) % RUMMAGE_POSE.every; return p < RUMMAGE_POSE.time ? Math.sin((p / RUMMAGE_POSE.time) * Math.PI) : 0; };
const ZED = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t || typeof document === "undefined") return t;
    const c = document.createElement("canvas");
    c.width = 32; c.height = 32;
    const g = c.getContext("2d");
    if (!g) return null;
    g.font = "bold 28px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 4; g.strokeStyle = "#10131c"; g.fillStyle = "#cfd8ff";
    g.strokeText("z", 16, 17); g.fillText("z", 16, 17);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
})();
function Snore({ at, up, phase }: { at: () => { x: number; y: number }; up: number; phase: number }) {
  const zs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    const p = at(), t = performance.now() / 1000;
    zs.current.forEach((m, i) => {
      if (!m) return;
      const k = ((((t + phase) / SNORE.rise + i / SNORE.count) % 1) + 1) % 1, size = SNORE.size * (0.6 + 0.6 * k);
      m.position.set(p.x + SNORE.drift * k, up + SNORE.up * k, p.y + 0.1);
      m.scale.set(size, size, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI);
    });
  });
  return <>{Array.from({ length: SNORE.count }, (_, i) => <mesh key={i} ref={(m) => { zs.current[i] = m; }} raycast={() => null} renderOrder={2}><planeGeometry /><meshBasicMaterial map={ZED()} transparent depthTest={false} /></mesh>)}</>;
}

// The vending machine (world version 24, lib/dungeon/vend.ts): its cabinet from its recipe (components/Decor3D.tsx
// "vendor": lib/props/recipes/vendor.json, a PixelLab front on a box with the shared iron-tinted stone, outlined, toon lit,
// tinted by the light where it stands), and its light drawn here as flames and the altar's halo are (the dungeon's light
// field has no colour, so a coloured light is additive glows in code). The user, 2026-12-06: "a pitch black room with the
// three colours emitted from within the glass". So: three glows inside the glass (VENDOR.glass, from the drawing), purple,
// gold and blue, sliding up and down past each other so the colours turn; a soft halo of the three spilling out in front;
// three pools of colour on the floor turning round its foot; and the three lamps by the coin slot taking turns at the colours.
// Lit from the moment you find it (its lure), dark for good once it's sold out. Glows are never tinted by the light.
export const VENDOR = {
  w: 1, h: 1.958333, d: 0.5,
  glass: { x: -0.07, y: 1.31, w: 0.77, h: 0.96 },                    // the drawing's window, u from the middle of the foot
  lamps: [[0.385, 1.29], [0.385, 1.1], [0.385, 0.9]] as [number, number][], lamp: [0.0625, 0.125],
  inner: { size: [0.85, 0.5] as [number, number], swing: 0.2, opacity: 0.8 }, // the glows in the glass, and how far they slide (kept inside the window)
  selfLit: 0.42,                                                      // its own light on its cabinet: the tint never darker than this while it's lit
  halo: { size: 2.6, opacity: 0.35 },                                // one spill in front of the glass, in the colour it's giving off just then
  pool: { radius: 1.8, out: 1.1, strength: 0.4 },                    // …and a soft round pool of it on the floor, `out` tiles in front (its light, COOL_LIGHT, reaches further)
  turn: 1.2,                                                          // lamps: a step a second; glows: radians a second
};
export const VENDOR_LIGHTS = ["#b36cff", "#f1c343", "#4fa8ff"]; // purple, gold, blue (the user)
const TAU = Math.PI * 2;
// Its light in the air in front of it (the dust takes it): a cone from the glass, `reach` tiles forward (south, towards
// you), `half` a tile wide at the face and `spread` wider each tile out; `dust`: how bright a speck in it is at the face.
export const VENDOR_BEAM = { reach: 3.2, half: 0.4, spread: 0.9, dust: 0.9 };
// How much of each colour the machine is giving off at `t` seconds (brightest as its glow passes the middle of the glass).
const vendorMix = (t: number) => VENDOR_LIGHTS.map((_, i) => 0.7 + 0.3 * Math.cos(t * VENDOR.turn + (i * TAU) / 3));
// The colour it's giving off just now: the three, each by how bright it is (as 0–1 numbers, sRGB as STONE's colours are;
// and as a Three.js colour, for the dust).
// (Each colour weighted 0–1, squared so the brightest leads; never negative. The weights were the glows' cosines, whose
// sum is about nothing at all: dividing by it threw the colour far out of range, which the screen showed as solid red.)
export function vendorGlowRgb(t: number): [number, number, number] {
  const k = vendorMix(t).map((v) => ((v - 0.4) / 0.6) ** 2), sum = k.reduce((a, b) => a + b, 0), out: [number, number, number] = [0, 0, 0];
  VENDOR_LIGHTS.forEach((c, i) => { const n = parseInt(c.slice(1), 16), w = k[i] / sum; out[0] += ((n >> 16) / 255) * w; out[1] += (((n >> 8) & 255) / 255) * w; out[2] += ((n & 255) / 255) * w; });
  return out.map((v) => Math.min(1, Math.max(0, v))) as [number, number, number];
}
export function vendorGlowNow(t: number): THREE.Color {
  const [r, g, b] = vendorGlowRgb(t);
  return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
}
// How much of its light reaches (x, z) on the floor, 0–1, for a machine standing at (mx, my) facing south.
export function vendorBeamAt(x: number, z: number, mx: number, my: number): number {
  const dz = z - (my + VENDOR.d / 2);
  if (dz < 0 || dz > VENDOR_BEAM.reach) return 0;
  const w = VENDOR_BEAM.half + VENDOR_BEAM.spread * dz, dx = Math.abs(x - mx);
  return dx > w ? 0 : (1 - dz / VENDOR_BEAM.reach) * (1 - dx / w);
}
export function VendingMachine({ on, sold, stretch, colour }: { on: boolean; sold: boolean; stretch: number; colour?: () => THREE.Color }) {
  void on; // (lit from the moment it's found, paid for or not: the lights are its lure)
  // Its moving parts are found by name under one group each frame (no refs written while drawing).
  const root = useRef<THREE.Group>(null);
  useFrame(() => {
    const R = root.current;
    if (!R) return;
    const t = performance.now() / 1000, g = VENDOR.glass;
    const mesh = (name: string) => R.getObjectByName(name) as THREE.Mesh | undefined;
    const matOf = (m: THREE.Mesh) => m.material as THREE.MeshBasicMaterial;
    for (let i = 0; i < 3; i++) {
      const lamp = mesh(`lamp${i}`);
      if (lamp) { const c = new THREE.Color(VENDOR_LIGHTS[(i + Math.floor(t * VENDOR.turn)) % VENDOR_LIGHTS.length]); if (sold) c.set("#15131a"); matOf(lamp).color.copy(c); }
      const ph = t * VENDOR.turn + (i * TAU) / 3, sn = Math.sin(ph), k = 0.7 + 0.3 * Math.cos(ph); // (brightest as it passes the middle)
      const a = mesh(`inner${i}`); if (a) { a.position.y = g.y + VENDOR.inner.swing * sn; matOf(a).opacity = sold ? 0 : VENDOR.inner.opacity * k; }
    }
    // The halo and the pool: one colour, the blend it's giving off just now (vendorGlowNow), so they read as its colour, not white.
    const now = vendorGlowNow(t), h = mesh("halo"), pool = mesh("pool");
    if (h) { matOf(h).color.copy(now); matOf(h).opacity = sold ? 0 : VENDOR.halo.opacity; }
    if (pool) { matOf(pool).color.copy(now); matOf(pool).opacity = sold ? 0 : VENDOR.pool.strength * (0.9 + 0.1 * Math.sin(t * 2.5)); }
  });
  const [lw, lh] = VENDOR.lamp, front = VENDOR.d / 2;
  // Its own light falls on it: in a dark room the cabinet and its window frame still show round the glow.
  const floor = new THREE.Color(VENDOR.selfLit, VENDOR.selfLit, VENDOR.selfLit);
  const cabinet = colour && !sold ? () => { const c = colour().clone(); c.r = Math.max(c.r, floor.r); c.g = Math.max(c.g, floor.g); c.b = Math.max(c.b, floor.b); return c; } : colour;
  const glow = (name: string, w: number, h: number, c: string, z: number, opacity: number) => (
    <mesh key={name} name={name} raycast={() => null} position={[VENDOR.glass.x, VENDOR.glass.y, z]} renderOrder={3}>
      <planeGeometry args={[w, h]} /><meshBasicMaterial map={GLOW_TEX()} color={c} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
  return (
    <group ref={root}>
      <Decor3D kind="vendor" stretch={stretch} colour={cabinet} />
      {VENDOR.lamps.map(([x, y], i) => (
        <mesh key={i} name={`lamp${i}`} raycast={() => null} position={[x, y, front + 0.012]} renderOrder={2}>
          <planeGeometry args={[lw, lh]} /><meshBasicMaterial color={VENDOR_LIGHTS[i]} depthWrite={false} />
        </mesh>
      ))}
      {/* In the glass: three colours sliding past each other. */}
      {VENDOR_LIGHTS.map((c, i) => glow(`inner${i}`, VENDOR.inner.size[0], VENDOR.inner.size[1], c, front + 0.015, VENDOR.inner.opacity))}
      {/* Spilling out in front. */}
      {glow("halo", VENDOR.halo.size, VENDOR.halo.size, VENDOR_LIGHTS[0], front + 0.03, VENDOR.halo.opacity)}
      {/* On the floor in front: a soft round pool of its colour, fading out (never a hard edge). */}
      <mesh name="pool" raycast={() => null} position={[VENDOR.glass.x, 0.014, front + VENDOR.pool.out]} rotation={[-Math.PI / 2, 0, 0]} scale={[VENDOR.pool.radius * 2, VENDOR.pool.radius * 2, 1]} renderOrder={1}>
        <planeGeometry /><meshBasicMaterial map={GLOW_TEX()} color={VENDOR_LIGHTS[0]} transparent opacity={VENDOR.pool.strength} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

// A sparkle (the Enchanted Sunglasses) over a shut chest in the dark: a little star that twinkles, drawn whatever the light.
const SPARKLE = { up: 1.1, size: 0.12, colour: "#ffe9a8" };
function Sparkle({ x, y }: { x: number; y: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current; if (!m) return;
    const t = performance.now() / 1000 + x * 1.7 + y * 2.3;
    const s = 0.6 + 0.4 * Math.abs(Math.sin(t * 3));
    m.scale.set(s, s, s); m.rotation.z = t; m.position.y = SPARKLE.up + 0.08 * Math.sin(t * 2);
  });
  return (
    <mesh ref={ref} raycast={() => null} position={[x, SPARKLE.up, y]} renderOrder={10}>
      <octahedronGeometry args={[SPARKLE.size, 0]} /><meshBasicMaterial color={SPARKLE.colour} depthTest={false} />
    </mesh>
  );
}

// A barred pocket's bars and gate (world version 25, lib/dungeon/pocket.ts), built as the game's other 3D props are, from
// recipes (lib/props/recipes/pocket-bars.json, pocket-gate.json and pocket-gate-leaf.json; see them in /lab/propreview):
// a tile wide and the walls' height, so a row reads as one fence of bars from rock to rock. The gate's leaf hangs on its
// frame's left post and swings in once the lever's pulled, its padlock gone (the leaf's `lock*` parts). Tinted by the
// light where it stands. (If a recipe won't read, nothing's drawn: the pocket's still walled by the world either way.)
// (`swing`: 75°, not 90: swung full round it showed from above as a thin pole.)
const GATE = { hinge: [-0.5 + 6 / 48, 5 / 48, 0] as [number, number, number], swing: (75 * Math.PI) / 180, ease: 4 };
const PICK_LOCK = /^lock/;
export function PocketBars({ x, y, gate, open, stretch, colour }: { x: number; y: number; gate: boolean; open: boolean; stretch: number; colour?: () => THREE.Color }) {
  const hinge = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = hinge.current;
    if (g) g.rotation.y += ((open ? GATE.swing : 0) - g.rotation.y) * Math.min(1, dt * GATE.ease);
  });
  const leaf = useMemo(() => { const r = recipeOf("pocket-gate-leaf"); return r && open ? { ...r, parts: r.parts.filter((p) => !PICK_LOCK.test(p.id)) } : r; }, [open]);
  const frame = recipeOf(gate ? "pocket-gate" : "pocket-bars"), pitch = Math.acos(Math.min(1, 1 / stretch));
  return (
    <group position={[x, 0, y]}>
      {frame && <PropRecipe3D recipe={frame} pitch={pitch} stretch={stretch} tint={colour} lit={!colour} field={!!colour} />}
      {gate && leaf && <group ref={hinge} position={GATE.hinge}><PropRecipe3D recipe={leaf} pitch={pitch} stretch={stretch} tint={colour} lit={!colour} field={!!colour} /></group>}
    </group>
  );
}

// The lever (world version 20, lib/dungeon/vault.ts): a classic upright lever in a slotted iron plate on the wall (the
// user, 2026-12-07: "a classic vertical lever, maybe one that is slightly lit"), built from two recipes as the game's other
// 3D props are (lib/props/recipes/lever.json, the plate; lever-arm.json, the arm and its red knob; see them in
// /lab/pocket), every face pixel art at 48 a unit. The arm turns about the axle across the slot: straight up till it's
// pulled, then hanging straight down (a big move up and down the screen from the game's camera). Never leaning out: you
// pull it standing on the tile in front, and an arm out towards you was drawn over you (the user, 2026-12-07: "it clips
// through you and you can see the red handle"); upright or hanging, its knob stays behind you. The knob's red is never darker than its picture (its parts glow), and the lever gives off a
// little light (torch.ts LEVER_RADIUS) that falls on the floor and on its own iron, pixel by pixel (PropRecipe3D `field`). The plate is a block a third of a
// tile deep: nearer the wall than that, the wall hid it. `pivot`: the axle in the plate's recipe; `top`: the knob's top
// from it; `up` and `down`: the arm's turn out from upright, locked and pulled.
const LEVER = { pivot: [0, 32 / (48 * Math.cos(DEFAULT_PITCH)), 21 / 48] as [number, number, number], top: 46 / 48, up: 0, down: Math.PI,
  ease: 6 };
// The pull, so you see it happen (the user, 2026-12-07: "I'm not aware it's pulled"): the arm slams down fast, the
// lever shakes as it lands (`shake` u, dying over `shakeFor` s), sparks fly from the axle (`sparks` of them, out and
// falling over `sparkFor` s) and the knob flashes (a glow `flash` u across, fading over `flashFor` s). Only on a pull you
// see: a lever already down when the room's drawn just stays down.
const PULL = { slam: 14, shake: 0.05, shakeFor: 0.45, sparks: 14, sparkFor: 0.7, sparkSize: 0.1, sparkSpeed: 2.2, gravity: 5,
  flash: 1.3, flashFor: 0.6, colour: "#ffb040", flashColour: "#ff6a3a" };
const SPARKS = Array.from({ length: PULL.sparks }, (_, i) => { const a = (i / PULL.sparks) * Math.PI * 2 + (i % 3) * 0.4; return [Math.cos(a), 0.6 + 0.6 * Math.abs(Math.sin(a * 1.7)), 0.5 + 0.5 * ((i * 7) % 5) / 5] as const; });
export function BigLever({ x, y, down, stretch, colour }: { x: number; y: number; down: boolean; stretch: number; colour?: () => THREE.Color }) {
  const whole = useRef<THREE.Group>(null), arm = useRef<THREE.Group>(null), flash = useRef<THREE.Mesh>(null);
  const sparks = useRef<(THREE.Mesh | null)[]>([]);
  // (Its first angle, once: given again on each render, the arm would jump instead of swinging.)
  const [start] = useState(() => (down ? LEVER.down : LEVER.up));
  const pulledAt = useRef<number | null>(null), was = useRef(down);
  useFrame((state, dt) => {
    const now = state.clock.elapsedTime;
    if (down && !was.current) pulledAt.current = now;
    was.current = down;
    const g = arm.current, to = down ? LEVER.down : LEVER.up;
    if (g) g.rotation.x += (to - g.rotation.x) * Math.min(1, dt * (down ? PULL.slam : LEVER.ease));
    const t = pulledAt.current === null ? Infinity : now - pulledAt.current;
    if (whole.current) whole.current.position.x = x + (t < PULL.shakeFor ? PULL.shake * (1 - t / PULL.shakeFor) * Math.sin(t * 70) : 0);
    if (flash.current) {
      const k = t < PULL.flashFor ? 1 - t / PULL.flashFor : 0;
      flash.current.visible = k > 0; flash.current.scale.setScalar(PULL.flash * (0.6 + 0.4 * k));
      if (g) flash.current.rotation.x = -g.rotation.x; // (on the knob, but facing you whichever way the arm points)
      (flash.current.material as THREE.MeshBasicMaterial).opacity = 0.9 * k;
    }
    sparks.current.forEach((m, i) => {
      if (!m) return;
      const k = t / PULL.sparkFor, [dx, up, out] = SPARKS[i], v = PULL.sparkSpeed * (0.6 + 0.4 * out);
      m.visible = k < 1;
      if (k < 1) { m.position.set(dx * v * t * 0.6, up * v * t - (PULL.gravity * t * t) / 2, out * v * t * 0.8); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; }
    });
  });
  const plate = recipeOf("lever"), handle = recipeOf("lever-arm"), pitch = Math.acos(Math.min(1, 1 / stretch));
  return (
    <group ref={whole} position={[x, 0, y]}>
      {plate && <PropRecipe3D recipe={plate} pitch={pitch} stretch={stretch} tint={colour} lit={!colour} field={!!colour} />}
      <group ref={arm} position={LEVER.pivot} rotation={[start, 0, 0]}>
        {handle && <PropRecipe3D recipe={handle} pitch={pitch} stretch={stretch} tint={colour} lit={!colour} field={!!colour} />}
        <mesh ref={flash} raycast={() => null} visible={false} position={[0, LEVER.top - 0.12, 0.15]} renderOrder={3}>
          <planeGeometry /><meshBasicMaterial map={GLOW_TEX()} color={PULL.flashColour} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
      <group position={LEVER.pivot}>
        {SPARKS.map((_, i) => (
          <mesh key={i} ref={(m) => { sparks.current[i] = m; }} raycast={() => null} visible={false} renderOrder={3}>
            <planeGeometry args={[PULL.sparkSize, PULL.sparkSize]} /><meshBasicMaterial color={PULL.colour} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// Rubble where a tunnel fell in (the 2D view's: five stones a tile, a little into the room), falling in
// from above as it happens; then the sim forgets the fall (as the 2D view's `settled`).
function RubbleHeap({ sim, r, shade }: { sim: WalkSim; r: Rubble; shade?: (x: number, y: number) => THREE.Color }) {
  const group = useRef<THREE.Group>(null);
  const into = r.wall === "top" ? 0.7 : -0.7; // (out in front of the rock it left)
  useFrame(() => {
    const fell = sim.falls.get(r.key), age = fell === undefined ? Infinity : (performance.now() - fell) / 1000;
    if (age > DUST_TIME && fell !== undefined) sim.falls.delete(r.key);
    if (group.current) group.current.position.y = age < FALL_TIME ? (1 - age / FALL_TIME) ** 2 * RUBBLE.drop : 0;
  });
  return (
    <group ref={group}>
      {r.tiles.flatMap((q) => Array.from({ length: 5 }, (_, k) => {
        const rx = ((q.x * 7 + q.y * 13 + k * 29) % 10) / 10 - 0.5, ry = ((q.x * 11 + q.y * 5 + k * 17) % 10) / 10 - 0.5;
        const c = new THREE.Color(RUBBLE.colours[k % 3]);
        if (shade) c.multiply(shade(q.x, q.y + into));
        const s = RUBBLE.size + 0.05 * (k % 2);
        return (
          <mesh key={`${q.x},${q.y},${k}`} raycast={() => null} position={[q.x + rx * 0.8, s * 0.5 * (1 + k * 0.15), q.y + into + ry * 0.5]} scale={[s, s * 0.7, s * 0.75]}>
            <icosahedronGeometry args={[1, 0]} /><meshBasicMaterial color={c} />
          </mesh>
        );
      }))}
    </group>
  );
}

// ── 🧪 The grey experiment: the dungeon carved out of solid rock (lib/render3d/dungeon3d.ts) ──
const GREY = { floor: 0.34, floorAlt: 0.3, rock: 0.62, rim: 0.46 };   // 🧪 flat greys: floor (a faint checker, to show foreshortening), rock, and the lowered south rim's top (darker, so it reads as a step down)
const GREY_LIGHT = { ambient: 0.55, sun: 0.9, from: [3.5, 10, 7] as [number, number, number] }; // 🧪 one plain light, from above and a little south-east, so tops, north faces and each side face read as different values

// The carved rock's mesh, built from what you've seen (again as you see more, 4 times a second at
// most: about 12 ms a Labyrinth). Only the picture: the sim still walks, sees and lights by the
// floorplan, whatever shows here. `paint`: colours a vertex (the grey mode's), if the mode wants them.
// (A tunnel up's top door, seen from above, shows shut: dungeon3d.ts oneWayDoors.)
function useCarved(sim: WalkSim, live: WalkSim["live"], layout: Layout, view: View3D, paint?: (m: CarvedMesh, lit: Uint8Array | null) => Float32Array): THREE.BufferGeometry | null {
  const build = (plugs: Set<number>) => {
    const known = (i: number) => view.unseen === "shown" || sim.known[i] === 1;
    const h = rockHeights(live, (i) => live.tiles[i] !== 0 && !plugs.has(i) && (view.unseen !== "rock" || known(i)), view.wall, view.south === "low");
    // "black": everything's carved, and what's beside nothing you've seen is drawn black.
    const lit = view.unseen === "black" ? Uint8Array.from(shadeOf(live, sim.known), (v) => (v > 0 ? 1 : 0)) : null;
    const m = carvedMesh(h, live.w, live.h, view.wall, lit ? 0 : ROCK_MARGIN, lit ?? undefined);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(m.position, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(m.normal, 3));
    if (paint) geo.setAttribute("color", new THREE.BufferAttribute(paint(m, lit), 3));
    geo.computeBoundingSphere();
    return geo;
  };
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => () => geo?.dispose(), [geo]);
  const last = useRef({ key: "", at: -Infinity, live, doors: "" });
  useFrame(() => {
    const now = performance.now(), key = `${sim.known.reduce((n, k) => n + k, 0)}|${view.wall}|${view.south}|${view.unseen}`;
    const shut = oneWayDoors(layout, live, sim.me, roomAt(sim.plan, sim.me)), doors = shut.map((d) => d.key).join();
    if ((key !== last.current.key && now - last.current.at > 250) || live !== last.current.live || doors !== last.current.doors) {
      last.current = { key, at: now, live, doors };
      setGeo(build(new Set(shut.flatMap((d) => d.tiles.map((q) => q.y * live.w + q.x)))));
    }
  });
  return geo;
}
// The lean, in the vertex shader: a point moves outwards by lean × its height × how far across from you it is.
export const LEAN = "transformed.x += uLean * (transformed.x - uCx) * transformed.y;";

function GreyRock({ sim, live, layout, view }: { sim: WalkSim; live: WalkSim["live"]; layout: Layout; view: View3D }) {
  const uni = useRef({ uLean: { value: 0 }, uCx: { value: 0 } });
  const mat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni.current);
      sh.vertexShader = "uniform float uLean;\nuniform float uCx;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${LEAN}`);
    };
    return m;
  }, []);
  const geo = useCarved(sim, live, layout, view, (m, lit) => {
    const col = new Float32Array(m.position.length);
    for (let q = 0; q < m.tile.length; q++) {
      const v = q * 18, ti = m.tile[q], y = m.position[v + 1], up = m.normal[v + 1] > 0.5;
      const g = up && y === 0 ? (((ti % live.w) + Math.floor(ti / live.w)) & 1 ? GREY.floorAlt : GREY.floor)
        : up && y < view.wall ? GREY.rim : GREY.rock;
      col.fill(lit && (ti < 0 || !lit[ti]) ? 0 : g, v, v + 18);
    }
    return col;
  });
  useFrame(() => { uni.current.uLean.value = view.lean; uni.current.uCx.value = sim.me.x; });
  if (!geo) return null;
  return <mesh geometry={geo} material={mat} raycast={() => null} />;
}

// ── 🧪 Stone: the carved rock with flat stand-in textures, lit from the sim's light reach (lib/render3d/stone.ts) ──
// No Three.js lights: one shader reads the light grid (your torch's and the other lights', a subcell
// apart, never through rock) and what you've seen, and shades each surface by which way it faces.
// Light multiplies the art (warm where it's lit, a plain dim where you only remember); nothing is
// added over the picture, so no wash or haze.
const CLOSED_DIM = 0.4; // a room cut off behind you shows this bright (the 2D view's dimming)
export const STONE = {
  remember: 0.2,     // 🧪 how bright a place you've seen but isn't lit now shows (a plain dim, no tint)
  gain: 1.25,        // 🧪 full light: the art a little brighter than drawn (the kits are drawn dark)
  top: 0.5,          // 🧪 rock tops: their stone this much darker, so they read as rock, not floor
  topLight: 0.3,     // 🧪 and lit this much (the light's below them)
  rimLight: 0.85,    // 🧪 the low south rim's top: nearly as lit as the floor beside it
  fire: 0.85,        // 🧪 wall torches, candles and campfires: how bright, beside your torch's 1
  faceFire: 0.8,     // 🧪 wall faces lit by those (they don't follow which way a face looks)
  facing: 0.6,       // 🧪 how much a face's light from your torch follows how squarely it faces your torch
  faceFall: 0.35,    // 🧪 faces darken this much up to their tops (your torch is lower than the wall)
  bands: 6,          // 🧪 light's steps from black to full, when stepped
  torchHeight: 1.8,  // your torch, held up (u)
  warm: [1, 0.86, 0.68] as [number, number, number],  // 🧪 your torch's colour (multiplied in, never added)
  flame: [1, 0.76, 0.52] as [number, number, number], // 🧪 the other lights'
};
// The stand-in art: today's 2D kits, laid flat and square at the chosen density (not redrawn).
// Kit F was drawn at 48 a unit, kit A at 32. Floors are the kit's floor; wall faces the rows of its
// north wall under the cap (the bottom row at the wall's foot); rock tops that stone again, darker;
// the low rim's top the cap's band.
const KIT_A = WALK_TILES.find((t) => t.kit?.floor.includes("kit-a-"))!.kit!;
const STAND_INS = { f: KIT, a: KIT_A };

// Textures for the shader: the PNG's own values (no colour-space change: light multiplies what the
// artist drew), repeating, sharp.
const RAW = new Map<string, THREE.Texture>();
export function rawTexture(src: string): THREE.Texture {
  let t = RAW.get(src);
  if (!t) {
    t = new THREE.TextureLoader().load(src);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    RAW.set(src, t);
  }
  return t;
}
// A grid of bytes as a texture (the light, what you've seen), blended between samples.
export function gridTexture(w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// A grid of codes (tile variants: tiles.ts), read exactly: one byte a cell in red.
export function codeTexture(codes: Uint8Array, w: number, h: number): THREE.DataTexture {
  const d = new Uint8Array(w * h * 4);
  for (let i = 0; i < codes.length; i++) d[i * 4] = codes[i];
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// Two grids (values 0–1) into a grid texture's red and green.
export function fillGrid(t: THREE.DataTexture, r: ArrayLike<number>, g: ArrayLike<number>, b?: ArrayLike<number>) {
  const d = t.image.data as Uint8Array;
  for (let i = 0; i < r.length; i++) { d[i * 4] = Math.round(r[i] * 255); d[i * 4 + 1] = Math.round(g[i] * 255); d[i * 4 + 2] = b ? Math.round(b[i] * 255) : 0; }
  t.needsUpdate = true;
}

export const STONE_VERTEX = `
uniform float uLean;
uniform float uCx;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vWorld = position; vNormal = normal;   // (the texture and the light stay on the rock: the lean moves only the picture)
  vec3 transformed = position;
  ${LEAN}
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}`;
export const STONE_FRAGMENT = `
uniform sampler2D uFloor; uniform sampler2D uFace; uniform sampler2D uRim;
uniform vec2 uFloorSize; uniform vec2 uFaceSize; uniform vec2 uRimSize;   // (their pixels)
uniform sampler2D uMoss; uniform sampler2D uHole; uniform sampler2D uWebA; uniform sampler2D uWebB; uniform sampler2D uWebC; uniform sampler2D uWebD;
uniform sampler2D uFaceVar; uniform sampler2D uMossVar; uniform float uMossRows; // which cells show a variant (tiles.ts)
uniform sampler2D uLabWalls; uniform float uLabCount;                    // the top walls' own tiles, side by side (tiles.ts LAB_WALL_ART)
uniform float uFaceRows;                                                  // the face's rows under the cap
uniform vec2 uUp; uniform vec2 uSide;                                     // texels a unit: floors and tops, faces (stone.ts texelsPerU)
uniform sampler2D uLight; uniform vec3 uWin;                              // r: your torch, g: the flames, b: the cool lights; its corner (x, z) and size (u)
uniform sampler2D uSeen; uniform vec2 uPlan;                              // r: the fade (blended), g: shown (exact)
uniform float uWall; uniform float uRemember; uniform float uGain; uniform float uTop; uniform float uTopLight; uniform float uRimLight;
uniform float uFaceFire; uniform float uFacing; uniform float uFaceFall; uniform float uBands; uniform float uMode;
uniform vec3 uTorch; uniform vec3 uWarm; uniform vec3 uFlame; uniform vec3 uCool;
varying vec3 vWorld;
varying vec3 vNormal;

const int BAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
vec3 face(vec2 t) { return texture2D(uFace, vec2(t.x / uFaceSize.x, mod(t.y, uFaceRows) / uFaceSize.y)).rgb; }
// A north face's cell, as a variant of itself (code: tiles.ts FACE).
vec3 faceAs(vec2 t, int code) {
  vec2 uv = vec2(t.x / uFaceSize.x, mod(t.y, uFaceRows) / uFaceSize.y);
  if (code == 1) return texture2D(uHole, uv).rgb;
  if (code == 2) return texture2D(uWebA, uv).rgb;
  if (code == 3) return texture2D(uWebB, uv).rgb;
  if (code == 4) return texture2D(uWebC, uv).rgb;
  if (code == 5) return texture2D(uWebD, uv).rgb;
  if (code >= 16) return texture2D(uLabWalls, vec2((float(code - 16) + fract(uv.x)) / uLabCount, uv.y)).rgb;
  return texture2D(uFace, uv).rgb;
}

void main() {
  vec3 n = normalize(vNormal);
  bool up = n.y > 0.5;
  float y = vWorld.y;
  // A face takes the light (and what's known) of the open tile in front of it.
  vec2 q = vWorld.xz + (up ? vec2(0.0) : n.xz * (0.5 / 3.0));
  ivec2 tile = ivec2(floor(q + 0.5));
  if (tile.x < 0 || tile.y < 0 || float(tile.x) >= uPlan.x || float(tile.y) >= uPlan.y || texelFetch(uSeen, tile, 0).g < 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float fade = texture2D(uSeen, (q + 0.5) / uPlan).r;

  // The art, laid flat: floors and tops by x and z (north up the picture), faces by across and height.
  vec3 tex;
  if (up) {
    vec2 t = vec2(vWorld.x, -vWorld.z) * uUp;
    if (y < 0.01) {
      ivec2 cell = ivec2(int(floor(vWorld.x)), int(-floor(t.y / uFloorSize.y)));
      bool moss = cell.x >= 0 && cell.y >= 0 && float(cell.x) < uPlan.x && float(cell.y) < uMossRows && texelFetch(uMossVar, cell, 0).r > 0.5;
      tex = moss ? texture2D(uMoss, t / uFloorSize).rgb : texture2D(uFloor, t / uFloorSize).rgb;
    }
    else if (y < uWall - 0.01) tex = texture2D(uRim, t / uRimSize).rgb;
    else tex = face(t) * uTop;
  } else {
    float across = abs(n.z) > 0.5 ? vWorld.x : vWorld.z * n.x;
    int code = 0;
    if (n.z > 0.5) {
      // A room's top wall (it faces south, at you): its cell, in front of the floor row it stands over.
      ivec2 cell = ivec2(int(floor(vWorld.x)), tile.y);
      if (cell.x >= 0 && float(cell.x) < uPlan.x) code = int(texelFetch(uFaceVar, cell, 0).r * 255.0 + 0.5);
    }
    tex = faceAs(vec2(across, y) * uSide, code);
  }

  // The light where it lands, and how the surface takes it.
  vec2 lu = (q - uWin.xy) / uWin.z;
  vec3 l = (lu.x < 0.0 || lu.y < 0.0 || lu.x > 1.0 || lu.y > 1.0) ? vec3(0.0) : texture2D(uLight, lu).rgb;
  float lit;
  if (up) lit = (l.r + l.g + l.b) * (y < 0.01 ? 1.0 : y < uWall - 0.01 ? uRimLight : uTopLight);
  else {
    float squarely = max(dot(n, normalize(uTorch - vWorld)), 0.0);
    lit = (l.r * mix(1.0, squarely, uFacing) + (l.g + l.b) * uFaceFire) * (1.0 - uFaceFall * clamp(y / uWall, 0.0, 1.0));
  }
  lit *= uGain;
  vec3 colour = (vec3(uRemember) + lit * (uWarm * l.r + uFlame * l.g + uCool * l.b) / max(l.r + l.g + l.b, 0.0001)) * fade;
  // Stepped: the brightness rounded to bands (dithered: where they meet, mixed in a fixed pattern).
  float I = (uRemember + lit) * fade, Q = I;
  if (uMode > 0.5) {
    ivec2 p = ivec2(mod(gl_FragCoord.xy, 4.0));
    float d = uMode > 1.5 ? (float(BAYER[p.y * 4 + p.x]) + 0.5) / 16.0 : 0.5;
    Q = floor(I * uBands + d) / uBands;
  }
  gl_FragColor = vec4(tex * colour * (I > 0.0 ? Q / I : 0.0), 1.0);
}`;

function StoneRock({ sim, live, layout, view, closed, frame, centre, fieldRef, fadeRef, life, things, labWalls }: {
  sim: WalkSim; live: WalkSim["live"]; layout: Layout; view: View3D; closed: Uint8Array; frame: React.RefObject<Frame | null>; things: () => Thing[];
  centre: React.RefObject<{ x: number; z: number }>; fieldRef: React.RefObject<LightField | null>; fadeRef: React.RefObject<Float32Array | null>;
  life: FloorLifeSpots; labWalls?: LabWalls;
}) {
  const geo = useCarved(sim, live, layout, view);
  // Which tiles show a variant of themselves (moss, a mouse hole, a cobweb: lib/render3d/tiles.ts), as two
  // grids of codes; kit F's only (the game's), so a lab kit shows none.
  const variants = useMemo(() => {
    const v = life.tiles ?? tileVariants(sim.plan, life, seeded(910)), on = view.kit === "f";
    // (The top walls' own tiles, tiles.ts wallTiles; or a lab's instead, from their own stream: labWallVariants.)
    const face = labWalls ? labWallVariants(sim.plan, v.face, seeded(931), labWalls.kinds, labWalls.share) : life.walls ?? v.face;
    return { face: codeTexture(on ? face : new Uint8Array(v.face.length), sim.plan.w, sim.plan.h), moss: codeTexture(on ? v.moss : new Uint8Array(v.moss.length), sim.plan.w, v.mossRows), rows: v.mossRows };
  }, [sim, life, view.kit, labWalls]);
  useEffect(() => () => { variants.face.dispose(); variants.moss.dispose(); }, [variants]);
  const rememberRef = useRef<Uint8Array | null>(null);
  // The light grid and what you've seen, as textures (written into each frame, so kept in a ref).
  const grids = useRef<{ light: THREE.DataTexture; seen: THREE.DataTexture } | null>(null);
  useEffect(() => () => { grids.current?.light.dispose(); grids.current?.seen.dispose(); FIELD.uFOn.value = 0; FIELD.uFLight.value = FIELD.uFSeen.value = null; }, []);
  // The shader, made on the first frame and put on the mesh then (its settings change every frame, so it lives in refs).
  const uni = useRef(stoneUniforms());
  const mat = useRef<THREE.ShaderMaterial | null>(null), mesh = useRef<THREE.Mesh>(null);
  useEffect(() => () => mat.current?.dispose(), []);
  const last = useRef({ light: -Infinity, seen: "", seenAt: -Infinity, live, x: NaN, y: NaN });

  useFrame(() => {
    const u = uni.current, now = performance.now();
    mat.current ??= new THREE.ShaderMaterial({ uniforms: u, vertexShader: STONE_VERTEX, fragmentShader: STONE_FRAGMENT });
    if (mesh.current && mesh.current.material !== mat.current) mesh.current.material = mat.current;
    let tex = grids.current, fresh = false;
    if (!tex || tex.seen.image.width !== live.w || tex.seen.image.height !== live.h) {
      tex?.light.dispose(); tex?.seen.dispose();
      tex = grids.current = { light: gridTexture(WINDOW * SUB, WINDOW * SUB), seen: gridTexture(live.w, live.h) };
      fresh = true;
    }
    // The view's choices (cheap: set every frame).
    const kit = STAND_INS[view.kit], k = kit.size;
    u.uLean.value = view.lean; u.uCx.value = centre.current.x; u.uWall.value = view.wall;
    u.uFloor.value = rawTexture(kit.floor); u.uFloorSize.value.set(k.px, k.row);
    u.uFace.value = rawTexture(kit.north); u.uFaceSize.value.set(k.px, k.north); u.uFaceRows.value = k.north - k.cap;
    u.uRim.value = rawTexture(kit.cap); u.uRimSize.value.set(k.px, k.cap);
    u.uMoss.value = rawTexture(TILE_ART.moss); u.uHole.value = rawTexture(TILE_ART.hole);
    u.uWebA.value = rawTexture(TILE_ART.webA); u.uWebB.value = rawTexture(TILE_ART.webB); u.uWebC.value = rawTexture(TILE_ART.webC); u.uWebD.value = rawTexture(TILE_ART.webD);
    u.uFaceVar.value = variants.face; u.uMossVar.value = variants.moss; u.uMossRows.value = variants.rows;
    u.uLabWalls.value = rawTexture(LAB_WALL_ART); u.uLabCount.value = LAB_WALLS.length;
    u.uUp.value.set(...texelsPerU("up", view.density, view.pitch, view.texels));
    u.uSide.value.set(...texelsPerU("face", view.density, view.pitch, view.texels));
    u.uMode.value = view.light === "smooth" ? 0 : view.light === "stepped" ? 1 : 2;
    u.uRemember.value = STONE.remember * breath(now / 1000); // (the remembered dark breathes: ambience.ts)
    u.uLight.value = tex.light; u.uSeen.value = tex.seen; u.uPlan.value.set(live.w, live.h);
    // The light: your torch (as far as the sim's reaches now) and the lit lights you've seen. Every frame
    // while you move, so your light keeps up with you (the user, 2026-11-14: it trailed a little); 30
    // times a second while you stand (enough for the flames' flicker).
    const moved = sim.me.x !== last.current.x || sim.me.y !== last.current.y;
    if (moved || now - last.current.light > 33) {
      last.current.light = now; last.current.x = sim.me.x; last.current.y = sim.me.y;
      const torch: Light3D = { x: sim.me.x, y: sim.me.y, r: torchReach(sim.flareLeft, sim.dim), power: torchFlame(now / 1000) };
      // (A cool light doesn't flicker as a flame does: it breathes a little with the machine's turning colours.)
      const lights = litLights(sim, live, layout, frame.current, closed, things()).map((l) => ({ ...l, power: l.cool ? COOL_LIGHT.power * (0.85 + 0.15 * Math.sin(now / 400)) : STONE.fire * flame(now / 1000, flameSeed(l)) }));
      const f = fieldRef.current = lightField(live, sim.lightNow, torch, lights, sim.me.x, sim.me.y, WINDOW, fieldRef.current ?? undefined, remembered(sim, closed, rememberRef));
      fillGrid(tex.light, f.torch, f.other, f.cool);
      COOL_NOW = vendorGlowRgb(now / 1000).map((c) => c * (1 - COOL_LIGHT.tint) + COOL_LIGHT.neutral * COOL_LIGHT.tint) as [number, number, number];
      u.uCool.value.set(...COOL_NOW);
      u.uWin.value.set(f.x0 - 0.5, f.y0 - 0.5, f.size);
      u.uTorch.value.set(sim.me.x, STONE.torchHeight, sim.me.y);
    }
    // What you've seen, and the fade (again as you see more).
    const key = `${sim.known.reduce((n, k) => n + k, 0)}|${view.unseen}|${view.fade}`;
    if ((key !== last.current.seen && now - last.current.seenAt > 250) || live !== last.current.live || fresh) {
      last.current = { ...last.current, seen: key, seenAt: now, live };
      const s = seenField(live, sim.known, view.unseen, view.fade ? undefined : 0);
      // Rooms cut off behind you, dimmed (as the 2D view's).
      if (closed.length === s.fade.length) for (let i = 0; i < closed.length; i++) if (closed[i]) s.fade[i] *= CLOSED_DIM;
      fillGrid(tex.seen, s.fade, s.shown);
      fadeRef.current = s.fade;
    }
    // The 3D props' light, pixel by pixel (PropRecipe3D FIELD): the same grid, seen map and colours as the rock's.
    FIELD.uFOn.value = 1; FIELD.uFLight.value = tex.light; FIELD.uFSeen.value = tex.seen; FIELD.uFPlan.value.copy(u.uPlan.value); FIELD.uFWin.value.copy(u.uWin.value);
    FIELD.uFRemember.value = u.uRemember.value; FIELD.uFGain.value = u.uGain.value;
    FIELD.uFWarm.value.copy(u.uWarm.value); FIELD.uFFlame.value.copy(u.uFlame.value); FIELD.uFCool.value.copy(u.uCool.value);
  });
  if (!geo) return null;
  return <mesh ref={mesh} geometry={geo} raycast={() => null} />;
}

// Where the wall torches', candles' and fires' light falls: what the sim lights now, and what you've
// seen that isn't cut off behind you (so their light stays round the corner: litLights). `into`: reused.
function remembered(sim: WalkSim, closed: Uint8Array, into: React.RefObject<Uint8Array | null>): Uint8Array {
  const n = sim.known.length, out = into.current?.length === n ? into.current : (into.current = new Uint8Array(n));
  for (let i = 0; i < n; i++) out[i] = sim.lightNow[i] || (sim.known[i] && !closed[i]) ? 1 : 0;
  return out;
}

// The shader's settings, filled in each frame from the view (STONE's numbers to start).
export function stoneUniforms() {
  const v2 = () => ({ value: new THREE.Vector2() }), v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
  const map = () => ({ value: null as THREE.Texture | null });
  return {
    uLean: { value: 0 }, uCx: { value: 0 }, uFloor: map(), uFace: map(), uRim: map(), uFloorSize: v2(), uFaceSize: v2(), uRimSize: v2(),
    uMoss: map(), uHole: map(), uWebA: map(), uWebB: map(), uWebC: map(), uWebD: map(), uFaceVar: map(), uMossVar: map(), uMossRows: { value: 1 }, uLabWalls: map(), uLabCount: { value: 1 },
    uFaceRows: { value: 1 }, uUp: v2(), uSide: v2(), uLight: map(), uWin: v3(), uSeen: map(), uPlan: v2(),
    uWall: { value: WALL_HEIGHT }, uRemember: { value: STONE.remember }, uGain: { value: STONE.gain }, uTop: { value: STONE.top },
    uTopLight: { value: STONE.topLight }, uRimLight: { value: STONE.rimLight }, uFaceFire: { value: STONE.faceFire },
    uFacing: { value: STONE.facing }, uFaceFall: { value: STONE.faceFall }, uBands: { value: STONE.bands }, uMode: { value: 0 },
    uTorch: v3(), uWarm: v3(...STONE.warm), uFlame: v3(...STONE.flame), uCool: v3(1, 1, 1),
  };
}

// The cool lights' colour as it lands this frame (the vending machine's turning colours, vendorGlowRgb), and how it lands:
// `power` beside a flame's STONE.fire, and the colour only `tint` of the way from a neutral stone light to the machine's
// (the user, 2026-12-06: at full strength and full colour it painted the floor in solid blocks).
const COOL_LIGHT = { power: 1, tint: 0.9, neutral: 0.85 };
let COOL_NOW: [number, number, number] = [1, 1, 1];
// The light's colour where a sprite stands (Stone), as the floor under it (stone.ts shadeAt).
function stoneShade(f: LightField | null, fade: Float32Array | null, w: number, x: number, y: number): THREE.Color {
  const [r, g, b] = shadeAt(f, fade, w, x, y, { ...STONE, cool: COOL_NOW });
  return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
}
