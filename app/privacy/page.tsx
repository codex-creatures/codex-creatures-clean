"use client";
// app/privacy/page.tsx
// The privacy policy: Google needs a link to one before anyone outside the
// test-user list can sign in with Google (docs/design.md §12). Keep it in
// step with what the game really stores (friends and duels: 1 November 2026).

import Link from "next/link";

const CONTACT_EMAIL = "adamjbell95@gmail.com";
const UPDATED = "24 November 2026";

const h = { fontSize: 16, color: "#f1d9a0", margin: "14px 0 4px" } as const;
const p = { fontSize: 14, lineHeight: 1.45, margin: "0 0 8px", color: "#d8d4c8" } as const;

export default function PrivacyPage() {
  return (
    <main className="screen-page">
      <header className="screen-header" style={{ gridTemplateColumns: "1fr auto" }}>
        <h1 className="pixel-font" style={{ margin: 0, fontSize: 18, color: "#f1d9a0", fontWeight: 600 }}>Privacy</h1>
        <Link href="/start" className="dock-tab" style={{ minWidth: 44, minHeight: 44, display: "grid", placeItems: "center" }}>Back</Link>
      </header>

      <div className="screen-scroll">
        <div className="stone-panel">
          <p style={{ ...p, color: "rgba(255,255,255,0.55)", fontSize: 12 }}>Codex Creatures · last updated {UPDATED}</p>
          <p style={p}>Codex Creatures is a free hobby game, made by one person and played with friends. This page says what it keeps about you.</p>

          <h2 className="pixel-font" style={h}>Without signing in</h2>
          <p style={p}>Your game is saved only in your own browser, on your device. Nothing about it is sent anywhere. A barcode you scan waits on your device, sealed, until you sign in; then it&apos;s looked up as below.</p>

          <h2 className="pixel-font" style={h}>When you sign in with Google</h2>
          <p style={p}>Google tells the game your email address, your Google account name and profile picture, and an ID for your account. The game also keeps the player name you pick. Sign-in is handled by Supabase, the service that stores this.</p>
          <p style={p}>Your save (your game and your recent battles) is kept online with Supabase, so it follows you to other devices. Only you can see it in the game. The game keeps a short record of your recent dungeon runs in it (rooms explored, gold found, how each ended), which the game&apos;s developer may look at, together with everyone else&apos;s, to balance the game. So that your game only runs on one device at a time, the game also keeps a random code for the browser you last pressed Play in, and when.</p>
          <p style={p}>When you scan a barcode, its number is sent to the game&apos;s online registry, which keeps what each barcode holds so every player finds the same thing. The registry keeps the barcode number and what it holds, and which players have found it and when, so it can tell you how many found it before you. Other players never see who found a barcode, only how many did.</p>
          <p style={p}>Leaderboards: your player name (never your email) and a few numbers from your save (how many creature species you have, your runs, wins and fastest clear in each dungeon, your time played and how many barcodes you've scanned) are shown to other signed-in players, ranked.</p>
          <p style={p}>Friends: you can add players from the leaderboards to your friend list (kept with Supabase; only you see it). To make that work, the leaderboards also carry each player&apos;s account ID, a random code that says nothing about you.</p>
          <p style={p}>While you&apos;re playing signed in, other signed-in players can see that you&apos;re on (a green dot on their friend list).</p>
          <p style={p}>Duels: a friend can invite you to a live battle. During one, the other player sees your player name and the team you fight with (its creatures, any names you&apos;ve given them, gear and moves). The battle goes in each player&apos;s own battle history; nothing else about it is kept online.</p>
          <p style={p}>Ranked: when you play a ranked match (against one of the game&apos;s own computer-played rivals), your rating, how many matches you&apos;ve played, and each match&apos;s result and its moves are kept with Supabase, to run the ladder and to teach the game&apos;s computer players later. The ladder shows your player name and rating to other signed-in players.</p>

          <h2 className="pixel-font" style={h}>What it doesn&apos;t do</h2>
          <p style={p}>No ads, no tracking or analytics, and nothing is sold or shared with anyone else. The game only asks Google for your basic profile and email: it can&apos;t see your Gmail, contacts or anything else.</p>

          <h2 className="pixel-font" style={h}>Where it&apos;s kept</h2>
          <p style={p}>Account details are stored with Supabase. The website is hosted by Vercel, which, like any web host, briefly logs the addresses of devices that visit.</p>

          <h2 className="pixel-font" style={h}>Deleting your account</h2>
          <p style={p}>Email <b>{CONTACT_EMAIL}</b> from the address you signed in with, and your account and everything stored with it will be deleted. Your saves in your own browser stay until you clear them.</p>
        </div>
      </div>
    </main>
  );
}
