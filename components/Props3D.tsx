"use client";
// components/Props3D.tsx — things built in 3D (the user, 2026-11-11): the treasure chest
// (lib/render3d/chest3d.ts), a stash's sack and a library's bookcase (lib/render3d/props3d.ts), with
// PixelLab's flat faces on their boxes, a one-pixel dark outline and lit top edges, leaning as the
// rock does. Drawn by the walk view (components/WalkView3D.tsx) in place of their flat pictures, and
// by /lab/chest beside them. Each stands on y = 0, centred on its spot, facing south (z +).
// `colour` (the game's Stone): unlit, tinted by the light where it stands, as the sprites are;
// without it (the lab), lit by Three.js lights.

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { chestArt, OPEN_ANGLE, ART_FACES, GOLDEN_FACES, ART_PER_U, ART_PITCH, CHEST_NUDGE, crateFaces, type ChestFaces, type CrateKind3D } from "@/lib/render3d/chest3d";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import { BARREL, bookcaseArt, BOOKCASE_FACES, sackOutline, sackOpenOutline, SACK_SIDES, SACK_CLOTH, SACK_NECK, SACK_TALL, MONEY_CLOTH, MONEY_CORD, MONEY_COIN, MONEY_SPILL, MONEY_HEAP, BROKEN_BOOKCASE_FACES, tableArt, TABLE_FACES, DECK_TALL, LEG_IN, DECK_AT, DECK_GLOW, deckGlowRadius, CHAIR, CHAIR_SAMPLES, CHAIR_PICK, chairArt, type ChairFaces, type Prop3DKind, type BookcaseFaces } from "@/lib/render3d/props3d";
import { CANDLE_RADIUS } from "@/lib/dungeon/torch";

const OUTLINE_U = 1 / ART_PER_U; // the outline: an art pixel
const LID_EASE = 0.15;           // of the way the lid swings to where it's going, each frame
const DARK = "#141010";          // the undersides and the chest's bottom

// The walls' lean (decision 36): a point moves outwards by lean × its height × how far across from
// the camera's centre it is, so a thing across the screen shows a little of its end, as the walls
// do. Worked out from where the point is in the world, so a thing turned round still leans across
// the screen. Whoever draws them sets these each frame (the lean, and the camera's x).
export const PROP_LEAN = { uLean: { value: 0 }, uCx: { value: 0 } };
// `nudge` (u): drawn that much nearer the camera in depth only, where it shows unchanged (the chest: CHEST_NUDGE).
export function leaned<M extends THREE.Material>(m: M, nudge = 0): M {
  const near = nudge ? `vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${nudge.toFixed(3)}, 0.0));\ngl_Position.z = nearer.z / nearer.w * gl_Position.w;\n` : "";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, PROP_LEAN);
    sh.vertexShader = "uniform float uLean;\nuniform float uCx;\n" + sh.vertexShader.replace("#include <project_vertex>",
      "vec4 mvPosition = modelMatrix * vec4(transformed, 1.0);\nmvPosition.x += uLean * (mvPosition.x - uCx) * mvPosition.y;\n" +
      "mvPosition = viewMatrix * mvPosition;\ngl_Position = projectionMatrix * mvPosition;\n" + near);
  };
  m.customProgramCacheKey = () => `leaned${nudge}`;
  return m;
}
const hull = (nudge = 0) => leaned(new THREE.MeshBasicMaterial({ color: "#000", side: THREE.BackSide }), nudge);
const HULL = hull(), CHEST_HULL = hull(CHEST_NUDGE);

export function sharp(t: THREE.Texture) {
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
}
// Pictures, loaded once (a dungeon has many chests and sacks), drawn sharp.
const LOADED = new Map<string, THREE.Texture>();
export function loaded(src: string, repeat = false): THREE.Texture {
  const key = `${src}|${repeat}`;
  let t = LOADED.get(key);
  if (!t) {
    t = new THREE.TextureLoader().load(src);
    sharp(t);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    LOADED.set(key, t);
  }
  return t;
}

// A painted box: each face shows part of a picture, columns [x0, x1) and rows [y0, y1) of a w × h
// picture (rows counted from the top), set in the box's UVs (BoxGeometry's faces: east, west, top,
// bottom, south, north; a top shows the picture's top row at the back). (A copy of a texture cut
// before its picture loaded stayed black, so the cut is in the UVs.)
type Part = { w: number; h: number; x0: number; x1: number; y0: number; y1: number };
function paintedBox(w: number, h: number, d: number, parts: Part[]): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute("uv") as THREE.BufferAttribute;
  parts.forEach((p, face) => {
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      uv.setXY(i, (p.x0 + uv.getX(i) * (p.x1 - p.x0)) / p.w, 1 - (p.y1 - uv.getY(i) * (p.y1 - p.y0)) / p.h);
    }
  });
  return g;
}

// A shape, and its outline: a black copy an art pixel bigger all round, drawn inside out behind it.
export function Solid({ geometry, material, at, size, outline, hull = HULL }: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; at: [number, number, number]; size: [number, number, number]; outline: boolean; hull?: THREE.Material }) {
  return (
    <group position={at}>
      <mesh geometry={geometry} material={material} raycast={() => null} />
      {outline && (
        <mesh geometry={geometry} material={hull} raycast={() => null} scale={size.map((s) => (s + 2 * OUTLINE_U) / s) as [number, number, number]} />
      )}
    </group>
  );
}

// The faces' material: lit (the lab), or plain and tinted by the light where it stands (the game).
type Make = (o: { map?: THREE.Texture; color?: string; flatShading?: boolean; side?: THREE.Side }, nudge?: number) => THREE.Material;
export const makeLit: Make = (o, nudge) => leaned(new THREE.MeshLambertMaterial(o), nudge);
// (Only what it has: Three.js warns about each setting handed to it as undefined, every time one's made.)
export const makeFlat: Make = (o, nudge) => leaned(new THREE.MeshBasicMaterial({ ...(o.map ? { map: o.map } : {}), ...(o.color !== undefined ? { color: o.color } : {}), ...(o.side !== undefined ? { side: o.side } : {}) }), nudge); // (unlit: no shading to flatten)
const lit = (src: string, edges: boolean) => (edges ? src.replace(".png", "-lit.png") : src);

// `colour`: the light's colour, or (the game) where to read it each frame, so a thing follows the
// light as the floor round it does (your torch as you walk, a fire's flicker), not only when the
// list of things is drawn again.
export type Tint = THREE.Color | (() => THREE.Color);
function tint(mats: THREE.Material[], base: Map<THREE.Material, THREE.Color>, colour?: Tint) {
  if (!colour) return;
  const c = typeof colour === "function" ? colour() : colour;
  for (const m of mats) if (m instanceof THREE.MeshBasicMaterial) m.color.copy(base.get(m) ?? WHITE).multiply(c);
}
export function useTint(mats: THREE.Material[], base: Map<THREE.Material, THREE.Color>, colour?: Tint) {
  tint(mats, base, colour);
  useFrame(() => { if (typeof colour === "function") tint(mats, base, colour); });
}
const WHITE = new THREE.Color(1, 1, 1);
// (Each material's own colour, kept to tint from.)
export function bases(mats: THREE.Material[]) {
  return new Map(mats.flatMap((m) => (m instanceof THREE.MeshBasicMaterial ? [[m, m.color.clone()] as const] : [])));
}

// `deck`: a table with the deck of cards on it; `glow`: the colour of the rarest card in it (a CSS colour);
// `broken`: a broken bookcase.
// `money`: a money stash's sack (Sack).
// `golden`: a mini boss's golden chest: its own gold faces (GOLDEN_FACES), glowing on the floor round it as a
// deck with a Legendary in it does (the user, 2026-11-16).
export function Prop3D({ kind, open = false, colour, outline = true, edges = true, deck = false, glow, broken = false, golden = false, empty = false, money = false, chair }: { kind: Prop3DKind; open?: boolean; colour?: Tint; outline?: boolean; edges?: boolean; deck?: boolean; glow?: string; broken?: boolean; golden?: boolean; money?: boolean; empty?: boolean; chair?: ChairFaces }) {
  if (kind === "table") return <Table colour={colour} outline={outline} deck={deck} glow={glow} />;
  if (kind === "chair") return <Chair colour={colour} outline={outline} faces={chair} />;
  if (kind === "bookcase") return broken ? <Bookcase colour={colour} outline={outline} edges={false} faces={BROKEN_BOOKCASE_FACES} /> : <Bookcase colour={colour} outline={outline} edges={edges} />;
  if (kind === "stash") return <Sack open={open} colour={colour} outline={outline} money={money} />;
  // (A storehouse's crate: once searched it stands open, bare inside.)
  if (kind === "crate") return <Crate inside="materials" open={open} colour={colour} outline={outline} edges={edges} empty={open} />;
  if (golden) return (<>
    <Chest open={open} colour={colour} outline={outline} edges={edges} faces={GOLDEN_FACES} empty={empty} />
    <Glow colour={RARITY_COLORS.legendary.text} radius={CANDLE_RADIUS * DECK_GLOW.share} strength={DECK_GLOW.strength} />
  </>);
  return <Chest open={open} colour={colour} outline={outline} edges={edges} empty={empty} />;
}

// The chest: the body and lid as two painted boxes, the lid turning on its hinge along the back top
// edge. Open, the body's top is its inside (gold and gems). The lit edges (the top row of each front,
// the lid top's front row) and the lid's darker underside are made beforehand, in the `-lit` and
// `under` pictures beside the others.
// (`faces`: another chest's pictures, the lab's drafts: the rickety chest. Each has its `under` and, with
// `edges`, its `-lit` pictures beside them.) Looted (`empty`), its inside is bare wood: the lid's underside.
export function Chest({ open, colour, outline, edges, faces = ART_FACES, empty = false }: { open: boolean; colour?: Tint; outline: boolean; edges: boolean; faces?: ChestFaces; empty?: boolean }) {
  const art = useMemo(() => chestArt(faces), [faces]);
  const geo = useMemo(() => {
    const F = faces, fw = F.front.w, fh = F.front.h, split = F.front.lid;
    const front = (y0: number, y1: number): Part => ({ w: fw, h: fh, x0: 0, x1: fw, y0, y1 });
    const side = (y0: number, y1: number): Part => ({ w: F.side.w, h: F.side.h, x0: 0, x1: F.side.w, y0, y1 });
    const top: Part = { w: F.top.w, h: F.top.h, x0: 0, x1: F.top.w, y0: 0, y1: F.top.h };
    return {
      lid: paintedBox(art.width, art.lid, art.depth, [side(0, split), side(0, split), top, top, front(0, split), front(0, split)]),
      body: paintedBox(art.width, art.body, art.depth, [side(split, fh), side(split, fh), top, top, front(split, fh), front(split, fh)]),
    };
  }, [art, faces]);
  const flat = !!colour;
  const mats = useMemo(() => {
    const make: Make = (o) => (flat ? makeFlat : makeLit)(o, CHEST_NUDGE), pic = (src: string) => make({ map: loaded(src) });
    const front = pic(lit(faces.front.src, edges)), side = pic(lit(faces.side.src, edges)), top = pic(lit(faces.top.src, edges));
    const under = pic(faces.top.src.replace("top.png", "under.png")), inside = pic(faces.inside.src), dark = make({ color: DARK });
    const all = [front, side, top, under, inside, dark];
    return { lid: [side, side, top, under, front, front], body: [side, side, empty ? under : inside, dark, front, front], all, base: bases(all) };
  }, [flat, edges, faces, empty]);
  useTint(mats.all, mats.base, colour);
  const lid = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = lid.current;
    if (!g) return;
    const want = open ? -OPEN_ANGLE : 0, a = g.rotation.x;
    g.rotation.x = Math.abs(want - a) < 0.001 ? want : a + (want - a) * LID_EASE;
  });
  return (
    <>
      <Solid geometry={geo.body} material={mats.body} at={[0, art.body / 2, 0]} size={[art.width, art.body, art.depth]} outline={outline} hull={CHEST_HULL} />
      <group ref={lid} position={[0, art.body, -art.depth / 2]} rotation={[open ? -OPEN_ANGLE : 0, 0, 0]}>
        <Solid geometry={geo.lid} material={mats.lid} at={[0, art.lid / 2, art.depth / 2]} size={[art.width, art.lid, art.depth]} outline={outline} hull={CHEST_HULL} />
      </group>
    </>
  );
}

// The bookcase: one box, its faces PixelLab's (lit edges made beforehand, as the chest's).
// A crate: the chest's boxes in a crate's faces, `inside` what it holds.
const CRATE_FACES = { materials: crateFaces("materials"), supplies: crateFaces("supplies") };
export function Crate({ inside, ...p }: { inside: CrateKind3D; open: boolean; colour?: Tint; outline: boolean; edges: boolean; empty?: boolean }) {
  return <Chest {...p} faces={CRATE_FACES[inside]} />;
}

// The Gear Barrel (BARREL in lib/render3d/props3d.ts): a lathe of staves, its straw top, the weapons in it.
// `lid`: a closed barrel instead (that picture on top, nothing sticking out): the dungeon's barrels.
export function Barrel({ stretch, lid, colour }: { stretch: number; lid?: string; colour?: Tint }) {
  const geo = useMemo(() => {
    const pts = Array.from({ length: 13 }, (_, i) => { const y = (i / 12) * BARREL.h; return new THREE.Vector2(BARREL.r * (BARREL.ends + (1 - BARREL.ends) * Math.sin((Math.PI * y) / BARREL.h)), y); });
    return new THREE.LatheGeometry(pts, 24);
  }, []);
  const flat = !!colour;
  const mats = useMemo(() => {
    const make = flat ? makeFlat : makeLit, see = (m: THREE.Material) => { m.transparent = true; m.alphaTest = 0.5; return m; };
    const side = make({ map: loaded(BARREL.side) }), top = see(make({ map: loaded(lid ?? BARREL.top) }));
    const items = see(flat ? new THREE.MeshBasicMaterial({ map: loaded(BARREL.items) }) : new THREE.MeshLambertMaterial({ map: loaded(BARREL.items) }));
    const all = [side, top, items];
    return { side, top, items, all, base: bases(all) };
  }, [lid, flat]);
  useTint(mats.all, mats.base, colour);
  const itemsH = BARREL.itemsW * stretch;
  return (
    <>
      <mesh geometry={geo} material={mats.side} />
      <mesh position={[0, BARREL.h + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.top}><circleGeometry args={[BARREL.r * BARREL.ends * 1.02, 24]} /></mesh>
      {!lid && <mesh position={[0, BARREL.h - BARREL.itemsIn + itemsH / 2, 0.02]} scale={[BARREL.itemsW, itemsH, 1]} material={mats.items}><planeGeometry /></mesh>}
    </>
  );
}

export function Bookcase({ colour, outline, edges, faces = BOOKCASE_FACES }: { colour?: Tint; outline: boolean; edges: boolean; faces?: BookcaseFaces }) {
  const b = useMemo(() => bookcaseArt(faces), [faces]);
  const geo = useMemo(() => new THREE.BoxGeometry(b.width, b.height, b.depth), [b]);
  const flat = !!colour;
  const mats = useMemo(() => {
    const F = faces, make = flat ? makeFlat : makeLit, pic = (src: string) => make({ map: loaded(src) });
    const front = pic(lit(F.front.src, edges)), side = pic(lit(F.side.src, edges)), top = pic(lit(F.top.src, edges)), dark = make({ color: DARK });
    const all = [front, side, top, dark];
    return { faces: [side, side, top, dark, front, front], all, base: bases(all) };
  }, [flat, edges, faces]);
  useTint(mats.all, mats.base, colour);
  return <Solid geometry={geo} material={mats.faces} at={[0, b.height / 2, 0]} size={[b.width, b.height, b.depth]} outline={outline} />;
}

// The table: a slab on four legs, each a painted box cut from the front picture (props3d.ts TABLE_FACES),
// the deck of cards lying face down on top, and the glow of its rarest card round it.
function Table({ colour, outline, deck, glow }: { colour?: Tint; outline: boolean; deck: boolean; glow?: string }) {
  const t = useMemo(() => tableArt(), []);
  const geo = useMemo(() => {
    const F = TABLE_FACES.front, [e0, e1] = F.edge, [a0, a1] = F.across, sideW = Math.round(t.depth * ART_PER_U);
    const front: Part = { w: F.w, h: F.h, x0: a0, x1: a1, y0: e0, y1: e1 };
    const side: Part = { w: F.w, h: F.h, x0: a0, x1: a0 + sideW, y0: e0, y1: e1 };
    const top: Part = { w: TABLE_FACES.top.w, h: TABLE_FACES.top.h, x0: 0, x1: TABLE_FACES.top.w, y0: 0, y1: TABLE_FACES.top.h };
    const leg: Part = { w: F.w, h: F.h, x0: F.leg.x[0], x1: F.leg.x[1], y0: F.leg.y[0], y1: F.leg.y[1] };
    const deckTop: Part = { w: TABLE_FACES.deck.w, h: TABLE_FACES.deck.h, x0: 0, x1: TABLE_FACES.deck.w, y0: 0, y1: TABLE_FACES.deck.h };
    // (The brace: what's under the slab, the width of the table, see-through between its boards.)
    const brace = paintedBox(t.width, t.legs, 0, [front, front, front, front, { w: F.w, h: F.h, x0: a0, x1: a1, y0: e1, y1: F.h }, { w: F.w, h: F.h, x0: a0, x1: a1, y0: e1, y1: F.h }]);
    return {
      brace,
      slab: paintedBox(t.width, t.slab, t.depth, [side, side, top, top, front, front]),
      leg: paintedBox(t.leg, t.legs, t.leg, [leg, leg, leg, leg, leg, leg]),
      deck: paintedBox(t.deck.width, DECK_TALL, t.deck.depth, [deckTop, deckTop, deckTop, deckTop, deckTop, deckTop]),
    };
  }, [t]);
  const flat = !!colour;
  const mats = useMemo(() => {
    const make = flat ? makeFlat : makeLit, pic = (src: string) => make({ map: loaded(src) });
    const front = pic(TABLE_FACES.front.src), top = pic(TABLE_FACES.top.src), dark = make({ color: DARK }), cards = pic(TABLE_FACES.deck.src);
    const see = make({ map: loaded(TABLE_FACES.front.src), side: THREE.DoubleSide });
    see.alphaTest = 0.5;
    const all = [front, top, dark, cards, see];
    return { brace: [see, see, see, see, see, see], slab: [front, front, top, dark, front, front], leg: [front, front, dark, dark, front, front], deck: [cards, cards, cards, dark, cards, cards], all, base: bases(all) };
  }, [flat]);
  useTint(mats.all, mats.base, colour);
  const lx = t.width / 2 - LEG_IN - t.leg / 2, lz = t.depth / 2 - LEG_IN - t.leg / 2;
  return (
    <>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <Solid key={`${sx}${sz}`} geometry={geo.leg} material={mats.leg} at={[sx * lx, t.legs / 2, sz * lz]} size={[t.leg, t.legs, t.leg]} outline={outline} />
      )))}
      {[-1, 1].map((sz) => <mesh key={sz} geometry={geo.brace} material={mats.brace} position={[0, t.legs / 2, sz * lz]} raycast={() => null} />)}
      <Solid geometry={geo.slab} material={mats.slab} at={[0, t.legs + t.slab / 2, 0]} size={[t.width, t.slab, t.depth]} outline={outline} />
      {deck && <Solid geometry={geo.deck} material={mats.deck} at={[DECK_AT, t.top + DECK_TALL / 2, 0]} size={[t.deck.width, DECK_TALL, t.deck.depth]} outline={outline} />}
      {deck && glow && <group position={[DECK_AT, 0, 0]}>
        <Glow colour={glow} radius={CANDLE_RADIUS * DECK_GLOW.share} strength={DECK_GLOW.strength} />
        <Glow colour={glow} radius={deckGlowRadius(t)} strength={DECK_GLOW.strength} y={t.top + DECK_TALL + 0.005} />
      </group>}
    </>
  );
}

// A chair (world version 26): a seat on four legs, two posts up from its back and rails across them, each face a crop of
// its own pictures at the props' density (lib/render3d/props3d.ts CHAIR_SAMPLES, chairArt). Faces south (z +).
// `faces`: which sample (the lab tries each; the game's is CHAIR_PICK).
function Chair({ colour, outline, faces = CHAIR_SAMPLES[CHAIR_PICK] }: { colour?: Tint; outline: boolean; faces?: ChairFaces }) {
  const F = faces, C = useMemo(() => chairArt(F), [F]);
  const geo = useMemo(() => {
    const P = (x: [number, number], y: [number, number], w = 24, h = 24): Part => ({ w, h, x0: x[0], x1: x[1], y0: y[0], y1: y[1] });
    const edge = P(F.seat.x, F.seat.y), side = P([F.seat.x[0], F.seat.x[0] + C.seat.sidePx], F.seat.y);
    const tx = F.topAt.x + Math.floor((22 - (F.seat.x[1] - F.seat.x[0])) / 2);
    const top = P([tx, tx + (F.seat.x[1] - F.seat.x[0])], [F.topAt.y, F.topAt.y + C.seat.topRows], 24, 20);
    const leg = P(F.leg.x, F.leg.y), post = P(F.post.x, [F.post.y[0], F.seat.y[0]]);
    return {
      seat: paintedBox(C.seat.w, C.seat.h, C.seat.d, [side, side, top, top, edge, edge]),
      leg: paintedBox(C.leg, C.legH, C.leg, Array(6).fill(leg)),
      post: paintedBox(C.post, C.postH, C.post, Array(6).fill(post)),
      rails: F.rails.map((r) => { const f = P(F.railX, r), s = P([F.railX[0], F.railX[0] + 2], r); return paintedBox(C.railW, (r[1] - r[0]) / (ART_PER_U * Math.cos(ART_PITCH)), C.railD, [s, s, f, f, f, f]); }),
    };
  }, [F, C]);
  const flat = !!colour;
  const mats = useMemo(() => {
    const make = flat ? makeFlat : makeLit, wood = make({ map: loaded(F.front) }), top = make({ map: loaded(F.top) }), dark = make({ color: DARK });
    const all = [wood, top, dark];
    return { seat: [wood, wood, top, dark, wood, wood], wood: [wood, wood, wood, dark, wood, wood], all, base: bases(all) };
  }, [flat, F]);
  useTint(mats.all, mats.base, colour);
  const lz = C.seat.d / 2 - C.leg / 2, bz = -(C.seat.d / 2 - C.post / 2);
  return (
    <>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <Solid key={`${sx}${sz}`} geometry={geo.leg} material={mats.wood} at={[sx * C.legX, C.legH / 2, sz * lz]} size={[C.leg, C.legH, C.leg]} outline={outline} />
      )))}
      <Solid geometry={geo.seat} material={mats.seat} at={[0, C.legH + C.seat.h / 2, 0]} size={[C.seat.w, C.seat.h, C.seat.d]} outline={outline} />
      {[-1, 1].map((sx) => <Solid key={sx} geometry={geo.post} material={mats.wood} at={[sx * C.postX, C.seat.at + C.postH / 2, bz]} size={[C.post, C.postH, C.post]} outline={outline} />)}
      {C.rails.map((r, i) => <Solid key={i} geometry={geo.rails[i]} material={mats.wood} at={[0, r.y, bz]} size={[C.railW, r.h, C.railD]} outline={outline} />)}
    </>
  );
}

// A chair as it stands in a room: upright, or knocked over, on its back (fallen away from its table) or on its side.
// Its middle stays roughly over its footprint either way. (The walk view and /lab/chairs both draw it with this.)
export type ChairFall = "up" | "back" | "side";
export const CHAIR_FALL: ChairFall = "back"; // how a knocked-over chair lies in the game (/lab/chairs shows both)
export function ChairAs({ fall, colour, outline = true, faces }: { fall: ChairFall; colour?: Tint; outline?: boolean; faces?: ChairFaces }) {
  const chair = <Prop3D kind="chair" colour={colour} outline={outline} chair={faces} />;
  if (fall === "back") return <group position={[0, CHAIR.seat.d / 2, CHAIR.seat.at * 0.4]} rotation={[-Math.PI / 2, 0, 0]}>{chair}</group>;
  if (fall === "side") return <group position={[CHAIR.back * 0.45, CHAIR.seat.w / 2, 0]} rotation={[0, 0, Math.PI / 2]}>{chair}</group>;
  return chair;
}

// A soft round glow on the floor (added to what's there, so it shows in the dark), as a candle's light
// pools: full in the middle, fading out to `radius`. Gently pulsing.
export const GLOW_TEX = (() => {
  let t: THREE.Texture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.4, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();
export function Glow({ colour, radius, strength, y = 0.01 }: { colour: string; radius: number; strength: number; y?: number }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => { if (mat.current) mat.current.opacity = strength * (0.85 + 0.15 * Math.sin(performance.now() / 400)); });
  return (
    <mesh raycast={() => null} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[radius * 2, radius * 2, 1]}>
      <planeGeometry />
      <meshBasicMaterial ref={mat} map={GLOW_TEX()} color={colour} transparent opacity={strength} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

// ── The campfire (the user, 2026-11-11): a low ring of stones (the rim picture laid round it) round its pit
// (the pit seen from above: ash, embers, crossed logs), flames standing up in it while it burns, and its
// warm glow on the floor. PixelLab's, in public/sprites/props/campfire3d.
export const CAMPFIRE_3D = { top: "/sprites/props/campfire3d/top.png?v=1", rim: "/sprites/props/campfire3d/rim.png?v=1", rimPx: [48, 16] as const, wide: 0.9, tall: 0.12 };
export function Campfire({ lit, colour }: { lit: boolean; colour?: Tint }) {
  const F = CAMPFIRE_3D;
  return (
    <>
      <Ring wide={F.wide} tall={F.tall} top={F.top} rim={F.rim} rimPx={F.rimPx} sides={12} colour={colour} />
      {lit && <Flame at={[0, F.tall, 0.05]} size={0.42} />}
      {lit && <Glow colour="#ff9632" radius={1.4} strength={0.35} />}
    </>
  );
}

// ── The healing gem (the user, 2026-11-12: in place of the dungeon's pools; the Den keeps its pool): a
// crystal floating over a stone plinth (the campfire's stones), turning slowly and bobbing, glowing; once
// you've drunk from it, it's dark and still, resting lower. 0.8 u up at its middle. `colour` (the game's
// Stone): the plinth and a used gem are tinted by the light where it stands; `shine`, the glowing gem's
// (full bright, unless the room's cut off behind you). Without them (the lab), lit by Three.js lights.
export const GEM_3D = { colour: "#5fe0d0", core: "#c8fff4", dark: "#3a4a48", up: 0.8, rest: 0.62, wide: 0.5, tall: 0.3 };
const GEM_LIGHT = new THREE.Vector3(-0.4, 0.8, 0.5).normalize();
// (Unlit in the game, so its facets are shaded beforehand, each by how it faces a light up and to the left.)
const GEM_GEO = (() => {
  const g = new THREE.OctahedronGeometry(0.2, 0), n = g.getAttribute("normal"), cols: number[] = [];
  for (let i = 0; i < n.count; i++) {
    const s = 0.7 + 0.3 * Math.max(0, n.getX(i) * GEM_LIGHT.x + n.getY(i) * GEM_LIGHT.y + n.getZ(i) * GEM_LIGHT.z);
    cols.push(s, s, s);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  return g;
})();
export function HealingGem({ used, colour, shine }: { used: boolean; colour?: Tint; shine?: Tint }) {
  const g = useRef<THREE.Group>(null), flat = !!colour;
  const mats = useMemo(() => {
    const gem = flat ? leaned(new THREE.MeshBasicMaterial({ color: GEM_3D.colour, vertexColors: true }))
      : leaned(new THREE.MeshLambertMaterial({ color: GEM_3D.colour, emissive: GEM_3D.colour, emissiveIntensity: 0.6, flatShading: true }));
    const dark = flat ? leaned(new THREE.MeshBasicMaterial({ color: GEM_3D.dark, vertexColors: true })) : leaned(new THREE.MeshLambertMaterial({ color: GEM_3D.dark, flatShading: true }));
    const core = leaned(new THREE.MeshBasicMaterial({ color: GEM_3D.core }));
    return { gem, dark, core, base: bases([gem, dark, core]) };
  }, [flat]);
  useTint([mats.dark], mats.base, colour);
  useTint([mats.gem, mats.core], mats.base, shine);
  useFrame(() => {
    if (!g.current) return;
    const t = performance.now() / 1000;
    g.current.position.y = used ? GEM_3D.rest : GEM_3D.up + 0.05 * Math.sin(t * 1.6);
    if (!used) g.current.rotation.y = t * 0.6;
  });
  return (
    <>
      <Ring wide={GEM_3D.wide} tall={GEM_3D.tall} top={CAMPFIRE_3D.rim} rim={CAMPFIRE_3D.rim} rimPx={CAMPFIRE_3D.rimPx} sides={8} colour={colour} />
      <group ref={g}>
        <mesh geometry={GEM_GEO} material={used ? mats.dark : mats.gem} scale={[1, 1.6, 1]} raycast={() => null} />
        {!used && <mesh geometry={GEM_GEO} material={mats.core} scale={[0.35, 0.6, 0.35]} raycast={() => null} />}
      </group>
      {!used && <Glow colour={GEM_3D.colour} radius={1.1} strength={0.4} />}
      {!used && <Glow colour={GEM_3D.colour} radius={0.3} strength={0.5} y={GEM_3D.tall + 0.005} />}
    </>
  );
}

// A low round wall (`rim` laid round it, a unit of art to a unit, as many of its rows as fit square on
// screen), its top `top` seen from above. `colour`: tinted by the light where it stands (the game's Stone).
export function Ring({ wide, tall, top, rim, rimPx, sides = 16, colour }: { wide: number; tall: number; top: string; rim: string; rimPx: readonly [number, number]; sides?: number; colour?: Tint }) {
  const r = wide / 2, flat = !!colour;
  const mats = useMemo(() => {
    const side = loaded(rim).clone();
    sharp(side);
    side.wrapS = side.wrapT = THREE.RepeatWrapping;
    const rows = (tall * ART_PER_U * Math.cos(Math.PI / 3)) / rimPx[1];
    side.repeat.set(Math.max(1, Math.round((Math.PI * wide * ART_PER_U) / rimPx[0])), rows);
    side.offset.set(0, 1 - rows);
    side.needsUpdate = true;
    const make = flat ? makeFlat : makeLit, s = make({ map: side }), t = make({ map: loaded(top) });
    t.transparent = true; t.alphaTest = 0.5;
    const all = [s, t];
    return { side: s, top: t, all, base: bases(all) };
  }, [rim, top, tall, wide, rimPx, flat]);
  useTint(mats.all, mats.base, colour);
  return (
    <>
      <mesh material={mats.side} position={[0, tall / 2, 0]} raycast={() => null}><cylinderGeometry args={[r, r, tall, sides, 1, true]} /></mesh>
      <mesh material={mats.top} position={[0, tall + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><circleGeometry args={[r, sides * 2]} /></mesh>
    </>
  );
}

// A flame: two flat shapes (the outer orange, the core yellow) facing you, flickering. Always full bright.
const FLAME_SHAPE = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.quadraticCurveTo(0.5, 0.1, 0.32, 0.55); s.quadraticCurveTo(0.2, 0.8, 0, 1);
  s.quadraticCurveTo(-0.2, 0.8, -0.32, 0.55); s.quadraticCurveTo(-0.5, 0.1, 0, 0);
  return new THREE.ShapeGeometry(s, 4);
})();
export function Flame({ at, size }: { at: [number, number, number]; size: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = performance.now() / 120;
    if (g.current) g.current.scale.set(size * (0.92 + 0.08 * Math.sin(t * 1.3)), size * (0.9 + 0.12 * Math.sin(t)), 1);
  });
  return (
    <group ref={g} position={at}>
      <mesh geometry={FLAME_SHAPE} raycast={() => null}><meshBasicMaterial color="#f4a034" /></mesh>
      <mesh geometry={FLAME_SHAPE} position={[0, 0.02, 0.01]} scale={[0.55, 0.6, 1]} raycast={() => null}><meshBasicMaterial color="#fcd678" /></mesh>
    </group>
  );
}

// The sack: its outline turned round (flat-shaded, so its few sides show as facets), in burlap laid
// about a unit of cloth to a unit round it, and a rope round its neck. Opened, it's untied: no rope,
// its mouth open (both sides of the cloth drawn, so you see into it).
// money: a money stash's (props3d.ts MONEY_CLOTH): wine-red cloth, a gold cord, gold coins at its foot and,
// open, heaped in its mouth.
function Sack({ open, colour, outline, money = false }: { open: boolean; colour?: Tint; outline: boolean; money?: boolean }) {
  const geo = useMemo(() => new THREE.LatheGeometry((open ? sackOpenOutline() : sackOutline()).map(([r, y]) => new THREE.Vector2(r, y)), SACK_SIDES), [open]);
  const rope = useMemo(() => new THREE.TorusGeometry(SACK_NECK.r + SACK_NECK.rope / 2, SACK_NECK.rope, 4, SACK_SIDES), []);
  const flat = !!colour;
  const mats = useMemo(() => {
    const make = flat ? makeFlat : makeLit, cloth = loaded((money ? MONEY_CLOTH : SACK_CLOTH).src, true); // (only the sack's: its repeat is set on it, not a copy)
    cloth.repeat.set(2, 0.5);
    const all = [make({ map: cloth, flatShading: true, side: open ? THREE.DoubleSide : THREE.FrontSide }), make({ color: money ? MONEY_CORD : "#8a6a44", flatShading: true }), make({ color: MONEY_COIN.colour, flatShading: true })];
    return { cloth: all[0], rope: all[1], gold: all[2], all, base: bases(all) };
  }, [flat, open, money]);
  const coin = useMemo(() => new THREE.CylinderGeometry(MONEY_COIN.r, MONEY_COIN.r, MONEY_COIN.thick, MONEY_COIN.sides), []);
  const heap = useMemo(() => new THREE.SphereGeometry(MONEY_HEAP.r, MONEY_COIN.sides, 3, 0, Math.PI * 2, 0, Math.PI / 2), []);
  useTint(mats.all, mats.base, colour);
  const wide = 2 * Math.max(...sackOutline().map(([r]) => r));
  return (
    <>
      <Solid geometry={geo} material={mats.cloth} at={[0, 0, 0]} size={[wide, SACK_TALL, wide]} outline={outline} />
      {!open && (
        <group rotation={[Math.PI / 2, 0, 0]} position={[0, SACK_NECK.y, 0]}>
          <Solid geometry={rope} material={mats.rope} at={[0, 0, 0]} size={[0.2, 0.2, 0.05]} outline={false} />
        </group>
      )}
      {money && MONEY_SPILL.map(([x, z, lift, tilt], i) => (
        <mesh key={i} geometry={coin} material={mats.gold} position={[x, MONEY_COIN.thick / 2 + lift, z]} rotation={[tilt, i, 0]} raycast={() => null} />
      ))}
      {money && open && (<>
        <mesh geometry={heap} material={mats.gold} position={[0, MONEY_HEAP.y, 0]} scale={[1, MONEY_HEAP.tall / MONEY_HEAP.r, 1]} raycast={() => null} />
        <mesh geometry={coin} material={mats.gold} position={[0.03, MONEY_HEAP.y + MONEY_HEAP.tall, 0.01]} rotation={[0.3, 0.4, 0]} raycast={() => null} />
        <mesh geometry={coin} material={mats.gold} position={[-0.04, MONEY_HEAP.y + MONEY_HEAP.tall * 0.8, -0.02]} rotation={[-0.25, 1.1, 0.2]} raycast={() => null} />
      </>)}
    </>
  );
}
