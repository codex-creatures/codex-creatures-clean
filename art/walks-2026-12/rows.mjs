// A picture to look at: each "<id>:<try>" as a row, its still then its 8 frames, on grey. node rows.mjs <out.png> <id:try>…
import sharp from "sharp";
const [, , out, ...rows] = process.argv;
const F = 128, comps = [];
rows.forEach((r, i) => { const [id, t] = r.split(":");
  comps.push({ input: `${id}/src.png`, left: 0, top: i * F });
  for (let f = 0; f < 8; f++) comps.push({ input: `${id}/t${t}.png`, left: (f + 1) * F + 8, top: i * F, raw: undefined, _f: f }); });
const parts = await Promise.all(comps.map(async (c) => c._f === undefined ? c : { input: await sharp(c.input).extract({ left: c._f * F, top: 0, width: F, height: F }).toBuffer(), left: c.left, top: c.top }));
await sharp({ create: { width: 9 * F + 8, height: rows.length * F, channels: 4, background: { r: 96, g: 96, b: 110, alpha: 1 } } }).composite(parts).png().toFile(out);
