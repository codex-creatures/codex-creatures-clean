// Writes the review page (one HTML file, art inlined): each creature's still beside its chosen loop, every try,
// the reviewer's verdicts and the body type picked. node build-review.mjs <out.html>
import fs from "node:fs";
const out = process.argv[2];
const tsv = (f) => fs.readFileSync(f, "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split("\t"));
const motions = JSON.parse(fs.readFileSync("motions.json", "utf8"));
const jobs = tsv("jobs.tsv"), verdicts = tsv("verdicts.tsv");
const parked = fs.existsSync("parked.json") ? JSON.parse(fs.readFileSync("parked.json", "utf8")) : {};
const uri = (p) => `data:image/png;base64,${fs.readFileSync(p).toString("base64")}`;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ids = Object.keys(motions);
const rows = ids.map((id) => {
  const tries = jobs.filter((j) => j[0] === id).map((j) => {
    const v = verdicts.find((x) => x[0] === id && x[1] === j[1]);
    return { t: j[1], prompt: j[3], verdict: v?.[2] ?? "PENDING", reason: v?.[3] ?? "" };
  }).filter((t) => fs.existsSync(`${id}/t${t.t}.png`));
  const pass = [...tries].reverse().find((t) => t.verdict === "PASS");
  const state = pass ? "pass" : parked[id] ? "parked" : tries.some((t) => t.verdict === "PENDING") ? "pending" : "redo";
  return { id, tries, pass, state, motion: motions[id] };
});
const count = (s) => rows.filter((r) => r.state === s).length;
const stateLabel = { pass: "Passed", parked: "Parked", pending: "Being checked", redo: "Redoing" };
const loop = (id, t, big) => `<div class="loop${big ? " big" : ""}" style="background-image:url(${uri(`${id}/t${t}.png`)})" role="img" aria-label="${id} try ${t}, animated"></div>`;
const card = (r) => {
  const shown = r.pass ?? r.tries[r.tries.length - 1];
  return `<article class="card ${r.state}" id="${r.id}">
  <header><h2>${esc(r.id.replace(/_/g, " "))}</h2><span class="chip ${r.state}">${stateLabel[r.state]}</span></header>
  <p class="body">${esc(r.motion[0])} · ${esc(r.motion[1])}</p>
  <div class="pair"><figure><img class="still" src="${uri(`${r.id}/src.png`)}" alt="${r.id} still"><figcaption>Still</figcaption></figure>
  <figure>${shown ? loop(r.id, shown.t, true) : ""}<figcaption>${shown ? `Try ${shown.t}${r.pass ? " (chosen)" : ""}` : "none yet"}</figcaption></figure></div>
  ${parked[r.id] ? `<p class="park">${esc(parked[r.id])}</p>` : ""}
  <ol class="tries">${r.tries.map((t) => `<li><div class="mini">${loop(r.id, t.t, false)}</div><div><b class="v ${t.verdict.toLowerCase()}">T${t.t} ${t.verdict}</b> <span>${esc(t.reason)}</span><br><small>${esc(t.prompt)}</small></div></li>`).join("")}</ol>
</article>`;
};
const html = `<title>Creature Walks Review</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
/* Layout: a stone wall of creature cards in the game's own torchlit look; one dark theme on purpose. */
:root { --bg:#17120f; --stone:#241c17; --well:#2e241d; --edge:#3a2d24; --text:#f1d9a0; --dim:#b9a27a; --pass:#7fc46a; --fail:#e0734f; --wait:#d9b44a; --park:#9a8fb8;
  --display: "Pixelify Sans", "Courier New", monospace; --body: "Lora", Georgia, serif; color-scheme: dark; }
body { background: var(--bg); color: var(--text); font-family: var(--body); line-height: 1.5;
  padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 24px 48px; }
main { max-width: 1180px; margin: 0 auto; display: grid; gap: 20px; }
h1 { font-family: var(--display); font-weight: 600; font-size: 2rem; margin: 0; text-wrap: balance; letter-spacing: .02em; }
.lede { color: var(--dim); max-width: 68ch; margin: 0; }
.tally { display: flex; flex-wrap: wrap; gap: 10px; font-family: var(--display); }
.tally span { border: 1px solid var(--edge); padding: 4px 10px; background: var(--stone); font-variant-numeric: tabular-nums; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(330px, 100%), 1fr)); gap: 16px; }
.card { background: var(--stone); border: 2px solid var(--edge); padding: 14px; display: grid; gap: 8px; min-width: 0; align-content: start; }
.card.pass { border-color: color-mix(in srgb, var(--pass) 45%, var(--edge)); }
.card header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
h2 { font-family: var(--display); font-weight: 500; font-size: 1.15rem; margin: 0; text-transform: capitalize; }
.chip { font-family: var(--display); font-size: .8rem; padding: 2px 8px; border: 1px solid currentColor; letter-spacing: .04em; white-space: nowrap; }
.chip.pass { color: var(--pass); } .chip.redo { color: var(--fail); } .chip.pending { color: var(--wait); } .chip.parked { color: var(--park); }
.body { margin: 0; color: var(--dim); font-size: .9rem; }
.pair { display: flex; gap: 12px; justify-content: center; }
figure { margin: 0; display: grid; justify-items: center; gap: 4px; }
figcaption { font-size: .75rem; color: var(--dim); font-family: var(--display); }
.still { width: 128px; height: 128px; image-rendering: pixelated; background-color: var(--well); }
.loop { background-repeat: no-repeat; background-size: 800% 100%; background-color: var(--well); image-rendering: pixelated; animation: walk .889s steps(8) infinite; }
.loop.big { width: 128px; height: 128px; }
.mini .loop { width: 64px; height: 64px; }
@keyframes walk { from { background-position: 0% 0; } to { background-position: 114.2857% 0; } }
@media (prefers-reduced-motion: reduce) { .loop { animation-duration: 3s; } }
.tries { list-style: none; margin: 0; padding: 8px 0 0; display: grid; gap: 8px; border-top: 1px solid var(--edge); }
.tries li { display: grid; grid-template-columns: 64px 1fr; gap: 10px; font-size: .82rem; min-width: 0; }
.tries li > div { min-width: 0; overflow-wrap: anywhere; }
.tries small { color: var(--dim); }
.v { font-family: var(--display); font-weight: 500; } .v.pass { color: var(--pass); } .v.fail { color: var(--fail); } .v.pending { color: var(--wait); }
.park { margin: 0; color: var(--park); font-size: .85rem; }
</style>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lora:wght@400;600&family=Pixelify+Sans:wght@500;600&display=swap">
<main>
  <h1>Creature walks, December</h1>
  <p class="lede">The 27 creatures that had no walk. Each card shows the still beside its loop at about the game's 9 frames a second, then every try with the independent reviewer's verdict. A fresh reviewer checked each batch against five points: same creature, size holds, loop closes, motion suits the body, clean background.</p>
  <div class="tally"><span>${count("pass")} passed</span><span>${count("pending")} being checked</span><span>${count("redo")} redoing</span><span>${count("parked")} parked</span><span>${jobs.filter((j) => /^[0-9a-f]{8}-/.test(j[2])).length} generations</span></div>
  <div class="grid">${rows.map(card).join("\n")}</div>
</main>`;
fs.writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2), "MB");
