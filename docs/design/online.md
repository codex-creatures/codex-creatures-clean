# Online

Authoritative for accounts, cloud saves, the global registry, leaderboards and PvP (Supabase). Part of the [game design index](../design.md); status tags (✅ 📌 🧪 ❓ ⏸ ✗) are explained in [docs/README.md](../README.md#status-tags). **The code is the truth for numbers:** if this file and a constant disagree, trust the code and fix this file.

Moved here word for word from design.md on 2026-11-09 (the original is in [archive/2026-11-09](../archive/2026-11-09/design.md)); section numbers are kept, so references like "design.md §N" still find their place.

## 12. Online (📌 the user, 2026-10-31; accounts, cloud saves and the global registry built)

The user is building online infrastructure now, so later design keeps it in mind. This is for
playtesting with friends, not yet hardened. Backend: **Supabase**, as its own project on its own
account, kept entirely apart from Vouchee.

- 📌 **Online first, offline mode as a fallback.** The game starts normally and tries to connect.
  With no connection it says so: online features aren't available. The player taps **Offline
  mode** and plays the rest of the game as normal. Offline:
  - Scans are kept as **sealed Code Caches** that open only once back online (each needs the
    global registry to find out what it holds). They still count against scan limits.
    ✅ Built: a barcode new to you, scanned with the registry out of reach (offline, signed out,
    or no answer in 8 s), waits in the altar window as 🔒 Sealed (save field `sealed`, barcode
    numbers; optional, default none). It takes one of the 9 cache spaces. Rescans of barcodes you
    already have still give gold offline. On visiting the altar, or coming back online, each is
    asked again and becomes an ordinary Code Cache, and the scan counts then.
  - No trading and no PvP.
  - Everything else (the Den, the Labyrinth, Klutz, inventory) works as now.
- 📌 **Accounts:** for now, **Sign in with Google** (the user, 2026-10-31); the player then picks a
  name. ✅ Built: the title screen's 🌐 box (components/AccountPanel.tsx, rules in
  lib/online/account.ts). Signing in returns to `/start`. Names are 1–16 letters and need not be
  unique. Signing out signs out only this device. **Switch** (beside Sign out, the user, 2026-11-14) signs
  out and goes straight to Google, which asks which account (`prompt=select_account`); after Sign
  out, the next Google sign-in asks too (otherwise Google signs you back in as the account it
  remembers). ✅ Set up and working (2026-10-31): Google Cloud
  project `codex-creatures`, client "Codex Creatures web". 📌 Anyone with a Google account may
  sign in (the user, 2026-10-31: players share the game freely), so the Google app is published
  rather than kept to a test-user list. Google needs the privacy page for that: `/privacy`
  (app/privacy/page.tsx), which must be kept in step with what's really stored.
  Google blocks sign-in inside apps' built-in browsers (e.g. Cursor's): use Chrome or Safari. To
  set it up again from scratch: `npm run setup:google` (scripts/setup-google-login.mjs).
  - **Email links** (no password) are built too but hidden (`EMAIL_LOGIN` in account.ts): Supabase's
    own mailer only reaches the project's team. To switch them on: a domain for the game, then
    **Resend** (approved by the user, 2026-10-31) in Supabase's SMTP settings. The link signs in
    whichever browser opens it (the "implicit" flow: phone mail apps often use their own browser).
  - Later, for the iPhone App Store: Apple requires Sign in with Apple alongside Google.
- 📌 **Cloud saves:** the save syncs to the player's account, so it follows them between devices.
  Decided (the user, 2026-10-31). ✅ Built: lib/online/cloudSave.ts (rules, tests/cloudSave.test.ts),
  the `cloud_saves` table (supabase/migrations), synced on the title screen (app/start) and
  uploaded while playing by components/CloudSync.tsx.
  - 📌 **Sign in to play, one save per account** (the user, 2026-10-31): online, the title screen
    (components/OnlineStart.tsx) asks you to sign in, then loads your account's save: no save
    slots to pick, so there is always a cloud save. Sharing a device: sign out, and the other
    player signs in. Underneath, each account's save is still a slot on the device (the one in
    play when an account first signs in there, unless another account has it; otherwise a new
    "Online" slot). Slots from before stay stored but hidden. A copy without online (the offline
    Windows build) keeps the old slot screen (components/LocalStart.tsx).
  - 📌 **Offline** (the user, 2026-10-31): a device that has synced for the account before (and
    hasn't signed out) may **Play offline**, with a warning: it shows when it last synced, that
    progress from another device may be missing, and that the newer save wins once back online
    (this copy kept as the backup). A device that has never synced needs the internet once.
  - **What syncs:** the game save plus battle history. Not the local barcode registry (online
    builds use the global one instead).
  - **The cloud wins:** signing in on a device whose online slot differs from the account's cloud
    save loads the cloud save, with no question asked. The device's copy is kept as the backup
    (Settings → Restore backup), so nothing is lost for good. An account with no cloud save yet
    uploads the device's slot.
  - ✅ **Start new game** (Settings, the user, 2026-11-19, for test accounts): the save becomes a
    brand-new game, loaded like an empty save file (`startNewGame`, lib/saveFile.ts), so the old
    game is the backup and the new one goes up as the account's save, as an import does.
  - Playing signed in uploads the online slot a few seconds after each change (5 s after the last,
    at most every 30 s) and on leaving the page; with no connection it waits and uploads once back
    online.
  - How "differs" is told: the table counts a revision on every write, and each device remembers
    the revision it last matched. The cloud on a newer revision wins (even over this device's own
    unsent play); otherwise this device's play goes up. An upload only writes over the revision
    it last saw, so if another device saved meanwhile, the game goes back to the title screen,
    which loads the newer save. (The local barcode registry, unused online, stays per slot.)
  - 📌 **One game at a time** (the user, 2026-11-03): tapping Play claims the account, and a game
    running on any other device (or tab) goes back to its title screen, which says why ("Tap Play to
    carry on here instead"). ✅ Built: the `play_sessions` table (one row per account: the tab playing
    it, a random id per tab in sessionStorage), lib/online/playSession.ts, claimed in
    components/OnlineStart.tsx and watched by components/CloudSync.tsx (Realtime, plus a check on
    coming back to the tab, on coming online and before each upload). A game played offline claims
    once back online, unless another device started after it. The stopped game's last few seconds
    (since its last upload) stay on that device as the backup.
  - The player name must be picked before playing (not asked again while offline).
  - The user's own game starts fresh with cloud saves (only one game existed, the user's), so no
    old-save migration is needed.
- 📌 **Global registry:** the first scan of a barcode anywhere is rolled **on the server** and
  stored, and everyone after gets that outcome (their own stat roll, as now). This makes "being
  first" (the explorer-level cap, soul stones) work between players. It starts **empty** (a fresh
  start, not a copy of any local registry). ✅ **Wiped every Friday** (the user, 2026-12-24, decision 90): see
  Barcode seasons below.
  ✅ Built (2026-10-31): the `barcode_registry` table and the database function `scan_barcode`
  (supabase/migrations), asked by lib/online/registry.ts. Only signed-in players may call it, and
  nobody reads the table directly. It stores the barcode number and its outcome, and in `barcode_finders` (2026-11-01) which players
  found it and when, one row each, so `scan_barcode` can answer `place` (you're the Nth to find it;
  asking again never counts twice). Players only ever see their own place. The server rolls from `registry_rules`, a copy of `REGISTRY_RULES` (lib/barcodeRegistry.ts:
  `SCAN_ODDS`, `RARITY_WEIGHTS`, the species of each rarity, weapon and armour kinds, soul stones,
  gold 50–150). Its `registry_roll` takes the same steps as `rollFromRules`. **After changing any
  of those** (a new species, item or soul stone, new odds), run `npm run registry:rules` and
  apply the migration it writes. tests/registryRules.test.ts fails until the copy matches.
  Until it's applied, the server keeps rolling from the old copy. Labyrinth chests (`CHEST_ODDS`)
  and the altar's Random testing mode still roll on the device and register nothing.
- ✅ **Barcode seasons** (the user, 2026-12-24, decision 90; lib/registrySeason.ts,
  supabase/migrations/20261224090000_barcode_seasons.sql): every Friday at 06:00 UTC (6am UK in winter, 7am in
  summer) pg_cron runs `wipe_barcode_registry()`: the registry and its finders are emptied and `registry_season`
  goes up by one. The scan screen asks `registry_season()` once the save has loaded; a newer season empties the
  save's `seasonScans` (the barcodes scanned this season, which decide a rescan) but not `scanCounts` (Total scans,
  the leaderboards), and shows "🌀 The Labyrinth has shifted! Every barcode has reset" till tapped. Every barcode is
  then new to every player: a fresh roll, a scan used, "First to find" open again; sealed caches open from whatever
  the registry holds when they're opened. Twice a week later: `cron.alter_job` (the migration says how). Saved as
  `registrySeason`, `seasonScans` and `seasonNews` (missing: season 0, scanCounts, none).
  - ✅ **New barcodes are counted on the server too** (the user, 2026-12-02, decision 70;
    supabase/migrations/…_fair_play.sql, `scan_allowance`): 28 free (the 25 free first scans that reach the
    server, plus 3 to spare), then the stored scans' rule with one of headroom (10 stored, one back every 20
    minutes). Rescans are free. Past that, `scan_barcode` refuses, the game takes it as no answer and the scan
    waits as a sealed Code Cache until a scan is back. So winding the phone's clock on, or scripting calls, gains
    nothing. (Starting a new game doesn't give the free ones again on the server.)
- ✅ **Leaderboards**, the quest board's Leaderboards tab (`/board`; beside Campaign and Daily Quests, §9).
  Boards: creature species you've owned **as a creature**, shown as 12/120 (cards don't count: the user,
  2026-11-17; the altar's "Creatures discovered" still counts both). ✅ the user, 2026-11-02: one you've let go of
  still counts, kept in the save's `ownedCreatures` (`ownedCreatureSpecies`, kept since 2026-11-17: older saves
  start from the creatures they hold, caged ones too; before, `owned`, which counts cards); runs started in each dungeon; wins in each
  dungeon (a win is beating its final boss); time played (as Settings counts it, idle time left
  out); barcodes scanned (rescans count too). Starting a new game resets them all. PvP boards come later. Signed-in players only; top
  50 shown, plus your own rank; only named players with more than 0 are listed, ties share a rank.
  - The game works out each player's numbers (`leaderboardStats`, lib/leaderboard.ts) and they go
    up with the cloud save, in `cloud_saves.stats`. The server's `leaderboard(board)` ranks them
    (supabase/migrations …_leaderboards.sql; the Minotaur's boards, dungeon 4, from …_leaderboard_minotaur.sql). Like the rest, not hardened against a scripted cheat.
  - ✅ **Record clear times** (the user, 2026-12-02): each Wins board shows every player's fastest clear
    of that dungeon (⏱ 9:05) beside their wins, and on your own line. A clear's time runs from going in
    to the boss falling (the run's `wonAt`, stamped by `saveDungeon`), so the haul and the walk home
    don't count. Kept per dungeon in the save (`DungeonMeta.best`, seconds; only clears since then) and
    sent as `stats.best`; the server sends it with each row (…_leaderboard_best_time.sql). All-time, not
    per season; the boards still rank by wins.
  - **Seasons** (resets run by the user): `select public.start_season();` in the Supabase SQL
    editor. It notes everyone's numbers then, and runs, wins, time and scans count from there. 🧪 Species
    don't reset (Claude's call: they're your collection; the user may want otherwise).
- 📌 **PvP: live, each player controlling their own team.** ✅ Built (2026-11-01) as **duels with
  a friend**; not yet tried by two real players. Rules in lib/pvp (tests/duel.test.ts), the screen
  app/duel, the connection lib/online/duelChannel.ts.
  - **Custom formats** (the user, 2026-11-02; lib/pvp/formats.ts): whoever invites picks the size
    (3v3 or 5v5), the highest rarity (Rare, Epic, Legendary), the level (15 or 25) and the scaling.
    **Default: 3v3 · Rare · up to Lv 15, not scaled** (`DEFAULT_PVP`): a creature above the level
    fights at it, one below keeps its own level. **Scale everyone** (a toggle): every creature
    fights at exactly the level, as all duels did before (the user, 2026-10-31: levelling isn't
    the only edge). The creature's real level is untouched either way. A format travels as an id
    ("3v3-rare-15", "5v5-legendary-25-scaled"); the three old ids still read, scaled.
  - **The screen** (the user, 2026-11-01; `ineligibleReason`): a creature above the format's
    rarity can't be picked, and nor can one wearing a weapon or armour piece above it (a Rare
    creature with an Epic sword). Moves learned from codexes are fine. Unfit creatures show
    greyed with the reason. A creature training in the pit shows greyed too, "In the pit".
  - **Friends** (the user, 2026-11-01): every row on a leaderboard has ➕ to add that player to
    your friend list (one-sided, like following: the `friends` table, `my_friends()`). 👥 on the
    board shows the list, with 🟢 for who's in the game now (Realtime presence, "lobby"), ✕ to
    remove, and ⚔️ Duel for those who are on. Duel shows the options (size, rarity, level,
    scale), with how many of your creatures fit (greyed if you can't fill it).
    ✅ When a friend comes into the game, a green line across the top says so, wherever you are
    (the user, 2026-11-21; components/FriendOnline.tsx, `cameOnline`): not for those already on as you join.
  - **Invites:** the challenge pops up wherever the friend is in the game
    (components/DuelInbox.tsx), with Accept / No. It lapses after 60 s (`INVITE_SECONDS`).
  - **The steps** (the user, 2026-11-01): bring your team (**20 s**, `PICK_SECONDS`; time out and
    the ones you'd tapped, then the first that fit, are brought for you) → **the lead room**, a
    dungeon room with their line-up at the back and yours at the front → the battle on the usual
    battle screen.
  - **Bring 2 more** (the user, 2026-11-02: the other player sees your team, so it's another way
    to outthink them): you bring the format's size and up to 2 more (`BRING_EXTRA`: 5 for 3v3,
    7 for 5v5). In the lead room both line-ups are shown and each picks who fights, in order (1
    goes out first; 20 s, 🧪 Claude's number; time out and the first brought fight).
  - 🧪 Claude's defaults, agreed by the user 2026-11-01: **30 s a move** (`TURN_SECONDS`; then a
    steady move is made for you; 20 s to send in a replacement); **no potions or battle bag**,
    gear only; **no rewards and no effect on the save** (no XP, gold or injuries; the duel goes
    in your battle history); **leaving loses**, and so does being gone 30 s (`GONE_SECONDS`). In the
    battle the top says only who you're fighting, and the dock's ⓘ is **🏳️ Quit** (asks first: a rated
    match says it counts as a loss and your rating drops) (the user, 2026-12-02).
  - **How the two browsers agree** (Claude's answer to the kink below): whoever sent the invite
    is the host and their browser runs the fight with the usual rules; the other player's
    choices go to it and each round's result comes back (the guest's copy is mirrored so both
    see themselves on the left). Lost messages are sent again. **A duel that's over says so to whoever
    is still playing it** (2026-11-23, lib/pvp/duel.ts): the host answers anything the guest sends with
    how it ended (the battle as it finished, or who left); a guest that waited 30 s for the host and took
    the win answers the host's next word with that (`gone`). Before, a guest that missed the last
    message stayed in the battle, and was told it had won once the host left; a host back from 30 s
    away played on against nobody. A guest waiting with no choice of its own to repeat (the host is sending in
    a replacement) asks where things are every `RESEND_MS`, so a lost message can't leave it waiting.
    tests/duelFaults.test.ts plays duels over a bad line (lost, late and overtaking messages, drop-outs).
    Only Supabase Realtime is used:
    no new tables for duels. Not hardened: a guest's team and the host's dice are trusted.
  - ✅ **The PvP portal** (the user, 2026-11-04; app/pvp): a flat stone arch set into the wall, filled with a softly glowing, pulsing green flame (muted, in the cave's colours),
    in the tavern's room, against the back-left wall, left of the Sparring/Training Pit. It's
    there once the rubble's blown open (the second room). Tap it for three tabs: **Duel a
    friend** (the friend list and duel options, components/FriendList.tsx, also still behind 👥
    on the quest board), **Teams** and **Ranked**. A finished or cancelled duel goes back to the
    portal (to the board for a player whose rubble is still shut). While you're signed in, a number
    over its name says how many other players are on now (the lobby's presence, lib/online/duelChannel.ts;
    you don't count), glowing green when it's 1 or more, dim at 0 (the user, 2026-11-14).
  - ✅ **PvP teams** (the user, 2026-11-04; lib/pvp/teams.ts, save field `pvpTeams`, optional,
    default empty): 3 saved line-ups, apart from the Labyrinth's teams, each up to 7 (a 5v5 and
    2 more), in order. Each shows its **rarest** creature or gear. When picking your team in a
    duel, tapping a team brings its members that fit the format, in order, up to what you may
    bring. The collector won't buy a creature in a PvP team either.
  - ✅ **Ranked, against simulated rivals first** (the user, 2026-11-24, decision 58; built 2026-11-24; shelved
    2026-11-04 till then). The portal's Ranked tab has **two queues**, both scaled so every creature fights at exactly
    the level: **3v3, Rare the rarest creature or gear, Lv 15** and **5v5, up to Legendary, Lv 25** (`RANKED_FORMATS`,
    lib/pvp/ranked.ts). ⚠️ Since 2026-12-11 three: **3v3 Legendary at Lv 30** joined, and 5v5 moved to **Lv 50** (see
    the ladders below). Queue and you're matched with one of the **rivals** (seven at first, the Silver band; fifteen since 2026-11-29), named like "Blaze - AI" (`AI_SUFFIX`):
    the game's own players, each made by playing the game's real rules from the start with the AI
    (lib/pvp/rivalSim.ts, `npm run pvp:rivals`): the ten calibration scans and more as it goes, the Encampment, the
    Cyclops and the Hydra on the scroll map with the Normal AI, loot carried home in its bag, gear and codexes that
    fit each creature (melee attackers melee weapons and moves; hybrids may mix; each rival's taste for utility
    moves is its own), cards summoned, junk sold. Each plays a little past where the user's test account was on
    2026-11-24 (`TARGET`, pushed further on the user's word that day: up to 50 runs, 55 to 75 scans, every rival
    past the Cyclops before the Hydra opens, as in the game; they came out explorer Lv 26 to 30 with main teams
    Lv 19 to 28). Their teams follow the user's guidance: the sturdiest melee creature leads as the tank for the
    Cyclops's hands, a ranged or magic attacker comes next for his floating eye, and potions bring everyone up
    before a boss (`teamFor`, `BOSS_DRINK_TO`). Their rosters are fixed in
    the repo (lib/pvp/rivals.json: creatures, worn gear and some Rare spares for the 3v3 queue, move slots, a
    player's numbers, and its path: each run's dungeon, outcome, rooms and explorer level), so everyone meets the
    same rivals and the fight itself needs no connection: the rival is the duel machine's guest in your own
    browser, answering with the **hard AI** after a short pause (lib/pvp/rivalGuest.ts), on the duel screen
    unchanged (bring the size and 2 more, the lead room, the battle). **Klutz goes too** (the user, 2026-11-24:
    "a core part"): between runs each rival sends him to the furthest dungeon it has beaten with the real trip
    rules, spends his points and skills, gears him and teaches him the codexes nobody else wants, and his finds
    (gear, codexes, creatures) go in its bag; he isn't in its PvP teams (the user). The sim leaves out the
    campaign's rewards, the Den's building and the witch; its gold is left out of what's shown.
    - **The rating** (lib/pvp/elo.ts): Elo, everyone from 1000, K 32, players and rivals on **one ladder on
      Supabase** (`pvp_ratings`; supabase/migrations/…_ranked.sql): the server works each match's Elo out itself
      from the result (`ranked_result`), so a copy can't invent a rating (it can still invent a result with some
      know-how). ✅ **Each match opens a ticket first** (the user, 2026-12-02, decision 70; `ranked_start`,
      supabase/migrations/…_fair_play.sql): the duel screen asks for it before the picks (no answer, no match), and the
      result closes it. A ticket never closed counts as a loss (`gone`): settled when you start your next match, or once
      it's an hour old (whenever anyone reads the ladder). So closing the app or going offline while losing still loses.
      A result with no ticket is refused, and a win sooner than 30 s after the start counts as a loss. **Every match is kept with its log** (`pvp_matches`, the last 2,000) for building a
      better AI later (the user). The game sends a log's last 400 events and at most 60 KB of them (`LOG_BYTES_KEPT`);
      the server takes 200 KB and drops a bigger log rather than the result (2026-12-05: a long 5v5 fight's log went over
      the old 80 KB limit, so the result was refused and the ticket counted as a loss an hour later). The Ranked tab shows your rating, the top 50 (rivals marked), and each rival's games.
    - **Matchmaking:** **within one rank of yours** (the user, 2026-11-29: "a gold doesn't vs a bronze", but "a low elo
      silver" may meet "a mid elo gold", and an upset pays more; `MATCH_RANKS`, `inRange`), or if nobody's that
      near, the nearest rank that has someone (the higher on a tie). Within that, drawn at random with nearer ratings
      likelier (`matchWeight`: one `MATCH_SPREAD`, 150, away is half as likely as an equal), never the one you fought
      last (`pickRival`). The side match after your match draws its second rival near the first the same way
      (`pickSidePair`, from the ladder's ratings); the daily round still pairs anyone; a 2 s "Searching…" beat (`QUEUE_SECONDS`). The rivals' ratings move too, so a rival that keeps
      beating players climbs away from them.
    - ✅ **The tournament's ladder** (the user, 2026-12-02, decision 71; for the first tournament, won by the top
      of the 5v5 ladder at a deadline the user runs): **only 5v5 is rated** (`RATED_QUEUE`, `isRated`, lib/pvp/ranked.ts;
      the server takes only its format). **3v3 is practice**: no rating, nothing posted, against one of
      `PRACTICE_RIVALS` (Cinder, Ember, Hollow, Gale, Drift: one of each skill, the Silver band's where there's a
      choice) drawn at random. **Players meet in the 5v5 queue**: queueing waits up to `QUEUE_WAIT_SECONDS` (6) for
      another player queueing too (`queue_join` / `queue_poll`, tables `pvp_queue` and `pvp_pairs`,
      supabase/migrations/…_rated_5v5_only.sql); paired, the one who was waiting hosts and the two meet on the duel
      screen as in a friend's duel (`&pair=1`, `&host=1`), and it's rated: either player's word settles it once
      (`pair_result`; a win in the first 30 s counts as a draw; a disagreeing second word marks the pair
      `disputed` for the audit; leaving loses). Nobody: a rival, as before.
      ⚠️ **Two ladders since 2026-12-11** (the user: "make it so that you can do 3vs3 legendary and make that a ranked
      ladder also", a separate rating; "the 5vs5 can be level 50's"): **3v3 Legendary, Lv 30** is rated on a ladder of
      its own (`RATED_QUEUES`, `LADDER_KEY`; the server's `rating_3v3` and its games, `pvp_ladder`,
      `pvp_leaderboard(ladder)`, supabase/migrations/…_ladder_3v3.sql), everyone starting at 1000 and the rivals
      where a placement on that format alone left them; **5v5 is Lv 50** and keeps its ratings (the old Lv 25 id still
      counts for it, for a copy not yet updated); **3v3 Rare stays practice**. Both rated queues pair players
      queueing the same; side matches move the ladder of the format played. The Ranked tab shows either ladder
      (two buttons under the queues). The taught rivals picked their ranked teams again for the new formats
      (`repickTeams`, `RIVAL_REPICK=1 npm run pvp:rivals`). A friend's duel still counts for
      nothing. **The daily round is off** (`rival_round` takes nothing): the three side matches after each rated
      match are all that moves the rivals. **Everyone starts at 1000** at the fresh start
      (supabase/tournament/reset.sql), rivals too; no placement. Not yet tried by two real players.
    - **The rivals' daily round** (off since 2026-12-02, above; the user: "each AI battles each other once every day"): each rival fights
      **four** others (`DAILY_GAMES`, two till 2026-11-30, when the user wanted the ranks to settle sooner; `dailyPairs`:
      a ring shuffled by the day, each against the two on either side, the queues by turns; the server takes up to
      `ROUND_MAX`, 40, a day). The game has no server, so the first
      signed-in player to open the portal each day plays the day's battles in a Web Worker (lib/pvp/roundWorker.ts,
      lib/pvp/dailyRound.ts; they carry on wherever that player goes in the game) and posts them; the server takes
      one round a day (`rival_round`, `pvp_rounds`). Before anyone met them, the rivals played ten warm-up battles
      among themselves (`WARMUP_BATTLES`, in the sim), which set their first ratings (since replaced by the placement, below).
    - **Side matches after every ranked match** (the user, 2026-11-24: "every time you play a battle, 2 random
      AI also battle, meaning that it continues to move"; **three** since 2026-11-30, `SIDE_MATCHES`): once your
      result is saved, pairs of rivals (drawn as matchmaking draws) fight each other in the format you played, one
      after another, on your machine in the same worker (lib/pvp/sideMatch.ts, lib/pvp/workerPlay.ts),
      and each result is posted (`rival_match`, kept as kind `side`; the server takes them only within 10 minutes of a
      ranked match you reported). (Every rival also having a battle and a dungeon run after each match was weighed and
      left: minutes of a phone's work a match, and rivals that change would need their saves on the server; a nightly
      job on the game's own Supabase is the way for them to keep progressing, later.) Nothing is shown: the ladder moves in the background.
    - **Ranked needs sign-in** (the ladder's online); the rest of the game plays offline as before. A ranked match
      changes nothing in your save: no XP, gold or injuries; it goes in your battle history as "Ranked vs …".
      Leaving loses, on the ladder too. **No rewards yet** (the user: skip for now). Rivals never appear on the
      other leaderboards.
    - It replaces the Pit's "VS AI" testing battle: that chip is gone and app/battle is dev-only (`page.dev.tsx`).
    - ✅ **Ranks and a second band of rivals** (the user, 2026-11-29: "the current pvp is not challenging enough";
      decision 69). **Ranks** by rating (`RANKS`, lib/pvp/elo.ts): 🥉 Bronze, 🥈 Silver from 900, 🥇 Gold from 1100,
      💠 Platinum from 1300, 💎 Diamond from 1500 (🧪 the cut-offs are Claude's). Everyone starts in Silver; the Ranked
      tab's title shows your rank, and each ladder row its icon. The seven rivals above are the **Silver band**. The
      **Gold band** is eight more (`GOLD_NAMES`, lib/pvp/rivals-gold.json, `npm run pvp:rivals`), played by
      the same simulator further (`BANDS.gold`, lib/pvp/rivalSim.ts): the **Hard AI** in the dungeons too, **150
      scans** each, and at the Hydra until it's beaten (`HYDRA_TRIES`, 80; one that still hasn't joins as it is, the
      user). **The placement** (the user: "make everyone the same rank then have them battle each other 10 times each"):
      all fifteen back to 1000, then each plays `PLACEMENT_GAMES` (10) matches against ten different others, the queues
      by turns (`placeRivals`, `placementPairs`); the ratings that leaves are the ladder's seeds for every rival (a
      migration resets the Silver band's live ratings to them). Players' ratings aren't touched. **How well each plays is a dial apart
      from the band** (the user, 2026-11-30: "someone who plays very well with a poor team and another who has great
      items that plays poor"; `SKILLS`, dealt by a seeded shuffle, five of each): **clever** rivals are taught what
      the ranked matches showed (`TAUGHT`: 59 matches, the user won 11 of 14; the winners laid Caltrops first and
      fought with codex moves whose effects linger, while the rivals swung plain core moves and led with whoever had
      the most levels, which counts for nothing in a scaled queue), so they value an entry hazard as worth a slot and
      a lingering effect (venom, bleed, crippling, fright, chain…) at 1.5×, and pick and order their ranked teams by
      playing their creatures against each other one on one at the queue's level (`rankedTeams`, kept as the rival's
      `teams`), a hazard-layer leading; **average** ones build as the first seven always did; **poor** ones have no
      taste for utility moves and play ranked with the **Normal** AI (the rival's `ai`). The first try, 2026-11-29,
      taught three of the Gold band only: they won 80% against the Silver band where the other five won 44%, and 87%
      against those five; the levels and scans did little by themselves, the team choice and the moves did.
    - ✅ **Five skills, set by hand** (the user, 2026-12-02, decision 71: "only 2 in the poor, a normal above that
      that uses some utility moves", and two clever ones made "the frontrunners that people really struggle to
      surpass"; `SKILLS`, `SKILL_AI`, lib/pvp/rivalSim.ts): **poor** (Ash, Cinder: no utility moves, the Normal
      AI); **steady** (Ember, Grim, Onyx: utility moves valued at least `STEADY_UTILITY`, the Normal AI); **average**
      (Blaze, Frost, Hollow, Bramble, Flint: the Hard AI); **clever** (Dusk, Gale, Haze: as above); **champion** (Crag,
      Drift: the **Master AI**, `THINKING.master` in lib/combat/thinkingAi.ts, 128 lookaheads, two rounds deep since 2026-12-06 (12 before), about
      0.5 s a turn on a laptop). For now they play with their Gold band rosters and clever teams (the user, 2026-12-02: "lets just finish them now"; the run below was stopped before they finished). Built to come: the champions are the Gold band **played further** (`BANDS.champion`,
      `CHAMPION_TARGET`, the same seeds): 300 scans, the Hydra beaten three times, then the **Minotaur** (the
      simulator's first 5-a-side dungeon, `MINOTAUR_TRIES`), for Legendary creatures and gear. Their ranked teams
      are picked by **playing whole teams** against the strongest clever and average rivals (`championTeams`,
      `CHAMPION_TRIALS`: the clever team and 24 others drawn from its best nine, then each member tried as the
      lead), so combos win out by play (`RIVALS_TO_PLAY=Crag,Drift npm run pvp:rivals`, an hour or more). Ember, Grim and
      Onyx were played again for their new skill; the other twelve are as they were.
    - ✅ **Gifts and ascensions** (the user, 2026-12-02: "give both a random legendary", "turn one of their uncommons
      into an epic", and "a few creatures increased through ascension to make that feel alive"): each champion was
      given a random Legendary (Crag The Pale Rider, Drift the Void Serpent; Lv 20, in its 5v5 five, wearing the gear of
      the one it replaced) and an Uncommon ascended to Epic; every steady, average and clever rival had one creature of
      its 5v5 seven ascended a step (the clever two). Done once, straight into the rival files (they'd be lost if a rival
      were played through again: redo them then).
    - ✅ **The boost** (the user, 2026-12-11: "give them 100 weapon / armour drops + 30 creature scan drops", "Hydra
      odds and levelled creatures"): every rival, as it was, got 100 gear drops rolled as the Hydra's chest
      (`BOSS_LOOT[2]`: 65% Rare, 30% Epic, 5% Legendary, a quarter enchanted, a third weapons) and 30 creatures a scan
      of those rarities could give, at the average level of its five best; then it went home and kitted itself as
      ever, and the taught ones picked their ranked teams again (`boostRival`, `RIVAL_BOOST=1 npm run pvp:rivals`, a
      few minutes). It keeps its best three of Rare or below (the Rare queue) and every ascended creature besides its
      nine. Five-best levels rose about 3 (Ash 23 → 27, Crag 21 → 24), worn gear went from mostly Rare and Epic to
      Epic and Legendary. Done once, on top: running it again would boost them twice.
    - ✅ **The codexes and the discipline** (the user, 2026-12-14, after reviewing their ranked games: they'd won 30 of
      32, the rivals swapping 4.7 times a game, walking into Caltrops and fighting with plain core moves, most of their
      best creatures having never learned a codex; docs/ideas/ai-lessons-from-ranked-2026-12.md): every rival, as it
      was, got 50 random codexes, taught them where they make a PvP kit and kitted every creature on one: a steady hit,
      a big hit, a hit of another race, and a role move (a tank's heal or Force Push; else Caltrops, a lasting status
      move, or its style's ladder) (`pvpKit`, `codexBoostRival`, `RIVAL_CODEX=1 npm run pvp:rivals`); the taught ones
      picked their ranked teams again; ratings back to 1000. Done once, on top. And a Hard or Master rival now fights
      with discipline (lib/combat/thinkingAi.ts `Brain.discipline`, lib/pvp/rivalMatch.ts `rivalBrain`): it swaps only
      when the matchup is clearly lost and the comer clearly wins it after the free hit and any hazard, stays in when
      too hurt to matter rather than hand over a hit, answers a stacked, surged or wound-up foe, pushes hazards only
      when there are some, and picks at random among near-equal options. Against today's Hard on the rivals' rosters it
      wins 49% (±7: no stronger against an AI that doesn't punish swaps) while swapping 0.8 times a game to Hard's 2.3,
      giving away 0.8 free hits to 2.2. The real test is the user's games. Normal rivals (poor, steady) play as before;
      the Labyrinth's foes are untouched.
      Then (the user, 2026-12-14, after their first games against it): no hazard laid that's already down, nor in front
      of a creature that has Force Pushed this fight (a rival had laid Caltrops three rounds running into one); the
      random pick among near-equal options only ever chooses between hits; and the kits' hits only in the styles a
      creature fights in (a melee-and-magic Deep Angler had Rock Toss), every rival re-kitted on that (`rekitRival`,
      `RIVAL_REKIT=1 npm run pvp:rivals`) and its ranked teams picked again.
      And the steady rivals (Ember, Grim, Onyx) fight with discipline too, on their Normal level (`STEADY_BRAIN`,
      lib/pvp/rivals.ts; the user, 2026-12-14); only the poor ones (Cinder, Ash) play as before.
    - ✅ **Underdog** (the user, 2026-12-15: "lower rarity creatures with the best AI… how did that team do so well"): a
      sixteenth rival, five Rare-and-below creatures (Thicket Archer, Glob, Rust Beetle, Shambler, Troglodyte Brute) at
      Lv 50 in Legendary gear, played by the Master AI with discipline. Hand-made, not played through the game
      (lib/pvp/rivals-underdog.json, so `npm run pvp:rivals` leaves it alone): the AI sims' best such team from 61 random
      ones (each kitted from a box of 50 Legendary weapons and 200 armour pieces; 100% against the fifteen in 30 games on
      Hard+; the average such team 56%, random Legendary teams kitted the same way 98%). Starts at 1000 on both ladders
      (supabase/migrations/20261215120000_rival_underdog.sql).
      Then (the user, 2026-12-15, after a sim had it beating the rivals 96–98%): its gear toned to a player's, as the
      rivals' and Stix's and Testing's are (3–9 Legendary pieces of the 20 a 5v5 team wears): its five weapons and the
      archer's chest stay Legendary, the other armour is Epic of the same sets (rolled again), three enchantments kept.
    - ✅ **The rivals' gear picked again** (the user, 2026-12-15, option B: no new items): goHome ranked gear by rarity and
      stat total, so tanks wore attackers' pieces, a Legendary weapon of the wrong style beat an Epic of its own, and full
      sets came by chance. Each rival now dresses its ranked picks first, each for its role and the style its hits are in,
      the best piece in each slot against the best full set (lib/pvp/rivalSim.ts `regearRival`, the AI sims' kitter
      lib/sim/teamSim.ts `bestGear`; `RIVAL_REGEAR=1`). Re-geared rivals beat their old selves 69% (90 games, Hard+). Done
      for thirteen; Cinder and Crag kept theirs (each lost to its old self, 2 of 6).
    - ✅ **Rebuilt without the boosts** (the user, 2026-12-19: rivals should win "by better AI and move selection, not
      better creatures"): all fifteen played through the game again as above, with no boost, no codexes given and no
      gifts or ascensions, then re-geared (`RIVAL_REBUILD=1 npm run pvp:rivals`: played afresh and `regearRival`, into
      lib/pvp/rivals-rebuilt.json for review, then copied into the two band files); AI, skills and the two variants
      unchanged, everyone at 1000. Each has nine creatures and mostly Epic gear; the champions keep what their own
      Minotaur clears gave (Crag 14 Legendary pieces, Drift 8). Against Testing's, Clarkey's and Craig's teams (both
      rated queues, 8 games a pairing) players won 42% → 65% under today's rules, 26% → 67% under V2; Frost, Bramble
      and Onyx came out harder, Haze about as hard (0–25%).
    - ✅ **The reveal**: once both line-ups are settled, the duel screen holds the room for `REVEAL_SECONDS` (3) with
      both sides' fighters glowing gold and the rest faded, then the battle (app/duel/page.tsx; the user, 2026-12-02:
      "it should show the other opponent which 5 cards you chose").
    - Later: seasons, rewards.
  - Later: challenging players who aren't friends.
  - First playtest goal (by about 2026-11-21): the user and a friend fight each other.
- 🧪 **Order of work** (Claude's plan): 1) Supabase project, email login, name, cloud saves, the
  online/offline start (done, but email login waits for a domain); 2) global registry and sealed
  caches (done), leaderboards (done); 3) live PvP (built, 2026-11-01).
- Known kinks to solve, not decided:
  - **Live battles need both browsers to agree.** Solved: the host's browser runs the fight
    (see PvP above).
  - **Cheating:** saves can be edited in the browser, so teams and scores can be faked. Accepted
    for playtesting with friends; server checks come later. For the first tournament (2026-12-02, decision 70):
    the ranked tickets and the scan count above, and Settings' Import save and Restore backup off in the online game
    (`IMPORT_ONLINE`, lib/saveFile.ts; the offline copy keeps them). supabase/tournament/ holds the fresh start
    (`reset.sql`) and read-only checks (`audit.sql`) the user runs in the SQL editor.
  - **Saves and slots:** settled, see Cloud saves above (one online slot; the cloud wins).
  - Shared barcode lists (§2) become a real risk once the registry is global.
