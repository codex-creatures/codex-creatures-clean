# Icon samples (2026-12-06): awaiting the user's say

The user, 2026-12-06: "We also need custom icons for the storehouse, encampment, lock on a cage, mini storehouse,
mystery box, reanimate ritual." One sample each, drawn as the game's item icons are (Pro Flash 64 × 64, seed 7,
items/void_scythe.png as the style image for outline, detail and shading, not its colours; no background), as the
vending machine's wares were on 2026-12-06. **Not in the game yet:** samples first, then the user's approval, then
the rollout (where each would show is noted).

| File | For | Today's emoji | Where it would show | Job |
|---|---|---|---|---|
| storehouse.png | the Storehouse room | 🏚️ (`ROOM_INFO.storehouse`) | the scroll map's room marks (WalkParts), room windows | 449b6b26-623a-4d21-8b95-f2341ece1e8f |
| encampment.png | the Encampment | ⛺ (`ROOM_INFO.encampment`, the entrance's `DUNGEON_ICONS`) | the entrance's dungeon list, the scroll | b2e7a574-ceae-42b2-8d4a-2da311f006bf |
| cage-lock.png | a locked cage | 🔒 (the Den's Cage title, CageReveal, a locked bag slot) | the Cage screen, the cage reveal | a62c2146-3723-4dcb-9ca4-fc504ff163c9 |
| stockroom.png | the Stockroom (the mini storehouse) | 📦 (`ROOM_INFO.stockroom`) | the scroll map's room marks | edbdfde4-5bc4-460a-a42b-e608e3f715f7 |
| mystery-box.png | the vending machine's Mystery Box | 🎁 (VendingWindow) | the vending machine's row, the "box holds…" note | 70e850d7-08ed-4ca5-8f3f-fcbb4c6355e9 |
| reanimate-ritual.png | the vending machine's Reanimate Ritual | 💀 (VendingWindow) | the vending machine's row | fe552d86-d3d7-4734-985c-78ab244f2fa3 |

Rolling one out: copy it to public/sprites/items/<name>.png, register it in lib/sprites/items.ts (`icon(...)`), and
show it with `PixelSprite` where the emoji is. The scroll map's marks are SVG text at a few units across, so there
the icon would go in as an `<image>` at the mark's size.
