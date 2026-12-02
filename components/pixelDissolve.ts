// components/pixelDissolve.ts
// The pixel dissolve into a fight (the user, 2026-12-02: "some kind of fading transition into the battle";
// tried in a lab, kept when the rest of it was shelved): as a walked room's foes reach you, the dungeon breaks
// into a grid of black squares, each going black at its own moment (foes.ts FADE_TIME), the way old dungeon
// crawlers went into their fights, and the battle comes up out of them (DISSOLVE_IN). Drawn on a small
// canvas, one canvas pixel a square, blown up sharp by CSS (image-rendering: pixelated).

export const DISSOLVE_ACROSS = 14; // 🧪 squares across the screen (down: as many as fit, square)
export const DISSOLVE_IN = 0.4;    // 🧪 seconds the battle takes to come up out of the squares

// Each square's moment, 0 to 1: scattered, but the same every time (a hash of its place).
function moment(i: number): number {
  let h = Math.imul(i + 1, 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// The canvas at `p` (0: clear, 1: all black). Redrawn only when p has moved.
export function paintDissolve(canvas: HTMLCanvasElement, p: number) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const across = DISSOLVE_ACROSS, down = Math.max(1, Math.round((across * h) / w));
  const key = `${across}x${down}:${p.toFixed(3)}`;
  if (canvas.dataset.drawn === key) return;
  canvas.dataset.drawn = key;
  if (canvas.width !== across || canvas.height !== down) { canvas.width = across; canvas.height = down; }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, across, down);
  if (p <= 0) return;
  ctx.fillStyle = "#000";
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) if (moment(y * across + x) < p) ctx.fillRect(x, y, 1, 1);
}
