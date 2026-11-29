# New-player audit, 2026-11-30

A dated report, not a spec (docs/README.md): what a newcomer's first hour runs into, what was fixed,
and options for the user. Written before the holiday play-testers arrive.

## Fixed (2 commits, not pushed)

1. **Klutz's tour matched the old Den** (57193e3). Its bag steps lit up a bag the new Den no longer
   has (nothing was lit, then it took you to a bag page you can't otherwise reach). They now point
   at the Labyrinth's door, where the bag is packed each run. The Pit step said "Roster: the ones
   you've starred ★" (Teams replaced that); his place is now "my cabin"; the scanner's Storage mode
   says "unopened" rather than "sealed" (sealed now means waiting for a connection). Same number of
   steps, so a tour saved halfway carries on. The tour test now checks every place it lights up is
   in the Den (it only checked the id existed, which is how the bag slipped through).
2. **"Inventory" → "Storehouse"** (d524317) in Klutz's box lines, the scanner's help, his crate and
   kit, and the bag's packing list. A visitor's card now says it's in the Pit under Cards. A
   merchant's schematic said "Build it at your Inventory"; it's built at the place it's for.

The full test run (`test:all`) and the type check pass.

## What the real saves show

10 cloud saves (read-only; some may be yours: they can't be told apart). Play time is the save's own
counter.

| How far | Saves | When they stopped |
|---|---|---|
| Left in the first 20 minutes | 3 | one 11 seconds in, before recruiting the starter; two straight after opening Klutz's box |
| Finished the first quest, then stopped within an hour | 2 | 35 and 46 minutes in, after the Encampment, campaign rewards claimed 6–7 |
| Played on (4–25 hours, all level 30) | 5 | still playing |

- **The two that stopped after the box** both sat at the same screen: Klutz's "Want me to show you
  round?" with five buttons (four tours and Skip). Neither started a tour. Both saves are older
  (2026-11-01 and 2026-11-14), before the walked first run, so treat this as a hint, not proof.
- **The two that stopped at about 40 minutes** had beaten the Encampment (one walked) and not
  started the Cyclops. That's the step where the game opens up and stops leading so closely.
- Ten saves is too few to measure anything. The play-testers will give better numbers: after the
  holiday, ask and I'll run the same query again.

## Options for you (nothing below is changed)

- **A. Klutz's tour choice.** Five buttons at once is the busiest screen in the first ten minutes.
  Options: (1) one glowing "Show me round" (the basics) plus "Skip", with combat and items offered
  at the end of the basics; (2) keep the five, but make the basics glow; (3) leave it.
- **B. The title screen doesn't say what the game is.** It's the name and "Sign in to play". Option:
  one line under the name, e.g. "Scan real barcodes. Collect creatures. Brave the Labyrinth." Or
  leave it, if testers come to the game through you anyway.
- **C. After the Encampment.** Worth watching a tester here rather than guessing: does the campaign's
  next step (and the Cyclops on the dungeon picker) make the next goal plain? If not, a line from
  Klutz on coming home from the first Encampment clear ("Next: the Cyclops…") is a small fix.
- **D. The tours' place in the game.** The Combat tour is 14 steps, the full tour about 45. Fine for
  someone who chooses it, but another reason for option A(1).

## Soul stone ideas (for you to pick from; none built)

The balance audit's lesson (item 7) was that a stone which only does something in some fights feels
like no stone at all (Trickster, Unstoppable Force). So most of these work in every fight, and
several lean on systems that already exist (clouds, caltrops, sizes, races, curses). The numbers
are only starting points.

**Always on, simple**
1. **Spiked Hide**: hit by a melee attack, the attacker takes 10% of the damage back. Toxic Skin's
   sibling: sure and small instead of a gamble on poison.
2. **Deep Reserves**: starts every fight (and comes in) with 20 extra energy, above the usual
   maximum. Big moves a turn early.
3. **Bloodthirst**: knocking out a foe heals it 20% of its max HP. Rewards finishing blows, and
   matters most in the Labyrinth, where HP carries over between rooms.
4. **Second Wind**: below 30% HP, it regains energy twice as fast.

**Defensive**
5. **Last Stand**: once a fight, a hit that would knock it out leaves it on 1 HP. Strong in the
   Labyrinth; bosses' multi-hits are the counter.
6. **Pure Blood**: poison, burn and bleed on it last half as long. Answers the bleed and venom
   strategies without the full ward of Crystal Armour.
7. **Sure-Footed**: caltrops and clouds don't touch it, and it can't be shoved out (Haunting
   Scream, Bounce). Matters now that caltrops last the whole fight.

**Tricky**
8. **Vengeful Spirit**: knocked out, it leaves its killer cursed (the Curse codex's tick). Undead
   flavour; a real answer to sweepers.
9. **Echo**: 20% chance its utility moves happen twice. A gamble cousin of Trickster that always
   gives a utility creature something.
10. **Mirror Scales**: 25% chance a status aimed at it (cripple, weaken, slow, seal) bounces back
    to the caster.

**Team and collection**
11. **Pack Leader**: while it's on the field, benched teammates heal 3% of their max HP a round.
    The team-wide version of Revitalise.
12. **Kin Bond**: +5% damage for each teammate that shares one of its races. Rewards themed teams,
    as a counterweight to "mix your races".
13. **Giant Slayer**: +20% damage against foes bigger than it (the creature size classes) and
    bosses. Makes small creatures worth taking to the Hydra.
14. **Scavenger** (outside fights): in a Labyrinth party, +10% gold from the run. It's the only
    stone that pays off outside a fight, so creatures that aren't the strongest still earn a party
    slot.

If you pick a few, the next step is one 3v3 sim each, like the six had, before any goes in. New
stones mean a registry rules migration (loose stones drop from scans).

## Codexes for the new creatures

Already done: you ticked them on 2026-11-26 (commit 6fc137d, the nine; f67af2e, the Mythiclaw and
the Sprite). Nothing is waiting.
