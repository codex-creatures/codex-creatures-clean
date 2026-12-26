import sharp from "sharp";
for (const f of process.argv.slice(2)) {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, a = (x, y) => data[(y * W + x) * 4 + 3] > 0;
  const e = [];
  for (let i = 0; i < W; i++) { if (a(i, 0)) { e.push("top"); break; } }
  for (let i = 0; i < W; i++) { if (a(i, H - 1)) { e.push("bottom"); break; } }
  for (let i = 0; i < H; i++) { if (a(0, i)) { e.push("left"); break; } }
  for (let i = 0; i < H; i++) { if (a(W - 1, i)) { e.push("right"); break; } }
  if (e.length) console.log(f.split("/").pop(), e.join(","));
}
