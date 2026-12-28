// @vitest-environment happy-dom
// The Trials (docs/design/trials.md) played on their screen, in a pretend browser: the Labyrinth's page on /trials
// (app/dungeon/page.tsx), with the walk and the battle stood in for as tests/dungeonPage.test.tsx does (a fight is won or
// lost at once, the real battle state, so the Trials' own handling of it runs for real). Checked as it goes, not pinned.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SAVE_KEY } from "@/lib/save";
import { CREATURE_TEMPLATES } from "@/lib/creatures/creatureData";
import { makeCreatureDrop } from "@/lib/creatures/summon";
import { loadDungeon, runPosition, type DungeonRun } from "@/lib/dungeon/run";
import { createBattle } from "@/lib/combat/battle";
import { loadTrials } from "@/lib/trials/progress";
import { CHAPTERS } from "@/lib/trials/chapters";
import { containerId, trialOf } from "@/lib/trials/stage";

const push = vi.fn(), replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace, back: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/trials" }));
vi.mock("@/components/WalkParts", () => ({ WalkFirstMap: () => <div />, WalkMap: () => <div /> }));
const walkProps: { last: Record<string, unknown> | null } = { last: null };
vi.mock("@/components/WalkView3D", () => ({ default: (p: Record<string, unknown>) => { walkProps.last = p; return <div data-stub="walk" />; } }));
const outcome = { next: "A" as "A" | "B" };
vi.mock("@/components/BattleScreen", async (orig) => {
  const real = await orig<typeof import("@/components/BattleScreen")>();
  type Match = import("@/components/BattleScreen").Match;
  return {
    ...real,
    BattleView: ({ finishedActions }: { finishedActions?: React.ReactNode }) => <div data-stub="battle">{finishedActions}</div>,
    usePlayableBattle: (onChange: (m: Match) => void) => {
      const [match, setMatch] = useState<Match | null>(null);
      return {
        match, view: null,
        start: (teams: Match["teams"], info: Match["info"], level: string, opts: { startHp?: number[] } = {}) => {
          const state = createBattle(teams.A, teams.B, { A: opts.startHp });
          const loser = outcome.next === "A" ? "B" : "A";
          // (A loss: a hit from the foe first, so the defeat screen has something to say.)
          if (loser === "A") state.log.push({ type: "attack", side: "B", attacker: teams.B[0].name, target: teams.A[0].name, skill: teams.B[0].skills[1] ?? teams.B[0].skills[0], damage: 40, precise: false, missed: false, crippled: false, targetHpAfter: 0, attackerEnergyAfter: 0, streak: undefined as never, defenceIgnored: 0 });
          state.sides[loser].team.forEach((f) => { f.hp = 0; });
          state.winner = outcome.next;
          const m = { state, info, teams, level } as unknown as Match;
          setMatch(m); onChange(m);
        },
        resume: (m: Match) => setMatch(m),
        clear: () => setMatch(null),
      };
    },
  };
});
const access = vi.hoisted(() => ({ is: "yes" as "yes" | "no" | "checking" }));
vi.mock("@/hooks/useTrialsAccess", () => ({ useTrialsAccess: () => access.is }));

let root: Root | null = null, host: HTMLElement | null = null;
async function mount(path = "@/app/trials/page") {
  const Page = (await import(/* @vite-ignore */ path)).default;
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<Page />); });
  await settle();
}
async function unmount() { await act(async () => root?.unmount()); host?.remove(); root = null; }
const settle = async () => { for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const text = () => (document.body.textContent ?? "").replace(/\s+/g, " ").trim();
const buttons = () => [...document.querySelectorAll("button")] as HTMLButtonElement[];
const find = (label: string | RegExp) => buttons().find((b) => !b.disabled && (typeof label === "string" ? (b.textContent ?? "").includes(label) : label.test(b.textContent ?? "")));
async function tap(label: string | RegExp | HTMLElement) {
  const b = typeof label === "object" && "click" in label ? label : find(label);
  if (!b) throw new Error(`no button "${String(label)}" on screen: ${text().slice(0, 400)}`);
  await act(async () => { b.click(); }); await settle();
}
const save = () => JSON.parse(localStorage.getItem(SAVE_KEY)!);
const run = () => loadDungeon().run!;
const props = () => walkProps.last as unknown as { onSpotted: (id: string, st: object) => void; onObject: (id: string, st: object) => void; onEnter: (id: string, st: object) => void; onShelf: (id: string, st: object) => void };
const st = () => { const w = run().walk!; return { at: w.at, room: w.room, line: w.line }; };
// A room's fight: seen by its foes, then over (won or lost as `outcome` says).
async function fight(room: string, win = true) {
  outcome.next = win ? "A" : "B";
  await act(async () => { props().onSpotted(room, st()); }); await settle();
  await tap(/Collect your reward|Everything goes dark/);
}
// A dungeon's card in the hall ("1 · …", "2 · …").
// (A dungeon's medallion in the hall, by its place in the chapter.)
const card = (n: number) => buttons().find((b) => b.getAttribute("aria-label") === CHAPTERS[0].dungeons[n - 1].name)!;
const pickTeam = async (n = 3) => { for (const b of [...document.querySelectorAll(".party-panel button")].slice(0, n) as HTMLButtonElement[]) await tap(b); };

const [QUARRY, OUTPOST, CRYPT] = CHAPTERS[0].dungeons;
beforeEach(() => {
  localStorage.clear(); push.mockClear(); replace.mockClear(); access.is = "yes"; outcome.next = "A";
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.history.pushState({}, "", "/trials");
  const commons = CREATURE_TEMPLATES.filter((t) => t.rarity === "common").slice(0, 4);
  const inventory = commons.map((t) => ({ ...makeCreatureDrop(t, "creature", ""), level: 8, xp: 0 }));
  localStorage.setItem(SAVE_KEY, JSON.stringify({ gold: 500, inventory, quest: { stage: "done" } }));
});
afterEach(async () => { await unmount(); window.history.pushState({}, "", "/"); });

describe("the Trials, on their screen", () => {
  it("the quarry: a guard's chest once, a loss and a retry from the checkpoint, the guardian, the reward handed over once", async () => {
    await mount();
    expect(text()).toContain("The Hollow Below");
    expect(text()).toContain("every bell in the old chapel rang");
    await pickTeam();
    await tap(/Enter the Abandoned Quarry/);
    expect(trialOf(run())).toMatchObject({ dungeon: QUARRY.id, stage: QUARRY.stages[0].id });
    expect(text()).toContain("The quarry's yard");
    expect(save().labyrinth).toBeUndefined(); // (the Labyrinth's own field, never touched)
    const xp = () => save().inventory.slice(0, 3).map((d: { xp: number }) => d.xp);
    await fight("cut");
    expect(run().walk!.rooms.cut ?? run().current).toBeTruthy();
    expect(xp()).toEqual([0, 0, 0]); // (no XP in the Trials)
    // The breach's guard, beaten: its chest, opened once, ever.
    await fight("breach");
    expect(run().current).toMatchObject({ done: true, container: "chest", opened: false });
    await act(async () => { props().onObject("breach", st()); }); await settle();
    expect(loadTrials().opened).toContain(containerId(QUARRY.stages[0].id, "breach"));
    await tap("Take all");
    expect(loadDungeon().meta.bag.filter((e) => e === "lesser")).toHaveLength(2);
    // Lost in the gallery: the defeat screen says what hurt, then a retry from the stage's entrance.
    await fight("gallery", false);
    expect(text()).toContain("Your team falls");
    expect(text()).toContain("What hurt you most");
    expect(text()).toContain("Frost Armour");
    await tap("Try again");
    expect(run().status).toBe("exploring");
    expect(run().hp).toEqual(Object.fromEntries(run().party.map((id) => [id, 1])));
    expect(run().walk!.rooms.breach).toMatchObject({ done: true, opened: true });
    expect(run().walk!.rooms.cut.done).toBe(false); // (its fights are back)
    expect(loadDungeon().meta.bag.filter((e) => e === "lesser")).toHaveLength(2); // (what you took stays taken)
    // Through to the foreman, and his chest: the dungeon's reward.
    await fight("cut");
    await fight("gallery");
    await fight("station");
    expect(text()).toContain("Claim your reward");
    await tap("🏆 Claim your reward");
    const t = loadTrials();
    expect(t.cleared).toEqual([QUARRY.id]);
    expect(t.expedition).toBeNull();
    expect(save().trialRun.run).toBeNull();
    // The bag's finds came home; the reward waits till it's taken.
    expect(save().inventory.filter((d: { potion?: string }) => d.potion === "lesser")).toHaveLength(2);
    const reward = t.rewards[0];
    expect(reward.drops).toHaveLength(2);
    await tap(/A reward waits/);
    await tap("Take it all");
    await settle();
    const ids = new Set(save().inventory.map((d: { id: string }) => d.id));
    expect(reward.drops.every((d) => ids.has(d.id))).toBe(true);
    expect(loadTrials().rewards[0].delivered).toBe(true);
    expect(text()).not.toContain("A reward waits");
    // The outpost is open now (and picked); the quarry plays again for practice.
    expect(text()).toContain("Enter the Bandit Outpost");
    await tap(card(1));
    expect(text()).toContain("Play again");
    expect(save().labyrinth).toBeUndefined();
  }, 60_000);

  it("leaving or reloading is never giving up: Resume; a changed loadout is put back first", async () => {
    const s = save();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, trials: { cleared: [QUARRY.id], opened: [], seen: [], rewards: [], expedition: null } }));
    await mount();
    await tap(card(2)); // (the outpost's card)
    await pickTeam();
    await tap(/Enter the Bandit Outpost/);
    await fight("yard");
    await unmount(); await mount();
    expect(text()).toContain("Resume");
    expect(text()).toContain("Stage 1 of 1: The Bandit Outpost");
    // Moves changed at home since: Resume waits till they're put back.
    const team = loadTrials().expedition!.team;
    const g = save();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...g, equipment: { ...(g.equipment ?? {}), [team[0]]: { moves: ["Strike"] } } }));
    await unmount(); await mount();
    expect(text()).toContain("gear or moves have changed");
    expect(find(/Resume/)).toBeUndefined();
    await tap("Put it back");
    expect(find(/Resume/)).toBeDefined();
    await tap(/Resume/);
    expect(runPosition(run())).not.toBe("hall");
    expect(run().walk!.rooms.yard?.done ?? (run().current?.done && runPosition(run()) === "yard")).toBe(true);
  }, 60_000);

  it("the crypt: asked first, then down a stage with the health carried, its fire, its checkpoint before it", async () => {
    const s = save();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, trials: { cleared: [QUARRY.id, OUTPOST.id], opened: [], seen: [], rewards: [], expedition: null } }));
    await mount();
    await tap(card(3));
    await pickTeam();
    await tap(/Enter the Crypt of the Fallen/);
    expect(text()).toContain("3 stages, one after another");
    await tap("Go in");
    await fight("ossuary");
    await fight("vigil");
    // Hurt before the Keeper: carried down.
    const hurt = run().party[0];
    await fight("keeper");
    const before = { ...run().hp, [hurt]: 0.4 };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...save(), trialRun: { ...save().trialRun, run: { ...save().trialRun.run, hp: before } } }));
    await unmount(); await mount();
    await tap(/Resume/);
    await tap("⬇️ Go down");
    expect(trialOf(run())!.stage).toBe(CRYPT.stages[1].id);
    expect(run().hp[hurt]).toBe(0.4);
    expect(loadTrials().expedition!.entryHp[hurt]).toBe(0.4);
    expect(run().walk!.fires).toHaveLength(1);
    expect(text()).toContain("old campfire");
  }, 60_000);

  it("nobody but the Testing account gets in: sent home", async () => {
    access.is = "no";
    await mount();
    expect(replace).toHaveBeenCalledWith("/");
    expect(text()).not.toContain("The Hollow Below");
  });
});

void ({} as DungeonRun);
