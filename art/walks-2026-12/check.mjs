// Measures a walk sheet against its still (report only): each frame's box and pixel count, stray pixels,
// half-see-through pixels, the loop's jump (frame 8 → 1 against the frame-to-frame steps) and colours far
// from the still's. node check.mjs <id> <try>  (prints JSON)
import sharp from "sharp";
import fs from "node:fs";
const [, , id, t] = process.argv;
const F = 128, N = 8;
const src = JSON.parse(fs.readFileSync("sources.json", "utf8"))[id];
const load = async (p) => { const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width }; };
const sheet = await load(`${id}/t${t}.png`), still = await load(`${id}/src.png`);
const px = (img, fx, x, y) => { const o = ((y * img.w) + fx * F + x) * 4; return img.data.subarray(o, o + 4); };
const stillCols = new Set();
for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) { const p = px(still, 0, x, y); if (p[3] >= 128) stillCols.add((p[0] >> 3) << 10 | (p[1] >> 3) << 5 | (p[2] >> 3)); }
const stillList = [...stillCols].map((c) => [(c >> 10) << 3, ((c >> 5) & 31) << 3, (c & 31) << 3]);
const near = (p) => stillList.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) <= 40);
const info = (img, f) => {
  let x0 = F, y0 = F, x1 = -1, y1 = -1, n = 0, semi = 0, off = 0;
  const on = new Uint8Array(F * F);
  for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
    const p = px(img, f, x, y);
    if (p[3] > 0 && p[3] < 255) semi++;
    if (p[3] >= 128) { on[y * F + x] = 1; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (img !== still && !near(p)) off++; }
  }
  // Pieces apart from the biggest (8-connected): stray specks are the small ones.
  const seen = new Int32Array(F * F).fill(-1), sizes = [];
  for (let i = 0; i < F * F; i++) if (on[i] && seen[i] < 0) {
    const k = sizes.length; let s = 0; const st = [i]; seen[i] = k;
    while (st.length) { const j = st.pop(); s++; const x = j % F, y = (j / F) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= F || b >= F) continue; const q = b * F + a; if (on[q] && seen[q] < 0) { seen[q] = k; st.push(q); } } }
    sizes.push(s);
  }
  sizes.sort((a, b) => b - a);
  return { box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], n, semi, stray: sizes.slice(1).filter((s) => s < 12).length, pieces: sizes.length, offColour: n ? +(off / n).toFixed(3) : 0 };
};
const diff = (a, fa, b, fb) => { let d = 0; for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) { const p = px(a, fa, x, y), q = px(b, fb, x, y); const pa = p[3] >= 128, qa = q[3] >= 128; if (pa !== qa) d += 1; else if (pa) d += Math.min(1, (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2])) / 120); } return d; };
const s = info(still, 0), frames = Array.from({ length: N }, (_, f) => info(sheet, f));
const steps = Array.from({ length: N - 1 }, (_, f) => diff(sheet, f, sheet, f + 1));
const wrap = diff(sheet, N - 1, sheet, 0), meanStep = steps.reduce((a, b) => a + b, 0) / steps.length;
const area = frames.map((f) => f.n / s.n), heights = frames.map((f) => f.box[3] / s.box[3]), widths = frames.map((f) => f.box[2] / s.box[2]);
const r = (a) => [+Math.min(...a).toFixed(2), +Math.max(...a).toFixed(2)];
const bottoms = frames.map((f) => f.box[1] + f.box[3]);
console.log(JSON.stringify({ id, t, still: s, stillAt: [src.x, src.y],
  area: r(area), height: r(heights), width: r(widths), bottom: [Math.min(...bottoms), Math.max(...bottoms), s.box[1] + s.box[3]],
  centreX: r(frames.map((f) => f.box[0] + f.box[2] / 2)), loop: { wrap: Math.round(wrap), meanStep: Math.round(meanStep), ratio: +(wrap / meanStep).toFixed(2) },
  fromStill: Math.round(diff(sheet, 0, still, 0)), semi: frames.map((f) => f.semi), stray: frames.map((f) => f.stray), offColour: r(frames.map((f) => f.offColour)) }));
