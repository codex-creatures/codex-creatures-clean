// lib/trials/chapter1/index.ts
// Chapter I: The Hollow Below (the user's brief, 2026-12-26). Three dungeons, five stages: the quarry and the bandits'
// outpost, one stage each, then the crypt, three stages in a row with one party. The 1–1–3 shape and the all-Undead
// crypt are the user's; the names, words and the first two races are Claude's (🧪).

import type { TrialChapter } from "../chapters";
import { QUARRY } from "./quarry";
import { OUTPOST } from "./outpost";
import { CRYPT_1, CRYPT_2, CRYPT_3 } from "./crypt";
import { BOSS_TABLE } from "../rewards";

export const CHAPTER_I: TrialChapter = {
  id: "c1",
  name: "The Hollow Below",
  opening: "🔔 Klutz: “The quarry lads broke through a wall yesterday. This morning, every bell in the old chapel rang. There hasn't been a rope in that tower for years.”",
  ending: [
    "👑 The Hollow King is dust, and the chapel bells are quiet.",
    "🪨 The crowned stone from the quarry was the crypt's last seal. Someone paid the bandits to move it.",
    "🌿 And the silver they were paid in smells of the marsh. Whoever it was, they're still out there.",
  ],
  dungeons: [
    {
      id: "c1-d1", name: "The Abandoned Quarry", race: "geo",
      hook: "The diggers broke into old stone and ran. Something in the cuttings is made of the same rock.",
      stages: [QUARRY],
      reward: { scrolls: ["tattered"], gear: [{ weapon: "basalt_bulwark", rarity: "uncommon" }] },
      counters: "Humanoid and Underkin moves hit Geo for double and shrug off its own. Melee and arrows break Crystalbacks; save big hits for when Frost Armour drops.",
    },
    {
      id: "c1-d2", name: "The Bandit Outpost", race: "humanoid",
      hook: "The cart from the quarry ended here. So did the trail of the crowned stone, nearly.",
      stages: [OUTPOST],
      reward: { scrolls: ["tattered"], gear: [{ armor: "arrowward_mantle", rarity: "uncommon", slot: "chest" }] },
      counters: "Find the Thicket Archer with Hunter's Mark and drop it first. Undead and Toxic moves hit Humanoids for double and shrug off theirs; Beasts trade double both ways.",
    },
    {
      id: "c1-d3", name: "The Crypt of the Fallen", race: "undead",
      hook: "Under the chapel, the dead are knocking. Three stages down, one party, no going home between: bring a team that lasts.",
      stages: [CRYPT_1, CRYPT_2, CRYPT_3],
      reward: { scrolls: ["xp"], gear: [{ weapon: "chainbound_aegis", rarity: "rare" }], table: BOSS_TABLE },
      counters: "Divine and Beast moves hit Undead for double and shrug off theirs (Geo trades double both ways). Finish foes twice: they get back up once. Keep healing for the long way down.",
    },
  ],
};
