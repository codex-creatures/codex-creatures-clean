// lib/props/recipes/index.ts
// 🧪 Every prop recipe (lib/props/recipe.ts), bundled as JSON so a recipe needs no fetching and works offline.
// The new Den draws its places from them (components/Den3DPlaces.tsx); world/art-pipeline.md §6.6 has the rest.
// Written by the prop builder's Save (./indexFile.ts): add a recipe by saving it there, or list it here by hand.

import altar from "./altar.json";
import altarBroken from "./altar-broken.json";
import arch from "./arch.json";
import board from "./board.json";
import bookcaseCarved from "./bookcase-carved.json";
import bookcaseCrooked from "./bookcase-crooked.json";
import bookcaseShelf from "./bookcase-shelf.json";
import bookcaseSturdy from "./bookcase-sturdy.json";
import cage from "./cage.json";
import cageCell from "./cage-cell.json";
import cageReinforced from "./cage-reinforced.json";
import dungeonBackpack from "./dungeon-backpack.json";
import dungeonBackpackV2 from "./dungeon-backpack-v2.json";
import dungeonCandles from "./dungeon-candles.json";
import dungeonCandlesV2 from "./dungeon-candles-v2.json";
import dungeonCandlesV2b from "./dungeon-candles-v2b.json";
import dungeonCandlesV2c from "./dungeon-candles-v2c.json";
import dungeonCandlesV2d from "./dungeon-candles-v2d.json";
import dungeonCandlesV2e from "./dungeon-candles-v2e.json";
import dungeonClub from "./dungeon-club.json";
import dungeonNest from "./dungeon-nest.json";
import dungeonNestBones from "./dungeon-nest-bones.json";
import dungeonNestSkulls from "./dungeon-nest-skulls.json";
import dungeonSconce from "./dungeon-sconce.json";
import dungeonSkull from "./dungeon-skull.json";
import dungeonStandingTorch from "./dungeon-standing-torch.json";
import dungeonStandingTorchV2 from "./dungeon-standing-torch-v2.json";
import lever from "./lever.json";
import leverArm from "./lever-arm.json";
import newBanner from "./new-banner.json";
import newBrazier from "./new-brazier.json";
import newChains from "./new-chains.json";
import newFirewood from "./new-firewood.json";
import newRope from "./new-rope.json";
import newSacks from "./new-sacks.json";
import newSarcophagus from "./new-sarcophagus.json";
import newSarcophagusOpen from "./new-sarcophagus-open.json";
import newShieldHelm from "./new-shield-helm.json";
import newTombstones from "./new-tombstones.json";
import newWeaponRack from "./new-weapon-rack.json";
import pit from "./pit.json";
import pocketBars from "./pocket-bars.json";
import pocketGate from "./pocket-gate.json";
import pocketGateLeaf from "./pocket-gate-leaf.json";
import pool from "./pool.json";
import portal from "./portal.json";
import shack from "./shack.json";
import shackBroken from "./shack-broken.json";
import socket from "./socket.json";
import sparring from "./sparring.json";
import storehouse from "./storehouse.json";
import storehouse100 from "./storehouse-100.json";
import storehouse60 from "./storehouse-60.json";
import storehouse75 from "./storehouse-75.json";
import storehouse85 from "./storehouse-85.json";
import tavern from "./tavern.json";
import tavernBroken from "./tavern-broken.json";
import training from "./training.json";
import training2 from "./training-2.json";
import training3 from "./training-3.json";
import vendor from "./vendor.json";

export const RECIPE_FILES: Record<string, unknown> = { altar, "altar-broken": altarBroken, arch, board, "bookcase-carved": bookcaseCarved, "bookcase-crooked": bookcaseCrooked, "bookcase-shelf": bookcaseShelf, "bookcase-sturdy": bookcaseSturdy, cage, "cage-cell": cageCell, "cage-reinforced": cageReinforced, "dungeon-backpack": dungeonBackpack, "dungeon-backpack-v2": dungeonBackpackV2, "dungeon-candles": dungeonCandles, "dungeon-candles-v2": dungeonCandlesV2, "dungeon-candles-v2b": dungeonCandlesV2b, "dungeon-candles-v2c": dungeonCandlesV2c, "dungeon-candles-v2d": dungeonCandlesV2d, "dungeon-candles-v2e": dungeonCandlesV2e, "dungeon-club": dungeonClub, "dungeon-nest": dungeonNest, "dungeon-nest-bones": dungeonNestBones, "dungeon-nest-skulls": dungeonNestSkulls, "dungeon-sconce": dungeonSconce, "dungeon-skull": dungeonSkull, "dungeon-standing-torch": dungeonStandingTorch, "dungeon-standing-torch-v2": dungeonStandingTorchV2, lever, "lever-arm": leverArm, "new-banner": newBanner, "new-brazier": newBrazier, "new-chains": newChains, "new-firewood": newFirewood, "new-rope": newRope, "new-sacks": newSacks, "new-sarcophagus": newSarcophagus, "new-sarcophagus-open": newSarcophagusOpen, "new-shield-helm": newShieldHelm, "new-tombstones": newTombstones, "new-weapon-rack": newWeaponRack, pit, "pocket-bars": pocketBars, "pocket-gate": pocketGate, "pocket-gate-leaf": pocketGateLeaf, pool, portal, shack, "shack-broken": shackBroken, socket, sparring, storehouse, "storehouse-100": storehouse100, "storehouse-60": storehouse60, "storehouse-75": storehouse75, "storehouse-85": storehouse85, tavern, "tavern-broken": tavernBroken, training, "training-2": training2, "training-3": training3, vendor };
