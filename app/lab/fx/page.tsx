"use client";
// app/lab/fx/page.tsx — 🧪 attack effect drafts (the user, 2026-12-01: "basic attack animations that we can reuse,
// such as a projectile flying, or a slice across the creature or fangs that bite down"). Sixteen shapes from
// PixelLab's VFX workbench (public/sprites/fx/<name>/, ids in public/sprites/PIXELLAB.md), each read from its
// game pack's manifest.json and played on a mock fight the way the game would: the attacker lunges, the effect
// plays on the target (or flies to it), the target flinches. The art is pale bone; the swatches tint it as a
// move's colour would. All approved (2026-12-02); the Cloud then went darker, with its own purple for toxic. Nothing is saved.

import { useEffect, useRef, useState } from "react";

// How each effect plays. hit: on the target. self: on the attacker. fly: its projectile flies from the attacker
// (lob: in an arc), then its impacts play on the target. beam: its line stretched from the attacker to the target.
// linger: loops on the target for a while (selfLinger: on the attacker). drain: on the target, streaming off toward the attacker.
type Mode = "hit" | "self" | "fly" | "lob" | "beam" | "linger" | "selfLinger" | "drain";
const FX: { key: string; label: string; mode: Mode; covers: string }[] = [
  { key: "slash", label: "Slash", mode: "hit", covers: "Slash, Sword Cut, Labrys Cleave, Spirit Blade" },
  { key: "bite", label: "Bite", mode: "hit", covers: "Rabid Bite, Rending Bite, Vampiric Bite, Feast" },
  { key: "claw", label: "Claw Rake", mode: "hit", covers: "Claw, Claw Rake, Cursed Claw" },
  { key: "smash", label: "Smash", mode: "hit", covers: "Strike, Smash, Mega Smash, Headbutt, Stomp" },
  { key: "stab", label: "Stab", mode: "hit", covers: "Jab, Impale, Horn Jab, Horn Rush" },
  { key: "shot", label: "Shot", mode: "fly", covers: "Shot, Razor Arrows, Bone Javelin, Poison Dart" },
  { key: "orb", label: "Orb", mode: "fly", covers: "Zap, Spark, Firebolt, Frost Shard, Hex Bolt" },
  { key: "lob", label: "Lob", mode: "lob", covers: "Pebble Shot, Stone Throw, Boulder Toss, Rock Toss" },
  { key: "spit", label: "Spit", mode: "fly", covers: "Acid Spit, Flame Spit, Septic Shock" },
  { key: "beam", label: "Beam", mode: "beam", covers: "Laser, Eye Laser, Searing Beam" },
  { key: "burst", label: "Burst", mode: "hit", covers: "Blast, Fireball, Implode, Erupt" },
  { key: "drain", label: "Drain", mode: "drain", covers: "Soul Drain, Soul Snatch, Leaching Vines" },
  { key: "hex", label: "Hex", mode: "hit", covers: "Hex, Withering Curse, Dark Seal, Cripple" },
  { key: "aura", label: "Aura", mode: "self", covers: "Meditate, Brace, Healing Blessing, Lick Wounds" },
  { key: "blood_drip", label: "Blood Drip", mode: "self", covers: "Blood Sacrifice (its own reds; on the one paying the blood)" },
  { key: "cloud", label: "Cloud", mode: "linger", covers: "A smoke cloud that stays while it lasts" },
  { key: "blood_pool", label: "Blood Pool", mode: "linger", covers: "Blood under the foes: Blood Sacrifice, Haemorrhage (its own reds)" },
  { key: "cloud_toxic", label: "Toxic Cloud", mode: "linger", covers: "Choking Smog, Toxic Breath (its own purple: a tint can't lighten dark smoke)" },
  { key: "crack", label: "Ground Crack", mode: "hit", covers: "Fissure, Stomp, Impale" },
  // The second round (2026-12-02): shapes for the moves that fitted the first sixteen worst.
  { key: "stalactite", label: "Stalactite", mode: "hit", covers: "Stalactite" },
  { key: "volley", label: "Volley", mode: "hit", covers: "Barrage" },
  { key: "caltrops", label: "Caltrops", mode: "hit", covers: "Caltrops" },
  { key: "shove", label: "Shove", mode: "hit", covers: "Force Push" },
  { key: "scream", label: "Scream", mode: "hit", covers: "Haunting Scream, Nullifying Voice" },
  { key: "snare", label: "Snare", mode: "hit", covers: "Dark Seal" },
  { key: "guard", label: "Guard", mode: "self", covers: "Brace, Crystal Armour" },
  { key: "lightning", label: "Lightning", mode: "hit", covers: "Voltage Surge" },
  { key: "shimmer", label: "Shimmer", mode: "self", covers: "Mirage" },
  { key: "poof", label: "Smoke Poof", mode: "self", covers: "Smoke Bomb (as it swaps out)" },
  { key: "flames", label: "Flames", mode: "selfLinger", covers: "Flame Body (its own fire colours, along the outline; while it lasts)" },
  { key: "wash", label: "Wash", mode: "self", covers: "Cleansing Water, Water Body (its own water colours)" },
];

// A game pack's manifest (the parts this page reads).
type Sheet = { file: string; columns: number };
type ManifestClip = { name: string; role?: string; start_frame: number; frames: number; frame: { w: number; h: number }; offset: { x: number; y: number }; sheets: Sheet[] };
type Manifest = { fps: number; loop: boolean; clips: ManifestClip[] };
type Clip = { src: string; w: number; h: number; cols: number; frames: number; start: number; fps: number; ox: number; oy: number; loop: boolean };
const toClip = (key: string, m: Manifest, c: ManifestClip): Clip => ({
  src: `/sprites/fx/${key}/${c.sheets[0].file}`, w: c.frame.w, h: c.frame.h, cols: c.sheets[0].columns, frames: c.frames,
  start: c.start_frame, fps: m.fps, ox: c.offset.x, oy: c.offset.y, loop: m.loop,
});

const FLIGHT_MS = 280, LOB_MS = 460, LINGER_MS = 2600;
// The effects were made on the Moss Wolf, 65 art pixels tall: a creature's effect grows with its height.
const MADE_ON_H = 65;

// A move's colour over the pale art (multiply keeps the shading). Toxic is purple, as on the game's toxic move tablets.
const TINTS: [string, string | null][] = [
  ["Plain", null], ["Fire", "#ff7a2a"], ["Frost", "#8fd3ff"], ["Storm", "#ffe35a"], ["Toxic", "#a070e0"],
  ["Ghost", "#8fe0c0"], ["Holy", "#ffd257"], ["Blood", "#e0383e"], ["Nature", "#6fcf5a"],
];

// Foes face left; yours are seen from behind (as in a fight). Shown this tall, in screen pixels.
const FOES = [
  { id: "moss_wolf", name: "Moss Wolf", h: 120 }, { id: "cyclops", name: "Cyclops", h: 190 }, { id: "amber_wasp", name: "Amber Wasp", h: 100 },
];
const YOURS = [{ id: "thicket_archer", name: "Thicket Archer", h: 130 }, { id: "dire_wolf", name: "Dire Wolf", h: 120 }];

const STAGE_W = 380, STAGE_H = 340;
const FOE_FEET = { x: 280, y: 220 }, YOUR_FEET = { x: 100, y: 325 };
type Pt = { x: number; y: number };

// One frame of a sheet, kx by ky screen pixels per art pixel, tinted.
function Frame({ clip, frame, kx, ky, tint, flip }: { clip: Clip; frame: number; kx: number; ky: number; tint: string | null; flip: boolean }) {
  const col = frame % clip.cols, row = Math.floor(frame / clip.cols);
  const rows = Math.ceil(clip.frames / clip.cols);
  const size = `${clip.cols * clip.w * kx}px ${rows * clip.h * ky}px`, pos = `${-col * clip.w * kx}px ${-row * clip.h * ky}px`;
  const sheet: React.CSSProperties = { position: "absolute", inset: 0, backgroundImage: `url(${clip.src})`, backgroundSize: size, backgroundPosition: pos, imageRendering: "pixelated" };
  return (
    <div style={{ position: "relative", width: clip.w * kx, height: clip.h * ky, transform: flip ? "scaleX(-1)" : undefined }}>
      <div style={sheet} />
      {tint && <div style={{ ...sheet, backgroundImage: "none", backgroundColor: tint, mixBlendMode: "multiply",
        maskImage: `url(${clip.src})`, WebkitMaskImage: `url(${clip.src})`, maskSize: size, WebkitMaskSize: size,
        maskPosition: pos, WebkitMaskPosition: pos, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" }} />}
    </div>
  );
}

// A frame counter: from the clip's own start frame, then once through (or round and round until untilMs).
function useFrames(clip: Clip, untilMs?: number) {
  const [frame, setFrame] = useState(-1);
  // (Clips are rebuilt on every render, so the timer keys on what it needs, not the object.)
  const { fps, start } = clip;
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | undefined;
    const delay = setTimeout(() => {
      setFrame(0);
      t = setInterval(() => setFrame((f) => f + 1), 1000 / fps);
    }, (start / fps) * 1000);
    return () => { clearTimeout(delay); if (t) clearInterval(t); };
  }, [fps, start]);
  const played = frame * (1000 / clip.fps);
  const done = frame >= 0 && (untilMs ? played >= untilMs : !clip.loop && frame >= clip.frames);
  return { frame: frame < 0 || done ? -1 : frame % clip.frames, done };
}

// A clip placed at a creature's feet (mirrored about them for a hit from the right). The art faces left like a foe, so
// one on the user is mirrored when it's yours (it faces the foe on the right).
function AtFeet({ clip, feet, k, tint, flip, untilMs, onFrame }: { clip: Clip; feet: Pt; k: number; tint: string | null; flip: boolean; untilMs?: number; onFrame?: (f: number) => void }) {
  const { frame } = useFrames(clip, untilMs);
  const cb = useRef(onFrame);
  useEffect(() => { cb.current = onFrame; });
  useEffect(() => { if (frame >= 0) cb.current?.(frame); }, [frame]);
  if (frame < 0) return null;
  const left = flip ? feet.x - (clip.ox + clip.w) * k : feet.x + clip.ox * k;
  return <div style={{ position: "absolute", left, top: feet.y + clip.oy * k, zIndex: 3, pointerEvents: "none" }}>
    <Frame clip={clip} frame={frame} kx={k} ky={k} tint={tint} flip={flip} />
  </div>;
}

// A projectile flown from one point to another (arced for a lob), facing the way it goes, its own frames cycling.
function Flight({ clip, from, to, k, tint, arc, ms, onLand }: { clip: Clip; from: Pt; to: Pt; k: number; tint: string | null; arc: number; ms: number; onLand: () => void }) {
  const [t, setT] = useState(0);
  const cb = useRef(onLand);
  useEffect(() => { cb.current = onLand; });
  useEffect(() => {
    const start = performance.now();
    let raf = 0, landed = false;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setT(p);
      if (p < 1) raf = requestAnimationFrame(step);
      else if (!landed) { landed = true; cb.current(); }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ms]);
  if (t >= 1) return null;
  const at = (p: number) => ({ x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p - arc * 4 * p * (1 - p) });
  const here = at(t), ahead = at(Math.min(1, t + 0.02));
  const angle = Math.atan2(ahead.y - here.y, ahead.x - here.x);
  const frame = Math.floor((t * ms) / (1000 / clip.fps)) % clip.frames;
  return <div style={{ position: "absolute", left: here.x - (clip.w * k) / 2, top: here.y - (clip.h * k) / 2, zIndex: 3, transform: `rotate(${angle}rad)`, pointerEvents: "none" }}>
    <Frame clip={clip} frame={frame} kx={k} ky={k} tint={tint} flip={false} />
  </div>;
}

// The beam's line, stretched from the attacker to the hit point.
function BeamLine({ clip, from, to, k, tint }: { clip: Clip; from: Pt; to: Pt; k: number; tint: string | null }) {
  const { frame } = useFrames(clip);
  if (frame < 0) return null;
  const len = Math.hypot(to.x - from.x, to.y - from.y), angle = Math.atan2(to.y - from.y, to.x - from.x);
  return <div style={{ position: "absolute", left: from.x, top: from.y - (clip.h * k) / 2, zIndex: 3, transformOrigin: `0 ${(clip.h * k) / 2}px`, transform: `rotate(${angle}rad)`, pointerEvents: "none" }}>
    <Frame clip={clip} frame={frame} kx={len / clip.w} ky={k} tint={tint} flip={false} />
  </div>;
}

type Shot = { id: number; key: string; mine: boolean };

export default function FxLab() {
  const [packs, setPacks] = useState<Record<string, Manifest>>({});
  const [foe, setFoe] = useState(FOES[0]);
  const [yours, setYours] = useState(YOURS[0]);
  const [tint, setTint] = useState<string | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [landed, setLanded] = useState(false);
  const [lunge, setLunge] = useState<"mine" | "theirs" | null>(null);
  const [hurt, setHurt] = useState<"mine" | "theirs" | null>(null);
  const ids = useRef(0);

  useEffect(() => {
    let live = true;
    Promise.all(FX.map((f) => fetch(`/sprites/fx/${f.key}/manifest.json`).then((r) => r.json() as Promise<Manifest>).then((m) => [f.key, m] as const)))
      .then((all) => { if (live) setPacks(Object.fromEntries(all)); });
    return () => { live = false; };
  }, []);

  const play = (key: string, mine: boolean) => {
    setShot(null); setLanded(false); setLunge(null); setHurt(null);
    requestAnimationFrame(() => {
      const mode = FX.find((f) => f.key === key)!.mode;
      if (mode !== "self" && mode !== "selfLinger") setLunge(mine ? "mine" : "theirs");
      setTimeout(() => setShot({ id: ++ids.current, key, mine }), mode === "hit" || mode === "drain" ? 150 : 100);
      setTimeout(() => setLunge(null), 460);
    });
  };
  const flinch = (target: "mine" | "theirs") => { setHurt(target); setTimeout(() => setHurt(null), 520); };

  // Who's who for this shot: the target is the foe when you attack, yours when it does.
  const mine = shot?.mine !== false;
  const target = mine ? { feet: FOE_FEET, h: foe.h, side: "theirs" as const } : { feet: YOUR_FEET, h: yours.h, side: "mine" as const };
  const attacker = mine ? { feet: YOUR_FEET, h: yours.h } : { feet: FOE_FEET, h: foe.h };
  const k = target.h / MADE_ON_H, ka = attacker.h / MADE_ON_H;
  const fx = shot ? FX.find((f) => f.key === shot.key)! : null;
  const pack = shot ? packs[shot.key] : undefined;
  const whole = pack && shot ? toClip(shot.key, pack, pack.clips.find((c) => c.name === "whole")!) : null;
  const projectile = pack && shot ? pack.clips.find((c) => c.role === "projectile") : undefined;
  const impacts = pack && shot ? pack.clips.filter((c) => c.role === "impact").map((c) => toClip(shot.key, pack, c)) : [];
  const line = pack && shot ? pack.clips.find((c) => c.name === "part-rest") : undefined;
  // The hit point: the first impact's middle (mirrored when the hit comes from the right).
  const hitAt = impacts[0] ? { x: target.feet.x + (impacts[0].ox + impacts[0].w / 2) * k * (mine ? 1 : -1), y: target.feet.y + (impacts[0].oy + impacts[0].h / 2) * k } : target.feet;
  const fromAt = { x: attacker.feet.x, y: attacker.feet.y - attacker.h * 0.55 };
  // Impacts are drawn round their own start frame, so they play from the moment of landing.
  const landClips = impacts.map((c) => ({ ...c, start: c.start - (impacts[0]?.start ?? 0) }));

  const fighter = (side: "mine" | "theirs") => {
    const c = side === "mine" ? yours : foe, feet = side === "mine" ? YOUR_FEET : FOE_FEET;
    const anim = lunge === side ? (side === "mine" ? "anim-lunge-right" : "anim-lunge-left") : hurt === side ? "anim-hit" : "";
    return (
      <div className={anim} style={{ position: "absolute", left: feet.x, top: feet.y, transform: "translate(-50%, -100%)", zIndex: 2 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/sprites/creatures/${side === "mine" ? "back/" : ""}${c.id}.png`} alt={c.name} draggable={false}
          style={{ display: "block", height: c.h, width: "auto", imageRendering: "pixelated" }} />
      </div>
    );
  };

  const ready = Object.keys(packs).length === FX.length;
  return (
    <main style={{ minHeight: "100vh", background: "#15161b", color: "#d8d4c8", padding: 16, fontFamily: "inherit" }}>
      <h1 style={{ fontSize: 20, margin: "0 0 4px" }}>Attack effects</h1>
      <p style={{ margin: "0 0 12px", opacity: 0.7, fontSize: 13 }}>Tap a move to play it. The swatches tint it the way a move&apos;s colour would.</p>

      <div style={{ position: "relative", width: STAGE_W, maxWidth: "100%", height: STAGE_H, overflow: "hidden", borderRadius: 8,
        background: "radial-gradient(ellipse at 50% 80%, #3a362e, #1c1d15 70%)", border: "2px solid #0e0f0c" }}>
        {fighter("theirs")}
        {fighter("mine")}
        {shot && fx && whole && (fx.mode === "hit" || fx.mode === "drain") && (
          <AtFeet key={shot.id} clip={whole} feet={target.feet} k={k} tint={tint} flip={!mine} onFrame={(f) => { if (f === 2) flinch(target.side); }} />
        )}
        {shot && fx && whole && fx.mode === "self" && <AtFeet key={shot.id} clip={whole} feet={attacker.feet} k={ka} tint={tint} flip={mine} />}
        {shot && fx && whole && fx.mode === "selfLinger" && <AtFeet key={shot.id} clip={whole} feet={attacker.feet} k={ka} tint={tint} flip={mine} untilMs={LINGER_MS} />}
        {shot && fx && whole && fx.mode === "linger" && (
          <AtFeet key={shot.id} clip={whole} feet={target.feet} k={k} tint={tint} flip={!mine} untilMs={LINGER_MS} onFrame={(f) => { if (f === 1) flinch(target.side); }} />
        )}
        {shot && pack && fx && (fx.mode === "fly" || fx.mode === "lob") && projectile && !landed && (
          <Flight key={shot.id} clip={toClip(shot.key, pack, projectile)} from={fromAt} to={hitAt} k={Math.max(1.6, k * 0.8)} tint={tint}
            arc={fx.mode === "lob" ? 70 : 0} ms={fx.mode === "lob" ? LOB_MS : FLIGHT_MS} onLand={() => { setLanded(true); flinch(target.side); }} />
        )}
        {shot && pack && fx && fx.mode === "beam" && line && <BeamLine key={shot.id} clip={toClip(shot.key, pack, line)} from={fromAt} to={hitAt} k={k} tint={tint} />}
        {shot && fx && (landed || fx.mode === "beam") && landClips.map((c, i) => (
          <AtFeet key={`${shot.id}-${i}`} clip={c} feet={target.feet} k={k} tint={tint} flip={!mine}
            onFrame={fx.mode === "beam" && i === 0 ? (f) => { if (f === 0) flinch(target.side); } : undefined} />
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8, marginTop: 12, maxWidth: 640 }}>
        {FX.map((f) => (
          <div key={f.key} style={{ display: "flex", gap: 4 }}>
            <button className="chip" disabled={!ready} style={{ minHeight: 44, flex: 1, padding: "0 8px" }} title={f.covers} onClick={() => play(f.key, true)}>
              {f.label}
            </button>
            <button className="chip" disabled={!ready} style={{ minHeight: 44, width: 44 }} title={`${f.label} from the foe`} onClick={() => play(f.key, false)}>←</button>
          </div>
        ))}
      </div>
      <p style={{ margin: "8px 0 0", opacity: 0.6, fontSize: 12 }}>The ← button plays it from the foe instead.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
        {TINTS.map(([name, c]) => (
          <button key={name} className="chip" data-active={tint === c} style={{ minHeight: 44, padding: "0 10px", display: "flex", alignItems: "center", gap: 6 }} onClick={() => setTint(c)}>
            <span style={{ width: 12, height: 12, borderRadius: 2, background: c ?? "#e8dfc2", border: "1px solid #000" }} />{name}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
        {FOES.map((f) => <button key={f.id} className="chip" data-active={foe.id === f.id} style={{ minHeight: 44, padding: "0 10px" }} onClick={() => setFoe(f)}>{f.name}</button>)}
        {YOURS.map((y) => <button key={y.id} className="chip" data-active={yours.id === y.id} style={{ minHeight: 44, padding: "0 10px" }} onClick={() => setYours(y)}>Yours: {y.name}</button>)}
      </div>
    </main>
  );
}
