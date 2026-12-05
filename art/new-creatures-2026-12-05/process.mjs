// Trims a raw PixelLab sprite to its pixels and, for a side view, mirrors it to face left (the creature standard,
// docs/design/art.md): node process.mjs <in.png> <out.png> [flip]. Prints the trimmed size for ART_SIZES / BACK_SIZES.
import sharp from "sharp";
const [, , input, output, flip] = process.argv;
const img = sharp(input).ensureAlpha();
const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
  if (data[(y * info.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
}
let out = sharp(input).ensureAlpha().extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
if (flip === "flip") out = out.flop();
await out.png({ compressionLevel: 9 }).toFile(output);
console.log(`${output}: ${x1 - x0 + 1}x${y1 - y0 + 1}`);
