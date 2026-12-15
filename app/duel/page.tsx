"use client";
// app/duel/page.tsx
// A live duel with a friend (docs/design.md §12; the rules in lib/pvp). The
// player who sent the invite comes here first and waits for an answer; the
// friend comes here on accepting it (components/DuelInbox.tsx). Then:
// 1. Each brings a team (PICK_SECONDS): the format's size, and up to
//    BRING_EXTRA more. Only creatures, and gear, within the format's rarity
//    can be picked; they fight at the format's level (or under it: duelLevel).
// 2. The lead room: both line-ups stand in a dungeon room, and each picks who
//    fights, the first to go out first (LEAD_SECONDS).
// 3. The battle, on the usual battle screen: each round waits for both
//    players' moves (TURN_SECONDS, then a steady move is made for you).
// Nothing here changes your save: no XP, gold or injuries (the duel goes in
// your battle history only). Leaving loses.
//
// The address says which duel: ?m=<match>&f=<format>&vs=<their name>, plus
// &to=<their account> for the one who invited (the host).
//
// A ranked match (the portal's Ranked tab; docs/design/online.md §12) is the
// same screen with &rival=<id>: the other player is one of the simulated
// rivals (lib/pvp/rivals.ts), answering the host's machine right here with
// the hard AI (lib/pvp/rivalGuest.ts): no connection. Its result goes to the
// ladder (lib/online/ranked.ts), and your rating's move is shown at the end.
// Leaving loses, as in any duel.
//
// Two players paired by the 5v5 queue (app/pvp; the user, 2026-12-02) meet here as in a friend's duel,
// with &pair=1 (and &host=1 for the one who was waiting: their phone runs the fight). It's rated: the
// result goes to the ladder (lib/online/ranked.ts reportPair).

import { useEffect, useMemo, useRef, useState } from "react";
import { countDaily } from "@/lib/daily";
import { useRouter } from "next/navigation";
import DenFrame from "@/components/DenFrame";
import Help from "@/components/Help";
import { CreatureCard } from "@/components/TileGrid";
import PixelSprite from "@/components/PixelSprite";
import VariantAura, { variantFilter } from "@/components/VariantAura";
import {
  BattleView, DuelClock, Token, loadOwnedCreatures, rarityColor, usePlayableBattle, historyMembers,
  type Match, type OwnedCreature,
} from "@/components/BattleScreen";
import { onlineClient } from "@/lib/online/client";
import { readAccount } from "@/lib/online/account";
import { cancelInvite, openDuelChannel, sendInvite, type DuelLink } from "@/lib/online/duelChannel";
import { Duel, firstPicks, type DuelMember, type DuelTeam, type DuelView } from "@/lib/pvp/duel";
import { bringMax, ineligibleReason, parseFormat, TURN_SECONDS, type PvpFormat } from "@/lib/pvp/formats";
import { RivalGuest } from "@/lib/pvp/rivalGuest";
import { rivalById, rivalName, rivalTeam, type Rival } from "@/lib/pvp/rivals";
import { reportPair, reportRanked, startRanked, type RatingMove } from "@/lib/online/ranked";
import { isRated as ladderRated } from "@/lib/pvp/ranked";
import { statModelOn } from "@/lib/statModelSwitch";
// (The New stats test, lib/statModelSwitch.ts: while it's on, nothing goes on the ladder.)
const isRated = (format: string) => ladderRated(format) && !statModelOn();
import { startSideMatch } from "@/lib/pvp/sideMatch";
import { sidePlayer } from "@/lib/pvp/workerPlay";
import { PVP_TEAM_SLOTS, readPvpTeams, teamPicks } from "@/lib/pvp/teams";
import { loadSave } from "@/hooks/useGameState";
import { loadTavern } from "@/lib/tavern";
import { saveBattle } from "@/lib/battleHistory";
import { createChamber, CW } from "@/lib/dungeon/chamber";
import { CREATURE_SPRITES } from "@/lib/sprites/creatures";
import { flipToFace } from "@/lib/sprites/art";

const GOLD = "#f1d9a0";
// While waiting for an answer, the invite goes again this often (in case it
// arrived before their game was listening).
const INVITE_AGAIN_MS = 15_000;
// When the line-ups are settled, both sides' fighters glow gold in the room this long before the battle
// (the user, 2026-12-02: "it should show the other opponent which 5 cards you chose").
const REVEAL_SECONDS = 3;
// sessionStorage (per tab, never in saves): the last duel this tab joined.
const SEEN_KEY = "codex_creatures_duel_seen";
// The duel joined since this page loaded (React may run the joining twice in development: that's not a reload).
let joinedHere: string | null = null;

type Params = { matchId: string; format: PvpFormat; vs: string; to: string | null; rival: Rival | null; pair: boolean; host: boolean };

function readParams(): Params | null {
  const p = new URLSearchParams(window.location.search);
  const m = p.get("m"), format = parseFormat(p.get("f"));
  if (!m || !format) return null;
  const rival = p.get("rival") ? rivalById(p.get("rival")!) ?? null : null;
  if (p.get("rival") && !rival) return null;
  const pair = !rival && p.get("pair") === "1";
  return { matchId: m, format, vs: rival ? rivalName(rival) : (p.get("vs") ?? "").slice(0, 16) || (pair ? "a player" : "your friend"), to: rival ? null : p.get("to"), rival, pair, host: pair && p.get("host") === "1" };
}

const memberOf = (c: OwnedCreature): DuelMember => ({
  rarity: c.rarity, label: c.label, creatureId: c.creatureId, ...(c.variant ? { variant: c.variant } : {}),
  ...(c.weaponName ? { weaponName: c.weaponName } : {}), ...(c.armorName ? { armorName: c.armorName } : {}),
});
const teamOf = (list: OwnedCreature[]): DuelTeam => ({ fighters: list.map((c) => c.fighter), info: list.map(memberOf) });
// Why a creature can't be brought: training in the pit, or not fit for the format.
const whyNot = (c: OwnedCreature, f: PvpFormat) => (c.away ? "In the pit" : ineligibleReason(c, f));
// Which of a line-up went out to fight: each fighter in the battle matched to one brought (by name, health and moves).
const keyOf = (f: { name: string; maxHp: number; skills: { name: string }[] }) => `${f.name}|${f.maxHp}|${f.skills.map((m) => m.name).join()}`;
function chosenOf(brought: DuelTeam, fighting: { name: string; maxHp: number; skills: { name: string }[] }[]): number[] {
  const used = new Set<number>();
  return fighting.flatMap((f) => {
    const i = brought.fighters.findIndex((b, j) => !used.has(j) && keyOf(b) === keyOf(f));
    if (i < 0) return [];
    used.add(i);
    return [i];
  });
}

export default function DuelPage() {
  const router = useRouter();
  const [params, setParams] = useState<Params | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [owned, setOwned] = useState<OwnedCreature[]>([]);
  const [view, setView] = useState<DuelView | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<string[]>([]);
  const [lead, setLead] = useState<number[]>([]); // who fights, from the line-up brought (the first goes out first)
  const duel = useRef<Duel | null>(null);
  const pickedRef = useRef<string[]>([]);
  useEffect(() => { pickedRef.current = picked; }, [picked]);
  const battle = usePlayableBattle();
  const shown = useRef<unknown>(null); // the last battle state handed to the screen
  // A ranked match: the rival answering here, and how your rating moved once it's over (undefined: not yet; null: couldn't be saved).
  const rival = useRef<RivalGuest | null>(null);
  const reported = useRef(false);
  const [rating, setRating] = useState<RatingMove | null | undefined>(undefined);
  // The line-ups as they stood in the lead room, and until when both sides' choices are shown before the battle.
  const lineups = useRef<{ mine: DuelTeam; theirs: DuelTeam } | null>(null);
  const [reveal, setReveal] = useState<{ until: number; mine: number[]; theirs: number[]; teams: { mine: DuelTeam; theirs: DuelTeam } } | null>(null);
  useEffect(() => {
    if (view?.phase === "lead") { lineups.current = { mine: view.mine, theirs: view.theirs }; return; }
    const l = lineups.current;
    if (!l || (view?.phase !== "battle" && view?.phase !== "over") || !view.state) return;
    lineups.current = null; // (once)
    setReveal({ until: Date.now() + REVEAL_SECONDS * 1000, mine: chosenOf(l.mine, view.state.sides.A.team), theirs: chosenOf(l.theirs, view.state.sides.B.team), teams: l });
  }, [view]);
  const revealed = reveal && now < reveal.until ? reveal : null;

  // Who's fit to fight in this format (in the order they're listed).
  const fit = useMemo(() => params ? owned.filter((c) => !whyNot(c, params.format)) : [], [owned, params]);
  // Your PvP teams (saved at the portal, app/pvp): loading one taps its members that fit.
  const [teams, setTeams] = useState(() => readPvpTeams(undefined));
  // Where Back goes: the PvP portal once the tavern's room is open, else the quest board.
  const [home, setHome] = useState("/board");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the save is read after mount
    setTeams(readPvpTeams(loadSave()?.pvpTeams));
    if (loadTavern().blasted) setHome("/pvp");
  }, []);

  // Join the duel.
  useEffect(() => {
    const p = readParams();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is read after mount
    setParams(p);
    const client = onlineClient();
    if (!p || !client) { setProblem(!client ? "Duels are part of the online game." : "This duel's link is broken."); return; }
    // The New stats test (lib/statModelSwitch.ts): the other player would be on the game's rules.
    if (!p.rival && statModelOn()) { setProblem("New stats test is on (Settings): duels with players are off. Rivals only."); return; }
    // ── A ranked match against a rival: the duel machine as host, the rival as its guest, in this browser ──
    if (p.rival) {
      const r = p.rival;
      setHome("/pvp");
      const list = loadOwnedCreatures(p.format.level, p.format.scaleUp, true);
      setOwned(list);
      const fitNow = list.filter((c) => !whyNot(c, p.format));
      let live = true;
      (async () => {
        const acc = await readAccount(client);
        if (!live) return;
        if (acc.status !== "in" || !acc.name) { setProblem("Sign in on the title screen to play ranked."); return; }
        if (fitNow.length < p.format.size) { setProblem(`You need ${p.format.size} creatures that fit ${p.format.name} (you have ${fitNow.length}).`); return; }
        // A rated match: the ladder holds it from here, so leaving it any way at all (closing the app too) loses it.
        // (Practice, 3v3, goes nowhere.)
        if (isRated(p.format.id) && !(await startRanked(client, { rival: r.id, format: p.format.id }))) { if (live) setProblem("Couldn't reach the ladder. Try again in a moment."); return; }
        if (!live) return;
        const d = new Duel({
          role: "host", format: p.format,
          send: (m) => rival.current?.receive(m),
          autoTeam: () => {
            const chosen = pickedRef.current.map((id) => fitNow.find((c) => c.id === id)).filter((c): c is OwnedCreature => !!c);
            const rest = fitNow.filter((c) => !chosen.includes(c));
            return teamOf([...chosen, ...rest].slice(0, Math.max(chosen.length, Math.min(bringMax(p.format), fitNow.length))));
          },
          onChange: (v) => { if (live) setView(v); },
        });
        duel.current = d;
        setView(d.view);
        rival.current = new RivalGuest({ format: p.format, team: rivalTeam(r, p.format), send: (m) => d.receive(m), level: r.ai });
        d.peer(true);
        rival.current.start();
      })();
      const clock = window.setInterval(() => { duel.current?.tick(); setNow(Date.now()); }, 250);
      return () => {
        live = false;
        window.clearInterval(clock);
        const d = duel.current;
        rival.current?.stop();
        // Leaving a match under way loses it, on the ladder too.
        if (d && (d.view.phase === "pick" || d.view.phase === "lead" || d.view.phase === "battle") && !reported.current && isRated(p.format.id)) {
          reported.current = true;
          d.forfeit();
          void reportRanked(client, { rival: r.id, format: p.format.id, result: "loss", reason: "forfeit", log: d.myBattle()?.log ?? [] });
        }
        duel.current = null;
        rival.current = null;
      };
    }
    // A duel lives only in the page: coming back to one (a reload) can't pick it
    // up again, so it counts as having left (the other player wins once you've gone).
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === p.matchId && joinedHere !== p.matchId;
      window.sessionStorage.setItem(SEEN_KEY, p.matchId);
    } catch {}
    joinedHere = p.matchId;
    if (seen) { setProblem("That duel is over: leaving it (or reloading) ends it."); return; }
    const list = loadOwnedCreatures(p.format.level, p.format.scaleUp, true);
    setOwned(list);
    const fitNow = list.filter((c) => !whyNot(c, p.format));
    let link: DuelLink | null = null, live = true, again: number | undefined;
    const isHost = !!p.to || p.host;

    (async () => {
      const acc = await readAccount(client);
      if (!live) return;
      if (acc.status !== "in" || !acc.name) { setProblem("Sign in on the title screen to duel."); return; }
      if (fitNow.length < p.format.size) {
        setProblem(`You need ${p.format.size} creatures that fit ${p.format.name} (you have ${fitNow.length}).`);
        return;
      }
      const me = { id: acc.id, name: acc.name };
      const d = new Duel({
        role: isHost ? "host" : "guest", format: p.format,
        send: (m) => link?.send(m),
        // Time's up: whoever you'd picked, then the first fit ones listed.
        autoTeam: () => {
          const chosen = pickedRef.current.map((id) => fitNow.find((c) => c.id === id)).filter((c): c is OwnedCreature => !!c);
          const rest = fitNow.filter((c) => !chosen.includes(c));
          return teamOf([...chosen, ...rest].slice(0, Math.max(chosen.length, Math.min(bringMax(p.format), fitNow.length))));
        },
        onChange: (v) => { if (live) setView(v); },
      });
      duel.current = d;
      setView(d.view);
      link = openDuelChannel(client, p.matchId, me.id, {
        onMessage: (m) => d.receive(m),
        onPeer: (present) => d.peer(present),
        onReady: () => {
          d.start();
          if (!isHost) return;
          const invite = () => sendInvite(client, p.to!, { matchId: p.matchId, from: me, format: p.format.id, sentAt: Date.now() });
          invite();
          again = window.setInterval(() => { if (d.view.phase === "waiting") invite(); else window.clearInterval(again); }, INVITE_AGAIN_MS);
        },
      });
    })();

    const clock = window.setInterval(() => { duel.current?.tick(); setNow(Date.now()); }, 250);
    return () => {
      live = false;
      window.clearInterval(clock);
      window.clearInterval(again);
      const d = duel.current;
      // Leaving: an unanswered invite is called off; a duel under way is lost.
      if (d && d.view.phase === "waiting" && isHost && p?.to) cancelInvite(client!, p.to, p.matchId);
      else if (d && d.view.phase !== "over" && d.view.phase !== "cancelled") {
        d.forfeit();
        // A rated match with another player: leaving loses it on the ladder too.
        if (p.pair && d.view.phase !== "waiting" && !reported.current) {
          reported.current = true;
          void reportPair(client!, { pair: p.matchId, result: "loss", reason: "forfeit", log: d.myBattle()?.log ?? [] });
        }
      }
      setTimeout(() => link?.close(), 500); // (time for the last word to go)
      duel.current = null;
    };
  }, []);

  // The battle: the first state starts the screen, each one after is played out on it.
  useEffect(() => {
    if (!view || !params) return;
    const state = view.phase === "battle" || view.phase === "over" ? view.state : undefined;
    const info = view.phase === "battle" || view.phase === "over" ? view.info : undefined;
    if (!state || !info || shown.current === state) return;
    shown.current = state;
    const kind = params.rival ? (isRated(params.format.id) ? "Ranked" : "Practice") : params.pair ? "Ranked" : "Duel";
    if (!battle.match) {
      const m: Match = { state, info, teams: { A: state.sides.A.team, B: state.sides.B.team }, level: "normal", opponent: params.vs, title: `${kind} vs ${params.vs}` };
      battle.resume(m);
    } else battle.show(state);
    if (view.phase === "over" && view.reason === "battle" && view.result === "win" && !params.rival && !params.pair) countDaily("duel"); // (the daily quests: lib/daily.ts; a friend, not a rival)
    if (view.phase === "over" && view.reason === "battle" && state.winner) {
      const m: Match = { state, info, teams: { A: state.sides.A.team, B: state.sides.B.team }, level: "normal", opponent: params.vs };
      saveBattle({ id: crypto.randomUUID(), date: new Date().toISOString(), winner: state.winner, rounds: state.round, title: `${kind} vs ${params.vs}`,
        teams: { A: historyMembers(m, "A"), B: historyMembers(m, "B") }, log: state.log });
    }
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  // A ranked match over: its result goes to the ladder once, and the rating's move comes back.
  useEffect(() => {
    if (!view || !params || view.phase !== "over" || reported.current) return;
    if (!(params.rival && isRated(params.format.id)) && !params.pair) return;
    reported.current = true;
    const client = onlineClient();
    const r = params.rival;
    const log = view.state?.log ?? [];
    Promise.resolve(!client ? null : r ? reportRanked(client, { rival: r.id, format: params.format.id, result: view.result, reason: view.reason, log })
      : reportPair(client, { pair: params.matchId, result: view.result, reason: view.reason, log })).then((move) => {
      setRating(move);
      // Your result saved, two random rivals fight each other too, in the background (lib/pvp/sideMatch.ts): the ladder keeps moving.
      if (client && move) void startSideMatch(client, params.format, sidePlayer);
    });
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = (deadline: number) => (deadline - now) / 1000;
  const vs = params?.vs ?? "your friend";
  const d = duel.current;
  const inDuel = view && (view.phase === "pick" || view.phase === "lead" || view.phase === "battle");
  // A rated match lost by leaving costs rating: said before you go.
  const rated = !!params && ((!!params.rival && isRated(params.format.id)) || !!params.pair);
  const leave = () => {
    if (inDuel && !window.confirm(rated ? "Quit the match? It counts as a loss, and your rating drops." : "Leave the duel? You'll lose it.")) return;
    router.push(home);
  };
  // In the battle the top says only who you're fighting (the user, 2026-12-02); before it, what kind of match.
  const fighting = view?.phase === "battle" && !!battle.match;
  const frame = (children: React.ReactNode, dock?: React.ReactNode, fill = true) => (
    <DenFrame title={fighting && params ? params.vs : params ? `${params.rival ? (isRated(params.format.id) ? "Ranked" : "Practice") : params.pair ? "Ranked" : "Duel"} · ${params.format.name}` : "Duel"} icon={fighting ? undefined : params?.rival || params?.pair ? "🏆" : "⚔️"} onBack={leave} backLabel={inDuel ? "Leave" : home === "/pvp" ? "Portal" : "Board"} fill={fill} dock={dock}>{children}</DenFrame>
  );
  // A ranked match's end: how your rating moved (a fixed line, so nothing jumps while it's fetched).
  const ratingLine = params?.rival || params?.pair ? (
    <span className="pixel-font" style={{ fontSize: 14, color: rating === null ? "#ff8a80" : GOLD, minHeight: 20, display: "block", textAlign: "center" }}>
      {params.rival && !isRated(params.format.id) ? "Practice: no rating" : rating === undefined ? "Saving your rating…" : rating === null ? "Your rating couldn't be saved." : `Rating ${rating.before} → ${rating.after} (${rating.after >= rating.before ? "+" : ""}${rating.after - rating.before})`}
    </span>
  ) : null;

  if (problem || params === null) return frame(<Note text={problem ?? "This duel's link is broken."} />, <BackDock onClick={() => router.push(home)} />);
  if (!view || !params) return frame(<Note text="Joining…" />);

  // ── Waiting for the other player ──
  if (view.phase === "waiting") {
    return frame(
      <Note text={params.to ? `Waiting for ${vs} to answer…` : `Joining ${vs}'s duel…`} sub={<DuelClock seconds={left(view.deadline)} />} />,
      <BackDock label="Cancel" onClick={() => router.push(home)} />,
    );
  }
  if (view.phase === "cancelled") {
    return frame(<Note text={view.reason === "They said no." ? `${vs} said no.` : view.reason} />, <BackDock onClick={() => router.push(home)} />);
  }

  // ── 1. Picking a team ──
  if (view.phase === "pick") {
    const size = params.format.size, most = Math.min(bringMax(params.format), fit.length);
    const toggle = (id: string) => setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : p.length < most ? [...p, id] : p);
    return frame(
      <div className="stone-panel" style={{ height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 8, padding: "10px 10px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="pixel-font" style={{ flex: 1, fontSize: 16, color: GOLD }}>Bring {most} · {picked.length}/{most}</span>
          <DuelClock seconds={view.sent ? 0 : left(view.deadline)} />
          <Help title="Duels">
            <ul>
              <li>Bring up to {bringMax(params.format)} creatures (at least {size}) before the time runs out, or the first that fit are picked for you.</li>
              <li>Next, both line-ups are shown and you each pick the {size} who fight, and who goes out first. {vs} sees who you brought, so bring some to keep them guessing.</li>
              <li><b>{params.format.name}:</b> creatures and the gear they wear can be {params.format.maxRarity} at most. Moves learned from codexes are fine.</li>
              <li>{params.format.scaleUp ? <>Every creature fights at <b>Lv {params.format.level}</b>, whatever its own level.</> : <>A creature above <b>Lv {params.format.level}</b> fights at it; one below keeps its own level.</>}</li>
              <li>Each round you have {TURN_SECONDS} seconds to choose. No potions or battle bag: gear only.</li>
              <li>Nothing changes in your game: no XP, gold or injuries. Leaving loses.</li>
            </ul>
          </Help>
        </div>
        {/* Your PvP teams: tap one to bring its members that fit (then tap to change). */}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${PVP_TEAM_SLOTS}, 1fr)`, gap: 6 }}>
          {teams.map((t, i) => {
            const ids = teamPicks(t, fit, params.format);
            return (
              <button key={i} className="chip" disabled={view.sent || ids.length === 0} onClick={() => setPicked(ids.slice(0, most))}
                style={{ minHeight: 44, padding: "2px 4px", justifyContent: "center", textTransform: "none", whiteSpace: "nowrap" }}>
                Team {i + 1} · {ids.length}
              </button>
            );
          })}
        </div>
        {/* As the Pit shows them (the user, 2026-11-27): cards three a row, the pick order in a lit corner, and under
            each one that can't go, why (its moves on a long press or hover). */}
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "14px 6px", alignContent: "start", padding: 2 }}>
          {owned.map((c) => {
            const why = whyNot(c, params.format);
            const slot = picked.indexOf(c.id);
            return (
              <CreatureCard key={c.id} d={{ name: c.name, rarity: c.rarity, creatureId: c.creatureId, level: c.fighter.level }} fav={c.roster}
                gear={`${c.weaponName ? "⚔️" : ""}${c.armorName ? "🛡️" : ""}` || undefined} pick={slot >= 0 ? slot + 1 : undefined}
                disabled={!!why || view.sent} note={why ?? ""} title={why ?? c.fighter.skills.map((s) => s.name).join(" · ")} onClick={() => toggle(c.id)} />
            );
          })}
        </div>
      </div>,
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1 }}>
        {view.sent
          ? <span className="pixel-font" style={{ color: GOLD, fontSize: 15 }}>Waiting for {vs}…</span>
          : <button className="pixel-btn" disabled={picked.length < size} style={{ fontSize: 18, padding: "10px 28px" }}
              onClick={() => d?.pickTeam(teamOf(picked.map((id) => fit.find((c) => c.id === id)!)))}>⚔️ Lock in</button>}
      </div>,
    );
  }

  // ── 2. The lead room ──
  if (view.phase === "lead") {
    const mine = view.mine, size = params.format.size;
    // Bringing just enough: they all fight, so only the order's to choose (tapping one sends it out first).
    const all = mine.fighters.length === size;
    const picks = all ? (lead.length ? [lead[0], ...firstPicks(size).filter((i) => i !== lead[0])] : firstPicks(size)) : lead;
    const tap = (i: number) => setLead((p) => all ? [i] : p.includes(i) ? p.filter((x) => x !== i) : p.length < size ? [...p, i] : p);
    return frame(
      <LeadRoom mine={mine} theirs={view.theirs} vs={vs} picks={picks} size={size} onTap={view.sent ? undefined : tap} />,
      <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, justifyContent: "center" }}>
        {view.sent
          ? <span className="pixel-font" style={{ color: GOLD, fontSize: 15 }}>Waiting for {vs}…</span>
          : <button className="pixel-btn" disabled={picks.length !== size} style={{ fontSize: 17, padding: "10px 18px", maxWidth: "70%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
              onClick={() => d?.chooseLead(picks)}>{picks.length === size ? `Fight · ${mine.fighters[picks[0]]?.name} first` : `Pick ${size} · ${picks.length}/${size}`}</button>}
        <DuelClock seconds={view.sent ? 0 : left(view.deadline)} />
      </div>,
    );
  }

  // ── 2b. Both sides' choices, glowing gold, for a moment before the battle ──
  if (revealed && view.phase !== "over") {
    return frame(
      <LeadRoom mine={revealed.teams.mine} theirs={revealed.teams.theirs} vs={vs} picks={revealed.mine} size={params.format.size} reveal={revealed} />,
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1 }}>
        <span className="pixel-font" style={{ color: GOLD, fontSize: 15 }}>To battle!</span>
      </div>,
    );
  }

  // ── 3. The battle (and its end) ──
  // Won or lost by someone leaving: said in words (there's no battle result to show).
  if (view.phase === "over" && view.reason !== "battle") {
    const text = view.result !== "win" ? (view.reason === "gone" ? "You were away too long. You lose the duel." : "You left the duel.") : view.reason === "forfeit" ? `${vs} left the duel. You win!` : `${vs} is gone. You win!`;
    return frame(<Note text={text} sub={ratingLine} />, <BackDock onClick={() => router.push(home)} />);
  }
  if (!battle.match) return frame(<Note text="The battle is starting…" />);
  return frame(
    <BattleView
        battle={{ ...battle, act: async (a) => d?.act(a), replace: (i) => d?.replace(i) }}
        waiting={view.phase === "battle" && view.sent}
        clock={view.phase === "battle" && !view.sent ? left(view.deadline) : undefined}
        onQuit={view.phase === "battle" ? leave : undefined}
        finishedActions={<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>{ratingLine}<button className="pixel-btn" onClick={() => router.push(home)}>{home === "/pvp" ? "Back to the portal" : "Back to the board"}</button></div>}
    />,
  );
}

// ── Small pieces ──────────────────────────────────────────────────────
function Note({ text, sub }: { text: string; sub?: React.ReactNode }) {
  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center", padding: 16 }}>
      <div className="pixel-font" style={{ color: GOLD, fontSize: 18, lineHeight: 1.4 }}>{text}</div>
      {sub}
    </div>
  );
}

function BackDock({ label = "Back to the board", onClick }: { label?: string; onClick: () => void }) {
  return <div style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center" }}><button className="pixel-btn" onClick={onClick}>{label}</button></div>;
}

// Both line-ups standing in a dungeon room: theirs at the back, yours at the
// front. Tap yours to pick who fights (numbered in order: 1 goes out first).
// reveal: both sides' fighters, settled: they glow gold, the rest fade.
function LeadRoom({ mine, theirs, vs, picks, size, onTap, reveal }: { mine: DuelTeam; theirs: DuelTeam; vs: string; picks: number[]; size: number; onTap?: (i: number) => void; reveal?: { mine: number[]; theirs: number[] } }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chamber = useMemo(() => createChamber({ tunnels: ["unknown"], seed: 11 }), []);
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const start = performance.now();
    const draw = () => ctx.putImageData(chamber.render((performance.now() - start) / 1000, 0, false), 0, 0);
    draw();
    const timer = window.setInterval(draw, 1000 / 10);
    return () => window.clearInterval(timer);
  }, [chamber]);

  const row = (team: DuelTeam, side: "A" | "B") => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${team.fighters.length}, 1fr)`, gap: 4, alignItems: "end" }}>
      {team.fighters.map((f, i) => {
        const id = team.info[i]?.creatureId;
        const sprite = id ? CREATURE_SPRITES[id] : undefined;
        const at = side === "A" ? picks.indexOf(i) : reveal ? reveal.theirs.indexOf(i) : -1, chosen = at >= 0;
        const glow = reveal ? { boxShadow: chosen ? "0 0 10px 2px #ffd66e" : "none", border: `2px solid ${chosen ? "#ffd66e" : "transparent"}`, opacity: chosen ? 1 : 0.35, borderRadius: 4 } : {};
        const body = (
          <>
            <div style={{ position: "relative", height: side === "A" ? "16cqw" : "12cqw", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
              {sprite && <VariantAura variant={team.info[i]?.variant} layer="back" />}
              {sprite
                ? <PixelSprite sprite={sprite} scale={3} title={f.name} style={{ maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto", filter: variantFilter(team.info[i]?.variant), ...(flipToFace(sprite, side === "A") ? { transform: "scaleX(-1)" } : {}) }} />
                : <Token name={f.name} rarity={team.info[i]?.rarity ?? "common"} creatureId={id} />}
              {sprite && <VariantAura variant={team.info[i]?.variant} layer="front" />}
            </div>
            <div style={{ fontSize: 11, color: rarityColor(team.info[i]?.rarity), textShadow: "0 1px 0 #000", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={f.name}>{f.name}</div>
            <div className="pixel-font" style={{ fontSize: 11, color: at === 0 ? "#ffd66e" : chosen ? "#9cc8ff" : "transparent" }}>{at === 0 ? "▲ first" : chosen ? `#${at + 1}` : "-"}</div>
          </>
        );
        return side === "A"
          ? <button key={i} onClick={onTap ? () => onTap(i) : undefined} disabled={!onTap} aria-label={chosen ? `${f.name}: fighting, #${at + 1}` : `Pick ${f.name}`} aria-pressed={chosen}
              style={{ background: chosen ? "rgba(255,214,110,0.15)" : "rgba(0,0,0,0.25)", border: `2px solid ${at === 0 ? "#ffd66e" : chosen ? "#9cc8ff" : "transparent"}`, padding: 2, minHeight: 44, cursor: onTap ? "pointer" : "default", minWidth: 0, opacity: chosen || picks.length < size ? 1 : 0.55, ...glow }}>{body}</button>
          : <div key={i} style={{ padding: 2, minWidth: 0, ...glow }}>{body}</div>;
      })}
    </div>
  );

  return (
    <div style={{ position: "relative", height: "100%", overflow: "hidden", background: "#0b0c10" }}>
      <canvas ref={canvasRef} width={CW} height={chamber.height} aria-hidden
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", imageRendering: "pixelated" }} />
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "10px 8px 12px" }}>
        <div>
          <div className="pixel-font" style={{ fontSize: 14, color: "#ff8a80", textShadow: "0 2px 0 #000", marginBottom: 4 }}>{reveal ? `${vs} chose` : `${vs} brought`}</div>
          {row(theirs, "B")}
        </div>
        <div>
          <div className="pixel-font" style={{ fontSize: 14, color: "#9cc8ff", textShadow: "0 2px 0 #000", marginBottom: 4 }}>{reveal ? "You chose" : mine.fighters.length > size ? `Pick ${size} to fight (1 goes out first)` : "Yours: who goes out first?"}</div>
          {row(mine, "A")}
        </div>
      </div>
    </div>
  );
}
