// Writes the sample page for the user: each set's fight opening (standing, then the come-down played backwards
// into the reared still) and its walk with its standing still. node samples.mjs <out.html> [verdicts.json]
import fs from "node:fs";
const [, , out, vfile] = process.argv;
const v = vfile && fs.existsSync(vfile) ? JSON.parse(fs.readFileSync(vfile, "utf8")) : {};
const uri = (p) => `data:image/png;base64,${fs.readFileSync(p).toString("base64")}`;
const sets = [["A", "7"], ["B", "22"], ["C", "3"]];
const cards = sets.map(([k, s]) => `<article class="card">
  <h2>Set ${k}</h2>${v[k] ? `<p class="v">${v[k]}</p>` : ""}
  <div class="row">
    <figure><canvas class="opening" width="128" height="128" data-down="${uri(`down-${s}.png`)}"></canvas><figcaption>Fight opens</figcaption></figure>
    <figure><div class="loop" style="background-image:url(${uri(`walk-${s}.png`)})"></div><figcaption>Walking</figcaption></figure>
    <figure><img src="${uri(`stand-${s}.png`)}" alt="Set ${k} standing"><figcaption>Stopped</figcaption></figure>
  </div></article>`).join("\n");
fs.writeFileSync(out, `<title>Mythiclaw Rearing</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
/* Layout: three sample cards on the game's dark stone; one dark theme on purpose. */
:root { --bg:#17120f; --stone:#241c17; --well:#2e241d; --edge:#3a2d24; --text:#f1d9a0; --dim:#b9a27a; --ok:#7fc46a;
  --display: "Pixelify Sans", "Courier New", monospace; --body: Georgia, serif; color-scheme: dark; }
body { background: var(--bg); color: var(--text); font-family: var(--body); padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 24px 40px; }
main { max-width: 1000px; margin: 0 auto; display: grid; gap: 16px; }
h1 { font-family: var(--display); margin: 0; font-weight: 600; }
p { margin: 0; color: var(--dim); max-width: 68ch; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 16px; }
.card { background: var(--stone); border: 2px solid var(--edge); padding: 14px; display: grid; gap: 8px; }
h2 { font-family: var(--display); font-weight: 500; margin: 0; }
.v { color: var(--ok); font-size: .85rem; }
.row { display: flex; gap: 8px; justify-content: space-between; flex-wrap: wrap; }
figure { margin: 0; display: grid; justify-items: center; gap: 4px; }
figcaption { font-family: var(--display); font-size: .75rem; color: var(--dim); }
canvas, img, .loop { width: 96px; height: 96px; image-rendering: pixelated; background-color: var(--well); }
.loop { background-repeat: no-repeat; background-size: 800% 100%; animation: walk .889s steps(8) infinite; }
@keyframes walk { from { background-position: 0% 0; } to { background-position: 114.2857% 0; } }
</style>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600&display=swap">
<main>
  <h1>Mythiclaw rearing</h1>
  <p>Three samples. "Fight opens" loops what a fight would play: standing on all fours for a moment, rearing up, then fighting reared (today's picture). "Walking" and "Stopped" are the Labyrinth and the Den.</p>
  <div class="grid">${cards}</div>
</main>
<script>
const still = new Image(); still.src = ${JSON.stringify(uri("src.png"))};
for (const c of document.querySelectorAll("canvas.opening")) {
  const sheet = new Image(); sheet.src = c.dataset.down;
  const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
  // A 3.6 s cycle: standing (frame 8) 0.8 s, frames 8 to 1 at 12 a second, then the reared still 2 s.
  const draw = (t) => {
    const ms = t % 3600; g.clearRect(0, 0, 128, 128);
    if (ms < 800) g.drawImage(sheet, 7 * 128, 0, 128, 128, 0, 0, 128, 128);
    else if (ms < 800 + 8 * 83) { const f = 7 - Math.floor((ms - 800) / 83); g.drawImage(sheet, f * 128, 0, 128, 128, 0, 0, 128, 128); }
    else g.drawImage(still, 0, 0);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
</script>`);
console.log(out);
