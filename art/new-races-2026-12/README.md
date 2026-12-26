# New races: Draconic, Elemental, Geo (2026-12-26)

The user's plan (2026-12-26): two new races, **Draconic** and **Elemental**, with **Geo** narrowed to physical
elements (stone, crystal, metal, sand, clay, mud). Elemental takes fire, water, wind, storm, frost, smoke: the user
named Dust Sprite and Flicker Wisp as Elemental and Crystal Golem as Geo. Nothing is in the game yet.

- `new-races.html`: the 50 designs (races, rarity, style, size, defence lean, look) with first-take art; published
  for review at claude.ai/artifact/Q56Q5qAgKYoxVuLrZbUMS5. Races, rarities, styles and defences are Claude's drafts.
- Art: pixen 128×128, muted desaturated palette, zoomed out, trimmed and mirrored to face left
  (art/new-creatures-2026-12-05/process.mjs); raw takes in raw/, job ids in jobs.txt. The seven "Nov" designs reuse
  art/creature-candidates art. `first-try/` is an earlier batch drawn before reading the brief (bright, not to the
  standard): not for use.
- The user's rule from this round (docs/design/art.md): the whole creature in frame, no floor, base or shadow.

## Picked (the user, 2026-12-26)

| Creature | Draft races | Rarity | Art |
|---|---|---|---|
| Wyrmgrub | Draconic / Underkin | Common | d01_wyrmgrub.png |
| Kobold Scavenger | Draconic / Humanoid (came out a rat-man in a dragon skull: race to confirm) | Common | d03_kobold_scavenger.png |
| Carrion Wyvern | Draconic / Undead | Uncommon | d05_carrion_wyvern.png |
| Obsidian Stalker | Geo (November draft #31) | Rare | g09_obsidian_stalker.png |
| Sootling | Elemental (cute) | Common | e02_sootling.png = sootling_11.png, take 8 of the second nine (seed 27, job 6b1924e4-773d-4f5a-a846-269966b042ef); the user asked for it spikier, "closer to the Spirited Away soot creatures" |

Gloomwyrm "was close" but didn't fit the game's look. The rest were passed over.

## Later the same day (the user, 2026-12-26)

- **Draconic is dropped for Saurian** (lizards, serpents, wyrms, dragons, kobolds): "everything is just a version of a
  dragon". Saurian = from the Greek *sauros*, lizard.
- **Void Serpent becomes Divine / Saurian; Tunnel Wyrm becomes Geo / Saurian.** ⚠️ Tunnel Wyrm is Underkin's only
  Epic by first race, so Underkin would have none (flagged to the user). Crystalback stays Geo / Beast ("does not fit").
- The user wants **at least one of every rarity (Common to Legendary) in each new race**. gaps/ holds 21 options drawn
  for the empty slots (jobs.txt; failed takes in gaps/raw/rejected).
- The page is now a picker: each tap saves a document in the artifact's database collection `picks`
  (read it with ArtifactData list). The five picks above were saved there as the starting set.

## Shelved (the user, 2026-12-26)

Committed as future intent and shelved to think of more creatures; see docs/roadmap.md (Shelved). Draft specs for the
picks: specs.md. Elemental's test: the body *is* the element (frost counts); "a <element> elemental in the shape of a
<creature>, no fur and no skin" drew it far better than "made entirely of <element>" (elemental/raw/try1 has the misses).
