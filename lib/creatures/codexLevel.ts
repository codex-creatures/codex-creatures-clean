// lib/creatures/codexLevel.ts
// A codex's move can only be learned by a creature of at least this level, by the codex's rarity (the user, 2026-12-16:
// "lock codex rarity behind leveling ... 10/20/30"): Rare from Lv 10, Epic from Lv 20, Legendary from Lv 30; Common and
// Uncommon at any level. Moves a creature already knows stay (only learning waits).

import type { Rarity } from "../items/budgets";
import { codexRarityOf } from "../drops";

export const CODEX_LEVEL: Record<Rarity, number> = { common: 1, uncommon: 1, rare: 10, epic: 20, legendary: 30 };
export const codexLevelOf = (move: string) => CODEX_LEVEL[codexRarityOf(move) as Rarity] ?? 1;
// Too young to learn it from a codex yet?
export const codexTooLow = (level: number | undefined, move: string) => (level ?? 1) < codexLevelOf(move);
