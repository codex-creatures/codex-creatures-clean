// Copies each passed walk's chosen try into the game (public/sprites/creatures/walk/<id>.png) and prints its
// CREATURE_WALKS entry ([x, y]: where the still sits in each frame, from sources.json). node art/walks-2026-12/wire.mjs
import fs from "node:fs";
const dir = "art/walks-2026-12";
const tsv = (f) => fs.readFileSync(`${dir}/${f}`, "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split("\t"));
const sources = JSON.parse(fs.readFileSync(`${dir}/sources.json`, "utf8"));
// Tries drawn higher in the frame than the still was padded (steady.mjs lift): the still sits that much higher.
const LIFT = { "skinwing:6": 4 };
const chosen = {};
for (const [id, t, v] of tsv("verdicts.tsv")) if (v === "PASS") chosen[id] = t; // the last passed try wins
// The Mythiclaw's prance gave way to a walk on all fours (the user, 2026-12-20: art/mythiclaw-rear-2026-12).
delete chosen.dire_wolf;
for (const [id, t] of Object.entries(chosen)) fs.copyFileSync(`${dir}/${id}/t${t}.png`, `public/sprites/creatures/walk/${id}.png`);
fs.writeFileSync(`${dir}/chosen.json`, JSON.stringify(chosen, null, 1));
console.log(Object.keys(chosen).sort().map((id) => `${id}: [${sources[id].x}, ${sources[id].y - (LIFT[`${id}:${chosen[id]}`] ?? 0)}]`).join(", "));
