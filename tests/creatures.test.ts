import { describe, it, expect } from "vitest";
import { slowIt } from "./slow";
import { CREATURE_TEMPLATES, CREATURE_BY_ID, CREATURES_BY_RARITY, KLUTZ, LEARNABLE_MOVES, MOVE_SLOTS, RACES, defaultMoveNames } from "../lib/creatures/creatureData";
import { rollProficiency, rollProficiencyOld, rollMoves, rollSpread, RARE_MOVE_CHANCE, BORN_MOVES, ROLL_CAP } from "../lib/creatures/creatureRoll";
import { creatureOrCard, makeCreatureDrop, summonFromCards, REAL_CREATURE_CHANCE } from "../lib/creatures/summon";
import { pickCreatureId } from "../lib/items/gameHelpers";
import { CREATURE_SPRITES, BACK_SPRITES, fightSprite, creatureArtSrc, CREATURE_WALKS, WALK_FRAME, WALK_STILLS, CREATURE_OPENINGS } from "../lib/sprites/creatures";
import { openingFrame, OPEN_HOLD, OPEN_FPS } from "../components/BattleScreen";
import { readFileSync } from "node:fs";
import { SPECIES_RACES } from "../lib/creatures/racesV2";
import { artFor, flipToFace } from "../lib/sprites/art";

const sum = (p: Record<string, number>) => Object.values(p).reduce((a, b) => a + b, 0);

describe("creature % rolls (the user, 2026-12-18)", () => {
  it("1–3 rolls (a third each), each 3% or 5% up on one stat and as much down on another, no stat more than ROLL_CAP from its species, none below 0", () => {
    const counts = [0, 0, 0, 0, 0, 0, 0], sizes = new Map<number, number>(), uneven: string[] = [];
    for (const c of CREATURE_TEMPLATES.slice(0, 20)) for (let i = 0; i < 300; i++) {
      const p = rollProficiency(c.proficiency), keys = Object.keys(c.proficiency) as (keyof typeof p)[];
      const moved = keys.filter((k) => p[k] !== c.proficiency[k]);
      counts[moved.length]++;
      // (Every + has its − of the same size: the user, 2026-12-21.)
      if (sum(p) !== sum(c.proficiency)) uneven.push(c.id);
      for (const k of keys) {
        const d = Math.abs(p[k] - c.proficiency[k]);
        expect(d).toBeLessThanOrEqual(ROLL_CAP); expect(p[k]).toBeGreaterThanOrEqual(0);
        if (d) sizes.set(d, (sizes.get(d) ?? 0) + 1);
      }
    }
    // (Mostly single moves of 3 or 5; two rolls on one stat give 6, 8, 10 or cancel out.)
    expect(sizes.get(3)! + sizes.get(5)!).toBeGreaterThan(0.6 * [...sizes.values()].reduce((a, b) => a + b, 0));
    expect(uneven).toEqual([]);
    expect(counts[1]).toBe(0); expect(counts[2]).toBeGreaterThan(counts[6]); expect(counts[6]).toBeGreaterThan(0);
  });

  it("the old roll (the Labyrinth's foes) still varies more for rarer creatures", () => {
    const spread = (id: string) => rollSpread(CREATURE_BY_ID[id].proficiency);
    expect(spread("moss_wolf")).toBe(2);
    expect(spread("ironhide")).toBeGreaterThan(spread("dustwraith"));
    expect(spread("dustwraith")).toBeGreaterThan(spread("moss_wolf"));
  });

  slowIt("the old roll keeps the same total, stays within the spread for the species, and never goes negative", () => {
    for (const c of CREATURE_TEMPLATES) {
      for (let i = 0; i < 300; i++) {
        const p = rollProficiencyOld(c.proficiency);
        expect(sum(p)).toBe(sum(c.proficiency));
        for (const k of Object.keys(p) as (keyof typeof p)[]) {
          expect(Math.abs(p[k] - c.proficiency[k])).toBeLessThanOrEqual(rollSpread(c.proficiency));
          expect(p[k]).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("starting moves: its 3, and now and then a rare (learnable) move in the empty 4th slot, never in place of one", () => {
    const rare = new Set(LEARNABLE_MOVES.map((m) => m.name));
    let rareSeen = 0;
    // (Not the species born knowing a signature move, BORN_MOVES: the Labyrinth Sprite's Mirage, in mythiclawMoves.test.ts.)
    const rolled = CREATURE_TEMPLATES.filter((c) => !BORN_MOVES[c.id]);
    for (const c of rolled) {
      for (let i = 0; i < 200; i++) {
        const moves = rollMoves(c);
        expect(moves.slice(0, 3)).toEqual(defaultMoveNames(c));
        expect(moves.length).toBeLessThanOrEqual(MOVE_SLOTS);
        expect(new Set(moves).size).toBe(moves.length);
        if (moves.length === MOVE_SLOTS) { expect(rare.has(moves[3])).toBe(true); rareSeen++; }
      }
    }
    const share = rareSeen / (rolled.length * 200);
    expect(share).toBeGreaterThan(RARE_MOVE_CHANCE - 0.03);
    expect(share).toBeLessThan(RARE_MOVE_CHANCE + 0.03);
  });
});

describe("cards and summoning", () => {
  const t = CREATURE_BY_ID.dire_wolf;
  const cards = () => [0, 1, 2].map(() => makeCreatureDrop(t, "card", "123456"));

  it("about 10% of creature barcodes give the real creature, the rest a card", () => {
    let real = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) if (creatureOrCard(t, "123456").dropType === "creature") real++;
    expect(real / N).toBeGreaterThan(REAL_CREATURE_CHANCE - 0.01);
    expect(real / N).toBeLessThan(REAL_CREATURE_CHANCE + 0.01);
  });

  it("'choose' summons exactly the kept card — same %s and moves, no new roll", () => {
    const cs = cards();
    const made = summonFromCards(cs, cs[1].id);
    expect(made.dropType).toBe("creature");
    expect(made.proficiency).toEqual(cs[1].proficiency);
    expect(made.moves).toEqual(cs[1].moves);
  });

  it("'random' summons a fresh roll of the same creature", () => {
    const made = summonFromCards(cards(), null);
    expect(made.creatureId).toBe("dire_wolf");
    // (A fresh roll: within ROLL_CAP of the species on every stat; since 2026-12-18 the total can move too.)
    const p = made.proficiency!;
    expect((Object.keys(t.proficiency) as (keyof typeof p)[]).every((k) => Math.abs(p[k] - t.proficiency[k]) <= ROLL_CAP)).toBe(true);
  });

  it("needs exactly 3 cards of the same creature", () => {
    const cs = cards();
    expect(() => summonFromCards(cs.slice(0, 2), null)).toThrow();
    expect(() => summonFromCards([...cs.slice(0, 2), makeCreatureDrop(CREATURE_BY_ID.cave_bat, "card", "1")], null)).toThrow();
    expect(() => summonFromCards([...cs.slice(0, 2), makeCreatureDrop(t, "creature", "1")], null)).toThrow();
  });
});

describe("Klutz", () => {
  it("is a Rare helper that can't be found by scanning", () => {
    expect(KLUTZ.rarity).toBe("rare");
    expect(CREATURE_BY_ID.klutz).toBe(KLUTZ);
    expect(CREATURE_TEMPLATES).not.toContain(KLUTZ);
    expect(CREATURES_BY_RARITY.rare).not.toContain(KLUTZ);
    for (let i = 0; i < 2000; i++) expect(pickCreatureId("rare")).not.toBe("klutz");
  });
});

describe("races", () => {
  it("47 creatures: the 35 (7 of each rarity), the user's 9 picks of 2026-11-26, the Labyrinth Sprite, and the Mazziki and Tribal Marksman (2026-12-05); each with one or two races", () => {
    const picks = new Set(["skinwing", "gutsnout", "grub_keeper", "mole_hag", "gloom_gnome", "cinder_husk", "troglodyte_brute", "gravewarden", "hexed_puppet", "labyrinth_sprite", "mazziki", "tribal_marksman"]);
    expect(CREATURE_TEMPLATES).toHaveLength(RACES.length * 5 + picks.size);
    for (const r of ["common", "uncommon", "rare", "epic", "legendary"]) expect(CREATURE_TEMPLATES.filter((c) => c.rarity === r && !picks.has(c.id))).toHaveLength(RACES.length);
    for (const c of CREATURE_TEMPLATES) {
      expect(c.races?.length, c.id).toBeGreaterThanOrEqual(1);
      expect(c.races!.length, c.id).toBeLessThanOrEqual(2);
      expect(c.race, c.id).toBe(c.races![0]);
    }
  });

  it("scans only ever give scannable creatures", () => {
    const scannable = new Set(CREATURE_TEMPLATES.map((c) => c.id));
    for (const r of ["common", "uncommon", "rare", "epic", "legendary"] as const) {
      for (let i = 0; i < 500; i++) expect(scannable.has(pickCreatureId(r))).toBe(true);
    }
  });
});

describe("creature art", () => {
  it("every creature you can scan has its PixelLab art (none falls back to the egg)", () => {
    const scannable = Object.values(CREATURES_BY_RARITY).flat();
    expect(scannable.length).toBeGreaterThan(0);
    for (const t of scannable) expect(artFor(CREATURE_SPRITES[t.id]), t.id).toMatchObject({ src: creatureArtSrc(t.id) });
    // A redrawn one gets a new address, so phones that kept the old picture fetch the new one (the Mythiclaw, ex-Dire Wolf).
    expect(creatureArtSrc("dire_wolf")).toBe("/sprites/creatures/dire_wolf.png?v=2");
    expect(creatureArtSrc("moss_wolf")).toBe("/sprites/creatures/moss_wolf.png");
  });

  it("your creature shows its back in a fight when it has one, unmirrored; theirs and the rest show their usual art", () => {
    const ids = Object.keys(BACK_SPRITES);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const art = artFor(BACK_SPRITES[id]);
      expect(art!.src.split("?")[0], id).toBe(`/sprites/creatures/back/${id}.png`);
      // Its listed size is the picture's own (a PNG keeps its width and height at bytes 16 and 20).
      const png = readFileSync(`public/sprites/creatures/back/${id}.png`);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], id).toEqual([art!.w, art!.h]);
      expect(fightSprite(id, true), id).toBe(BACK_SPRITES[id]);
      expect(fightSprite(id, false), id).toBe(CREATURE_SPRITES[id]);
      expect(flipToFace(BACK_SPRITES[id], true), id).toBe(false);
    }
    expect(fightSprite("cyclops", true)).toBe(CREATURE_SPRITES.cyclops);
    // Every creature a player can own has its back view (redone 2026-11-27), Klutz too.
    expect([...Object.keys(SPECIES_RACES), "klutz"].filter((id) => !BACK_SPRITES[id])).toEqual([]);
    // A redrawn creature's back gets a new address too, so phones fetch it at once (the Mythiclaw's).
    expect(artFor(BACK_SPRITES.dire_wolf)!.src).toBe("/sprites/creatures/back/dire_wolf.png?v=2");
  });

  it("each creature's walk: 8 frames side by side, its still inside each frame, on its art", () => {
    expect(Object.keys(CREATURE_WALKS).length).toBeGreaterThan(0);
    for (const [id, [x, y]] of Object.entries(CREATURE_WALKS)) {
      const png = readFileSync(`public/sprites/creatures/walk/${id}.png`), art = artFor(CREATURE_SPRITES[id])!;
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], id).toEqual([WALK_FRAME * 8, WALK_FRAME]);
      expect(art.walk, id).toMatchObject({ src: `/sprites/creatures/walk/${id}.png`, frames: 8, x, y });
      expect(x + art.w <= WALK_FRAME && y + art.h <= WALK_FRAME, id).toBe(true);
    }
    // Every creature a player can own walks (the rest done 2026-12-20, art/walks-2026-12).
    expect(Object.keys(SPECIES_RACES).filter((id) => !CREATURE_WALKS[id])).toEqual([]);
  });

  it("the Mythiclaw walks and stops on all fours, and rears up as a fight opens (the user, 2026-12-20)", () => {
    const art = artFor(CREATURE_SPRITES.dire_wolf)!, size = (p: string) => { const png = readFileSync(`public${p}`); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };
    expect(WALK_STILLS.has("dire_wolf")).toBe(true);
    expect(art.walk!.still).toBe("/sprites/creatures/walk/dire_wolf-still.png");
    expect(size(art.walk!.still!)).toEqual([WALK_FRAME, WALK_FRAME]);
    for (const [id, [x, y]] of Object.entries(CREATURE_OPENINGS)) {
      const a = artFor(CREATURE_SPRITES[id])!;
      expect(a.opens, id).toMatchObject({ src: `/sprites/creatures/open/${id}.png`, frames: 8, x, y });
      expect(size(a.opens!.src), id).toEqual([WALK_FRAME * 8, WALK_FRAME]);
    }
    // Its fight art (the cards', the fights') stays reared; only the walk and the opening are new.
    expect(art.src).toBe(creatureArtSrc("dire_wolf"));
    // Held on all fours past the dissolve, then a frame each 1/12 s, then the art.
    expect(openingFrame(0, 8)).toBe(0);
    expect(openingFrame(OPEN_HOLD - 0.01, 8)).toBe(0);
    expect(openingFrame(OPEN_HOLD + 0.01, 8)).toBe(1);
    expect(openingFrame(OPEN_HOLD + 6.5 / OPEN_FPS, 8)).toBe(7);
    expect(openingFrame(OPEN_HOLD + 7.01 / OPEN_FPS, 8)).toBeNull();
    // Nothing else opens: the others fight as they're drawn.
    expect(Object.keys(CREATURE_SPRITES).filter((id) => artFor(CREATURE_SPRITES[id])?.opens)).toEqual(["dire_wolf"]);
  });
});
