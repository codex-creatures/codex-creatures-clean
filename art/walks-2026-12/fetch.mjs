// Downloads a PixMiniMax walk (the 8 generated frames: images 1–8; image 0 is the still sent in) and joins them
// side by side into <id>/t<try>.png, as CREATURE_WALKS expects. node fetch.mjs <id> <try> <job>
import sharp from "sharp";
const [, , id, t, job] = process.argv;
const F = 128, N = 8;
const frames = [];
for (let i = 1; i <= N; i++) {
  const r = await fetch(`https://api.pixellab.ai/mcp/images/${job}/download?index=${i}`);
  if (!r.ok) throw new Error(`${id} t${t} frame ${i}: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const m = await sharp(buf).metadata();
  if (m.width !== F || m.height !== F) throw new Error(`${id} t${t} frame ${i} is ${m.width}x${m.height}`);
  frames.push({ input: await sharp(buf).ensureAlpha().png().toBuffer(), left: (i - 1) * F, top: 0 });
}
await sharp({ create: { width: F * N, height: F, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(frames).png({ compressionLevel: 9 }).toFile(`${id}/t${t}.png`);
console.log(`${id}/t${t}.png`);
