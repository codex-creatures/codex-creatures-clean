# Codex Creatures: notes for Claude Code

Read this first. It holds the working rules. The design and technical specs are
split by subsystem: **[docs/README.md](docs/README.md)** says which file covers what and which one
wins. Setup, running and the two-computer routine for the human are in [README.md](README.md).

## What this is

A creature-collecting game: scan real barcodes for creatures and loot, then take a team of 3 into
the Labyrinth (a roguelike run of rooms) with turn-based battles. Mobile-first, and headed for
iOS/Android one day. A **browser game** whose online features (sign-in, cloud saves, the global
registry, leaderboards, PvP) run on its own Supabase project ([docs/design/online.md](docs/design/online.md)).

**It's hosted on Vercel** (since 2026-10-23) as a static site: Vercel builds and deploys `main`
on every push to GitHub. **So a push to `main` is a release:** players get it straight away.
The address: **https://codex-creatures-clean.vercel.app/**. The game itself has no server of its
own: everything else runs in the browser.

- Next.js 16 (App Router), React 19, TypeScript, Vitest 3. **No other runtime dependency** apart
  from `@zxing/browser` (barcode scanning), `@supabase/supabase-js`, and `three` with
  `@react-three/fiber` (approved 2026-11-10 for the 3D prototype; approved for the game's walkable
  dungeons the same day, decision 38; versions pinned exactly).
- Every page is a client component. Game state is in the browser's `localStorage`.
- Server logic lives only in the game's own Supabase project (e.g. the registry roll), kept in the
  repo (`supabase/migrations`) so it can be rebuilt. No analytics. Supabase's public (anon) key may
  go in the client build; its service key never goes in the repo or the client.

## Hard rules

1. **Plays offline; online features are extra.** (Going online was decided 2026-10-31.) The rest of
   the game must still work in offline mode: offline scans wait as sealed caches, and trading and
   PvP are off. Scans only ever open from the global registry: a copy with no online settings keeps
   every new scan sealed (the user, 2026-11-24: "everything is online until we make an app"). `npm run dev`, `npm test`, `npm run build` and `npm run build:offline` must keep
   working with no internet, so keep all Supabase calls behind one module that tests can do
   without. No CDN scripts, no `next/font/google` (fonts are local in `app/fonts/`) and no remote
   images. Art lives in `public/sprites/`. Ask the user before adding any online service beyond the
   game's own Supabase project, Google sign-in (in use, 2026-10-31) and Resend (approved 2026-10-31
   for sign-in emails once the game has a domain; set up in Supabase's SMTP settings, not in code).
   Dev-time services (GitHub, Claude, PixelLab) are fine.
2. **Saves stay compatible.** Saves are the players' progress, kept separately on each device and address.
   Older saves keep loading until the game launches as a mobile app, when everyone starts over
   (the user, 2026-11-24).
   - Don't rename or reshape the storage keys without code that reads the old data:
     `codex_creatures_save_v3` (lib/save.ts), `codex_creatures_registry_v3`
     (lib/barcodeRegistry.ts), `codex_creatures_battles_v2` (lib/battleHistory.ts),
     `codex_creatures_backup_v1` (lib/saveFile.ts), and the save slots `codex_creatures_slots_v2`
     plus `codex_creatures_slot2_<id>` (lib/saveSlots.ts). (These moved on 2026-10-26, when the
     user chose a fresh start for Combat V2: saves from before it are left in the browser, unread,
     and pre-V2 save files are refused. That was the user's call; don't do it again unasked.)
     Per device, not in saves: `codex_creatures_ui_scale_v1` (lib/uiScale.ts), `codex_creatures_look_v1` (lib/uiLook.ts: the Classic or Ember look),
     `codex_creatures_haptics_v1` (lib/haptics.ts), `codex_creatures_adminlog_v1` (lib/statModelSwitch.ts: the 🛠 Admin fight log, offered in Settings to the Testing account only; the old New stats switch's `codex_creatures_statmodel_v1` is left unread since V2 went live for everyone, 2026-12-19), `codex_creatures_levelcap_v1` (the same file: its test level caps, Hydra 15 and Minotaur 30, 2026-12-17), `codex_creatures_hand_v1` (lib/handedness.ts), `codex_creatures_side_arrow_v1` (lib/sideArrow.ts), `codex_creatures_den3d_opts_v1` (lib/den3d/setting.ts; the old Den's switch, `codex_creatures_den3d_v2` and v1, is left unread since the old Den went, 2026-11-24), `codex_creatures_camera_v1` (lib/scanner.ts), `codex_creatures_propbuilder_draft_v1` (the prop builder lab's unsaved drafts),
     `codex_creatures_auth_v1` (lib/online/client.ts), `codex_creatures_cloud_v1` and
     `codex_creatures_cloud_last_v1` (lib/online/cloudSave.ts).
   - New save fields must be optional, with a default for old saves (e.g. `storage`; a creature or
     card's `soulStone`, where missing means "roll it on load" and `null` means none).
   - Exported save files must stay importable: bump `SAVE_FILE_VERSION` (lib/saveFile.ts) only
     together with a reader for the older version.
   - **Walkable runs carry a world version** (`WALK_V` in lib/world/version.ts, now 29; new runs are made at `NEW_RUNS_V`, which is below it only while a version's held back). A run keeps the placement rules it
     was made with for good: pin the current version before changing placement rules, and make new
     rules a new world version ([docs/world/persistence.md](docs/world/persistence.md)).
   - **Never write saves on the user's real addresses** while testing: http://localhost:3000, the
     offline copy on :8123, the Vercel site, or their phone. Each address keeps its own saves
     (moving progress between them is Settings → Export / Import). Checks that load the game in a
     browser use a scratch port or a temporary clone.
3. **Don't redesign settled mechanics.** The docs mark each thing as built, decided, provisional or
   open. Change decided numbers (rarity odds, roll budgets, the races and the old triangle, XP
   curves, creature stats) only
   when the user asks, and present balance findings as options. Never present brainstorming as
   decided, and never treat a historical or archived proposal as a requirement.
4. **Leave the scanner alone unless asked.** The camera (components/BarcodeScanner.tsx, rules in
   lib/scanner.ts) is fragile and only testable on real phones. Test with manual barcode entry.
5. **Kept separate from Vouchee.** This repo has nothing to do with the user's Vouchee business
   (its repos, Vercel, Supabase, credentials). Don't reference, copy or touch any of it from here.
   (This game's own Vercel project is fine to mention; Vouchee's Vercel projects stay off limits.)
6. **No secrets in the repo.** The PixelLab API key is set up per machine in Claude Code's MCP
   config, never in files. `.env*` is gitignored.

## How to work: read only what the task needs

1. **Name the subsystem** the task touches, find its file in [docs/README.md](docs/README.md), then
   the section (`grep -n "^#" <file>`, or grep a constant across `docs/`). Never read whole large
   docs by default.
2. **Read that section and the code it names;** widen only when they point further. Read broadly
   (the whole file, linked specs, [docs/decisions.md](docs/decisions.md)) only for architecture,
   core rules, saves or cross-system behaviour.
3. **What counts:**
   - **Code determines what is currently implemented** (numbers included).
   - **Approved design specs determine intended behaviour** (the subsystem files; ⚠️ notes say
     which passage wins).
   - **If code and an approved spec conflict, flag the discrepancy** rather than silently choosing
     one, and add it to [docs/decisions.md](docs/decisions.md#conflicts-to-resolve).
   - **Historical docs are reference, not active requirements:** [docs/history.md](docs/history.md),
     `docs/archive/` and `docs/ideas/`. Open them only when asked how something came about, or
     before reopening something tried.
4. **Keep established decisions** unless told otherwise. Never resolve a conflict between docs, or
   docs and code, silently: say so, and add it to [docs/decisions.md](docs/decisions.md#conflicts-to-resolve).
5. **Change behaviour, update its doc in the same commit:** the subsystem file in place (no dated
   rounds), [docs/roadmap.md](docs/roadmap.md) when planned work is built,
   [docs/decisions.md](docs/decisions.md) for lasting decisions; for the walkable world, the "as
   built" sections (proposals and approval gates go in the commit message).
6. **Stay small:** targeted changes and focused tests while working; no re-reading, no exploring
   past the task, short summaries.

## Git

The user develops on one computer, a **laptop** (Windows, Node 24, Cursor + Claude Code; since
2026-11-24, the old main PC is retired), with GitHub (`origin`,
https://github.com/codex-creatures/codex-creatures-clean) as the copy that Vercel deploys.
**`main` is the working branch.** Other old branches exist; leave them alone.

- **At the start of a session:** run `git status`, then, when online, `git fetch origin`. If
  behind, run `git pull --ff-only origin main` (or the user's `Update.bat`). Don't pull over
  uncommitted changes.
- **If histories have split** (a fast-forward is refused), there are uncommitted changes, or
  anything else looks off: stop and explain. Never merge divergent histories on your own, and
  never `push --force`, `reset --hard`, `checkout -- .`, `clean`, or stash-and-drop.
- **Commit only finished, tested work,** on `main`, with plain-English messages that say what
  changed for the player, like the existing log. Push with `git push origin main`, then confirm it
  arrived: `git status` should say up to date with `origin/main`, or compare
  `git rev-parse HEAD origin/main`. Don't claim a push worked without checking. Ask before
  pushing if the user hasn't asked for it: a push also goes live on Vercel.
- Line endings are set by `.gitattributes`: LF in the repo, CRLF only for `.bat`/`.cmd`. Don't
  mass-convert files.
- Claude's memory folder is per machine. Anything a future session must know goes in this file
  or in `docs/`.

## Commands

| | |
|---|---|
| `npm run dev` | dev server, **always port 3000** (`scripts/check-port.mjs` refuses if busy: saves are per address) |
| `npm test` | Vitest, `tests/*.test.ts`, quick (~15s): skips the slow map sweeps (`slowIt`, tests/slow.ts). Use it while working |
| `npm run test:all` | every test, 2–5 min. Run once before each commit or push |
| `npm run test:stress` | the layout bench (tests/layoutBench.test.ts) |
| `npx tsc --noEmit` | type check |
| `npm run lint` | ESLint |
| `npm run registry:rules` | after changing scan odds, rarity weights, species, weapon/armour kinds or soul stones: writes a migration with the global registry's new rules (then apply it to Supabase). A test fails until it's done |
| `npm run props:sprites` | after adding art: refreshes the prop builder's list of pictures (lib/props/sprites.json) |
| `npm run fx:clips` | after adding or changing an attack effect in public/sprites/fx: refreshes lib/fx/clips.json |
| `npm run pvp:rivals` | plays the ranked ladder's simulated rivals through the game again side by side (lib/pvp/rivalSim.ts; all fifteen, or `RIVALS_TO_PLAY=Crag,Drift`; about 40 min, the champions longer) and writes lib/pvp/rivals.json and rivals-gold.json (the rest kept as they are, everyone at 1000); only when the user asks (every player meets these rosters) |
| `npm run setup:google` | one-off: sets up Google sign-in (the user runs it in their own terminal: it asks for secrets) |
| `npm run build:offline` | static export into `codex-offline/` with `Play (Windows).bat` (PowerShell server on :8123) |
| `Start Game.bat` / `Update.bat` | the user's double-click launchers (`scripts/game-status.mjs`, `open-when-ready.mjs`, `update.mjs`) |

The user may already have the dev server running on :3000. Check before starting one, and never
kill theirs.

## Code map

- `app/<screen>/page.tsx`: screens. `/` is the Den (home); `dungeon` (the Labyrinth), `battle` (dev-only since
  2026-11-24, `page.dev.tsx`: the old "VS AI" test bench), `scan` (scanning), `altar` (the Soul Altar: summoning and ascension), `chest` (the Storehouse), `bag`, `bookcase`, `cage`, `pool`, `pit`, `training`,
  `klutz`, `guide`, `board` (quests, leaderboards, friends), `duel` (a friend's duel, or a ranked match with `?rival=`),
  `pvp` (the portal: friends, teams, Ranked), `settings`, `trials` (the Trials: the Labyrinth's own screen on /trials, the Testing account only for now; docs/design/trials.md),
  `start` (title screen: components/OnlineStart.tsx online, components/LocalStart.tsx without),
  `privacy` (update it whenever online features change what's stored). `lab/*` are dev tools
  outside the phone frame. Fourteen are on the live site (`page.tsx`): `/lab/walls` (the wall tiles, kit F's top wall edited in one place each, in the game's 3D view on a made-up run, one kind at a time or as the game puts them; all but the arrow slit in the game since 2026-12-30; it writes no saves), `/lab/props` (every 3D thing in the Labyrinth, walked round; live since 2026-12-30, when its last flat pictures became 3D; with the drafts the game doesn't draw yet, improved and new, under their own headings; it writes no saves), `/lab/trials` (the Trials' five stages in the 3D view, the Testing account only, 2026-12-27; it writes no saves), `/lab/alcoves` (the dug alcoves of world version 27 beside the open ones before them, on a made-up run with no foes, 2026-12-25; it writes no saves), `/lab/statmodel` (today's stats or the locked-identity model, a switch: a copy of Testing's or Stix's creatures at Lv 50 in the game's own creature window (stats, the gear box, moves), pick five, fight any ranked rival; 2026-12-15: lib/combat/statModel.ts and the engine's `divideK` flag, which also makes fighterFor use the model, both lab only; it writes no saves), `/lab/chairs` (the chairs at tables, standing or knocked over, and "In the game": the themed spots and alcoves in the 3D Labyrinth on a made-up run, 2026-12-08; it writes no saves), `/lab/pocket` (the lever and the barred pocket, 2026-12-07; it writes no saves), `/lab/models`, `/lab/pvp` (the PvP balance lab, live since 2026-11-25 for play-testing; it writes no saves), `/lab/propreview`, `/lab/fx` (the attack effects, 2026-12-01) and `/lab/variants` (cursed and blessed creatures, 2026-12-03), `/lab/match` (your copied Testing or Stix team against Crag, the strongest ranked rival, 5v5 Legendary, 2026-12-11; it writes no saves), `/lab/brood` (you against the Brood Mother on the real fight screen, 2026-12-09, today's rules or V2 the New stats test with the 🛠 Admin window, 2026-12-17, with copies of Stix's and Testing's teams, app/lab/brood/players.json, a snapshot of their cloud saves taken 2026-12-10, Testing's refreshed 2026-12-16; it writes no saves); the rest are `page.dev.tsx`, seen by `npm run dev` only (the user, 2026-11-24) (`/lab/placement`, `/lab/three` the 3D walk view's modes, `/lab/chest` the 3D chest draft, `/lab/hero` the 3D hero draft, `/lab/art` the placeholder art drafts, `/lab/den` the new Den, `/lab/models` its 3D things one at a time, turned freely, `/lab/propbuilder` props built from recipes, lib/props, `/lab/propreview` them lit to walk round…).
- `hooks/useGameState.ts`: the game state, plus load/save. `hooks/useDropGeneration.ts`: scan drops.
- `lib/`: the rules, kept pure where possible and tested.
  - `combat/` (engine, battle, teamBattle, AIs, loadout); `creatures/` (species and moves, levels,
    rolls, summoning, ascension, bosses, starter, soul stones, nicknames); `items/` (stat rolling: `rollConfig.ts`,
    `budgets.ts`, `ceilings.ts`, **the user's most carefully balanced system**; armour, materials).
  - `dungeon/`: runs (`run.ts`), the scroll map (`map.ts`), walkable layouts (`layout.ts`,
    `interior.ts`), walking, foes, torches and candles (`torch.ts`), campfires, `chamber.ts`, `witch.ts`,
    `people.ts` (the people who wander, and the locators), `tutorialRun.ts` (the first quest's hand-made walked run), `alcove.ts` (open alcoves), `brood.ts` (the Brood Mother's spiderlings patrolling her run; runs are named by their boss, and "the Abyss" / "the Deep Labyrinth" are legacy names: docs/README.md).
  - `trials/`: the Trials (fixed dungeons by chapter): `stage.ts` (a hand-made stage, like tutorialRun.ts), `chapters.ts` + `chapter1/` (the data),
    `progress.ts` (the save's `trials` field), `play.ts` (going in, down, retrying, finishing), `rewards.ts`, `lesson.ts` (what beat you), `access.ts`.
  - `world/`: the walkable world (grid, objects, occupancy, policy, place, placements,
    migrate, version, walkWorld, walkSim, compat). `render/`: the projection.
    `render3d/`: the 3D prototype's geometry and its Stone mode's texture and light rules (components/WalkView3D.tsx; world/rendering.md §4.8).
  - `barcodeRegistry.ts`, `scanning.ts`, `drops.ts`, `pvp/` (duels, formats, teams; ranked: `elo`, `ranked`,
    `rivals` + `rivals.json`, `rivalSim`, `rivalGuest`, `rivalMatch`, `dailyRound`, `roundWorker`), `online/` (the one Supabase module
    family: client, registry, cloud saves, friends, duel channel, ranked), `klutz.ts`, `quest.ts`,
    `tavern.ts`, `save.ts`, `saveFile.ts`, `fx/` (which attack effect each move plays: `moveFx.ts`), `den3d/` (the Den: its layout, art, bag rule and place ids), `sprites/` (art registry).
- `components/`: `GameScreen.tsx` (the fixed phone screen), `DenFrame`, `BattleScreen`,
  `BossStage`, `BattleFx` + `FxClip` (the attack effects in a fight), `WalkView3D` (the walkable dungeons' renderer, 3D; its play logic in `hooks/useWalkPlay.ts`), `WalkParts` (the stick, the campfire window, the scroll and the maps round it; the 2D view that was here as `WalkView` went on 2026-11-24), `CardGallery` (`CardFace`, the card standard),
  `LootWindow`, `Help.tsx` (the "?" panels), and others.
- `public/sprites/`: all art (PixelLab), with IDs in `public/sprites/PIXELLAB.md`.
- `offline/`: the standalone copy's builder and launchers. `tests/`: Vitest, one file per system.

## Conventions

- **Match the surrounding code:** short helpers, comments that explain *why* in plain English,
  tuning numbers as named `export const`s at the top of the module (e.g. `ROOM_MIX`, `FREE_RUNS`).
- **The Labyrinth screen is played end to end** in tests/dungeonPage.test.tsx (happy-dom, with the
  canvases and the battle stood in for): what's on screen and saved after each step is pinned in
  tests/golden/page/dungeon.json. A difference there is a regression unless the user approved the
  change; then re-record with `UPDATE_PAGE_GOLDEN=1`, in its own "Intended change:" commit.
- **Dev-only pages and routes** are named `page.dev.tsx` / `route.dev.ts`: only `npm run dev` sees them (next.config.ts),
  so no build has them (the prop builder's Save, which writes into the repo, is one).
- **Game rules go in `lib/` with a test.** Changes to the rules need a test or a sim result. Run
  `npm run test:all` and `npx tsc --noEmit` before committing. Mark a new test `slowIt` only if it
  takes seconds (and check it isn't just thousands of `expect` calls: collect failures, expect once).
- **UI follows the user's settled standards** ([docs/design/ui.md](docs/design/ui.md)):
  - Everything fits inside the one fixed phone-sized screen (`GameScreen`). Use `cqw`/`cqh`, not
    `vw`/`vh`. Long lists scroll inside a panel; the page never grows. Actions sit in docks.
  - Touch first: tap targets of 44px or more, and no hover-only information.
  - **Few words on screen.** Depth goes behind a "?" (`components/Help.tsx`).
  - The stone card look (`CardFace` / `.inv-panel`, yellow pixel font #f1d9a0, rarity trim).
  - **Fixed structure, text fits it.** Every window is a fixed frame of boxes; flicking between
    items, creatures or tabs changes only the words and pictures inside. Give varying text a fixed
    number of lines (clamp with "…", full text on hover or behind "?"), keep optional parts' space
    when absent (`visibility: hidden`), and anchor windows to the top rather than centring content
    of varying height.
- **Art comes from PixelLab** (the `pixellab` MCP, set up per machine). Don't hand-draw detailed
  sprites in code: that was tried and scrapped. Samples first, and the user's approval before a
  full rollout. When the user supplies their own art, restyle it and keep their design.
- **Reports to the user:** plain English, short, with specific questions. Say what changed, which
  tests passed, and whether it's pushed. The user's on a usage budget: keep sessions to one task,
  and end a finished task with a reminder to `/clear`. A long list of changes is fine when the user
  is stepping away: work through it unattended (quick tests as you go, `test:all` once at the end),
  then report each change for them to review.
- **No browser checks** unless you can say why tests can't cover it, and the user agrees first.
  They cost about 6x a plain request (69% of all usage, Oct 2026). Rely on tests; the user
  looks in the game and sends a screenshot if something's off.
