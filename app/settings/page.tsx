"use client";
// app/settings/page.tsx
// Settings: your save. Export it to a file (a backup, or to carry to another
// computer), import one, or go back to the backup made before your last
// import. The rules (checking a file, the automatic backup, putting things
// back if writing fails) live in lib/saveFile.ts. Also: Screen size (this
// device only: lib/uiScale.ts).
//
// This screen doesn't load the game itself (no useGameState), so nothing
// here saves the game behind your back while you swap saves.

import { Coin } from "@/components/GoldCount";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import DenFrame from "@/components/DenFrame";
import Help from "@/components/Help";
import { lockSaves, readSave, unlockSaves } from "@/lib/save";
import { markPlayed } from "@/lib/online/cloudSave";
import { onlineClient, onlineConfig } from "@/lib/online/client";
import { formatPlayTime, readPlayTime, PLAY_TIME_EVENT } from "@/lib/playTime";
import {
  checkSaveFile, exportSave, importAllowed, importSave, readBackup, restoreBackup, saveFileName, startNewGame, summarise,
  type SaveFile, type SaveSummary,
} from "@/lib/saveFile";
import { writeUiScale, UI_SCALES, UI_SCALE_EVENT } from "@/lib/uiScale";
import { useUiScale } from "@/hooks/useUiScale";
import { useUiLook, setUiLook } from "@/hooks/useUiLook";
import { useStatModel, setStatModel } from "@/hooks/useStatModel";
import { isStatModelTester, readLevelCaps, writeLevelCaps } from "@/lib/statModelSwitch";
import { readAccount } from "@/lib/online/account";
import { canVibrate, readHaptics, writeHaptics, buzz } from "@/lib/haptics";
import { useLeftHanded, writeLeftHanded } from "@/lib/handedness";
import { useDenOptions, setDenOptions } from "@/hooks/useNewDen";
import { DEN_ANGLES, stepAngle } from "@/lib/den3d/setting";

const MUTED = "rgba(255,255,255,0.55)";
const GOOD = "#5ee08a", BAD = "#ff8a80";

type Message = { kind: "good" | "bad"; text: string };
// Waiting for a yes: a file you picked to import, the backup to restore, or a brand-new game.
type Pending = { kind: "import"; file: SaveFile; summary: SaveSummary; name: string } | { kind: "restore"; summary: SaveSummary } | { kind: "new" };

function when(iso: string) {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime()) ? d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "an unknown date";
}

function SummaryLine({ s }: { s: SaveSummary }) {
  if (s.empty) return <span style={{ color: MUTED }}>An empty save (a brand-new game).</span>;
  return <span><Coin /> {s.gold} gold · 🐾 {s.creatures} creature{s.creatures === 1 ? "" : "s"} · 🎒 {s.items} item{s.items === 1 ? "" : "s"} · 🔍 {s.scans} scan{s.scans === 1 ? "" : "s"}</span>;
}

// What this device's screen reports (for finding black strips and blur on a phone the developer can't see;
// the user, 2026-12-02): the viewport's sizes, the UI scale, the pixel ratio, the safe areas, and how far
// the game screen and its dock reach. Numbers only, in one small panel.
function ScreenCheck() {
  const [line, setLine] = useState("…");
  useEffect(() => {
    const read = () => {
      const px = (v: string) => Math.round(parseFloat(v) || 0);
      const gs = document.querySelector(".game-screen"), dock = document.querySelector(".screen-dock, .screen-scroll");
      const cs = gs ? getComputedStyle(gs) : null;
      const scale = document.querySelector<HTMLElement>(".screen-scale")?.style.getPropertyValue("--ui-scale") || "1";
      setLine([
        `window ${window.innerWidth}×${window.innerHeight}`, `visual ${Math.round(window.visualViewport?.height ?? 0)}`, `screen ${window.screen.width}×${window.screen.height}`,
        `doc ${document.documentElement.clientHeight}`, `scale ${scale}`, `dpr ${window.devicePixelRatio}`,
        `safe top ${cs ? px(cs.paddingTop) : "?"} bottom ${cs ? px(cs.getPropertyValue("--safe-bottom").replace(/calc\(|\)|\/.*/g, "")) : "?"}`,
        `screen bottom ${gs ? Math.round(gs.getBoundingClientRect().bottom) : "?"}`, `dock bottom ${dock ? Math.round(dock.getBoundingClientRect().bottom) : "?"}`,
        `standalone ${window.matchMedia("(display-mode: standalone)").matches ? "yes" : "no"}`,
      ].join(" · "));
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return (
    <div className="stone-panel" style={{ marginTop: 12 }}>
      <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>📐 Screen check</div>
      <p style={{ fontSize: 12, color: MUTED, margin: "6px 0 0", lineHeight: 1.5, wordBreak: "break-word" }}>{line}</p>
    </div>
  );
}

export default function SettingsPage() {
  const [current, setCurrent] = useState<SaveSummary | null>(null);
  const [backup, setBackup] = useState<SaveFile | null>(null);
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false); // loading a save: the game restarts with it
  const [played, setPlayed] = useState<number | null>(null); // time played, in seconds
  const fileInput = useRef<HTMLInputElement>(null);
  const canLoad = importAllowed(onlineConfig.ok); // (off in the online game: lib/saveFile.ts IMPORT_ONLINE)
  const scale = useUiScale();
  const look = useUiLook(); // Classic, or the Ember overhaul (lib/uiLook.ts)
  // The New stats test (lib/statModelSwitch.ts): only the Testing account sees it (or anyone with it already on, to turn it off).
  const statModel = useStatModel();
  // (Its test level caps: the Hydra's run at Lv 15, the Minotaur's at 30; this device only.)
  const [levelCaps, setLevelCaps] = useState(() => { try { return readLevelCaps(localStorage); } catch { return false; } });
  const [tester, setTester] = useState(false);
  useEffect(() => {
    const client = onlineClient();
    if (!client) return;
    let live = true;
    readAccount(client).then((a) => { if (live && a.status === "in") setTester(isStatModelTester(a.name)); }, () => {});
    return () => { live = false; };
  }, []);
  function resize(step: number) {
    const i = Math.min(UI_SCALES.length - 1, Math.max(0, UI_SCALES.indexOf(scale) + step));
    writeUiScale(window.localStorage, UI_SCALES[i]);
    window.dispatchEvent(new Event(UI_SCALE_EVENT));
  }

  // Vibration: null until loaded, and stays null where the browser can't vibrate (the panel's hidden).
  const [haptics, setHaptics] = useState<boolean | null>(null);
  const leftHanded = useLeftHanded();
  useEffect(() => { if (canVibrate()) setHaptics(readHaptics(window.localStorage)); }, []);
  function toggleHaptics() {
    setHaptics(writeHaptics(window.localStorage, !haptics));
    buzz("hit"); // a taste of it, when turned on
  }

  // The Den's options (lib/den3d/setting.ts): null until loaded.
  const denOpts = useDenOptions();

  function refresh() {
    setCurrent(summarise(exportSave(window.localStorage)));
    setBackup(readBackup(window.localStorage));
    setAddress(window.location.host);
    setPlayed(readPlayTime(readSave()));
  }
  useEffect(refresh, []);

  // Time played, ticking live (components/PlayClock.tsx counts it).
  useEffect(() => {
    const live = (e: Event) => setPlayed((e as CustomEvent<number>).detail);
    window.addEventListener(PLAY_TIME_EVENT, live);
    return () => window.removeEventListener(PLAY_TIME_EVENT, live);
  }, []);

  function doExport() {
    try {
      const file = exportSave(window.localStorage);
      const name = saveFileName();
      const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage({ kind: "good", text: `Exported ${name}. It's in your Downloads — keep a copy somewhere safe.` });
    } catch {
      setMessage({ kind: "bad", text: "The save couldn't be exported. Your game is unchanged." });
    }
  }

  async function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // (so picking the same file again still works)
    if (!f) return;
    setPending(null);
    let text: string;
    try {
      text = await f.text();
    } catch {
      setMessage({ kind: "bad", text: "That file couldn't be opened. Nothing was changed." });
      return;
    }
    const check = checkSaveFile(text);
    if (!check.ok) { setMessage({ kind: "bad", text: `${check.error} Nothing was changed.` }); return; }
    setMessage(null);
    setPending({ kind: "import", file: check.file, summary: check.summary, name: f.name });
  }

  // Yes: load it (or the backup). The page then restarts the game with it.
  function confirm() {
    if (!pending || (pending.kind !== "new" && !canLoad)) return;
    lockSaves(); // (from here, nothing still running may save the old game)
    const r = pending.kind === "import" ? importSave(window.localStorage, pending.file)
      : pending.kind === "new" ? startNewGame(window.localStorage) : restoreBackup(window.localStorage);
    if (!r.ok) {
      unlockSaves();
      setPending(null);
      setMessage({ kind: "bad", text: r.error });
      return;
    }
    markPlayed(window.localStorage); // (signed in, the loaded save goes up as your account's save)
    setBusy(true);
    setPending(null);
    setMessage({ kind: "good", text: pending.kind === "import"
      ? "Save loaded. Your old save is kept as the backup. Restarting the game…"
      : pending.kind === "new" ? "New game started. Your old game is kept as the backup. Restarting…"
      : "Backup restored. The save it replaced is the backup now. Restarting the game…" });
    window.setTimeout(() => window.location.assign("/"), 1200);
  }

  const panel = { marginTop: 12 } as const;
  return (
    <DenFrame title="Settings" icon="⚙️">
      <div className="stone-panel">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="pixel-font" style={{ fontSize: 18, color: "#f1d9a0" }}>💾 Your save</div>
          <Help title="Saves">
            <ul>
              <li>Your game is saved <b>in this browser</b>, for this address{address ? <> (<b>{address}</b>)</> : null}. Another browser, another computer, or another address (the offline copy runs at <b>localhost:8123</b>) has a save of its own.</li>
              <li><b>Export</b> puts your whole game — progress, scanned barcodes and battle history — in one file.</li>
              {canLoad ? <li><b>Import</b> that file anywhere to carry on from where you were.</li>
                : <li><b>Import</b> and <b>Restore backup</b> are off in the online game: your account&apos;s save follows you anyway.</li>}
              <li><b>Time played</b> counts while the game is on screen. It pauses when you switch away, or after 2 minutes without a tap. Each save has its own.</li>
              <li>Clearing your browsing data deletes your save. Export first!</li>
              <li>Before an import, your current save is <b>backed up</b> automatically; <b>Restore backup</b> brings it back.</li>
            </ul>
          </Help>
        </div>
        <p style={{ fontSize: 13, color: "#d8d4c8", margin: "6px 0 8px" }}>
          {current ? <SummaryLine s={current} /> : "…"}
        </p>
        <p className="pixel-font" style={{ fontSize: 15, color: "#f1d9a0", margin: "0 0 8px" }}>
          ⏱️ Time played: {played === null ? "…" : formatPlayTime(played)}
        </p>
        <p style={{ fontSize: 12, color: MUTED, margin: "0 0 10px" }}>
          Saved in this browser{address ? ` at ${address}` : ""}. Export it to back it up or play on another computer.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <button className="pixel-btn" disabled={busy} onClick={doExport}>⬇️ Export save</button>
          <button className="pixel-btn" disabled={busy || !canLoad} onClick={() => fileInput.current?.click()}>⬆️ Import save</button>
        </div>
        <input ref={fileInput} type="file" accept=".json,application/json" onChange={picked} style={{ display: "none" }} />
        <Link href="/start" className="pixel-btn" style={{ display: "block", textAlign: "center", marginTop: 8 }}>{onlineConfig.ok ? "🌐 Title screen" : "🗂️ Switch save / New game"}</Link>
        <button className="pixel-btn" disabled={busy} onClick={() => { setMessage(null); setPending({ kind: "new" }); }} style={{ display: "block", width: "100%", marginTop: 8 }}>🌱 Start new game</button>
      </div>

      <div className="stone-panel" style={panel}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>🔍 Screen size</div>
          <Help title="Screen size">
            <ul>
              <li>Makes <b>everything</b> in the game bigger or smaller, if it looks too small (or too big) on this screen.</li>
              <li>A laptop starts at <b>150%</b>, a phone at <b>100%</b>.</li>
              <li>It&apos;s for <b>this device only</b>: your phone and laptop each keep their own, and it isn&apos;t in exported saves.</li>
            </ul>
          </Help>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8, marginTop: 8 }}>
          <button className="pixel-btn" onClick={() => resize(-1)} disabled={scale <= UI_SCALES[0]}>➖ Smaller</button>
          <span className="pixel-font" style={{ fontSize: 18, color: "#f1d9a0", minWidth: 64, textAlign: "center" }}>{Math.round(scale * 100)}%</span>
          <button className="pixel-btn" onClick={() => resize(1)} disabled={scale >= UI_SCALES[UI_SCALES.length - 1]}>➕ Bigger</button>
        </div>
      </div>

      <div className="stone-panel" style={panel}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>🎨 Look</div>
          <Help title="Look">
            <ul>
              <li><b>Ember</b> is the game's look: forged frames, lit buttons and smoother screens. <b>Classic</b> is the plainer look it had before.</li>
              <li>Same game either way: nothing in your save changes.</li>
              <li>It&apos;s for <b>this device only</b>, and isn&apos;t in exported saves.</li>
            </ul>
          </Help>
        </div>
        <div className="dock-tabs" style={{ marginTop: 8 }}>
          <button className="dock-tab" style={{ minHeight: 44 }} data-active={look === "ember"} onClick={() => setUiLook("ember")}>🔥 Ember</button>
          <button className="dock-tab" style={{ minHeight: 44 }} data-active={look === "classic"} onClick={() => setUiLook("classic")}>Classic</button>
        </div>
      </div>

      {(tester || statModel) && (
        <div className="stone-panel" style={panel}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>🧪 New stats (test)</div>
            <Help title="New stats (test)">
              <ul>
                <li>Every creature has a main, second and weak style and one weak defence. Its species and level give most of its stats; a weapon adds flat points, armour a % of the creature&apos;s own; defence divides damage.</li>
                <li>Everywhere: your creatures, the Labyrinth&apos;s foes and bosses, Klutz, PvP. A Labyrinth run keeps the stats it started with, so switch before you set off.</li>
                <li>A hit&apos;s bonuses add (a weakness and an empower: ×2.75, not ×3.5); a resisted hit still counts in full.</li>
                <li>While it&apos;s on: nothing goes on the ranked ladder, ranked meets a rival straight away, and duels with players are off.</li>
                <li>Level caps: your creatures fight the Hydra&apos;s run at no more than Lv 15 and the Minotaur&apos;s at no more than Lv 30, to feel those runs at the levels players reach them. Their levels aren&apos;t changed.</li>
                <li>Nothing in your save changes. It&apos;s for <b>this device only</b>.</li>
              </ul>
            </Help>
          </div>
          <div className="dock-tabs" style={{ marginTop: 8 }}>
            <button className="dock-tab" style={{ minHeight: 44 }} data-active={!statModel} onClick={() => setStatModel(false)}>Today</button>
            <button className="dock-tab" style={{ minHeight: 44 }} data-active={statModel} onClick={() => setStatModel(true)}>🧪 New stats</button>
          </div>
          <div style={{ fontSize: 13, color: "#c9b48a", marginTop: 8 }}>Level caps: Hydra Lv 15, Minotaur Lv 30</div>
          <div className="dock-tabs" style={{ marginTop: 4 }}>
            <button className="dock-tab" style={{ minHeight: 44 }} data-active={!levelCaps} onClick={() => setLevelCaps(writeLevelCaps(localStorage, false))}>Off</button>
            <button className="dock-tab" style={{ minHeight: 44 }} data-active={levelCaps} onClick={() => setLevelCaps(writeLevelCaps(localStorage, true))}>On</button>
          </div>
        </div>
      )}

      {haptics !== null && (
        <div className="stone-panel" style={panel}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>📳 Vibration</div>
            <Help title="Vibration">
              <ul>
                <li>A tiny buzz when a hit lands, a bigger one on <b>precise hits</b> and <b>level-ups</b>.</li>
                <li>Only on phones that allow it (not iPhones).</li>
                <li>It&apos;s for <b>this device only</b>, and isn&apos;t in exported saves.</li>
              </ul>
            </Help>
          </div>
          <button className="pixel-btn" onClick={toggleHaptics} style={{ display: "block", width: "100%", marginTop: 8 }}>
            {haptics ? "📳 On" : "📴 Off"}
          </button>
        </div>
      )}

      <div className="stone-panel" style={panel}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>✋ Left-handed</div>
          <Help title="Left-handed">
            <ul>
              <li>In the Labyrinth, the walk stick moves to the <b>bottom left</b>, and the Bag and Retreat buttons to the left with it.</li>
              <li>It&apos;s for <b>this device only</b>, and isn&apos;t in exported saves.</li>
            </ul>
          </Help>
        </div>
        <button className="pixel-btn" onClick={() => writeLeftHanded(window.localStorage, !leftHanded)} style={{ display: "block", width: "100%", marginTop: 8 }}>
          {leftHanded ? "🤚 Left" : "✋ Right (off)"}
        </button>
      </div>

      {denOpts && (
        <div className="stone-panel" style={panel}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>🏚️ The Den</div>
            <Help title="The Den">
              <ul>
                <li>Drag to look round, tap a place to go in.</li>
                <li><b>Names</b>: every place&apos;s name, or just the ones with a ❗.</li>
                <li>Hold a place to pick it up, drag it, and let go.</li>
                <li><b>View</b>: how steeply you look down ({DEN_ANGLES[0]}° to {DEN_ANGLES[DEN_ANGLES.length - 1]}°; the Labyrinth&apos;s is 60°).</li>
                <li>It&apos;s for <b>this device only</b>, and isn&apos;t in exported saves.</li>
              </ul>
            </Help>
          </div>
          <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
            <button className="dock-tab" style={{ minHeight: 44 }} onClick={() => setDenOptions({ ...denOpts, names: !denOpts.names })}>🏷️ Names: {denOpts.names ? "On" : "Off"}</button>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8 }}>
              <button className="pixel-btn" onClick={() => setDenOptions({ ...denOpts, angle: stepAngle(denOpts.angle, -1) })} disabled={denOpts.angle <= DEN_ANGLES[0]}>➖ Flatter</button>
              <span className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0", minWidth: 64, textAlign: "center" }}>View {denOpts.angle}°</span>
              <button className="pixel-btn" onClick={() => setDenOptions({ ...denOpts, angle: stepAngle(denOpts.angle, 1) })} disabled={denOpts.angle >= DEN_ANGLES[DEN_ANGLES.length - 1]}>➕ Steeper</button>
            </div>
          </div>
        </div>
      )}

      {message && (
        <div className="stone-panel" role="status" style={{ ...panel, borderColor: message.kind === "good" ? GOOD : BAD }}>
          <span style={{ fontSize: 14, color: message.kind === "good" ? GOOD : BAD }}>{message.kind === "good" ? "✅ " : "⚠️ "}{message.text}</span>
        </div>
      )}

      {pending && (
        <div className="stone-panel" style={{ ...panel, borderColor: "#f5c542" }}>
          <div className="pixel-font" style={{ fontSize: 16, color: "#f5c542" }}>
            {pending.kind === "import" ? "Load this save?" : pending.kind === "new" ? "Start a new game?" : "Restore the backup?"}
          </div>
          <p style={{ fontSize: 13, color: "#d8d4c8", margin: "6px 0" }}>
            {pending.kind === "new" ? <>A brand-new game, from the start{onlineConfig.ok ? ", here and online" : ""}.</>
              : <>{pending.kind === "import" ? <>{pending.name}, exported {when(pending.summary.exportedAt)}:</> : <>The backup, from {when(pending.summary.exportedAt)}:</>}
              <br /><SummaryLine s={pending.summary} /></>}
          </p>
          <p style={{ fontSize: 12, color: MUTED, margin: "0 0 10px" }}>
            It replaces the save you have now. Your current save is backed up first, so you can come back to it with Restore backup.
          </p>
          <div className="dock-tabs">
            <button className="dock-tab" onClick={() => setPending(null)}>Cancel</button>
            <button className="dock-tab" data-active onClick={confirm}>{pending.kind === "import" ? "Replace my save" : pending.kind === "new" ? "Start new game" : "Restore it"}</button>
          </div>
        </div>
      )}

      <ScreenCheck />

      <div className="stone-panel" style={panel}>
        <div className="pixel-font" style={{ fontSize: 16, color: "#f1d9a0" }}>🛟 Backup</div>
        {backup ? (
          <>
            <p style={{ fontSize: 13, color: "#d8d4c8", margin: "6px 0" }}>
              From {when(backup.exportedAt)}, before your last import, restore or online save loaded:<br /><SummaryLine s={summarise(backup)} />
            </p>
            <button className="pixel-btn" disabled={busy || !canLoad} onClick={() => { setMessage(null); setPending({ kind: "restore", summary: summarise(backup) }); }}>↩️ Restore backup</button>
          </>
        ) : (
          <p style={{ fontSize: 13, color: MUTED, margin: "6px 0 0" }}>No backup yet. One is made automatically whenever you import a save, or your online save replaces this one.</p>
        )}
      </div>
    </DenFrame>
  );
}
