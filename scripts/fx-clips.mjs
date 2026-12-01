// scripts/fx-clips.mjs — after adding or changing an attack effect in public/sprites/fx/<name>/ (a PixelLab
// VFX game pack): writes lib/fx/clips.json, the frames the battle needs from each manifest.json (the whole
// effect, and a travelling effect's projectile, impacts and beam line), so the game needn't fetch them.
// Run: node scripts/fx-clips.mjs
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const FX_DIR = "public/sprites/fx";
const OUT = "lib/fx/clips.json";

const clip = (name, m, c) => ({
  src: `/sprites/fx/${name}/${c.sheets[0].file}`, w: c.frame.w, h: c.frame.h, cols: c.sheets[0].columns,
  frames: c.frames, start: c.start_frame, ox: c.offset.x, oy: c.offset.y,
});

const out = {};
for (const name of readdirSync(FX_DIR).sort()) {
  const file = join(FX_DIR, name, "manifest.json");
  if (!existsSync(file)) continue;
  const m = JSON.parse(readFileSync(file, "utf8"));
  const byName = (n) => m.clips.find((c) => c.name === n);
  const whole = byName("whole");
  const projectile = m.clips.find((c) => c.role === "projectile");
  const impacts = m.clips.filter((c) => c.role === "impact");
  const line = byName("part-rest");
  out[name] = {
    fps: m.fps, loop: !!m.loop, whole: clip(name, m, whole),
    // Only the travelling ones ship their pieces (the others' pieces aren't copied into public/).
    ...(projectile && existsSync(join(FX_DIR, name, projectile.sheets[0].file)) ? { projectile: clip(name, m, projectile) } : {}),
    ...(impacts.length && impacts.every((c) => existsSync(join(FX_DIR, name, c.sheets[0].file))) ? { impacts: impacts.map((c) => clip(name, m, c)) } : {}),
    ...(line && existsSync(join(FX_DIR, name, line.sheets[0].file)) ? { line: clip(name, m, line) } : {}),
  };
}
mkdirSync("lib/fx", { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log(`${Object.keys(out).length} effects -> ${OUT}`);
