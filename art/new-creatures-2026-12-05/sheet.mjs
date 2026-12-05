// Joins a PixMiniMax walk's 8 generated frames (128×128 each, downloaded as frame1.png … frame8.png) into one sheet
// side by side, as lib/sprites/creatures.ts CREATURE_WALKS expects: node sheet.mjs <dir-with-frames> <out.png>.
import sharp from "sharp";
const [, , dir, output] = process.argv;
const F = 128, N = 8;
const frames = Array.from({ length: N }, (_, i) => ({ input: `${dir}/frame${i + 1}.png`, left: i * F, top: 0 }));
await sharp({ create: { width: F * N, height: F, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(frames).png({ compressionLevel: 9 }).toFile(output);
console.log(`${output}: ${F * N}x${F}`);
