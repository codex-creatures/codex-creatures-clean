// @vitest-environment happy-dom
// The attack effects in a fight (components/BattleFx.tsx): each step shows its move's effect on the right
// creature, a move with a second effect plays them one after the other, and a step lasts as long as its show.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import BattleFx, { type FxShow } from "@/components/BattleFx";
import { fxMs, moveFx, moveFxMs } from "@/lib/fx/moveFx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Stage({ show }: { show: FxShow | null }) {
  const ref = useRef<HTMLDivElement | null>(null);
  return (
    <div ref={ref}>
      <div data-fx-spot="A0" />
      <div data-fx-spot="B0" />
      <BattleFx show={show} stage={ref} />
    </div>
  );
}

let root: Root, host: HTMLDivElement;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

// The effect sheets showing now.
const sheets = () => [...host.querySelectorAll<HTMLElement>("div")].map((d) => d.style.backgroundImage).filter((b) => b.includes("/sprites/fx/"));
// (In steps a frame long, as a browser would: React draws between them.)
const at = (ms: number) => { for (let t = 0; t < ms; t += 16) act(() => { vi.advanceTimersByTime(16); }); };

describe("attack effects in a fight", () => {
  it("shows the move's effect, tinted, and is gone when it's over", () => {
    act(() => root.render(<Stage show={{ id: 1, side: "A", attacker: 0, target: 0, move: "Labrys Cleave", style: "melee" }} />));
    at(100);
    expect(sheets().some((b) => b.includes("/sprites/fx/slash/"))).toBe(true);
    at(fxMs("slash") + 200);
    expect(sheets()).toEqual([]);
  });

  it("a move with a second effect plays them one after the other (Vampiric Bite, then its drain)", () => {
    act(() => root.render(<Stage show={{ id: 1, side: "B", attacker: 0, target: 0, move: "Vampiric Bite", style: "melee" }} />));
    at(100);
    expect(sheets().some((b) => b.includes("/bite/"))).toBe(true);
    expect(sheets().some((b) => b.includes("/drain/"))).toBe(false);
    at(fxMs("bite") + 100);
    expect(sheets().some((b) => b.includes("/drain/"))).toBe(true);
    expect(sheets().some((b) => b.includes("/bite/"))).toBe(false);
  });

  it("a shot flies first, then hits", () => {
    act(() => root.render(<Stage show={{ id: 1, side: "A", attacker: 0, target: 0, move: "Shot", style: "ranged" }} />));
    at(120);
    expect(sheets().some((b) => b.includes("blaster_bolt"))).toBe(true);
    expect(sheets().some((b) => b.includes("hit_star"))).toBe(false);
    at(400);
    expect(sheets().some((b) => b.includes("hit_star"))).toBe(true);
  });

  it("each step is as long as its move's whole show", () => {
    expect(moveFxMs(moveFx({ name: "Vampiric Bite", type: "melee" }))).toBe(fxMs("bite") + fxMs("drain"));
  });
});
