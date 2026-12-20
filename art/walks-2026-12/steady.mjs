// Takes a floater's own up-and-down out of a walk sheet: finds how far each frame's head (a box of the still,
// [x, y, w, h]) has moved up or down from the still, and shifts the whole frame back by that much (whole pixels,
// nothing redrawn). [lift]: px to raise every frame as well, when the still has to sit higher in the frame to leave
// the wings room below (its walk entry's y then less by as much). node steady.mjs <id> <try> <x> <y> <w> <h> <out-try> [lift]
import sharp from "sharp";
const [, , id, t, bx, by, bw, bh, outT, liftArg] = process.argv;
const lift = Number(liftArg ?? 0);
const F = 128, N = 8, box = [bx, by, bw, bh].map(Number);
const load = async (p) => { const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width }; };
const sheet = await load(`${id}/t${t}.png`), still = await load(`${id}/src.png`);
const at = (img, f, x, y) => (x < 0 || y < 0 || x >= F || y >= F) ? null : img.data.subarray(((y * img.w) + f * F + x) * 4, ((y * img.w) + f * F + x) * 4 + 4);
const miss = (f, dx, dy) => {
  let d = 0;
  for (let y = box[1]; y < box[1] + box[3]; y++) for (let x = box[0]; x < box[0] + box[2]; x++) {
    const p = at(still, 0, x, y), q = at(sheet, f, x + dx, y + dy);
    const pa = p[3] >= 128, qa = !!q && q[3] >= 128;
    if (pa !== qa) d += 1; else if (pa) d += Math.min(1, (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2])) / 120);
  }
  return d;
};
const shifts = [], parts = [];
for (let f = 0; f < N; f++) {
  let best = { d: Infinity, dx: 0, dy: 0 };
  for (let dy = -8; dy <= 8; dy++) for (let dx = -4; dx <= 4; dx++) { const d = miss(f, dx, dy); if (d < best.d) best = { d, dx, dy }; }
  shifts.push(best.dy);
  // Shift the frame by -dy (only up and down: sideways sway is left as it is), counting what falls off the edge.
  const out = Buffer.alloc(F * F * 4);
  let lost = 0;
  for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
    const q = at(sheet, f, x, y); const ny = y - best.dy - lift;
    if (ny < 0 || ny >= F) { if (q[3] >= 128) lost++; continue; }
    q.copy(out, (ny * F + x) * 4);
  }
  if (lost) console.warn(`frame ${f + 1}: ${lost} px cut off`);
  parts.push({ input: out, raw: { width: F, height: F, channels: 4 }, left: f * F, top: 0 });
}
await sharp({ create: { width: F * N, height: F, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(parts).png({ compressionLevel: 9 }).toFile(`${id}/t${outT}.png`);
console.log(`${id}/t${outT}.png from t${t}: head moved ${shifts.join(",")} px, shifted back`);
