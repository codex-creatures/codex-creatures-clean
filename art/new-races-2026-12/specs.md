# New-race picks: draft specs (2026-12-26)

**Drafts, nothing decided.** The races, rarities and art are the user's picks (claude.ai/artifact/Q56Q5qAgKYoxVuLrZbUMS5,
read from its `picks` collection). Everything else is Claude's draft for the user to edit: style and archetype, size,
defence lean, the %s (as the game stores them, like rosterV2.ts), soul stone pools and flavour. The %s are sized
like the roster's own at each rarity (proficiency totals: Common ~60-70, Uncommon ~68-74, Rare ~92-111,
Epic ~127-200). 🧪 Not simmed.

| Creature | Races | Rarity | Style · archetype | Size | Strong / weak def | Base HP | Atk / Rng / Mag | Agil | Mdef / Rdef / Magdef | HP % |
|---|---|---|---|---|---|---|---|---|---|---|
| Wyrmgrub | Saurian / Underkin | Common | Melee · Skirmisher | 1 | ranged / **melee** | 58 | 13 / 3 / 3 | 18 | 3 / 9 / 4 | 10 |
| Sootling | Elemental | Common | Magic · Skirmisher | 1 | ranged / **magic** | 55 | 3 / 4 / 13 | 24 | 6 / 9 / 1 | 3 |
| Carrion Wyvern | Saurian / Undead | Uncommon | Melee · Skirmisher | 3 | melee / **ranged** | 74 | 18 / 3 / 3 | 22 | 9 / 2 / 5 | 6 |
| Spark Eel | Elemental | Uncommon | Magic · Arcanist | 2 | ranged / **melee** | 70 | 3 / 3 / 22 | 22 | 2 / 8 / 6 | 4 |
| Obsidian Stalker | Geo | Rare | Melee · Skirmisher | 3 | magic / **melee** | 86 | 30 / 3 / 3 | 30 | 2 / 8 / 16 | 10 |
| Skullcrown Drake | Saurian / Undead | Epic | Magic · Arcanist | 4 | ranged + magic / **melee** | 118 | 8 / 4 / 34 | 14 | 8 / 28 / 30 | 40 |
| Thunderwretch | Undead / Humanoid | Epic | Melee + Magic · Battlemage | 3 | ranged / **magic** | 120 | 30 / 3 / 22 | 10 | 24 / 30 / 6 | 30 |

| Creature | Why the weakness | Soul stone pool | Flavour |
|---|---|---|---|
| Wyrmgrub | a soft grub: a stomp bursts it | Toxic Skin, Revitalise, Energized | Hatched blind and hungry. It'll be a dragon one day, if nothing steps on it first. |
| Sootling (cute) | a puff of soot: a spell scatters it | Trickster, Energized, Inner Fire | Lives in cold hearths and old chimneys. Shy, until you blow on it. |
| Carrion Wyvern | torn wings: shot down | Reckless, Haunting Presence, Perfectionist | Too starved to fly far, too stubborn to die. It circles whatever's weakest. |
| Spark Eel | a stray bolt: grab it and it shorts out | Energized, Perfectionist, Reckless | A loose bolt of lightning that learned to swim through the air. |
| Obsidian Stalker | glass: a heavy blow shatters it | Reckless, Perfectionist, Spiked Plating | Volcanic glass with a hunter's patience. It cuts on the way in and on the way out. |
| Skullcrown Drake | old bones under the crown | Haunting Presence, Energized, Trickster | It wears the skulls of the knights who came for it. |
| Thunderwretch | its fused armour draws every spell | Unstoppable Force, Energized, Spiked Plating | Struck down in the storm and stood back up. The lightning never left. |

## Notes for the user

- Kobold Scavenger was ticked earlier and isn't any more: left out.
- Two Saurian / Undead (Carrion Wyvern, Skullcrown Drake): fine if wanted; one could take another second race.
- Obsidian Stalker is shaped like Cinder Husk (fast glass cannon, weak to melee); Cinder Husk is now Elemental, so they
  sit in different races, but they play alike.
- Not drafted yet: codex moves (which codex moves each can learn, lib/creatures/codexMoves.ts), back views and walks
  (art), and each one's 3 starting moves come from its archetype's kits as usual.

## Coverage after these picks (by first race)

| | Common | Uncommon | Rare | Epic | Legendary |
|---|---|---|---|---|---|
| Saurian | Wyrmgrub | Carrion Wyvern | – | Skullcrown Drake | – |
| Elemental | Dust Sprite, Sootling | Flicker Wisp, Spark Eel | Cinder Husk | – | Thunderhead |
| Geo | – | – | Crystalback, Obsidian Stalker | Crystal Golem, Tunnel Wyrm | – |

Still open: Saurian Rare and Legendary; Elemental Epic; Geo Common, Uncommon and Legendary. Tunnel Wyrm as Geo / Saurian
leaves Underkin with no Epic (raised, not answered). Flame Imp fails the Elemental test (its race is still to settle).
