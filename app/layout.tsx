import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./ember.css";
import { UI_LOOK_BOOT } from "@/lib/uiLook";
import EscapeBack from "@/components/EscapeBack";
import Polyfills from "@/components/Polyfills";
import GameScreen from "@/components/GameScreen";

// Every font is a file in app/fonts (no Google Fonts download), so the game
// builds and runs with no internet. They're the same variable fonts Google
// serves, latin subset (licences: app/fonts/OFL-*.txt).
const geistSans = localFont({
  src: "./fonts/Geist-latin.woff2",
  weight: "100 900",
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: "./fonts/GeistMono-latin.woff2",
  weight: "100 900",
  variable: "--font-geist-mono",
});

// Headings, labels and buttons in the dungeon style. (globals.css builds
// --font-pixel from this plus the digits below.)
const pixel = localFont({
  src: "./fonts/PixelifySans-latin.woff2",
  weight: "400 700",
  variable: "--font-pixelify",
});

// Pixelify's digits are hard to tell apart when small (8 looks like 2), so
// numbers use Silkscreen's clearer ones: this face only covers digits and
// the marks that go with them (% + - / . ,).
const digits = localFont({
  src: "./fonts/Silkscreen-Regular.ttf",
  variable: "--font-digits",
  adjustFontFallback: false, // (its Arial stand-in would catch the letters too)
  declarations: [{ prop: "unicode-range", value: "U+0030-0039, U+0025, U+002B, U+002D, U+002F, U+002E, U+002C" }],
});

export const metadata: Metadata = {
  title: "Codex Creatures",
  description: "Scan barcodes to discover creatures and loot.",
  // Installable on a phone's home screen, full-screen like an app.
  // The status bar is an opaque black band above the game, not drawn over it: with "black-translucent", iOS 26
  // lays its own glass blur under the status bar of a home-screen web app that paints beneath it, which the
  // page can't turn off (the user, 2026-12-02: a hazy "blur at the top", in the game only). Opaque, nothing
  // sits under the bar, so there's nothing to blur; the top safe-area inset becomes 0 and the layout follows.
  appleWebApp: { capable: true, title: "Codex Creatures", statusBarStyle: "black" },
};

// Phone-first: edge to edge (content stays inside the notch / home-bar safe
// areas, see globals.css), no pinch-zoom surprises, dark browser chrome.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0c11",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-look="ember" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} ${pixel.variable} ${digits.variable}`}>
        {/* The look picked in Settings (lib/uiLook.ts) goes on <html> before anything paints. */}
        <script dangerouslySetInnerHTML={{ __html: UI_LOOK_BOOT }} />
        <Polyfills />
        <EscapeBack />
        <GameScreen>{children}</GameScreen>
      </body>
    </html>
  );
}
