// @vitest-environment happy-dom
// The Soul Altar (app/altar/page.tsx) in a pretend browser: Ascend by tapping
// creatures into the slots, the ritual run with the real game state, and
// what's saved afterwards. (The whirlwind is stood in for.)
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SAVE_KEY } from "@/lib/save";
import { CREATURE_BY_ID } from "@/lib/creatures/creatureData";
import { makeCreatureDrop } from "@/lib/creatures/summon";
import type { CreatureOrItemDrop } from "@/lib/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/altar" }));
vi.mock("@/components/SummonShow", () => ({
  default: ({ result, onDone, words }: { result: CreatureOrItemDrop; onDone: () => void; words?: { done: string } }) =>
    <div data-stub="show"><span>{words?.done ?? `${result.name} summoned!`}</span><button onClick={onDone}>Carry on</button></div>,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
const wolf = (level: number, extra: Partial<CreatureOrItemDrop> = {}): CreatureOrItemDrop =>
  ({ ...makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "creature", "x"), level, ...extra });
const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY)!) as { inventory: CreatureOrItemDrop[]; equipment: Record<string, { weaponId?: string }> };
const button = (text: string | RegExp) => [...host.querySelectorAll("button")].find((b) => (typeof text === "string" ? b.textContent?.includes(text) : text.test(b.textContent ?? "")));
const tap = async (el: Element | null | undefined) => { expect(el).toBeTruthy(); await act(async () => { (el as HTMLElement).click(); }); };
const tileOf = (c: CreatureOrItemDrop) => host.querySelector(`button[aria-label^="${c.name}, Lv ${c.level}"]`);
// The inspect panel's button (not a circle slot, whose empty ring says the same word).
const action = (label: string) => [...host.querySelectorAll("button:not([data-slot])")].find((b) => b.textContent?.trim() === label);
const raise = async (c: CreatureOrItemDrop) => { await tap(tileOf(c)); await tap(action("Raise")); };
const offer = async (c: CreatureOrItemDrop) => { await tap(tileOf(c)); await tap(action("Offer")); };

// The altar works once the Encampment's chief is beaten (lib/dungeon/run.ts altarMended).
const MENDED = { labyrinth: { meta: { campClears: 1, clears: 0 }, run: null } };

async function open(inventory: CreatureOrItemDrop[], equipment: Record<string, unknown> = {}) {
  localStorage.clear();
  localStorage.setItem(SAVE_KEY, JSON.stringify({ inventory, equipment, gold: 100, caged: [], ...MENDED }));
  const Page = (await import("@/app/altar/page")).default;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<Page />); });
  await tap(host.querySelector('button[aria-label^="Ascend:"]'));
}

describe("the Soul Altar's Ascend", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it("raises one Moss Wolf with four more, and gives back the others' gear", async () => {
    // (The game's rules, the New stats, as GameScreen sets them round every page.)
    (await import("@/lib/combat/engine")).setCombatRules((await import("@/lib/combat/statModel")).STAT_MODEL_RULES);
    const sword = { id: "sword1", barcode: "", dropType: "item" as const, itemCategory: "weapon" as const, itemKey: "sword" as never, rarity: "common" as const, roll: 0, name: "Sword", stats: { melee: 5 }, createdAt: "" };
    const kept = wolf(9), rest = [wolf(5), wolf(6), wolf(7), wolf(8)], low = wolf(4);
    await open([kept, ...rest, low, sword as unknown as CreatureOrItemDrop], { [rest[0].id]: { weaponId: "sword1" } });

    // Too low to take part: greyed, with why.
    expect(tileOf(low)?.textContent).toContain("Needs Lv 5");
    await raise(kept);
    expect(button(/Needs 4 more/)).toBeTruthy();
    // What it becomes, in the stats fights use (the New stats): its HP and its stats' total, each with its rise.
    expect(host.textContent).toMatch(/Lv 9: ❤️ \d+ \+\d+ · stats \d+ \+\d+/);
    for (const c of rest) await offer(c);
    const go = button("Ascend to uncommon");
    expect(go?.hasAttribute("disabled")).toBe(false);
    await tap(go);
    expect(host.textContent).toContain("Moss Wolf ascends!");

    const s = saved();
    const ids = s.inventory.map((d) => d.id);
    expect(ids).toContain(kept.id);
    for (const c of rest) expect(ids).not.toContain(c.id);
    expect(ids).toContain(low.id);
    expect(ids).toContain("sword1");                 // the gear stays yours…
    expect(s.equipment[rest[0].id]).toBeUndefined(); // …off the one given up
    expect(s.inventory.find((d) => d.id === kept.id)).toMatchObject({ ascended: 1, rarity: "uncommon", level: 9 });

    // After the show: back at the altar, the raised one still up top, now needing 2 Uncommons.
    await tap(button("Carry on"));
    expect(button(/Needs 2 more/)).toBeTruthy();
  });

  it("asks before giving up a soul stone", async () => {
    const kept = wolf(5), rest = [wolf(6, { soulStone: "trickster" as never }), wolf(7), wolf(8), wolf(9)];
    await open([kept, ...rest]);
    await raise(kept);
    for (const c of rest) await offer(c);
    await tap(button("Ascend to uncommon"));
    expect(host.querySelector('[role="dialog"][aria-label="Give these up?"]')).toBeTruthy();
    await tap(button("Keep them"));
    expect(saved().inventory.every((d) => !d.ascended)).toBe(true);
    await tap(button("Ascend to uncommon"));
    await tap(button("Give them up"));
    expect(saved().inventory.find((d) => d.id === kept.id)?.ascended).toBe(1);
  });

  it("shows what a creature carries, and takes one back out of the circle", async () => {
    const kept = wolf(5), rest = [wolf(6, { soulStone: "trickster" as never }), wolf(7)];
    await open([kept, ...rest]);
    await raise(kept);
    await offer(rest[0]);
    expect(button(/Needs 4 more/)).toBeTruthy();
    expect(host.textContent).toContain("Trickster");      // its soul stone, in the inspect panel
    expect(host.textContent).toContain("Birth rolls");
    expect(tileOf(rest[0])?.textContent).toContain("In the circle");
    await tap(host.querySelector(`[data-slot="0"]`)!);   // a slot: inspect what's in it…
    await tap(action("Take out"));                       // …and take it out
    expect(tileOf(rest[0])?.textContent).toContain("Lv 6");
    await tap(button("Clear"));
    expect(button("Choose one to raise")).toBeTruthy();
  });
});

describe("the Soul Altar's Summon", () => {
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const mount = async (inventory: CreatureOrItemDrop[], url = "/altar") => {
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ inventory, equipment: {}, gold: 0, caged: [], ...MENDED }));
    window.history.replaceState(null, "", url);
    const Page = (await import("@/app/altar/page")).default;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<Page />); });
    window.history.replaceState(null, "", "/altar");
  };
  const cardTile = (c: CreatureOrItemDrop) => host.querySelector(`button[data-card="${c.id}"]`) as HTMLButtonElement | null;
  const tiles = () => [...host.querySelectorAll("button[data-card]")];

  // The user, 2026-12-21: nothing's picked as it opens; you look through your cards first.
  it("opens on an empty circle over every card; looking at one commits to nothing; 3 placed summon a fresh one", async () => {
    const wolves = [1, 2, 3].map(() => makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "card", "x"));
    const bat = makeCreatureDrop(CREATURE_BY_ID.cave_bat, "card", "y");
    await mount([...wolves, bat]);
    await tap(host.querySelector('button[aria-label^="Spirit Summon:"]'));
    expect(tiles()).toHaveLength(4);
    expect(button(/Place 3 cards/)?.hasAttribute("disabled")).toBe(true);
    await tap(tiles()[0]);                          // a look…
    expect(host.textContent).toContain("Birth rolls");
    expect(button(/Place 3 cards/)).toBeTruthy();   // …places nothing
    for (const w of wolves) { await tap(cardTile(w)); await tap(action("Place")); }
    const go = button("Summon a fresh Moss Wolf");
    expect(go?.hasAttribute("disabled")).toBe(false);
    await tap(go);
    expect(host.textContent).toContain("Moss Wolf summoned!");
    const inv = saved().inventory;
    expect(inv.filter((d) => d.dropType === "card").map((d) => d.id)).toEqual([bat.id]);
    expect(inv.filter((d) => d.dropType === "creature")).toHaveLength(1);
    await tap(button("Carry on"));
    expect(button(/Place 3 cards/)).toBeTruthy();
  });

  it("keeps a ★ card's creature exactly, and another kind's card swaps the circle over", async () => {
    const wolves = [1, 2, 3].map(() => makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "card", "x"));
    const other = makeCreatureDrop(CREATURE_BY_ID.ironhide, "card", "y");
    await mount([...wolves, other]);
    await tap(host.querySelector('button[aria-label^="Spirit Summon:"]'));
    await tap(cardTile(other)); await tap(action("Place"));
    expect(button(/Needs 2 more/)).toBeTruthy();
    await tap(cardTile(wolves[0]));
    expect(cardTile(wolves[0])?.style.opacity).toBe("0.42"); // another kind's in
    await tap(action("Swap"));
    for (const w of wolves.slice(1)) { await tap(cardTile(w)); await tap(action("Place")); }
    await tap(host.querySelector('[data-slot="1"]'));      // the second card…
    await tap(action("☆ Keep"));                            // …kept
    await tap(button("Summon this Moss Wolf"));
    const made = saved().inventory.find((d) => d.dropType === "creature")!;
    expect(made.proficiency).toEqual(wolves[1].proficiency);
    expect(saved().inventory.filter((d) => d.dropType === "card").map((d) => d.id)).toEqual([other.id]);
  });

  // A card's Summon button elsewhere comes here with that creature's first 3 cards in the circle.
  it("opens with a creature's cards in the circle from /altar?summon=, and swaps a card", async () => {
    const cards = [1, 2, 3, 4].map(() => makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "card", "x"));
    await mount(cards, "/altar?summon=moss_wolf");
    expect(host.querySelectorAll('button[aria-label="Moss Wolf card in the circle"]')).toHaveLength(3);
    await tap(host.querySelector('[data-slot="1"]'));
    await tap(action("Take out"));                          // take the 2nd out…
    expect(button(/Needs 1 more/)?.hasAttribute("disabled")).toBe(true);
    await tap(cardTile(cards[3])); await tap(action("Place")); // …and the 4th in
    await tap(button("Summon a fresh Moss Wolf"));
    expect(saved().inventory.filter((d) => d.dropType === "card").map((d) => d.id)).toEqual([cards[1].id]);
  });
  // The user, 2026-12-21: the altar's two choices flashed up before the circle.
  it("goes to the circle without the altar's two choices ever showing", async () => {
    const cards = [1, 2, 3].map(() => makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "card", "x"));
    // (Every element put on the page on the way, checked for the choices.)
    let seen = false;
    const look = (n: Node) => { if (n instanceof Element && (n.matches("button.altar-choice") || n.querySelector("button.altar-choice"))) seen = true; };
    const append = Node.prototype.appendChild, insert = Node.prototype.insertBefore;
    Node.prototype.appendChild = function <T extends Node>(this: Node, n: T) { look(n); return append.call(this, n) as T; };
    Node.prototype.insertBefore = function <T extends Node>(this: Node, n: T, ref: Node | null) { look(n); return insert.call(this, n, ref) as T; };
    try { await mount(cards, "/altar?summon=moss_wolf"); } finally { Node.prototype.appendChild = append; Node.prototype.insertBefore = insert; }
    expect(host.querySelectorAll('button[aria-label="Moss Wolf card in the circle"]')).toHaveLength(3);
    expect(seen).toBe(false);
  });

  // A card tapped in the Pit or the Storehouse (&card=): in the circle, and in view.
  it("opens with the tapped card in the circle and in view", async () => {
    const cards = [1, 2, 3, 4].map(() => makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "card", "x"));
    await mount(cards, `/altar?summon=moss_wolf&card=${cards[3].id}`);
    expect(host.querySelector(`button[data-card="${cards[3].id}"]`)?.getAttribute("aria-label")).toContain("in the circle");
    expect(action("☆ Keep")).toBeTruthy();                  // the inspect panel's on it
    expect(host.querySelector(`button[data-card="${cards[2].id}"]`)?.getAttribute("aria-label")).not.toContain("in the circle");
  });
});

describe("the Soul Altar, broken (the user, 2026-11-20)", () => {
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  it("before the Encampment's chief is beaten: no summoning, no ascending", async () => {
    vi.resetModules();
    const cards = [1, 2, 3].map(() => makeCreatureDrop(CREATURE_BY_ID.moss_wolf, "card", "x"));
    localStorage.clear();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ inventory: cards, equipment: {}, gold: 0, caged: [] }));
    const Page = (await import("@/app/altar/page")).default;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<Page />); });
    expect(host.textContent).toContain("The altar is cracked and cold");
    const choices = [...host.querySelectorAll("button.altar-choice")] as HTMLButtonElement[];
    expect(choices.length).toBe(2);
    expect(choices.every((b) => b.disabled)).toBe(true);
  });
});
