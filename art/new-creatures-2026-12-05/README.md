# The Mazziki and the Tribal Marksman (2026-12-05)

The user's two designs (docs/codex-moves-2026-12-draft.md): the Mazziki, a Beast, Rare, size 4 ("an orangutan type
creature with a staff and wizard hat"), and the Tribal Marksman, Humanoid/Toxic, size 3 ("a tribal looking man with
feathers in his head and a blow dart gun, maybe some wooden armour cladding, brown primary colours with bright greens
and reds and purples like they are painted on").

First drafts with PixelLab `create_image_pixen` on a 128×128 canvas (the creature standard, docs/design/art.md: side on,
facing right, "zoomed out small full-body sprite … fits inside the frame with empty space on every side"), one
generation each, nothing cleaned yet. Job ids in jobs.txt; the pictures in raw/.

- Mazziki A (teal crystal staff, bent blue hat), B (skull staff, moon charm, pot belly), C (grey cloak, rune staff,
  bronze band), D (teal lantern staff, patched hat).
- Marksman A (blowpipe raised, red and green crest), B (two-hand blowgun, tall headdress), C (crouched, spiral shoulder
  guard, poison gourd), D (standing, pipe held like a staff, red sash).

**Round 2 (2026-12-06).** The user: "I like the staff of A, the cape and hat and head of C but the standing pose of B. I also
think there should be some vines around him or something. The tribesmen needs 4 new generations - all full body this time."
- Mazziki: mazziki2_A is round 1's B re-dressed with one `edit_image_pro_flash` text edit (6 generations, seed 22, palette
  correction: C's hat and cloak, A's crystal staff, vines); mazziki2_B/C/D are fresh pixen draws to that blend (1 each).
- Marksman: marksman2_A–D, fresh pixen draws (1 each) with "his whole body shown … empty space above his head, below his
  feet" (A has grass tufts and D a grass patch to trim; all four are whole this time).

**Round 3 (2026-12-06).** The user: "A for mazziki. For tribal marksman, I think we make it have a tribal mask and make it look
more like something mythical instead of just a regular person."
- **Mazziki = mazziki2_A** (the user's pick). art-check: outline present (20.8% dark), 48 colours, texture 1.45 (the Skinwing's
  1.01; a reduce_colors to 40 is the usual step 1 if it reads soft). mazziki_back_1: its first back view, one
  `edit_image_pro_flash` (seed 22, the round-2 wording from docs/design/art.md: "seen from BEHIND at a 45-degree angle …
  a NEW standing pose"), for the user's yes or no.
- Marksman: marksman3_A–D, fresh pixen draws (1 each): a carved mask (A), a bone skull mask (B), a beaked bird mask with
  antler twigs (C), a three-eyed mask with poison mist (D).

**Round 4 (2026-12-06).** The user: "I like B but with A's head/mask. Also no pipe, just needs the blowgun."
- marksman4_A: 3B re-headed by one `edit_image_pro_flash` text edit (6 gens); marksman4_B: the same with 3A as the reference
  image (method=reference, 6 gens); marksman4_C/D: fresh pixen draws of the blend (1 each).

**Final (2026-12-06).** The user: "B" (marksman4_B). In the game:
- `public/sprites/creatures/mazziki.png`: mazziki2_A through reduce_colors 40 (raw/mazziki2_A_40.png; texture 1.43, from
  1.45), trimmed and mirrored by process.mjs (108×118). Back: mazziki_back_1 trimmed (94×117; the user didn't send it back).
- `public/sprites/creatures/tribal_marksman.png`: marksman4_B trimmed and mirrored (95×121; 26 colours, texture 1.32).
  Back: marksman_back_1 (one pro-flash edit of marksman4_B, 93×122).
- Walks: `animate_image_pixminimax` from each still padded to 128×128 by pad.mjs (the still at [10, 6] and [16, 3]:
  CREATURE_WALKS), 8 frames, seed 7, joined by sheet.mjs into `public/sprites/creatures/walk/<id>.png`; the frames are in
  walk/. Both came out the same size in every frame first time.

Shown to the user on a private page (claude.ai/artifact/Ky66a6Ago8YcUnV5F2Qqmv) to pick one of each.
