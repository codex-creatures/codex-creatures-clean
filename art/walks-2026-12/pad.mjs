// Pads each still into a 128×128 frame (centred, feet 4px off the bottom: the same as art/new-creatures-2026-12-05/pad.mjs)
// as <id>/src.png, and writes sources.json ({ w, h, x, y } for CREATURE_WALKS). node art/walks-2026-12/pad.mjs <id>…
import sharp from "sharp";
import fs from "node:fs";
const F = 128, dir = "art/walks-2026-12";
const ids = process.argv.slice(2);
const srcFile = `${dir}/sources.json`;
const sources = fs.existsSync(srcFile) ? JSON.parse(fs.readFileSync(srcFile, "utf8")) : {};
for (const id of ids) {
  const input = `public/sprites/creatures/${id}.png`;
  const { width: w, height: h } = await sharp(input).metadata();
  const x = Math.floor((F - w) / 2), y = Math.max(0, F - h - 4);
  fs.mkdirSync(`${dir}/${id}`, { recursive: true });
  await sharp({ create: { width: F, height: F, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input, left: x, top: y }]).png().toFile(`${dir}/${id}/src.png`);
  sources[id] = { w, h, x, y };
}
fs.writeFileSync(srcFile, JSON.stringify(sources, null, 1));
console.log(JSON.stringify(sources));
