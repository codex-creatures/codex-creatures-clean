// lib/combat/bossAi.ts
// Dungeon bosses: how they fight and how they change between phases.
// A boss side is played by this script, never by the normal AI, and it
// never swaps. The battle engine (battle.ts) asks it for the boss's actions
// each round and lets it change the line-up at the end of each round.
//
// The Cyclops (dungeon 1) — team order: body, hand, hand, eye.
// 1. The body: a big melee tank. Stomp can cripple you hard (swap out!).
// 2. At half health the body falls apart into two Crawling Hands: very fast,
//    strong melee, both on the field at once (a melee tank's moment).
// 3. When both hands are down, the Eye tears free: ranged lasers, and it
//    floats (Float stance: takes more from ranged, less from melee).
//
// The Hydra (dungeon 2, the Deep Labyrinth; the user, 2026-10-30) — team
// order: the Fang Head (melee), the Spitter Head (ranged), the Hex Head
// (magic), left to right, all three on the field from the start (you pick
// which to hit). No race, like every boss.
// - One head acts each round, left to right, starting from a random head;
//   a head that's down is skipped.
// - Toxic Breath: once, at a random round from 3 to 5, the head whose turn
//   it is breathes instead of attacking. The cloud hangs for the next
//   CLOUD_ROUNDS rounds: your creature on the field is poisoned, and so is
//   any creature that comes in while it hangs there (a swap or a
//   replacement). It's a cloud like Choking Smog's (lib/combat/battle.ts:
//   ground effects), so Cleansing Water, Flame Body and Emulate clear it.
//   Once a cloud has cleared, each turn has a REBREATH chance of another.
// - Heads grow back: REGROW_ROUNDS rounds after a head goes down, unless
//   another goes down first (that starts the count again). Then every head
//   that's down comes back: one with 75% of its HP, two with 50% each.
//   Beat all three before that and the Hydra is dead.
//
// The Minotaur (dungeon 4, the first fought 5 against 5; the user, 2026-11-21):
// one fighter against your five.
// The user, 2026-11-21 (after playing it): wound up, it charges: whoever is in front
// of it falls, whatever its health (battle.ts: a charge with kill); swapping doesn't
// dodge it, it picks who takes it. Otherwise it rolls one of its moves (MINOTAUR.ROLL),
// and rolls again if that one's on cooldown or would do nothing:
// - Horn Charge (from round 2; 7-round cooldown): it lowers its horns one round (a
//   warning on screen), and charges the next.
// - Kick (2-round cooldown; only with someone on your bench): a hit, then your creature
//   is knocked aside and a random teammate comes in (maybe the wrong one for a charge).
// - Labrys Cleave (heavy) or Horn Jab (quick).
// (Water Body, which washed venom, poison, bleed and burns off it on a roll, gave way to Cleanse.)
//
// Cleanse (every boss; the user, 2026-11-23): bleed, venom, poison and burns take a share of max
// HP a round, whatever a boss's defences, and a boss can't leave the field to shake them off, so
// they beat every boss. Once any part of a boss on the field has ended BOSS_CLEANSE.after round(s)
// with one on it, it spends its turn on Cleanse: Crystal Armour's ward under a plainer name, over every
// part of it on the field (their status effects cleared, and none stick for 3 rounds). The
// Minotaur doesn't while it's wound up for its charge.

import type { BattleAction, BattleEvent, BattleSide, BattleState, Combatant, GroundEffect, SideKey } from "./battle";

export type BossKind = "cyclops" | "hydra" | "minotaur" | "broodmother";
// The Hydra's: next: the head whose turn is next. breathAt: the round of its
// first breath. cloudUntil: the last round its cloud hangs. regrow: rounds
// until the heads that are down grow back. down: the heads that were down at
// the end of last round. The Minotaur's: horns: the round it last lowered its horns.
// fouled: rounds in a row that have ended with a bleed, venom, poison or burn on a part of it (BOSS_CLEANSE).
// flame: the Hydra's Spitter spits fire on its next turn (after a breath).
// The Brood Mother's: hatchIn: her attacks still to come before she hatches her brood again.
export type BossState = { kind: BossKind; phase: number; next?: number; breathAt?: number; cloudUntil?: number; flame?: boolean; regrow?: number; down?: number[]; horns?: number; fouled?: number; hatchIn?: number; spent?: number[]; burst?: [round: number, count: number] };
// 🧪 Claude's numbers, by sim (docs/design/labyrinth.md).
export const BOSS_CLEANSE = { move: "Cleanse", after: 1, washes: ["venom", "poison", "bleed", "burn"] };

export const CYCLOPS = {
  BODY: 0, HANDS: [1, 2], EYE: 3,
  SPLIT_AT: 0.5,       // the body falls apart at this share of its HP
  LASER_CHANCE: 0.15,  // the body's occasional (expensive) eye laser
  STOMP_CHANCE: 0.33,  // how often the body stomps (when the target isn't already crippled)
  GRIP_CHANCE: 0.4,    // hands: the big squeeze vs the quick claw
  BEAM_CHANCE: 0.5,    // eye: the big beam vs the quick laser
};

export const HYDRA = {
  HEADS: [0, 1, 2],
  BREATH_FROM: 3, BREATH_TO: 5, // the first breath comes in one of these rounds
  CLOUD_ROUNDS: 3,     // the cloud hangs for this many rounds after the breath
  POISON_TICK: 0.025,  // the cloud's poison: this share of max HP a round…
  POISON_ROUNDS: 20,   // …for this many rounds
  REBREATH: 0.2,       // once a cloud has cleared, the chance each turn of another
  REGROW_ROUNDS: 5,    // rounds after a head goes down until it grows back
  REGROW_HP: [0.75, 0.5], // the HP heads grow back with: one head, or two
  HEAVY_CHANCE: 0.5,   // a head's heavy move vs its quick one
};
export const MINOTAUR = {
  CHARGE_FROM: 2,      // the first round it may lower its horns
  WASHES: ["venom", "poison", "bleed", "burn"], // what Water Body washed off (a fight saved with it still rolls it, with one on it)
  // 🧪 each move's weight in the roll (one it can't use is rolled again: the same as leaving it out)
  ROLL: [["Horn Charge", 1], ["Kick", 1], ["Water Body", 1], ["Labrys Cleave", 1], ["Horn Jab", 1]] as [string, number][],
};
// The Brood Mother (the user, 2026-12-09/10): she starts alone, her brood of six (SLOTS) hidden behind her at 0 HP. After
// every 2 or 3 of her attacks (HATCH_EVERY, rolled each time) HATCH_COUNT of them scuttle out in front of her instead; once
// all six have come out there are no more (the user, 2026-12-10: "6 in all, no more"). Each spiderling bite that lands heals
// her HEAL of her max HP. A spiderling killed bursts on your creature in front: BURST of its max HP, times how many have
// burst that round so far (so a sweep that kills three at once costs 1+2+3 = 6 bursts' worth). Spread Silk (SILK): see
// silkPace. She falls, the brood scatters and the fight's won. 🧪 Claude's numbers (docs/design/labyrinth.md).
export const BROOD = {
  MOTHER: 0, SLOTS: [1, 2, 3, 4, 5, 6],
  HATCH_EVERY: [2, 3] as [number, number],
  HATCH_COUNT: 2,
  HEAL: 0.02,          // (0.5% till 2026-12-10, the user: "heal her more")
  BURST: 0.04,         // a spiderling's burst, of your creature's max HP, × its place in the round's bursts
  VENOM_CHANCE: 0.5,   // Venom Bite vs Leg Strike (Leg Strike when the target's already poisoned)
  SNARE_CHANCE: 0.3,   // Web Snare (off cooldown, on a creature not already snared) in place of a bite (the user's move, 2026-12-09)
};
// Spread Silk (the user, 2026-12-10): silk over the floor for ROUNDS rounds. Your creatures go SLOW× their speed in the turn
// order, hers QUICK×; laying it wipes everything else lying on the floor, either side (a blood pool, a cloud, caltrops), and
// nothing else can be laid while it's there. A fire move burns it off (FIRE_MOVES, or any that ignites or burns). She lays
// it whenever something lies on the floor, else now and then (CHANCE), off its cooldown (the move's).
export const SILK = { ROUNDS: 4, SLOW: 0.7, QUICK: 1.3, CHANCE: 0.25, FIRE_MOVES: ["Firebolt", "Fireball", "Sun Blaze"] };
// Which side the silk lies under (undefined: none).
export const silkSide = (state: BattleState): SideKey | undefined => (["A", "B"] as SideKey[]).find((k) => state.sides[k].ground?.some((g) => g.kind === "silk"));
// The silk's pull on a side's speed in the turn order (1: no silk).
export function silkPace(state: BattleState, key: SideKey): number {
  const s = silkSide(state);
  return s === undefined ? 1 : s === key ? SILK.QUICK : SILK.SLOW;
}
// Does this move set silk alight?
export const burnsSilk = (skill: { name: string; effect?: { kind: string } }) =>
  SILK.FIRE_MOVES.includes(skill.name) || skill.effect?.kind === "ignite" || skill.effect?.kind === "burn";
const rollHatch = () => BROOD.HATCH_EVERY[0] + Math.floor(Math.random() * (BROOD.HATCH_EVERY[1] - BROOD.HATCH_EVERY[0] + 1));
// The spiderlings out now (hatched and standing).
export const broodOut = (side: BattleSide): number[] => BROOD.SLOTS.filter((i) => side.team[i] && !side.team[i].hidden && side.team[i].hp > 0);

const HEAD_MOVES: Record<string, [quick: string, heavy: string]> = {
  "Fang Head": ["Snap", "Rending Bite"],
  "Spitter Head": ["Acid Spit", "Acid Torrent"],
  "Hex Head": ["Hex Bolt", "Withering Curse"],
};

// Who is hidden at the start (revealed as the phases arrive).
export function bossHiddenAtStart(kind: BossKind): number[] {
  return kind === "cyclops" ? [...CYCLOPS.HANDS, CYCLOPS.EYE] : kind === "broodmother" ? [...BROOD.SLOTS] : [];
}

// A new boss fight: its starting line-up and anything it rolls up front.
export function bossSetup(side: BattleSide, kind: BossKind) {
  side.boss = { kind, phase: 1 };
  side.partner = null;
  for (const i of bossHiddenAtStart(kind)) side.team[i].hidden = true;
  if (kind === "hydra") {
    side.field = [...HYDRA.HEADS];
    side.boss.next = Math.floor(Math.random() * HYDRA.HEADS.length);
    side.boss.breathAt = HYDRA.BREATH_FROM + Math.floor(Math.random() * (HYDRA.BREATH_TO - HYDRA.BREATH_FROM + 1));
    side.boss.down = [];
  }
  if (kind === "broodmother") {
    side.field = [BROOD.MOTHER, ...BROOD.SLOTS];
    for (const i of BROOD.SLOTS) if (side.team[i]) side.team[i].hp = 0; // (unhatched: they don't count as standing)
    side.boss.hatchIn = rollHatch();
    side.boss.spent = [];
  }
}

const crippled = (f: Combatant) => f.statuses.some((s) => s.id === "cripple");
const canUse = (f: Combatant, name: string) => f.skills.some((s) => s.name === name && s.energyCost <= f.energy) && (f.cooldowns?.[name] ?? 0) <= 0;
const attack = (name: string): BattleAction => ({ kind: "attack", skillName: name });
const onField = (side: BattleSide): number[] => side.field ?? [side.active, side.partner].filter((i): i is number => i != null);
// Is it time to cleanse? (And can this part of it? A fight saved before Cleanse has no such move.)
const cleanses = (side: BattleSide, me: Combatant) => (side.boss?.fouled ?? 0) >= BOSS_CLEANSE.after && canUse(me, BOSS_CLEANSE.move);

// First of the named moves it can afford, or rest.
function firstAffordable(f: Combatant, ...names: string[]): BattleAction {
  const name = names.find((n) => canUse(f, n));
  return name ? attack(name) : { kind: "pass" };
}

// The boss's actions this round: one per creature it has on the field (the
// Hydra: one head a round).
export function bossActions(state: BattleState, key: SideKey): { index: number; action: BattleAction }[] {
  const side = state.sides[key];
  if (side.boss?.kind === "hydra") return hydraTurn(state, side);
  if (side.boss?.kind === "broodmother") return broodTurn(state, key, side);
  const foe = state.sides[key === "A" ? "B" : "A"];
  const target = foe.team[foe.active];
  const out: { index: number; action: BattleAction }[] = [];
  let cleansed = false; // (one part's Cleanse covers them all: the Cyclops's other hand fights on)
  for (const index of [side.active, side.partner].filter((i): i is number => i != null)) {
    const me = side.team[index];
    if (me.hp <= 0) continue;
    const r = Math.random();
    let action: BattleAction;
    if (!cleansed && cleanses(side, me) && !me.statuses.some((s) => s.id === "charged")) {
      cleansed = true;
      out.push({ index, action: attack(BOSS_CLEANSE.move) });
      continue;
    }
    switch (me.name) {
      case "Minotaur": {
        const woundUp = me.statuses.some((s) => s.id === "charged");
        const benched = foe.team.some((f, i) => i !== foe.active && f.hp > 0);
        const fouled = me.statuses.some((s) => MINOTAUR.WASHES.includes(s.id));
        // What it could roll now. (A fight saved before the kick has its old Sweeping Horns in its place.)
        const could = (name: string) => canUse(me, name) && (name === "Horn Charge" ? state.round >= MINOTAUR.CHARGE_FROM
          : name === "Kick" || name === "Sweeping Horns" ? benched : name === "Water Body" ? fouled : true);
        const pool = MINOTAUR.ROLL.map(([n, w]) => [n === "Kick" && !me.skills.some((s) => s.name === "Kick") ? "Sweeping Horns" : n, w] as [string, number]).filter(([n]) => could(n));
        let pick = r * pool.reduce((t, [, w]) => t + w, 0);
        const rolled = pool.find(([, w]) => (pick -= w) < 0)?.[0] ?? pool[pool.length - 1]?.[0];
        if (woundUp) action = attack("Horn Charge");
        else if (!rolled) action = { kind: "pass" };
        else {
          if (rolled === "Horn Charge") side.boss!.horns = state.round;
          action = attack(rolled);
        }
        break;
      }
      case "Cyclops":
        if (r < CYCLOPS.LASER_CHANCE && canUse(me, "Eye Laser")) action = attack("Eye Laser");
        else if (r < CYCLOPS.LASER_CHANCE + CYCLOPS.STOMP_CHANCE && !crippled(target) && canUse(me, "Stomp")) action = attack("Stomp");
        else action = firstAffordable(me, "Club Smash", "Backhand");
        break;
      case "Left Hand":
      case "Right Hand":
        action = r < CYCLOPS.GRIP_CHANCE ? firstAffordable(me, "Crushing Grip", "Claw Rake") : firstAffordable(me, "Claw Rake");
        break;
      default: // The Eye
        action = r < CYCLOPS.BEAM_CHANCE ? firstAffordable(me, "Searing Beam", "Laser") : firstAffordable(me, "Laser");
    }
    out.push({ index, action });
  }
  return out;
}

// The Brood Mother's round: she cleanses, sends out her brood (her count run out and some still behind her), spreads silk,
// snares or bites; then every spiderling out bites.
function broodTurn(state: BattleState, key: SideKey, side: BattleSide): { index: number; action: BattleAction }[] {
  const boss = side.boss!, out: { index: number; action: BattleAction }[] = [];
  const mother = side.team[BROOD.MOTHER];
  if (mother.hp > 0) {
    const foe = state.sides[key === "A" ? "B" : "A"], target = foe.team[foe.active];
    const poisoned = target?.statuses.some((s) => s.id === "poison"), snared = target?.statuses.some((s) => s.id === "seal");
    if (cleanses(side, mother)) out.push({ index: BROOD.MOTHER, action: attack(BOSS_CLEANSE.move) });
    else if ((boss.hatchIn ?? 0) <= 0 && broodLeft(side).length > 0 && canUse(mother, "Hatch Brood")) out.push({ index: BROOD.MOTHER, action: attack("Hatch Brood") });
    else {
      boss.hatchIn = (boss.hatchIn ?? rollHatch()) - 1;
      const littered = (["A", "B"] as SideKey[]).some((k) => state.sides[k].ground?.some((g) => g.kind !== "silk"));
      if (silkSide(state) === undefined && canUse(mother, "Spread Silk") && (littered || Math.random() < SILK.CHANCE)) out.push({ index: BROOD.MOTHER, action: attack("Spread Silk") });
      else if (!snared && canUse(mother, "Web Snare") && Math.random() < BROOD.SNARE_CHANCE) out.push({ index: BROOD.MOTHER, action: attack("Web Snare") });
      else out.push({ index: BROOD.MOTHER, action: !poisoned && Math.random() < BROOD.VENOM_CHANCE ? firstAffordable(mother, "Venom Bite", "Leg Strike") : firstAffordable(mother, "Leg Strike", "Venom Bite") });
    }
  }
  for (const i of broodOut(side)) out.push({ index: i, action: firstAffordable(side.team[i], "Brood Bite") });
  return out;
}

// Her brood still behind her (never come out).
const broodLeft = (side: BattleSide): number[] => BROOD.SLOTS.filter((i) => side.team[i] && !(side.boss?.spent ?? []).includes(i));
// Her brood comes out: up to HATCH_COUNT of the spiderlings still behind her scuttle out in front.
function hatch(state: BattleState, key: SideKey): { text: string; events: BattleEvent[] } {
  const side = state.sides[key], boss = side.boss!;
  boss.hatchIn = rollHatch();
  const free = broodLeft(side).slice(0, BROOD.HATCH_COUNT);
  if (free.length === 0) return { text: "", events: [] };
  boss.spent = [...(boss.spent ?? []), ...free];
  const events: BattleEvent[] = [];
  for (const i of free) {
    const f = side.team[i];
    f.hp = f.maxHp; f.hidden = false; f.statuses = []; f.cooldowns = undefined; f.streak = undefined; f.energy = 100;
    events.push({ type: "effect", side: key, index: i, name: f.name, text: "scuttles out!", hp: f.hp, statuses: [], kind: "regrow" });
  }
  const left = broodLeft(side).length;
  events.unshift({ type: "lineup", side: key, active: side.active, partner: side.partner ?? null, reveal: free,
    text: (free.length === 1 ? "A spiderling scuttles out from behind her!" : "Two spiderlings scuttle out from behind her!") + (left ? "" : " (Her last.)") });
  return { text: free.length === 1 ? " — a spiderling scuttles out" : " — two spiderlings scuttle out", events };
}

// A spiderling has just been killed (she's still up): it bursts. Its place in this round's bursts (1, 2, 3…), the times
// BROOD.BURST it deals to the creature in front; 0: no burst.
export function broodBurst(state: BattleState, key: SideKey, index: number): number {
  const boss = state.sides[key].boss;
  if (boss?.kind !== "broodmother" || !BROOD.SLOTS.includes(index) || state.sides[key].team[BROOD.MOTHER].hp <= 0) return 0;
  const n = boss.burst?.[0] === state.round ? boss.burst[1] + 1 : 1;
  boss.burst = [state.round, n];
  return n;
}

// A spiderling's bite has landed: she feeds on it (BROOD.HEAL of her max HP). The events to log.
export function bossFeeds(state: BattleState, key: SideKey, actorIdx: number): BattleEvent[] {
  const side = state.sides[key];
  if (side.boss?.kind !== "broodmother" || !BROOD.SLOTS.includes(actorIdx)) return [];
  const m = side.team[BROOD.MOTHER];
  if (m.hp <= 0 || m.hp >= m.maxHp) return [];
  const healed = Math.min(m.maxHp - m.hp, Math.max(1, Math.round(m.maxHp * BROOD.HEAL)));
  m.hp += healed;
  return [{ type: "effect", side: key, index: BROOD.MOTHER, name: m.name, text: `feeds on her spiderling's bite (+${healed} HP)`, hp: m.hp, statuses: m.statuses.map((s) => ({ ...s })), kind: "heal", damage: healed }];
}

// A boss creature has just fallen: the Brood Mother's brood scatters with her. The events to log.
export function bossFallen(state: BattleState, key: SideKey, index: number): BattleEvent[] {
  const side = state.sides[key];
  if (side.boss?.kind !== "broodmother" || index !== BROOD.MOTHER) return [];
  const out = broodOut(side);
  for (const i of BROOD.SLOTS) if (side.team[i]) side.team[i].hp = 0;
  return out.length ? [{ type: "lineup", side: key, active: side.active, partner: side.partner ?? null, gone: out, hide: out, text: "With their mother dead, the spiderlings scatter into the dark!" }] : [];
}

// The Hydra's turn: the next head standing, left to right, breathes or bites.
function hydraTurn(state: BattleState, side: BattleSide): { index: number; action: BattleAction }[] {
  const boss = side.boss!;
  const n = HYDRA.HEADS.length;
  const from = boss.next ?? 0;
  const head = HYDRA.HEADS.map((_, k) => (from + k) % n).find((i) => side.team[i].hp > 0);
  if (head === undefined) return [];
  boss.next = (head + 1) % n;
  const me = side.team[head];
  if (cleanses(side, me)) return [{ index: head, action: attack(BOSS_CLEANSE.move) }];
  if (breathes(state, boss)) return [{ index: head, action: attack("Toxic Breath") }];
  const [quick, heavy] = HEAD_MOVES[me.name] ?? [me.skills[0].name, me.skills[0].name];
  // After a breath the Spitter's next turn is Flame Spit (the user, 2026-12-02): clear the cloud first and it's a weak shot.
  if (boss.flame && me.name === "Spitter Head" && canUse(me, "Flame Spit")) { boss.flame = false; return [{ index: head, action: attack("Flame Spit") }]; }
  return [{ index: head, action: Math.random() < HYDRA.HEAVY_CHANCE ? firstAffordable(me, heavy, quick) : firstAffordable(me, quick) }];
}

// Does the Hydra breathe this round? Its first breath at breathAt; after
// that, now and then once the last cloud has cleared.
function breathes(state: BattleState, boss: BossState): boolean {
  if (boss.cloudUntil === undefined) return state.round >= (boss.breathAt ?? HYDRA.BREATH_FROM);
  return state.round > boss.cloudUntil && Math.random() < HYDRA.REBREATH;
}

// A boss's move used on itself (the Hydra's breath): the end of the move's
// log line, and anything it causes.
// cloud: a cloud it lays under the foes (battle.ts lays it).
export function bossSelfMove(state: BattleState, key: SideKey, skillName: string): { text: string; events: BattleEvent[]; cloud?: GroundEffect; silk?: GroundEffect } {
  const boss = state.sides[key].boss;
  if (boss?.kind === "broodmother" && skillName === "Hatch Brood") return hatch(state, key);
  // (+1: the ground ticks down at the end of this round too.)
  if (boss?.kind === "broodmother" && skillName === "Spread Silk")
    return { text: ` — silk smothers the floor for ${SILK.ROUNDS} rounds`, events: [], silk: { kind: "silk", move: skillName, rounds: SILK.ROUNDS + 1 } };
  if (boss?.kind !== "hydra" || skillName !== "Toxic Breath") return { text: "", events: [] };
  boss.cloudUntil = state.round + HYDRA.CLOUD_ROUNDS;
  boss.flame = true; // (the Spitter sets it alight next: hydraTurn)
  // (+1: the clouds tick down at the end of this round too; the poison it gives lasts POISON_ROUNDS.)
  const cloud: GroundEffect = { kind: "cloud", move: skillName, rounds: HYDRA.CLOUD_ROUNDS + 1, tick: HYDRA.POISON_TICK, tailMin: HYDRA.POISON_ROUNDS - 1, tailMax: HYDRA.POISON_ROUNDS - 1, onEntry: true };
  return { text: ` — a poison cloud fills the lair for ${HYDRA.CLOUD_ROUNDS} rounds`, events: [], cloud };
}

// How many more rounds a cloud hangs over the side facing boss side `key` (0: none).
export function cloudLeft(state: BattleState, key: SideKey): number {
  const cloud = state.sides[key === "A" ? "B" : "A"].ground?.find((g) => g.kind === "cloud");
  return cloud && "rounds" in cloud ? cloud.rounds : 0;
}

// The lowest HP a hit can leave this boss creature on (the body can't be
// knocked out — it falls apart instead).
export function bossMinHp(state: BattleState, key: SideKey, index: number): number {
  const boss = state.sides[key].boss;
  return boss?.kind === "cyclops" && boss.phase === 1 && index === CYCLOPS.BODY ? 1 : 0;
}

// A boss part that comes onto the field on foot, so it steps on whatever lies
// there (caltrops): the Cyclops's hands. Its Eye floats; the Hydra's heads and
// the Minotaur never come in after the start (the user, 2026-11-24).
export function bossOnFoot(state: BattleState, key: SideKey, index: number): boolean {
  const boss = state.sides[key].boss;
  return boss?.kind === "cyclops" && CYCLOPS.HANDS.includes(index);
}

// End of round: change phase if it's time. Returns the events to log.
export function bossEndOfRound(state: BattleState, key: SideKey): BattleEvent[] {
  const side = state.sides[key];
  const boss = side.boss;
  if (boss) {
    const fouled = onField(side).some((i) => side.team[i].hp > 0 && side.team[i].statuses.some((s) => BOSS_CLEANSE.washes.includes(s.id)));
    boss.fouled = fouled ? (boss.fouled ?? 0) + 1 : 0;
  }
  if (boss?.kind === "hydra") return hydraEndOfRound(side, key);
  if (boss?.kind === "broodmother") {
    // Spiderlings killed this round go for good (hidden); her body is what an untargeted hit hits.
    const dead = BROOD.SLOTS.filter((i) => side.team[i] && !side.team[i].hidden && side.team[i].hp <= 0);
    for (const i of dead) side.team[i].hidden = true;
    if (side.team[BROOD.MOTHER].hp > 0) side.active = BROOD.MOTHER;
    return dead.length ? [{ type: "lineup", side: key, active: side.active, partner: side.partner ?? null, hide: dead }] : [];
  }
  if (boss?.kind !== "cyclops") return [];
  const t = side.team;

  if (boss.phase === 1 && t[CYCLOPS.BODY].hp <= t[CYCLOPS.BODY].maxHp * CYCLOPS.SPLIT_AT) {
    boss.phase = 2;
    t[CYCLOPS.BODY].hp = 0;
    for (const i of CYCLOPS.HANDS) t[i].hidden = false;
    side.active = CYCLOPS.HANDS[0];
    side.partner = CYCLOPS.HANDS[1];
    return [{ type: "lineup", side: key, active: side.active, partner: side.partner, reveal: CYCLOPS.HANDS, gone: [CYCLOPS.BODY],
      text: "The Cyclops falls to the ground… then suddenly both hands tear free of its arms and run at you!" }];
  }
  if (boss.phase === 2 && CYCLOPS.HANDS.every((i) => t[i].hp <= 0)) {
    boss.phase = 3;
    t[CYCLOPS.EYE].hidden = false;
    side.active = CYCLOPS.EYE;
    side.partner = null;
    return [{ type: "lineup", side: key, active: side.active, partner: null, reveal: [CYCLOPS.EYE],
      text: "The last hand twitches and lies still. Then the Cyclops's skull splits open — the Eye tears itself free and rises into the air, crackling with light!" }];
  }
  return [];
}

// The Hydra's heads: a head just down starts (or restarts) the count; when
// it runs out, every head that's down grows back.
function hydraEndOfRound(side: BattleSide, key: SideKey): BattleEvent[] {
  const boss = side.boss!;
  const t = side.team;
  let down = HYDRA.HEADS.filter((i) => t[i].hp <= 0);
  const fresh = down.some((i) => !(boss.down ?? []).includes(i));
  const events: BattleEvent[] = [];
  if (down.length === 0 || down.length === HYDRA.HEADS.length) {
    boss.regrow = undefined; // (all three down: it's dead)
  } else if (fresh) {
    boss.regrow = HYDRA.REGROW_ROUNDS;
  } else if (boss.regrow !== undefined && --boss.regrow <= 0) {
    boss.regrow = undefined;
    const share = HYDRA.REGROW_HP[Math.min(down.length, HYDRA.REGROW_HP.length) - 1];
    for (const i of down) {
      const f = t[i];
      f.hp = Math.max(1, Math.round(f.maxHp * share));
      f.statuses = [];
      f.cooldowns = undefined;
      f.streak = undefined;
      events.push({ type: "effect", side: key, index: i, name: f.name, text: `grows back with ${f.hp} HP!`, hp: f.hp, statuses: [], kind: "regrow" });
    }
    down = [];
  }
  boss.down = down;
  // Its main head is the first one standing (what an untargeted attack hits).
  const standing = HYDRA.HEADS.find((i) => t[i].hp > 0);
  if (standing !== undefined) side.active = standing;
  return events;
}
