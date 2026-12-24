"use client";
// app/guide/page.tsx
// The Bestiary & Rules scroll (the lectern in the Den): every combat rule,
// creature, move and piece of gear, drawn straight from the game's data so it
// is always up to date. Creatures you haven't come across yet are black
// silhouettes ("???"); you fill the Bestiary in by exploring.

import { useEffect, useMemo, useState } from "react";
import DenFrame from "@/components/DenFrame";
import { useGameState } from "@/hooks/useGameState";
import PixelSprite, { creatureSprite, StoneIcon } from "@/components/PixelSprite";
import RaceTag from "@/components/RaceTag";
import RaceChart from "@/components/RaceChart";
import { MoveKind, moveKind } from "@/components/ClassBadge";
import Glyph, { RaceIcon } from "@/components/Glyph";
import { CreatureFilterBar, CreatureMarks, NO_FILTER, matchesFilter, type CreatureFilter } from "@/components/CreatureMarks";
import {
  SPECIAL_MOVES, BOSS_MOVES, CLASS_INFO, COMBAT_CLASSES, CREATURE_TEMPLATES, DAMAGE_TYPE_INFO, LEARNABLE_MOVES, MOVE_BY_NAME, RACES, RACE_INFO, RACE_MOVES,
  STEADY_MAX_ENERGY, isUtility, learnRacesOf, raceMovesFor, type CombatClass, type CreatureProficiency, type CreatureTemplate, type Race, type Skill,
} from "@/lib/creatures/creatureData";
import {
  AFFINITY_BONUS, DAMAGE_VARIANCE, ENERGY_REGEN, MAX_ENERGY, PRECISE_CHANCE, PRECISE_DAMAGE, PRECISE_IGNORE,
  calcDamage, damageTypesOn, type CombatItem, type Fighter,
} from "@/lib/combat/engine";
import { MATCH_BONUS, RACE_EFFECT } from "@/lib/combat/raceChart";
import { RACE_DOUBLE, ARMOUR_PCT } from "@/lib/combat/statModel";
import { CRIPPLE, CRIPPLE_AGILITY_LOSS, CRIPPLE_ROUNDS, CRIPPLE_ROUNDS_MAX, SWAP_ENERGY_RESTORE } from "@/lib/combat/battle";
import { SOUL_STONES, SOUL_STONE_CHANCE, SOUL_STONE_REPLACE_COST, stonesFor, type SoulStoneKey } from "@/lib/creatures/soulStones";
import { SCAN_ODDS } from "@/lib/barcodeRegistry";
import { CYCLOPS_SOUL_STONE, WARDEN_SOUL_STONE } from "@/lib/dungeon/run";
import { RARE_MOVE_CHANCE, ROLL_CHUNKS, ROLL_CAP } from "@/lib/creatures/creatureRoll";
import { ITEM_CEILINGS, ITEM_KEYS, STAT_KEYS, WEAPON_AFFINITY, type ItemKey } from "@/lib/items/ceilings";
import { ITEM_META } from "@/lib/items/metadata";
import { CORE_MOVES } from "@/lib/creatures/raceKitsV2";
import { PRIMARY_STATS_BY_ITEMKEY } from "@/lib/items/itemPrimaries";
import { ARMOR_CEILINGS, ARMOR_KEYS, ARMOR_META, ARMOR_STAT_KEYS, SET_BONUS } from "@/lib/items/armor";
import { RARITY_BUDGETS, type Rarity } from "@/lib/items/budgets";
import { GEAR_LEVEL } from "@/lib/items/gearLevel";
import { MAX_LEVEL, REF_LEVEL, hpAt, proficiencyAt, withHpPct } from "@/lib/creatures/levels";
import { maxSteps, rarityAfter } from "@/lib/creatures/ascendStats";
import { preferredStyles } from "@/lib/creatures/creatureType";
import SideArrow from "@/components/SideArrow";
import { RARITY_COLORS } from "@/lib/items/gameHelpers";
import { WEAPON_SPRITES, ARMOR_SPRITES } from "@/lib/sprites/items";

const MUTED = "rgba(255,255,255,0.5)";
const GOLD = "#f1d9a0";
const PANEL: React.CSSProperties = { background: "#14151c", border: "2px solid #2a2d38", padding: 12, marginTop: 10 };
const RARITIES: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
const pct = (x: number) => `${Math.round(x * 100)}%`;
const signed = (x: number) => `${x >= 0 ? "+" : "−"}${Math.round(Math.abs(x) * 100)}%`;

type Tab = "combat" | "creatures" | "moves" | "gear" | "races";
const TABS: [Tab, string][] = [["combat", "⚔️ How fights work"], ["creatures", "🐾 Creatures"], ["moves", "📜 Moves"], ["gear", "🛡️ Gear"], ["races", "🗺️ Races × classes"]];

export default function GuidePage() {
  const [tab, setTab] = useState<Tab>("combat");
  const game = useGameState();
  // Reveal all: for reference while designing (shows every creature as seen;
  // only on this screen, nothing is saved).
  const [reveal, setReveal] = useState(false);
  const all = useMemo(() => new Set(CREATURE_TEMPLATES.map((t) => t.id)), []);
  const seen = reveal ? all : game.seenIds;
  return (
    <DenFrame title="Bestiary" icon="📜">
      <p style={{ color: MUTED, fontSize: 13, margin: "0 0 10px" }}>
        Everything here is read straight from the game&apos;s own numbers, so it&apos;s always current.
      </p>
      <div className="guide-tabs" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {TABS.map(([k, label]) => <button key={k} className="chip" data-active={tab === k} onClick={() => setTab(k)}>{label}</button>)}
        <button className="chip" data-active={reveal} onClick={() => setReveal((v) => !v)} title="Show every creature, as if you'd seen them all (not saved)">👁️ Reveal all</button>
      </div>
      {tab === "combat" && <Combat />}
      {tab === "creatures" && <Creatures seen={seen} />}
      {tab === "moves" && <Moves seen={seen} />}
      {tab === "gear" && <Gear />}
      {tab === "races" && <Races seen={seen} />}
    </DenFrame>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="pixel-font" style={{ color: GOLD, fontSize: 16, margin: "18px 0 4px", fontWeight: 600 }}>{children}</h3>;
}
function P({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 13, lineHeight: 1.5, margin: "4px 0", color: "rgba(255,255,255,0.85)" }}>{children}</p>;
}

// ── How fights work ───────────────────────────────────────────────
function Combat() {
  return (
    <div>
      <H>Races</H>
      <P>Every creature has one or two <b>races</b>. The core moves (Strike, Smash, Rush…) are neutral: they land the same on everyone. Codex moves carry a race (a few have none). A move&apos;s race against the target&apos;s races:
        effective does <b>{signed(RACE_EFFECT.strong - 1)}</b> damage, resisted <b>{signed(RACE_EFFECT.resisted - 1)}</b>, anything else normal.
        Against two races both count (a double weakness is ×{RACE_DOUBLE}). A move of one of the attacker&apos;s own races does
        another <b>{signed(MATCH_BONUS - 1)}</b>.</P>
      <div data-tour="race-chart"><RaceChart /></div>
      <P>Mix your team: a team weak to the same race loses badly. Swap out of a bad matchup — swapping uses your turn, the
        opponent gets a free hit on the creature coming in, and the one going out recovers {pct(SWAP_ENERGY_RESTORE)} of its missing energy.</P>

      <H>Damage</H>
      <P>A move&apos;s <b>style</b> (melee, ranged or magic) decides which attack and defence it uses. A creature&apos;s stats are its
        own, from its species, level and birth rolls; a weapon adds its points on top, and armour adds a % of the creature&apos;s own. Defence divides the hit:</P>
      <div className="pixel-font" style={{ ...PANEL, textAlign: "center", fontSize: 15, color: GOLD }}>damage = power × attack ÷ defence</div>
      <P>So defence always matters but never stops a hit dead. A hit&apos;s bonuses add rather than multiply (an effective move of your own race
        is ×{(RACE_EFFECT.strong + MATCH_BONUS - 1).toFixed(2)}, not ×{(RACE_EFFECT.strong * MATCH_BONUS).toFixed(2)}); a resisted hit is cut.
        Every hit rolls ±{pct(DAMAGE_VARIANCE)}.</P>

      <H>Try it</H>
      <Calculator />

      <H>Turn order, energy and the rest</H>
      <ul style={{ fontSize: 13, lineHeight: 1.6, paddingLeft: 18, margin: "4px 0" }}>
        <li><b>Turn order</b>: swaps and items come first, then attacks. <b>Priority moves</b> (Rush, Quickshot, Blink, Pounce) always go before the rest; between two of them, or two ordinary moves, the higher <b>agility</b> goes first. Agility does nothing else.</li>
        <li><b>Energy</b>: everyone starts on {MAX_ENERGY}. Moves cost energy; you get {ENERGY_REGEN} back after each attack, so energy never drops below {ENERGY_REGEN}. Every creature keeps at least one move of {STEADY_MAX_ENERGY} energy or less, so it can always attack: there&apos;s no resting.</li>
        <li><b>Moves</b>: every creature knows 3 core moves in each style it fights in: a light one, a heavy one and one that always goes first. It&apos;s born with its main style&apos;s 3, sometimes a rare 4th; codexes teach the rest.</li>
        <li><b>Precise hits</b>: {pct(PRECISE_CHANCE)} of hits are precise: they do {PRECISE_DAMAGE}× damage and ignore {pct(PRECISE_IGNORE)} of the defence.</li>
        <li><b>Cripple</b>: for {CRIPPLE_ROUNDS}–{CRIPPLE_ROUNDS_MAX} rounds, −{pct(CRIPPLE_AGILITY_LOSS)} agility and a {pct(CRIPPLE.stumble)} chance to stumble and lose each attack (no energy spent), {pct(CRIPPLE.drop)} less each time it stumbles, till the cripple ends. <b>Haste</b>: double agility this round only, to strike first.</li>
        <li><b>Stances</b> (the Cyclops&apos;s Eye floats): floating takes +10% from ranged, −10% from melee; entrenched the other way round.</li>
      </ul>

      <H>Creature rolls</H>
      <P>Every creature is an individual: its %s are rolled around its species&apos; — one to three rolls, each {ROLL_CHUNKS.join("% or ")}% up or down on a random stat, no stat more than {ROLL_CAP}% from the species&apos; — and a {pct(RARE_MOVE_CHANCE)} chance its empty fourth move slot
        holds a rare learnable move of its style.</P>

      <H>Soul stones</H>
      <P>Some creatures are born with a soul stone, shown under their weapon: Rare {pct(SOUL_STONE_CHANCE.rare ?? 0)}, Epic {pct(SOUL_STONE_CHANCE.epic ?? 0)}, Legendary always. Cards have them too, and summoning from a card keeps its stone. Each species can get one of a few (see the Bestiary).</P>
      <P>Soul stones also turn up on their own: in {SCAN_ODDS.soul_stone}% of barcodes nobody has scanned before (anyone who scans it after you gets gold), and now and then in a boss&apos;s chest (the Cyclops {pct(CYCLOPS_SOUL_STONE)}, the Hydra and the Warden {pct(WARDEN_SOUL_STONE)}). Tap a creature&apos;s soul stone slot to set one in it, any creature at all: free into an empty slot, {SOUL_STONE_REPLACE_COST.toLocaleString()} gold to replace a stone, and the old one is destroyed.</P>
      <ul style={{ fontSize: 13, lineHeight: 1.6, paddingLeft: 18, margin: "4px 0" }}>
        {(Object.keys(SOUL_STONES) as SoulStoneKey[]).map((k) => <li key={k}><StoneIcon k={k} /> <b>{SOUL_STONES[k].name}</b>: {SOUL_STONES[k].text}</li>)}
      </ul>
    </div>
  );
}

const ZERO: CombatItem = { atk: 0, rng: 0, mag: 0, agil: 0, mdef: 0, rdef: 0, magdef: 0, hp: 0 };
const NO_PROF: CreatureProficiency = { atk: 0, rng: 0, mag: 0, agil: 0, mdef: 0, rdef: 0, magdef: 0, hp: 0 };
const dummy = (cls: CombatClass, maxHp: number, weapon: Partial<CombatItem>, armor: Partial<CombatItem>): Fighter => ({
  name: "x", hp: maxHp, maxHp, energy: 100, proficiency: NO_PROF, cls, skills: [],
  weapon: { ...ZERO, ...weapon }, armor: { ...ZERO, ...armor }, stance: "neutral", elemental: null,
});

function Calculator() {
  const [power, setPower] = useState(40);
  const [attack, setAttack] = useState(40);
  const [defence, setDefence] = useState(30);
  const [hp, setHp] = useState(150);
  const [rel, setRel] = useState<"double" | "strong" | "even" | "weak">("even");
  const [own, setOwn] = useState(false);
  // A Beast creature's heavy move against a target its race beats, or not.
  const target: Race[] = rel === "double" ? ["humanoid", "underkin"] : rel === "strong" ? ["humanoid"] : rel === "weak" ? ["geo"] : ["beast"];
  const skill: Skill = { ...MOVE_BY_NAME.Smash, asRace: "beast", damage: power };
  const a = { ...dummy("melee", 100, { atk: attack }, {}), races: [own ? "beast" : "divine"] as Race[] };
  const d = { ...dummy("melee", hp, {}, { mdef: defence }), races: target };
  const dmg = calcDamage(skill, a, d, false).damage;
  const label = { double: `▲▲ Double weakness (×${RACE_DOUBLE})`, strong: `▲ Effective (${signed(RACE_EFFECT.strong - 1)})`, even: "Neutral", weak: `▼ Resisted (${signed(RACE_EFFECT.resisted - 1)})` };
  const slider = (label: string, v: number, set: (n: number) => void, max: number) => (
    <label style={{ display: "block", fontSize: 13, marginTop: 6 }}>
      {label}: <b>{v}</b>
      <input type="range" min={0} max={max} value={v} onChange={(e) => set(+e.target.value)} style={{ width: "100%", display: "block" }} />
    </label>
  );
  return (
    <div style={PANEL}>
      {slider("Move power", power, setPower, 150)}
      {slider("Your attack for that style", attack, setAttack, 200)}
      {slider("Their defence for that style", defence, setDefence, 200)}
      {slider("Their max HP", hp, setHp, 400)}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
        {(["double", "strong", "even", "weak"] as const).map((k) => (
          <button key={k} className="chip" data-active={rel === k} onClick={() => setRel(k)}>{label[k]}</button>
        ))}
        <button className="chip" data-active={own} onClick={() => setOwn(!own)}>Its own race {own ? `on (${signed(MATCH_BONUS - 1)})` : "off"}</button>
      </div>
      <div className="pixel-font" style={{ marginTop: 12, fontSize: 22, color: GOLD }}>{dmg} damage</div>
      <div style={{ fontSize: 13, color: MUTED }}>
        {Math.ceil(hp / dmg)} hits to knock out
      </div>
    </div>
  );
}

// ── Creatures ─────────────────────────────────────────────────────
// A stat's label with its icon (art where it has some).
const stat = (icon: string, text: string, art?: string) => <><Glyph icon={icon} art={art} /> {text}</>;
const PROF_LABELS: [keyof CreatureProficiency, React.ReactNode][] = [["atk", stat("⚔️", "Melee", "stat_atk")], ["rng", stat("🏹", "Ranged")], ["mag", stat("🔮", "Magic", "stat_mag")], ["agil", stat("💨", "Agility", "stat_agil")], ["mdef", stat("🛡️", "M.Def")], ["rdef", stat("🔰", "R.Def")], ["magdef", stat("🧿", "Mg.Def")], ["hp", stat("❤️", "HP", "stat_hp")]];
const byRarity = (a: CreatureTemplate, b: CreatureTemplate) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || a.name.localeCompare(b.name);

// The Bestiary's creatures (the user, 2026-11-18): a grid of every creature, the ones you've come across in their own
// art on their rarity's glow, the rest black shapes; tap one for its page (BestiaryEntry), with sliders for its rarity
// (its own up to Legendary, as ascension makes it) and level moving its HP and %s (levels.ts hpAt / proficiencyAt).
function Creatures({ seen }: { seen: Set<string> }) {
  const [filter, setFilter] = useState<CreatureFilter>(NO_FILTER);
  const [open, setOpen] = useState<string | null>(null);
  const known = (t: CreatureTemplate) => seen.has(t.id);
  // You only know a creature's race and class once you've seen it.
  const filtering = filter.race !== "all" || filter.cls !== "all";
  const shown = CREATURE_TEMPLATES.filter((t) => (filtering ? known(t) && matchesFilter(filter, t.races ?? t.race, t.cls) : true));
  const unseen = shown.filter((t) => !known(t)).sort(byRarity);
  const groups: [string, React.ReactNode, string, CreatureTemplate[]][] =
    filter.groupBy === "class" ? [...COMBAT_CLASSES.map((c): [string, React.ReactNode, string, CreatureTemplate[]] => [c, `${CLASS_INFO[c].icon} ${CLASS_INFO[c].name}`, CLASS_INFO[c].color, shown.filter((t) => known(t) && t.cls === c).sort(byRarity)]), ["unseen", "❔ Not seen yet", MUTED, unseen]]
    : filter.groupBy === "race" ? [...RACES.map((r): [string, React.ReactNode, string, CreatureTemplate[]] => [r, <><RaceIcon r={r} /> {RACE_INFO[r].name}</>, RACE_INFO[r].color, shown.filter((t) => known(t) && t.race === r).sort(byRarity)]), ["unseen", "❔ Not seen yet", MUTED, unseen]]
    : [...RARITIES].reverse().map((r) => [r, r, RARITY_COLORS[r].text, shown.filter((t) => t.rarity === r).sort(byRarity)]);
  const count = CREATURE_TEMPLATES.filter(known).length;
  // The pages you can flick between: the seen creatures, in the order the grid shows them.
  const pages = groups.flatMap(([, , , list]) => list.filter(known));
  const at = open ? pages.findIndex((t) => t.id === open) : -1;
  return (
    <div>
      <P>You&apos;ve come across <b>{count} of {CREATURE_TEMPLATES.length}</b> creatures. The rest are shadows until you see one — scan barcodes,
        explore the Labyrinth, or send Klutz hunting. Tap one to read its page.</P>
      <CreatureFilterBar value={filter} onChange={setFilter}
        raceCount={(r) => CREATURE_TEMPLATES.filter((t) => known(t) && (t.races ?? []).includes(r) && (filter.cls === "all" || t.cls === filter.cls)).length}
        classCount={(c) => CREATURE_TEMPLATES.filter((t) => known(t) && t.cls === c && (filter.race === "all" || (t.races ?? []).includes(filter.race))).length} />
      {groups.map(([key, title, color, list]) => list.length > 0 && (
        <section key={key}>
          <H><span style={{ color, textTransform: "capitalize" }}>{title}</span> <span style={{ color: MUTED, fontSize: 13 }}>· {list.length}</span></H>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))", gap: 6 }}>
            {list.map((t) => <CreatureTile key={t.id} t={t} known={known(t)} onOpen={() => setOpen(t.id)} />)}
          </div>
        </section>
      ))}
      {at >= 0 && (
        <BestiaryEntry key={pages[at].id} t={pages[at]} count={pages.length} onClose={() => setOpen(null)}
          onPrev={() => setOpen(pages[(at - 1 + pages.length) % pages.length].id)} onNext={() => setOpen(pages[(at + 1) % pages.length].id)} />
      )}
    </div>
  );
}

// One creature in the grid: its art on its rarity's glow (no box round it, the user, 2026-11-27) and its name, one line;
// one you haven't come across is a black shape and "???", and doesn't open.
function CreatureTile({ t, known, onOpen }: { t: CreatureTemplate; known: boolean; onOpen: () => void }) {
  const rc = RARITY_COLORS[t.rarity];
  return (
    <button onClick={known ? onOpen : undefined} disabled={!known} aria-label={known ? t.name : `An unseen ${t.rarity} creature`}
      style={{ minHeight: 44, padding: "6px 2px 4px", background: "#14151c", border: `1px solid ${known ? rc.border : "#2a2d38"}`, cursor: known ? "pointer" : "default",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 2, color: "inherit", opacity: known ? 1 : 0.8 }}>
      <div style={{ background: `radial-gradient(circle, ${known ? rc.glow : "rgba(255,255,255,0.06)"}, transparent 70%)`, padding: 2 }}>
        <PixelSprite sprite={creatureSprite(t.id)} scale={2} style={known ? undefined : { filter: "brightness(0) drop-shadow(0 0 1px rgba(255,255,255,0.35))" }} />
      </div>
      <div className="pixel-font" style={{ fontSize: 11, lineHeight: 1.2, color: known ? rc.text : MUTED, width: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {known ? t.name : "???"}
      </div>
    </button>
  );
}

// A creature's page, in a window over the Bestiary (‹ › or ← → for the next one you've seen): its art, races and style,
// then two sliders, its rarity (its own up to Legendary, as ascending at the Soul Altar would make it) and its level,
// moving its HP and %s (the species' own figures: no birth roll, no gear), then its moves and soul stones. A fixed frame:
// flicking or sliding changes only the words and numbers in it.
function BestiaryEntry({ t, count, onClose, onPrev, onNext }: { t: CreatureTemplate; count: number; onClose: () => void; onPrev: () => void; onNext: () => void }) {
  const [steps, setSteps] = useState(0);
  const [level, setLevel] = useState(REF_LEVEL);
  const most = maxSteps(t), rarity = rarityAfter(t, steps), rc = RARITY_COLORS[rarity];
  const prof = proficiencyAt(t, undefined, level, steps);
  const styles = preferredStyles(prof);
  const stones = stonesFor(t.id), codex = raceMovesFor(t);
  // (← → flick too, Escape closes.)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "ArrowLeft") onPrev(); else if (e.key === "ArrowRight") onNext(); else if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onPrev, onNext, onClose]);
  const slider = (label: React.ReactNode, value: number, min: number, max: number, set: (n: number) => void, hidden = false) => (
    <label style={{ display: "grid", gridTemplateColumns: "92px 1fr", alignItems: "center", gap: 8, minHeight: 44, visibility: hidden ? "hidden" : "visible" }}>
      <span style={{ fontSize: 13 }}>{label}</span>
      <input type="range" min={min} max={max} step={1} value={value} onChange={(e) => set(Number(e.target.value))} style={{ width: "100%", height: 44, accentColor: GOLD }} />
    </label>
  );
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "flex-start", justifyContent: "center", zIndex: 200, padding: 16 }}>
      {count > 1 && (["prev", "next"] as const).map((d) => (
        <SideArrow key={d} dir={d} label={d === "prev" ? "Previous creature" : "Next creature"} onClick={(e) => { e.stopPropagation(); (d === "prev" ? onPrev : onNext)(); }} />
      ))}
      <div onClick={(e) => e.stopPropagation()} className="modal-panel stone-panel" style={{ width: "100%", maxWidth: 420, maxHeight: "100%", overflowY: "auto", padding: 12, position: "relative" }}>
        <button onClick={onClose} aria-label="Close" style={{ position: "absolute", top: 4, right: 4, minWidth: 44, minHeight: 44, background: "none", border: "none", color: GOLD, fontSize: 20, cursor: "pointer" }}>✕</button>
        {/* Its name, rarity, races and style. */}
        <div className="pixel-font" style={{ textAlign: "center", color: rc.text, fontSize: 22, lineHeight: 1.1, margin: "6px 40px 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</div>
        <div style={{ textAlign: "center", fontSize: 14, marginTop: 4, display: "flex", gap: 6, justifyContent: "center", alignItems: "center", flexWrap: "wrap", minHeight: 22 }}>
          <span style={{ color: rc.text, textTransform: "capitalize" }}>{rarity}</span>
          <RaceTag race={t.race} races={t.races} />
          <span style={{ color: MUTED }}>{styles.map((st) => CLASS_INFO[st].name).join(" - ") || CLASS_INFO[t.cls].name}</span>
        </div>
        {/* Its art on the glow of the rarity it's shown at. */}
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 150, margin: "4px 0", background: `radial-gradient(circle, ${rc.glow}, transparent 65%)` }}>
          <PixelSprite sprite={creatureSprite(t.id)} scale={4} title={t.name} />
        </div>
        {slider(<>Rarity <b style={{ color: rc.text, textTransform: "capitalize" }}>{rarity}</b></>, steps, 0, most, setSteps, most === 0)}
        {slider(<>Level <b style={{ color: GOLD }}>{level}</b></>, level, 1, MAX_LEVEL, setLevel)}
        <div style={{ fontSize: 11, color: MUTED, textAlign: "center", visibility: steps > 0 ? "visible" : "hidden" }}>As ascended {steps} time{steps === 1 ? "" : "s"} at the Soul Altar</div>
        {/* HP and its %s: the species' own, before its birth roll and gear. */}
        <div className="pixel-font" style={{ textAlign: "center", fontSize: 18, color: GOLD, margin: "6px 0 4px" }}><Glyph icon="❤️" art="stat_hp" /> {withHpPct(hpAt(t, level, steps), prof.hp)} HP</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 3 }}>
          {PROF_LABELS.filter(([k]) => k !== "hp").map(([k, label]) => (
            <div key={k} style={{ background: "#0e0f14", padding: "3px 2px", textAlign: "center" }}>
              <div style={{ fontSize: 10, color: MUTED, whiteSpace: "nowrap", overflow: "hidden" }}>{label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: prof[k] > 0 ? "white" : MUTED }}>+{prof[k]}%</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11, color: MUTED, textAlign: "center", marginTop: 3 }}>Before its birth roll and gear</div>
        {/* Its moves, its codex moves and its soul stones. */}
        <div style={{ fontSize: 12, color: MUTED, marginTop: 10 }}>Moves</div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3 }}>{t.skills.map((m) => <MoveChip key={m.name} m={m} />)}</div>
        <div style={{ fontSize: 12, color: MUTED, marginTop: 6 }}>From codexes</div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3, minHeight: 22 }}>
          {codex.length ? codex.map((m) => <MoveChip key={m.name} m={m} />) : <span style={{ fontSize: 12, color: MUTED }}>None of its own</span>}
        </div>
        <div style={{ fontSize: 12, color: MUTED, marginTop: 6 }}>Soul stones{stones.length ? ` (${pct(SOUL_STONE_CHANCE[rarity] ?? 0)} at ${rarity})` : ""}</div>
        <div style={{ fontSize: 12, color: "#b9e6ff", marginTop: 3, minHeight: 18 }}>
          {stones.length ? stones.map((s, i) => <span key={s}>{i > 0 && ", "}<StoneIcon k={s} scale={1} /> {SOUL_STONES[s].name}</span>) : <span style={{ color: MUTED }}>None</span>}
        </div>
      </div>
    </div>
  );
}

function MoveChip({ m }: { m: Skill }) {
  return (
    <span title={`${m.name}: ${isUtility(m) ? "utility" : moveKind(m)} · ${m.damage} power · ${m.energyCost} energy${m.desc ? ` — ${m.desc}` : ""}`}
      style={{ display: "inline-block", fontSize: 11, padding: "2px 6px", margin: "0 3px 3px 0", background: "#1b1d25", border: `1px solid ${CLASS_INFO[m.type].color}66` }}>
      {CLASS_INFO[m.type].icon}{isUtility(m) ? "" : DAMAGE_TYPE_INFO[m.dmgType].icon} {m.name} <span style={{ color: MUTED }}>{isUtility(m) ? "utility" : m.damage}</span>
    </span>
  );
}

// ── Moves ─────────────────────────────────────────────────────────
function Moves({ seen }: { seen: Set<string> }) {
  const knownBy = useMemo(() => {
    const map = new Map<string, CreatureTemplate[]>();
    for (const t of CREATURE_TEMPLATES) for (const m of t.skills) map.set(m.name, [...(map.get(m.name) ?? []), t]);
    return map;
  }, []);
  const row = (m: Skill, who: React.ReactNode) => (
    <div key={m.name} style={{ ...PANEL, marginTop: 6, padding: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <b style={{ color: m.effect ? "#ffd98a" : "white" }}>{m.name}</b>
        <span style={{ fontSize: 12, color: MUTED }}>{isUtility(m) ? "utility" : <><MoveKind m={m} /> · {m.damage} power</>} · {m.energyCost}⚡</span>
      </div>
      {m.desc && <div style={{ fontSize: 12, color: "#c9b48a", marginTop: 2 }}>{m.desc}</div>}
      <div style={{ fontSize: 12, color: MUTED, marginTop: 4 }}>{who}</div>
    </div>
  );
  return (
    <div>
      <P>Every creature knows the core moves of its styles and takes 4 moves into battle. Core moves are neutral. Everything else comes from codexes, and carries a race.</P>
      {COMBAT_CLASSES.map((c) => (
        <section key={c}>
          <H><span style={{ color: CLASS_INFO[c].color }}>{CLASS_INFO[c].icon} {CLASS_INFO[c].name} moves</span></H>
          {CORE_MOVES.filter((m) => m.type === c).map((m) => {
            const who = knownBy.get(m.name) ?? [];
            const met = who.filter((t) => seen.has(t.id)), hidden = who.length - met.length;
            return row(m, who.length === 0 ? "No creature knows this yet."
              : <>Known by {met.map((t) => <CreatureName key={t.id} t={t} />)}{hidden > 0 && <span>{met.length ? "and " : ""}{hidden} creature{hidden === 1 ? "" : "s"} you haven&apos;t seen</span>}</>);
          })}
        </section>
      ))}
      <H>Learnable moves</H>
      <P>Any creature can put these in a slot. Each slot also has a {pct(RARE_MOVE_CHANCE)} chance to be born with one of its own class.</P>
      {LEARNABLE_MOVES.map((m) => row(m, `${CLASS_INFO[m.type].icon} Rolls on ${CLASS_INFO[m.type].name} creatures`))}
      <H>Race moves (codexes)</H>
      {RACE_MOVES.map((m) => row(m, <>Only <RaceTag races={learnRacesOf(m)} /> creatures{m.alsoLearners?.length ? ` (and ${m.alsoLearners.length} others)` : ""} can learn it, from a codex.</>))}
      <H>Special moves (codexes)</H>
      {SPECIAL_MOVES.map((m) => {
        // (Creatures you haven't seen stay a number, as above.)
        const who = CREATURE_TEMPLATES.filter((t) => m.learners?.includes(t.id));
        const met = who.filter((t) => seen.has(t.id)), hidden = who.length - met.length;
        return row(m, m.learnStyles ? `${m.codexRarity} codex. Any creature that fights ${m.learnStyles.map((st) => CLASS_INFO[st].name.toLowerCase()).join(" or ")} can learn it.`
          : !m.learners ? `${m.codexRarity} codex. Any creature can learn it.`
          : <>{m.codexRarity} codex. Learned by {met.map((t) => <CreatureName key={t.id} t={t} />)}{hidden > 0 && <span>{met.length ? "and " : ""}{hidden} creature{hidden === 1 ? "" : "s"} you haven&apos;t seen</span>}</>);
      })}
      <H>Boss moves</H>
      {BOSS_MOVES.map((m) => row(m, "The Cyclops only."))}
    </div>
  );
}

function CreatureName({ t }: { t: CreatureTemplate }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginRight: 8, color: RARITY_COLORS[t.rarity].text, whiteSpace: "nowrap" }}>
      <CreatureMarks race={t.race} races={t.races} cls={t.cls} size={9} /> {t.name}
    </span>
  );
}

// ── Gear ──────────────────────────────────────────────────────────
function Bars({ ceil, keys, labels }: { ceil: Record<string, number>; keys: readonly string[]; labels: Record<string, React.ReactNode> }) {
  const max = Math.max(...keys.map((k) => ceil[k]));
  return (
    <div style={{ marginTop: 6 }}>
      {keys.map((k) => (
        <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
          <span style={{ width: 66, color: MUTED }}>{labels[k]}</span>
          <span style={{ flex: 1, height: 7, background: "#0e0f14" }}>
            <span style={{ display: "block", height: "100%", width: `${(ceil[k] / max) * 100}%`, background: ceil[k] === max ? GOLD : "#6b7280" }} />
          </span>
          <span style={{ width: 28, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{ceil[k]}</span>
        </div>
      ))}
    </div>
  );
}
const WEAPON_LABELS: Record<string, React.ReactNode> = { melee: stat("⚔️", "Melee", "stat_atk"), ranged: stat("🏹", "Ranged"), magic: stat("🔮", "Magic", "stat_mag"), agility: stat("💨", "Agility", "stat_agil"), hp: stat("❤️", "HP", "stat_hp") };
// (Shown in the usual stat order, agility before the defences: ARMOR_STAT_KEYS stays as the rolls use it.)
const ARMOR_SHOWN = (["agility", "mDef", "rDef", "magDef", "hp"] as const).filter((k) => ARMOR_STAT_KEYS.includes(k));
const ARMOR_LABELS: Record<string, React.ReactNode> = { mDef: stat("🛡️", "M.Def"), rDef: stat("🔰", "R.Def"), magDef: stat("🧿", "Mg.Def"), agility: stat("💨", "Agility", "stat_agil"), hp: stat("❤️", "HP", "stat_hp") };

function weaponGroup(k: ItemKey): string {
  const p = PRIMARY_STATS_BY_ITEMKEY[k];
  if (p[0] === "hp") return "Shields";
  return p[0] === "melee" ? "Melee weapons" : p[0] === "ranged" ? "Ranged weapons" : "Magic weapons";
}

function Gear() {
  const groups = ["Melee weapons", "Ranged weapons", "Magic weapons", "Shields"];
  return (
    <div>
      <P>Every item rolls its rarity&apos;s budget of stat points ({RARITIES.map((r) => `${r} ${RARITY_BUDGETS[r]}`).join(", ")}) across its stats,
        up to each stat&apos;s cap. The bars show the Legendary caps — the gold bar is what the item leans to.</P>
      <P>Rarer gear waits for a stronger creature: Rare from Lv {GEAR_LEVEL.rare}, Epic from Lv {GEAR_LEVEL.epic}, Legendary from Lv {GEAR_LEVEL.legendary}. You can find it any time and keep it till then.</P>
      {groups.map((g) => (
        <section key={g}>
          <H>{g}</H>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 8 }}>
            {ITEM_KEYS.filter((k) => weaponGroup(k) === g).map((k) => {
              const aff = DAMAGE_TYPE_INFO[WEAPON_AFFINITY[k]];
              return (
                <div key={k} style={{ ...PANEL, marginTop: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <PixelSprite sprite={WEAPON_SPRITES[k]} scale={2} />
                    <div>
                      <div className="pixel-font" style={{ color: GOLD, fontSize: 15 }}>{ITEM_META[k].name}</div>
                      <div style={{ fontSize: 12, color: MUTED }}>{ITEM_META[k].category}</div>
                    </div>
                  </div>
                  {damageTypesOn() && <div style={{ fontSize: 12, marginTop: 6, color: aff.color }}>{aff.icon} Strong in {aff.name} ({signed(AFFINITY_BONUS)})</div>}
                  <Bars ceil={ITEM_CEILINGS[k].legendary} keys={STAT_KEYS} labels={WEAPON_LABELS} />
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <H>Armour</H>
      <P>Armour comes as helmet, chest and legs, and every piece rolls the same way. Each point adds a % to the creature&apos;s own stat (a defence point {ARMOUR_PCT.def}%), so armour does most on a creature already strong there. Wear all three of one kind for its set bonus.</P>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 8 }}>
        {ARMOR_KEYS.map((k) => (
          <div key={k} style={{ ...PANEL, marginTop: 0 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <PixelSprite sprite={ARMOR_SPRITES[k]} scale={2} />
              <div className="pixel-font" style={{ color: GOLD, fontSize: 15 }}>{ARMOR_META[k].name}</div>
            </div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 4 }}>{ARMOR_META[k].desc}</div>
            <Bars ceil={ARMOR_CEILINGS[k].legendary} keys={ARMOR_SHOWN} labels={ARMOR_LABELS} />
            <div style={{ fontSize: 12, color: "#ffd98a", marginTop: 6 }}>Set: {SET_BONUS[k].name} — {SET_BONUS[k].text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Races × classes ───────────────────────────────────────────────
function Races({ seen }: { seen: Set<string> }) {
  const hidden = CREATURE_TEMPLATES.filter((t) => !seen.has(t.id)).length;
  return (
    <div>
      <P>Every creature has one or two races and a class (its main style). Races decide how hard its moves land and which codex moves it can learn.</P>
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 480, fontSize: 12 }}>
          <thead>
            <tr>
              <th />
              {COMBAT_CLASSES.map((c) => <th key={c} style={{ padding: 6, color: CLASS_INFO[c].color, textAlign: "left" }}>{CLASS_INFO[c].icon} {CLASS_INFO[c].name}</th>)}
            </tr>
          </thead>
          <tbody>
            {RACES.map((r) => (
              <tr key={r} style={{ borderTop: "1px solid #2a2d38" }}>
                <th style={{ padding: 6, textAlign: "left", color: RACE_INFO[r].color, whiteSpace: "nowrap", verticalAlign: "top" }}><RaceIcon r={r} /> {RACE_INFO[r].name}</th>
                {COMBAT_CLASSES.map((c) => (
                  <td key={c} style={{ padding: 6, verticalAlign: "top" }}>
                    {CREATURE_TEMPLATES.filter((t) => seen.has(t.id) && (t.races ?? []).includes(r) && t.cls === c).sort(byRarity).map((t) => (
                      <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 4, color: RARITY_COLORS[t.rarity].text }}>
                        <PixelSprite sprite={creatureSprite(t.id)} scale={0.75} /> {t.name}
                      </div>
                    ))}
                  </td>
                ))}
              </tr>
            ))}
            <tr style={{ borderTop: "1px solid #2a2d38" }}>
              <th style={{ padding: 6, textAlign: "left", color: MUTED }}>Total</th>
              {COMBAT_CLASSES.map((c) => <td key={c} style={{ padding: 6, color: MUTED }}>{CREATURE_TEMPLATES.filter((t) => seen.has(t.id) && t.cls === c).length}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      {hidden > 0 && <P>❔ {hidden} more creature{hidden === 1 ? "" : "s"} you haven&apos;t come across yet.</P>}
      <H>Race moves</H>
      {RACES.filter((r) => RACE_MOVES.some((m) => learnRacesOf(m).includes(r))).map((r) => (
        <div key={r} style={{ ...PANEL, marginTop: 6 }}>
          <RaceTag race={r} />{" "}
          {RACE_MOVES.filter((m) => learnRacesOf(m).includes(r)).map((m) => (
            <span key={m.name} style={{ fontSize: 13 }}> <b>{m.name}</b> <span style={{ color: MUTED }}>({isUtility(m) ? "utility" : <MoveKind m={m} />})</span> — {m.desc}</span>
          ))}
        </div>
      ))}
    </div>
  );
}
