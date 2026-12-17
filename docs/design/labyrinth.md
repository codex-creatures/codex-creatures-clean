# The Labyrinth: runs, dungeons, rooms and bosses

Authoritative for runs as a whole: the entrance, dungeons, party, fees, room mixes, merchants, death and the haul, bosses and enemies. The walkable ("New") runs' own rules are in [walkable-layout.md](walkable-layout.md) and [walkable-play.md](walkable-play.md). Part of the [game design index](../design.md); status tags (✅ 📌 🧪 ❓ ⏸ ✗) are explained in [docs/README.md](../README.md#status-tags). **The code is the truth for numbers:** if this file and a constant disagree, trust the code and fix this file.

Moved here word for word from design.md on 2026-11-09 (the original is in [archive/2026-11-09](../archive/2026-11-09/design.md)); section numbers are kept, so references like "design.md §N" still find their place.

## 7. The Labyrinth

- ✅ **Run history** (the user, 2026-11-21: to see how people really play, and how much gold a run brings in): as each run ends (run.ts `endRun`), a line goes into `DungeonMeta.history` (`RunRecord`, the last `RUN_HISTORY` = 100, about 150 bytes each): the dungeon, walked or scroll, when it ended and how long it lasted, won / dead / retreated, rooms stood in, rooms cleared, the shortest way to the top, the gold picked up, the gold spent at and made selling to merchants and librarians (`DungeonRun.spent`, `sold`; the entry fee isn't counted), and the kind of room it ended in (`at`, since 2026-11-23: where runs are lost). Nothing on screen; it reaches the game's database with cloud saves. Old saves: none until their next run ends.
- ✅ **The Speed Scroll is shut** (the user, 2026-12-02: "I'll make it a mini game or something, but don't make it possible to play"): `SPEED_SCROLL_OPEN` (lib/dungeon/run.ts) is false, so the entrance has no toggle and every run is walked; the Abyss, which can't be walked yet, says "Not open yet". The scroll's code stays: a scroll run already under way in a save plays to its end, and the page test plays it with the switch on. What follows describes it as it was.
- ✅ **The dungeon picker** (the user, 2026-11-13; components/dungeon/Entrance.tsx): a toggle at the top, **Dungeon Crawling** (the walkable runs, by torchlight; the default) or **Speed Scroll** (the scroll map), then the dungeon picked as a showcase (its boss on a lit backdrop, its rooms, foe levels, team size, and its price or why it's shut; the UI overhaul, 2026-11-17) over a medallion each: Encampment, Cyclops, Hydra, Minotaur (to come, greyed), Abyss (a locked one says why when tapped), and an (i) on the showcase with the details. It opens on the dungeon you last went into (the newest in the run history, `DungeonMeta.history`; the user, 2026-11-27), else the Cyclops once the camp is beaten. The Enter button is in a dock along the bottom, and your creatures' panel takes whatever height is left (never under about two rows; a short phone scrolls instead) (rooms to the boss, foe levels, team size, free runs left, foes' codexes, times beaten). Dungeon Crawling is built for the Encampment, the Cyclops and the Hydra (the user, 2026-11-17: the walkable Labyrinth's 60-room, 15-to-the-lair layout with the scroll map's two large rooms, `WALK_HYDRA` 🧪; its people who wander; the whole Hydra waiting at the top, a huge creature; runs and clears the Deep Labyrinth's); the Abyss says "Speed Scroll only" there. **Speed Scroll opens for a dungeon once you've beaten it crawling** (the user, 2026-11-14; at the same fee): until then its row says "Crawl it first" and Enter "Beat it crawling first". The dungeons beaten walking are kept in `DungeonMeta.walkClears` (old saves: none, so a scroll-only win from before doesn't count); those that can't be crawled yet are always open (run.ts `scrollOpen`, `CRAWLABLE`). Klutz's quest run is walked, by torchlight (klutz.md, the first quest; since 2026-11-20). (It replaced the cards and the two "🔥 New" cards.)
- ✅ **The entrance** (the user, 2026-11-01): pick the dungeon, with its Enter button straight under it (the "?" beside it explains a run; the user, 2026-11-03), then two tabs. **Party**: Free pick
  (the default; it starts empty every time: tap the creatures that go in, up to the dungeon's team
  size) or one of **3 teams** (`TEAM_SLOTS`, lib/teams.ts: saved line-ups, up to a full
  party each; a creature can be in several). With a team picked, tapping creatures adds them to it or
  takes them out, saved at once; the screen remembers the last choice. A creature's window has
  **Add to team** (the first time, that makes Team 1; then it opens Team 1–3). Teams replaced the ★
  roster (the Inventory's ★ tab now lists creatures in a team; a team creature can't be sold).
  **Bag**: the bindle or backpack, packed there as in the Den's Bindle (components/BagPacker.tsx),
  fresh each run (teams don't remember a bag). The Inventory to pack from is laid out like the bag (5 a
  row, slot-sized, no names): drag a thing up into the bag, double-tap it, or tap it and Pack it.
- ✅ A run is a climb up a **scroll map**: you plan a route and partly see rooms ahead. The first
  step is blind. Rooms can repeat. (lib/dungeon/run.ts, map.ts)
- ✅ **Four dungeons** (`DUNGEONS`):
  - **The Encampment** (dungeon 0; the user, 2026-10-27): a new player's first labyrinth, after
    Klutz's box. 7 rooms you walk into (`CAMP_ROUTE`, the user, 2026-10-27: it should be a struggle
    to reach the chief without finding potions or some luck): rooms 1–6 are creature dens (1–2
    creatures however deep), or a stash 30% of the time (`CAMP_STASH`, 🧪 Claude's number), never
    two stashes in a row; no mysteries. Every map also has one chest (a den turned into it; the
    user, 2026-11-01), never marked on the scroll (the user, 2026-11-02: it's a find), and at least
    one stash. Up to 2 stashes are marked on the scroll (`CAMP_STASH_MARKS`), even on the blind
    first step; the chest and any other stash stay hidden (even in torch sight) till you walk in. Its first rooms ease you in like the
    Labyrinth's (below). Room 7 is the camp: its **chief**, the **Baby Cyclops** (the user, 2026-11-20: the first
    quest's thief, back "with a club this time and lots of HP"; `campChief`), Lv 5 (`CAMP_CHIEF_LEVEL`, Hard AI):
    Club Smash and Backhand, a Common maul (`CAMP_CHIEF_CLUB`: an average Common weapon's roll, the same every
    time; it can drop like any foe's gear), no armour, ×2 HP (`CAMP_CHIEF_HP`, ✅ the user, 2026-11-20) and %s of Claude's
    (`CAMP_CHIEF_PROF`), no race (neutral, the user, 2026-11-20; till then he was Humanoid). (Half HP till first beaten was tried and
    dropped the same day, 2026-11-20: the calibration gifts, a Rare creature and a Rare enchanted weapon, ease him instead.) 🧪 Sim (a lone Lv 5 Rare starter in Klutz's club and Common armour, Normal AI):
    it wins 46% against him (about 194 HP), 52% against the Uncommon chief before him (about 123 HP). As a Rare he
    gives more XP than it did (42 to the Uncommon's 34 in the page test). His sprite carries his club (the user, 2026-11-20; PixelLab, an edit of the old one with the box: samples in art/cyclops-club/). He has a mini boss's chest (never the Iron Cage Schematic). Beaten the first time, it guards
    2 cages (`campCages`): each a Common or Uncommon (even odds), Lv 2–4, of no race your party
    has, so you've a team of 3 for the Labyrinth. After that, one cage with a creature in it 20% of
    the time (`CAMP_REPEAT_CHANCE`). Opening a cage plays a short show (`CageReveal`): it rattles,
    then out pops the creature in its rarity's glow. Beating any labyrinth's boss opens with a
    celebration (`Triumph`: gold falling, your team cheering, rooms/finds/run number) before the
    haul (below; the user, 2026-11-01). The first 10 runs are free (`FREE_RUNS`), then 50 gold.
    - The **Labyrinth opens** once you've beaten it (`labyrinthOpen`; scanning 25 barcodes opened it too
      until 2026-12-03, the user); anyone who'd beaten the Cyclops keeps the way in. Until then the
      entrance shows it locked.
    - Sims (an encampment sim, since removed: a lone Rare starter in the best of Klutz's box, spamming
      its race move, no scans or pickups, heading for a stash): 27% of runs reach the chief, 13% win
      on run 1, 25% by run 4, 50% not by run 12 (Dustwraith, Veilstalker and Crystalback worst). Real
      play does far better: the user beat the 5-room version on run 1 twice, where this player won
      22% of the time. (Older, 5 rooms:) Then, with the two cage creatures in the box's leftovers, 87% of runs get through the
      Labyrinth's rooms 1–5 (a brute beats you 16% of the time, the chief ~70%); ungeared, 66%.
  Their names on screen (the user, 2026-11-03): the Encampment, **the Cyclops** (the Labyrinth below),
  **the Hydra** (the Deep Labyrinth), **the Minotaur** and the Abyss. "The Labyrinth" is still the place as a whole (the
  Den's archway, Klutz's hunts).
  - **The Labyrinth:** 15 rooms to the lair, 1 large room, enemies Lv 1–7, boss the **Cyclops**.
  - **The Deep Labyrinth:** opens after your first Cyclops clear. 15 rooms, 2 large rooms, enemies
    up to Lv 17, boss the **Hydra** (below; it replaced the Warden's pack here, the user, 2026-10-30).
  - ✅ **The Minotaur** (the user, 2026-11-21; dungeon 4, as saves held 0–3: `DUNGEON_ORDER` puts it between the
    Hydra and the Abyss): opens after your first Hydra clear (`minotaurOpen`). The first dungeon fought **5 against 5**
    (`squadsOf`: the Abyss's counts below). The Deep Labyrinth's map (crawlable: the Hydra's walked layout, then
    Speed Scroll), foes Lv 15–26 by depth (the user, 2026-12-02; Lv 11–21 till then: dens 15–18, 17–21, then 19–23 from room 11, brutes 2 and mini bosses 3 above, at most 26) with the Hydra's rarities but a mini boss's gear Epic, foes' codexes up to
    Epic (half off-race), gold ×2.5, entry 300 gold. Its boss is **the Minotaur** (below). Its runs and clears are
    `minoRuns` / `minoClears`. 🧪 The numbers are Claude's.
  - **The Abyss:** opens after your first Minotaur clear (`abyssOpen`; the user, 2026-11-21: before, after the first Deep
    Labyrinth clear, 2026-10-26; anyone who has been into the Abyss keeps the way in). The Deep Labyrinth
    again (same map, same creature rarities) with higher levels (Lv 18–28 by depth since 2026-12-09; 15–26 till then) and every piece
    of enemy gear a rarity up; gold ×3. Walked since 2026-12-09, patrols only (below). Its boss is **the Brood Mother**
    (below; since 2026-12-09: till then the **Warden's pack**, a Legendary plus Epic guards, Warden Lv 25, retired by the
    user). 🧪 The levels and gold are Claude's numbers.
    - **Fought 5 against 5** (the user, 2026-10-27): your whole party of 5 goes in, and foes come in
      matching numbers (`ABYSS_SQUADS`, `squadsOf`): dens 2 in the first 2 rooms, 2–3 to depth 4, 3–5
      deeper; brutes and mini bosses (and a storehouse's guard) come in pairs; encampments 3–5 (an
      ambush 3) with a 30-round fuse; the Warden has 4 guards. No two foes in a fight are the same
      species. 🧪 The counts are Claude's, about 5/3 of the usual. The user kept brutes and mini
      bosses as pairs, and the party at 5 (so no bench in the Abyss), 2026-10-27.
- ✅ **Party** (the user, 2026-11-02): the creatures that go in are picked at the entrance: 3
  (`TEAM_SIZE`; 5 in the Minotaur and the Abyss: `teamSize`). A team holds up to 5 (`PARTY_SIZE`); a bigger team
  than the dungeon takes sends its first ones. No bench and no picking at the map (it shows the team,
  to change who leads). Entering with nobody picked asks you to pick.
- ✅ **PvP** (built 2026-11-01, waiting for its first two-player test): live duels with a friend, from the quest board. See §12.
- ✅ **Entry** (`ENTRY_FEES`, `entryFee`, the user 2026-10-31: a gold sink that grows with the loot, and a nudge to scan): the Encampment 50 gold after its first 10 free runs (`FREE_RUNS`), the Labyrinth 100, the Deep Labyrinth 200, the Minotaur 300, the Brood Mother 500 (the Abyss till 2026-12-09). No free Labyrinth runs; Klutz's quest run is free.
- ✅ **Room mix** (`ROOM_MIX`): creature den 40, healing pool 20, lurking brute 10, chest 10,
  stash 10, merchant 5, card witch 5.
  - **Mystery "?" rooms** (`MYSTERY_MIX`) are a gamble: 45% a mini boss, some good wanderers
    (librarians appear only here), and the rest ordinary rooms. They're meant to be high risk,
    high reward. Don't soften them.
- ✅ **Dens scale with depth** (the user's fix after progression sims): the first 2 rooms hold 1
  creature, up to depth 4 hold 1–2, deeper hold 2–3.
- ✅ **Gentle start, the Encampment's and the Cyclops' Labyrinth's** (the user, 2026-10-19, as the game felt too hard
  without scanned gear): no mini boss (nor a guarded storehouse) before room 7 (`MINIBOSS_FROM`);
  the first 2 rooms are creature dens 90% of the time (`FIRST_ROOM_DENS`, otherwise a room with
  no fight), their creatures Lv 1 60% / Lv 2 25% / Lv 3 15% (`FIRST_ROOM_LEVELS`).
  Lighter-armed foes (the user, 2026-10-26, `LIGHT_GEAR`): rooms 1–3 no weapon but all 3 armour
  pieces (they were 1–2 pieces and too easy to one-shot: the user, later on 2026-10-26); rooms 4–7 a weapon and 1–2 armour pieces; deeper as rolled. Mini bosses
  and the Cyclops are armed as ever. The piece that drops is always one they wore.
- ✅ **Map** (the user, 2026-10-19): a large room is never before room 5 (`LARGE_FROM`), and the
  scroll marks 7 corridors from the start (`KNOWN_CORRIDORS`), no two touching the same room.
- ✅ **Large rooms** (`LARGE_MIX`): Encampment (Rares guarding cages that may hold a creature you
  keep, in 3 variants: plain, ambush, rigged; no ambushes in walked runs for now, the user, 2026-11-09:
  one rolls as a plain camp, `WALK_AMBUSH`). What one pays grows with the dungeon (the user, 2026-12-14: "you barely
  get anything for the huge risk"; `ENCAMP_BY_DUNGEON`): gold 100–150 in the Cyclops, 150–250 the Hydra, 200–300 the
  Minotaur, 300–450 the Brood Mother (as listed, not times goldScale); cages 1–3, 2–3, 2–4, 2–4, each holding a creature
  half the time (`ENCAMP_CAGE_CHANCE`, as before); and the creature's rarity at least Uncommon, so never a Common (Rare
  from the Minotaur down), a rarity up 15% / 25% / 25% / 35% of the time, at most Rare in the Cyclops and Epic below it (never
  Legendary). Rare-or-better creatures per room: about 0.41, 0.66, 1.5, 1.5 (Epics about 0, 0.19, 0.49, 0.62); it was
  0.3 everywhere. 🧪 The ambush pair stand side by side in the battle room,
  drawn like the Cyclops's hands (tap the one to hit), not as cards. The drunk one, foes on ×3 HP, was removed by the user
  on 2026-10-26: nothing answered it once damage types went), Library (codexes to find, or a librarian
  selling) and Storehouse (mostly materials, sometimes guarded by a mini boss).
  - 🧪 Content visible 50%, storehouse guard 35%, equal variant odds, and a rigged timeout ending
    the run (loot kept) are Claude's defaults.
- ✅ **Card witch:** higher or lower on cards 1–11. Each correct guess wins a creature card. Lose and
  she stabs a creature: an illness costing 15% max HP per action for 3 actions.
  - ✅ (the user, 2026-10-19) Her deck is 33 cards: 1–11 in each of three suits (Melee, Ranged,
    Magic, for variety). Every card, the first included, is drawn evenly from what's left; played
    cards are gone. The same number again ("stick") is a push: guess again.
  - ✅ Walking away (or winning all 10 prizes), she turns over the card that would have come next.
  - ✅ (the user, 2026-10-19) She offers a game; accept and it opens in a window over her room. Her card keeps the
    creature card's shape and rarity trim, laid out like a playing card: the prize's sprite in the middle, the number top
    right and bottom left, the suit (attack style) top left and bottom right. Lower to its left, higher to its right, walk
    away under it. The next prize lies face down behind it (its rarity shows); a right guess sparkles the card away and
    the one behind comes forward (`nextPrize`, components/WitchWindow.tsx).
- ✅ **The Scroll button** (looking at your map again inside) works 2 times a run (the user, 2026-10-25,
  `SCROLL_LOOKS`), and not while the map's first look at the entrance is open; tapped while the
  scroll's already out, it puts it away and costs nothing; a flare still shows
  the map on top. Every scroll (the Encampment's shorter one too) fits the window, with no
  close-up drag view. On the scroll, a stash is marked with a loot sack and a chest with a
  treasure chest (their art, also in the room's title).
- ✅ **Tools:** Torch (id `flare`: it was the Flare until 2026-10-30, and old saves are renamed on load; re-view the map and light around you, twice as far as your own light), clairvoyance scroll (reveal any room
  and its surroundings; 200 gold at merchants). Merchants carry 5 wares. Also found (the user,
  2026-10-20): a flare in 10% of stashes and 20% of chests, a clairvoyance scroll in 5% of stashes and
  10% of chests (`STASH_TOOLS`, `CHEST_TOOLS`), on top of what they already hold. A chest holds at
  most 5 things (`CHEST_SLOTS`, `capSack`): rolled more, the least rare fall out (gold first, then
  Common, Uncommon…).
- ✅ **Stashes and money stashes** (the user, 2026-11-23; `MONEY_STASH`, `withMoney` in lib/dungeon/run.ts): a
  stash is 2 potions and a last roll: another potion 25%, a weapon or armour piece 25%, nothing 50% (that half held
  100–250 gold until now: `STASH_LAST_ROLL`). The gold didn't grow with the dungeon, so it was half the Cyclops's
  gold and a quarter of the Minotaur's. Now **1 stash in 4 is a money stash** (a campfire's stash too): on top of
  what it holds, 300–450 gold in every dungeon (`MONEY_GOLD`; the user, 2026-11-26: it was times the dungeon's gold
  scale, up to 1,125 in the Minotaur's, but one stash already pays back the entry fee and more). Its loot window
  says "The money stash". Rolled from the run's seed and the room, so nothing else a run rolls moves; a run under
  way keeps the stashes it had. About the same gold as before in the first two, about 750 more a full clear in the
  Hydra's and 1,100 in the Minotaur's. 🧪 Claude's numbers, the user's yes. ✅ **Its look** (the user's pick, 2026-11-23: "the red with gold one", and "a 3D asset"): in a walked run its
  sack is the stash's own 3D sack in wine-red cloth with a gold-stitched seam (`MONEY_CLOTH`, public/sprites/props/sack3d/wine.png),
  tied with a gold cord, a few gold coins on the floor at its foot and, once it's open, a heap of them in its mouth
  (`Sack`'s `money` in components/Props3D.tsx; `Thing.money`; on /lab/props beside the stash). Its loot window shows
  the same sack, open (public/sprites/props/money_sack_open.png). The other look tried, a gold coin on the burlap, is in
  art/money-stash-samples/.
- ✅ **Golden chests and Gold Keys** (the user, 2026-11-13): 10% of mini bosses (`GOLDEN_CHEST`,
  rolled with the room as `Room.golden`) guard a golden chest instead of
  the rickety one. It opens only with a **Gold Key** in your bag, which is used up (no key: it stays
  locked, and it isn't in the haul). Inside: the mini boss's dropped gear as usual, and, instead of
  its gold, potions, extras (the cage schematic included) and XP scroll, 500–1000 gold (`GOLDEN_GOLD`)
  and 5 weapons and armour (`GOLDEN_DROPS`, walkRooms.ts `goldenDrops`; weapon and armour as often as
  in a chest) at Rare 65 / Epic 30 / Legendary 5 (`GOLDEN_RARITY`), Legendary only from the Hydra on
  (`GOLDEN_LEGENDARY_FROM`; in the Cyclops Rare and Epic share its odds, about 68 / 32). Keys are
  rare on purpose: the idea is to carry one into runs, waiting for a golden chest (the user,
  2026-11-14). Ordinary chest rooms can be golden too (the user, 2026-11-21, so players see them and
  want a key): never before room 7 (`GOLDEN_FROM`), then 5% in the Cyclops' Labyrinth, 10% the
  Hydra's, 15% the Minotaur's and the Warden's (`GOLDEN_CHEST_ROOM`; none in the Encampment). Same key;
  inside, 500–1000 gold and the 5 golden finds in place of the chest's own. Walked, it's drawn as the golden chest, glowing (it was the plain chest until 2026-11-27). A full map then holds
  about 0.65 golden chests in the Cyclops, 0.9 in the Hydra and 1.15 in the Minotaur (sim of whole
  maps, 2026-11-21). The Gold Key is a Legendary tool (`gold_key`; Epic until the user's change of
  2026-11-16, when every key already found was taken back from saves: `dropOldGoldKeys`, lib/save.ts,
  removes any key that isn't Legendary on load) in 10% of chests (`CHEST_TOOLS`); it takes a bag
  slot, stays in your bag between runs as tools do, and isn't sold by merchants (they buy it for 200).
  Walking, it's the 3D chest with its own gold faces (`GOLDEN_FACES`, public/sprites/props/chest3d-gold/,
  the user's pick, 2026-11-16) and a Legendary glow on the floor round it, as a deck with a Legendary in it has.
- ✅ **Selling to the merchant:** his room, and a librarian's, show your whole bag under the cart or shelf (since
  2026-11-21; it was a cut-down one with Sell and Use): tap a thing to sell it to make room, drink, equip, read or
  teach it, or drag it onto one of your creatures, as between rooms. Sell is at the same prices in both rooms
  (`buysHere`; selling to a librarian is Claude's default, 2026-10-23). A codex can't be bought with a full bag
  (the user, 2026-10-23). A merchant's cart stays as rolled: what you buy stays in its slot, sold (`waresFor`'s
  `bought`), and nothing new is stocked in its place (2026-11-21).
- ✅ **Codexes in the bag** (the user, 2026-11-21): a codex you carry, found this run or packed at home, can be
  taught during the run as at the bookcase: tap it and Teach someone in your party, or drag it onto them (only
  those who can learn it light up); a creature with its move slots full picks one to forget first. It's used up.
- ✅ **No bag once you're seen:** from a room's foes' "!" till the fight, the Bag can't be opened (a window
  stops the walk, so it was a free moment to drink or swap gear); the Party can still be reordered (the user,
  2026-11-21).
  - ✅ Prices (decided 2026-10-19; `merchantOffer`, lib/dungeon/run.ts): weapons and armour at the crate's sell price; potions, materials,
    scrolls and tools at half his price (`MERCHANT_BUYBACK`); codexes at half the librarian's. Klutz's club can't be sold.
    Claude's defaults, added 2026-10-19.
- ✅ **Potions** (`POTIONS`, lib/dungeon/run.ts): a Lesser Potion restores 100 HP (50 gold), a Healing Potion 200 (100 gold);
  doubled 2026-12-18 (the user: creatures have far more HP since Big moves, so they'd become redundant). The **Greater Healing
  Potion** (Epic, the user 2026-12-18) restores half the creature's max HP, 600 gold. 🧪 Where it's found (`GREATER_POTION`, Claude's
  numbers, each on its own dice): a merchant's extra row 10%, boss chests 25%, mini-boss chests 10%, 30% of a scan's Epic
  consumables (`SCAN_GREATER_SHARE`), and corner crates now and then. Its picture: a gold-rimmed flask (items/greater_potion.png, approved 2026-12-18).
- **The bigger merchant** (the user, 2026-10-23; the Labyrinth's and the tavern's alike; the user
  wants him to keep growing). ✅ Built: the cart (`MERCHANT_SLOTS` = 15, always 15 spaces shown; 10 until 2026-12-16):
  always a Healing Potion, Lesser Potion and Torch; rare wares rolled one by one (backpack or, once
  owned, a backpack upgrade 20%; a schematic for each of the Den's ladders 20%, as the next one you need ([items.md](items.md): the Den's ladders); Revival Elixir 25%;
  Experience Scroll 30%; clairvoyance scroll 40%); materials fill the first 10 spaces (`MERCHANT_FIRST_ROWS`).
  🧪 **The extra row** (the user, 2026-12-16: "making his visit more exciting"): then a Tattered XP Scroll 50%, a Greater XP
  Scroll 10%, a Common or Uncommon codex 30% (`MERCHANT_SCROLL_CHANCES`, `MERCHANT_CODEX_CHANCE`), and 35% of the time a second lot
  of one of his materials (`MERCHANT_SECOND_MATERIAL`). The extra row rolls on its own dice, so the walked world's layouts
  are unchanged.
  🧪 **Tavern material prices** (the user, 2026-11-02: at the Labyrinth's prices you'd buy the lot
  every time; 500 for an essence stone is the benchmark): planks ×5 150, nails ×5 100, metal bars
  ×2 300, stone 300, essence stone 1,000 (`TAVERN_MATERIAL_PRICES`, lib/tavern.ts; Labyrinth 40 / 30 / 90 / 150 / 500;
  stone and essence stones the user's, 2026-11-03). Essence stones are on only 1 cart in 3 (`chance` in `MERCHANT_MATERIALS`). He buys materials back at half the Labyrinth's price at both.
  ✗ Dropped (the user, 2026-11-04: armour comes at the right rate as it is): gear on the cart
  (0–2 weapons or armour pieces at 2× the crate's value) and armour priced like weapons
  (`PIECE_VALUE` stays).
- ✅ **Death / retreat:** a party wipe ends the run. Items left on the room floor are lost; what's in
  your bag comes home. Retreating keeps the witch's winnings. Going back to the Den mid-run is a
  retreat (after a "Leave the labyrinth?" check): runs can't be paused.
- ✅ After a boss clear, **the haul** (the user, 2026-11-02: one looting screen, then home; it
  replaced the boss room's chest, the summary and the walk back): your bag's free space, then the
  boss's chest (and the Encampment's cages), then everything you left on the floors. "Sort" opens
  either one to take things into your bag or put things down; then **Return to Den** (a check
  first if anything rare is left). Only what fits in your bag comes home; gold and creature cards
  come free, the rest stays (the user, 2026-10-26: on 2026-10-23 everything came home, but most of
  it was junk). The Cyclops' first rugged backpack goes on straight away.
- ✅ **Healing pool (Den):** heals 25% HP an hour on one global clock, runs included.
  - 🧪 The rate is Claude's default (the user said "slowly"). The user plans upgrades and elixirs,
    and may use it as a monetisation lever later. (The entrance's "Testing: heal now" and the
    pool's "Heal everyone now" were removed ahead of the alpha, 2026-11-24.)
  - ✅ **Everyone comes home at full health** (`HEAL_AT_HOME` in lib/dungeon/run.ts, on since
    2026-10-19), in every dungeon for the alpha (the user, 2026-11-24), **but the Abyss** (`WOUNDS_HOME`, since
    2026-12-09: its wounds come home, below). Set it to `false` to bring the pool back everywhere.
  - ✅ (built 2026-12-09: Bosses, "Wounds come home from the Abyss") **The Abyss is meant to be the first dungeon whose wounds come home** (the user,
    2026-11-24): its team heals in the pool, the others' still at once. Not built: today the switch
    is one for every dungeon.
  - 🧪 Kept on for now (the user, 2026-10-20: healing after death "stays as it is now"; the other
    options, a slow pool 25%/h, a faster pool 50%/h or a quick heal to half then the pool, set
    aside). **It's a testing convenience, not the settled design** (the user, 2026-11-09): the game
    no longer labels it as testing (the user, 2026-11-20: "it will stay like that for a while"; app/pool says
    plainly that creatures come home at full health), and the pool above is what it switches back to.
- ⏸ **Re-entry cooldown** as the anti-farming bar: set aside (the user, 2026-11-04). The gold fee
  is the bar, and that's enough for now. (Its cooldown potions were to come from the barcode
  merchant, since dropped.)
- ✅ **The Labyrinth's look** (the user, 2026-11-09): a stylised 2D three-quarter-perspective dungeon
  giving an illusion of depth ([walkable-play.md](walkable-play.md) §5,
  [world/rendering.md](../world/rendering.md)). Voxel-style rendering is not the objective (it was
  once noted as a likely long-term direction, never committed).

### Bosses

- 🧪 **Tougher bosses** (the user, 2026-12-02: the bosses hold the best loot, so they should be the true
  test; the way to them needn't get much harder). `BOSS_TOUGHER` (lib/creatures/bosses.ts) multiplies
  each boss's HP and the damage of every hit it lands, on top of everything below. Set (the user, 2026-12-02): the Hydra's and the Minotaur's damage ×1.5, their HP as it was (the Minotaur's was raised before and Cleanse makes big damage hard; the Hydra a damage race); the Cyclops as it was. A Lv 21 Legendary and two Epics in Epic gear: the Hydra 92% → 60%, the Minotaur (five of them) 70% → 60%. Sim with
  tests/bossSim.test.ts (`SIM_T`).

- ✅ **The Cyclops** (lib/creatures/bosses.ts, lib/combat/bossAi.ts), each phase with a full health bar:
  1. A melee tank. Stomp (about 1 in 3) can cripple you, so swap out. It has an occasional costly Eye Laser. (A Meditate heal with a
     3-turn cooldown was decided too, then dropped by the user, 2026-11-04: its strength is right.)
  2. At half HP it becomes **2 crawling hands**, both on the field at once (you pick a target):
     fast, strong melee.
  3. Then **the Eye** leaves the skull: ranged, in Float stance, with very high melee defence.
  - It's meant to take a few attempts (sims: a median of about 12–13 runs to the first kill).
- ✅ **The Hydra** (the Deep Labyrinth's boss; the user's spec, 2026-10-30; `HYDRA` in
  lib/combat/bossAi.ts, `HYDRA_PARTS` in lib/creatures/bosses.ts). Lv 16, no race.
  - **Three heads, all on the field**, left to right as drawn (the user, 2026-11-04): the Spitter
    Head (ranged), the Hex Head (magic), the Fang Head (melee). You tap a head (or its label) to aim
    at it. ✅ **Weak spots, no resistances** (the user, 2026-10-30): every head has the same defences,
    and each takes **1.5×** from the style that beat its own in the old triangle (`weakTo`,
    `WEAK_SPOT` in lib/combat/engine.ts): the Fang Head from magic, the Spitter Head from melee,
    the Hex Head from ranged.
  - **One head acts a round**, always left to right, starting from a random head; a head that's
    down is skipped.
  - **Toxic Breath:** once, in a random round from 3 to 5, the head whose turn it is breathes
    instead. The cloud hangs for 3 rounds: your creature on the field, and every creature that
    comes in while it hangs (a swap or a replacement), is poisoned for **2.5% of max HP a round for
    20 rounds** (50% in all). A creature that's already poisoned isn't poisoned again. Once a cloud
    has cleared, each turn has a 20% chance of another breath.
  - ✅ **Flame Spit** (the user, 2026-12-02): after a breath, the Spitter Head's next turn is Flame Spit
    (`flame` in the boss's state; `hydraTurn`). A weak shot (10 power), but if the cloud still lies under
    your side it goes up in flames: **double damage**, and the cloud is gone (an ignite, as Emulate). Clear
    the cloud first (Cleanse, Flame Body…) and it's just the weak shot. A creature that can't burn (Geo,
    the Inner Fire stone: `burnImmune`) takes no more; Inner Fire heals from it, as from any fire move.
    On screen (2026-12-04, the user: "make it clearer where the damage comes from"): the cloud stays
    until the shot lands, then flames rise on the creature hit, the lair flares orange, a banner says the
    cloud bursts into flames, the hit reads "×2 IGNITED!" and the fire that follows "CLOUD FIRE!" (the
    attack event's `ignited`; the same for Emulate in a room fight).
  - **Heads grow back** 5 rounds after one goes down; another head going down starts the count
    again. One head grows back with 75% HP, two with 50% each. All three down at once kills it.
  - 🧪 Its numbers (head HP, attack, defences, the moves' damage) are Claude's, set against the
    Warden's pack by sim (since removed; 200 fights: an Epic and two Rares, Lv 16, in Rare gear,
    full health, no potions, the Normal AI): the party beats the Hydra 56% of the time, the Warden's pack
    40%; 17–18 rounds. (With resistances as well, before the user dropped them: 29%.)
    Then the user had every head's HP raised 25% (longer fights, so the poison does more): the
    party now beats the Hydra 23% of the time (the Warden's pack 38%), in about 20 rounds (150 fights).
  - ✅ Art (the user's pick, 2026-11-04): one Hydra, four legs and a tail, three necks from the
    shoulders, green acid on the left head, purple magic on the middle one. Drawn whole (192×160)
    for each of the 8 mixes of heads cut off, a cut head a bloody stump
    (`public/sprites/creatures/hydra/hydra-<spitter><hex><fang>.png`, 1 = cut; `hydraSprite`;
    `HydraBody` in components/BossStage.tsx). The heads' names and health sit in a row above it.
- ✅ **The Minotaur** (its own dungeon's boss; the user's spec, 2026-11-21; `MINOTAUR` in lib/combat/bossAi.ts,
  `MINOTAUR_PARTS` in lib/creatures/bosses.ts). Lv 20, no race, one fighter against your five.
  - Each round it rolls one of its moves, all equally likely (`MINOTAUR.ROLL`), and **rolls again if that one's on
    cooldown or would do nothing** (the user, 2026-11-21, after playing it: harder but fairer, still random):
  - **Horn Charge:** from round 2, with a **7-round cooldown** (counted from the charge), it lowers its
    horns, and a warning says so ("The Minotaur charges up a huge swing! Next round it fells whoever stands in front
    of it"). Next round it charges, and **whoever is in front of it then falls, whatever its
    health**: no armour set, brace or dodge saves it (a Mega Smash-style charge with `kill`). Swapping doesn't dodge
    it; it picks who takes it. (Fear or a stumble delays it.)
  - (**Water Body**, a roll every 7 rounds at most that washed venom, poison, bleed and burns off it, gave way to
    every boss's **Cleanse**, below, on 2026-11-23: the venom went straight back on. A fight saved with it carries on with it.)
  - **Kick** (2-round cooldown, so never two rounds running; only with someone on your bench; was Sweeping
    Horns): a hit, then your creature is
    knocked aside and a random teammate comes in (a seal doesn't hold), which may leave the wrong one in front of a
    charge.
  - **Labrys Cleave** (heavy) or **Horn Jab** (quick).
  - 🧪 Its numbers are Claude's, set by sim (50 fights each: 5 random creatures Lv 20, the Hard AI, which doesn't
    play the charge round as a person would): 5 Epics in Epic gear beat it about half the time, losing about 4 of
    their 5 (the Hydra, 3 Epics Lv 16 in Epic gear: about two thirds). Its HP went up 25% after the first sim (80%).
  - ✅ Art (the user's pick, 2026-11-21): `public/sprites/creatures/minotaur.png`, sample 1 of `art/minotaur-samples/`, trimmed.
- ✅ **The Brood Mother** (the Abyss's boss; the user's spec, 2026-12-09; `BROOD` in lib/combat/bossAi.ts, `BROOD_PARTS`
  in lib/creatures/bosses.ts; built 2026-12-09). Lv 26 (`BROOD_LEVEL`), no race; she took the Warden's pack's place (the
  user: "retire it"; a run rolled before keeps its Warden). 5 against 5, as the Abyss is fought.
  - **The user's design:** a spider with **a lot of HP**, who **spawns 2 spiders every 2–3 attacks**, **poisons**, and
    **heals a little every time one of her babies attacks**.
  - **She starts alone**, her brood behind her and **six spots** in front of her (the user, 2026-12-10: "they can just
    scuttle from behind her to in front of her… 6 max", then "6 at any time out, but unlimited brood"). Each round she
    cleanses (every boss's **Cleanse**, below), or, when her count runs out, **two scuttle out** in front of her in place of
    an attack (after every 2 or 3 of her attacks, rolled each time: `HATCH_EVERY`); up to **six out at once**, and her
    brood never runs out: a killed one's spot fills again. (Six in all, no more, was built for an hour: it made her easier,
    alone once her six were dead.)
    Otherwise she spreads silk, snares or bites: **Venom Bite** (poisons, 🧪 2% of max HP a round for 10 rounds) or **Leg
    Strike** (heavier), even odds, Leg Strike on one already poisoned; now and then (🧪 30%, 4-round cooldown) **Web Snare**
    instead (the user, 2026-12-09: "a special attack which snares the creature preventing it from swapping for 1-3
    turns"): a light hit, and the creature hit can't swap out for 1–3 rounds.
  - **Spread Silk** (the user, 2026-12-10: "slows down your creature but speeds her and the brood up, it also clears all
    other effects and cannot have an effect under it while in place, but it can be burned off with a spell that would
    ignite"; "effects" answered as ground only): silk over the floor for 🧪 4 rounds (`SILK` in lib/combat/bossAi.ts).
    In the turn order your creatures go at 🧪 ×0.7 their speed, hers at ×1.3; laying it wipes everything lying on the floor
    on both sides (your Blood Sacrifice pool, a cloud, caltrops), and nothing else can be laid while it's there. A fire move
    burns it off: 🧪 Firebolt, Fireball, Sun Blaze, or any move that ignites or burns (Emulate, Flame Spit). She lays it
    whenever something lies on the floor, else 🧪 25% of her turns, off its 🧪 6-round cooldown. Drawn as the Silk Floor web (art
    approved 2026-12-10, public/sprites/fx/silk_floor).
  - **Every spiderling out bites each round** (Brood Bite, 🧪 16 damage, 10 till 2026-12-10), and **each bite that lands
    heals her 🧪 1% of her max HP** (`BROOD.HEAL`, `bossFeeds`; 0.5% till 2026-12-10: the user, "they need to do more
    damage and heal her more"). Tap her or any spiderling to aim (`BroodBody` in components/BossStage.tsx: her big, six
    fixed spots at her feet in two rows of three).
  - **A spiderling killed bursts** (the user, 2026-12-10: "when they die they blow up and deal some damage and it multiplies
    the more that die at once"; answered: on your creature in front): 🧪 2% of its max HP, times its place in that round's
    bursts (`BROOD.BURST`, `broodBurst`): one alone 2%, three swept at once 2 + 4 + 6 = 12%. (A fight sees 20–30 bursts:
    4% made her unbeatable.)
  - **The brood plays fast** on the fight screen (the user, 2026-12-10: "all the brood attack at once… visually shows a lot one
    after the other"; the healing and their arrival quicker, with no text): a spiderling's bite is a 🧪 0.28 s step, her feeding
    0.18 s, the brood scuttling out 0.22 s with no banner (`BROOD_MS` in components/BattleScreen.tsx). The bites already
    land back to back (the spiderlings act together in the turn order); only the pace changed. Their damage numbers stack on your
    creature, each new one above the last (`LingeringFloat`, every fight), and a spiderling killed flips on its back and fades
    (`.brood-dead`).
  - **She falls, the brood scatters** and the fight's won (`bossFallen`).
  - 🧪 Her numbers are Claude's, by sim (the hard AI, five Epics and Legendaries at Lv 26, 12–14 fights a row, so ±15%):
    her build is the Minotaur's at her level, the most HP of any boss as each is fought (1,878 to the Minotaur's 1,543),
    `BOSS_TOUGHER` ×1; spiderlings base HP 24. **After the 2026-12-10 rework (16 fights a row): in Epic gear a party wins
    about 6%; in Legendary gear about 44%; against her grown +50%, none; a Blood Sacrifice team none** (it was her easy
    way in: the silk wipes the pool). Before it: 15% / 50%, and Blood Sacrifice soloed her. With the bite at 22, heal 2%
    and bursts 4%, no party won.
  - **Her brood patrols the Abyss** (the user: "her brood being found throughout the dungeon too… they spawn alone and patrol,
    sometimes as groups of 2"; lib/dungeon/brood.ts): 🧪 `BROOD_SHARE` 50% of its dens hold one spiderling (25% till
    2026-12-10, the user: "I think we add more"; about 11 patrols a run), or (`BROOD_PAIR` 30%) two moving as one, fought
    together; they always walk. They're her small fry (the user: "lower level and hp, around 140 hp on average, but have some
    variance on the level you can find"): each 🧪 9 below its den's level, give or take 4, never under Lv 5
    (`BROOD_LEVEL_DROP`, `BROOD_LEVEL_SPREAD`, `BROOD_LEVEL_MIN`): Lv 5–21, about 140 HP on average (60–250) with their gear. Quick (the user: "high agility but not huge"): 🧪 +65
    agility in the fight (`BROOD_PATROL_AGILITY`, run.ts), about 150 on average to your Lv 20–26 Epics' and Legendaries' 128, so
    they mostly bite first and a quick creature can kill one before it does. As any spiderling bites you, the top of the
    screen says "The brood feasts on you for their mother" (`BROOD_CAPTION`). **Each bite of theirs that lands adds 1% to her max HP for
    the boss fight** (the user), up to 🧪 +50% (`BROOD_GROWTH_MAX`; `DungeonRun.broodBites`, `broodGrowth`, `broodGrown`).
  - Her chest is the Warden's (the user: "as is"), below. Art (the user's pick, 2026-12-09): sample 1 of
    art/broodmother-samples, `creatures/brood_mother.png` and `brood_spiderling.png`, trimmed; her head
    (`brood_mother_head.png`, cut from it) wherever a boss's head shows. **/lab/brood** (live, writes no saves): fight her
    yourself on the real fight screen, with your own creatures or a test party, her grown 0, +25% or +50%.
- ✅ **The Brood Mother's dungeon, walked** (the user, 2026-12-09; it was **the Abyss** till then, the user: "no longer called
  the abyss, instead the brood mother"; on screen "The Brood Mother", "The Brood's Nest" under it; its id stays 3): Dungeon Crawling (`CRAWLABLE`), the Deep Labyrinth's walked layout as the
  Minotaur's; foes 🧪 **Lv 18–28** by depth (15–26 till then); **only patrols**: every den and brute's room with 2+ foes is
  a creature pack (`PACK_SHARE` 1), the themed packs kept (the user: they lean to a few races each, so you need a diverse
  team); mini bosses, the card witch, the merchant and the librarian stay (the user). **Entry 500 gold** (the user: 750 for a few hours,
  then back to 500). **Golden chests** more often (the user): 🧪 a chest room 30% (15%), a mini
  boss's chest 20% (10%: `GOLDEN_CHEST_IN`).
- ✅ **Wounds come home from the Abyss** (the user, 2026-12-09; decision 15's plan): its team comes home hurt
  (`WOUNDS_HOME`, `freeHealing`), every other dungeon's at full health as ever (a creature that goes on another run comes
  home from it whole). The healing pool holds any number (it always did) and heals 25% an hour; **a potion from the bag
  can be given to a creature soaking there** (`drinkInPool`; app/pool). Old wounds were cleared once on the first load
  after (`DungeonMeta.woundsKept`).
- ✅ **Cleanse** (every boss; the user, 2026-11-23; `BOSS_CLEANSE` in lib/combat/bossAi.ts). Bleed, venom, poison and
  burns take a share of max HP a round whatever a boss's defences, and a boss can't leave the field to shake them
  off, so they beat every boss: in the 2026-11 audit's sims, parties with Obsidian Arrows, Rabid Bite or Choking Smog
  won every fight against the Hydra and the Minotaur, in 8 to 11 rounds. Now, the round after any part of a boss on
  the field ends a round with one of those on it (`after` 1), it spends its turn on **Cleanse**: Crystal Armour's
  ward under a plainer name (the user: "so it's clear"), over every part of it on the field. Their status effects
  go (cripple and weaken too), and none stick for 3 rounds. One part cleanses for all: the Hydra's head whose turn
  it is; one of the Cyclops's hands, while the other fights on. The Minotaur doesn't while it's wound up for its charge.
  - 🧪 Claude's numbers, by sim (the same parties with and without the move, 20 to 40 fights each, Normal AI). The
    Hydra, against three at Lv 20 in Epic gear: Obsidian Arrows wins 78% (53% without it) in 19 rounds, where it won
    100% in 10; Rabid Bite 70% (48%); Choking Smog 90% (55%); Razor Arrows 85% (55%). The Cyclops, against three at Lv 10 in Rare gear: 95% (75%), 68% (55%), 88% (75%) and 85% (65%). **The Minotaur still falls
    to them every time,** but in 19 to 21 rounds, not 9 to 11: one tick is a tenth of a very big health bar, and
    its charges fell someone every 8 rounds, so a shorter fight is a won one. Also simmed: waiting two rounds (the
    Minotaur in 15 rounds), and a Cleanse that doesn't cost the turn (no better against the Minotaur). **That's
    as meant** (the user, 2026-11-23): the Minotaur was designed to want some share-of-max-HP damage to help
    bring it down, and Cleanse is there so it isn't over in 10 rounds. Leave it.
- ✅ **Boss rewards** (the user, 2026-11-23; `BOSS_LOOT`, `bossChest` in lib/dungeon/run.ts): each boss has its
  own chest (until then every boss opened the Cyclops's, so the Hydra and the Minotaur paid no better than it
  did). The Cyclops's first is also the Rugged Backpack; the Hydra, the Minotaur and the Warden drop a strongbox.
  🧪 Claude's numbers, the user's yes ("as long as the increased challenge is in line with the loot"):

  | | Cyclops (as it was) | Hydra | Minotaur | Warden (the Brood Mother's since 2026-12-09) |
  |---|---|---|---|---|
  | Weapons and armour | 3–5, any rarity (a scan's odds) | 4–5: Rare 65 / Epic 30 / Legendary 5 (a golden chest's), one at least Epic | 5: Epic 85 / Legendary 15 | 5: Epic 60 / Legendary 40, one Legendary |
  | Enchanted (Rare or better) | 10% | 25% | 50% | all |
  | The fight's gold | 80–120 | 500–700 | 800–1,100 | 1,200–1,600 |
  | Essence crystals | none | 1, half the time | 1 | 2 |
  | XP | 200 a part (800) | 200 a head (600) | 600 (it was 200: one part) | each foe's own |

  Each also holds 1–2 codexes and 1–2 potions (10 rolls at most, gear cut first), an XP scroll half the time, a
  Revival Elixir half the time, the Den's plans, and now and then a soul stone, as before. A boss's gold is its
  own range now, not 80–120 times the dungeon's gold scale.
- ✅ Also Cyclops rewards: building the **Tavern** (via the tavern questline in §9, not gold), and
  the **trophy** showing which run you won on: the Cyclops Head (§9, step 7), mounted in the
  tavern's room marked "Run N" (`meta.firstClearRun`).
- 🚧 **The explorable (walkable) Labyrinth**: see [walkable-play.md](walkable-play.md) (what it is, walking, fights, loot, light, art) and [walkable-layout.md](walkable-layout.md) (how its layouts are rolled). Its technical rules (world units, placement, saved placements, versions) are in the [world specification](../world-spec.md).

### Enemies

- ✅ **Enemy rarity by room and depth** (the user, 2026-10-19; `DUNGEONS[d].foes`, `foeAt`). Every
  enemy wears a full kit (weapon + whole armour set). Each has a chance to **step up** one rarity,
  creature and gear together (`STEP_UP` 20%):
  - Labyrinth dens: Commons in Common gear; rooms 1–3 never step up.
  - Labyrinth brutes: Uncommon to room 6, then Rare (in matching gear). Encampments: Uncommon
    to room 6, then Rare creatures in Uncommon gear (no step-up).
  - Labyrinth mini bosses: Rare in Rare gear, no step-up.
  - Deep: dens Uncommon, brutes Epic in Rare gear, encampments Epic in Rare gear, mini bosses Rare
    in Rare gear with 30% Epic.
  - Sim (60 players × 25 runs, no scans): a lone starter beats a first-room den 75% (was 67%);
    players with a Cyclops clear by run 25: 28/60 (was 16/60); the Cyclops itself is still beaten
    only ~15% of attempts. (The shelved alternative, shrinking enemy gear by level, was tried and
    dropped as too complicated.)
- ✅ **Creature packs** 🧪 (the user, 2026-11-29 and 2026-12-02; `lib/dungeon/packs.ts`): 15% (the Encampment) to 45% (the Minotaur) of
  the dens and brutes' rooms with two or more foes hold creatures that belong together: rarities as
  above, species from the pack (the same one twice allowed). How they stand and move in the
  walkable Labyrinth: [walkable-play.md](walkable-play.md) §7, "Creature packs".
- ✅ **Enemy gear drops** (the user, 2026-10-19; `ENEMY_DROP_CHANCE`): every enemy you fight has a
  20% chance to drop one of its 4 equipped items when you win, each 1 in 4: weapon, helmet, chest
  or legs (chosen when the room is made, `dropSlot`). It goes in the fight's sack. One item per
  enemy at most. (Was 5%, brutes only.) Easy fights' 5% upgraded piece (`UPGRADE_CHANCE`) still
  drops, picked the same 1-in-4 way. The Cyclops has no gear, so no change there.
