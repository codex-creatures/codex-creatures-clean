// Pads a trimmed still into a 128×128 frame (centred, feet near the bottom) for a walk sheet's first frame:
// node pad.mjs <still.png> <out.png>. Prints where the still sits ([x, y] for CREATURE_WALKS).
import sharp from "sharp";
const [, , input, output] = process.argv;
const F = 128;
const meta = await sharp(input).metadata();
const x = Math.floor((F - meta.width) / 2), y = F - meta.height - 4;
await sharp({ create: { width: F, height: F, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input, left: x, top: y }]).png().toFile(output);
console.log(`${output}: still ${meta.width}x${meta.height} at [${x}, ${y}]`);
