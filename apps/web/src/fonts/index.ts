import localFont from "next/font/local";

/**
 * Self-hosted Bebas Neue and DM Sans (SIL OFL 1.1, licences in this folder).
 * Files come from Fontsource 5.3.1: @fontsource/bebas-neue and @fontsource-variable/dm-sans.
 * The site never asks Google for fonts, at build time or at run time.
 *
 * Each family is split into a latin and a latin-ext file, like Google and Fontsource serve
 * them. next/font/local gives one unicode-range per call, so each subset is its own call and
 * they are chained through CSS variables:
 *
 *   --font-body: <latin-ext face>, var(--font-body-latin)
 *   --font-body-latin: <latin face>, <size-adjusted fallback>, system-ui, sans-serif
 *
 * The unicode ranges do not overlap in practice, so the order only decides which file covers
 * a character: basic text uses the latin file (preloaded) and the latin-ext file is downloaded
 * only when a page holds one of its characters. The size-adjusted fallback is measured from
 * the latin file, which has the a-z glyphs Next needs for it (the latin-ext file does not).
 *
 * The unicode-range values are the Fontsource (= Google Fonts) latin and latin-ext ranges,
 * written out in each call because next/font only accepts literal options.
 *
 * The public CSS variables stay --font-display and --font-body, as with next/font/google.
 * next/font names each @font-face family after its const, hence the descriptive const names.
 */

const bebasNeueLatin = localFont({
  src: [{ path: "./bebas-neue-latin-400-normal.woff2", weight: "400", style: "normal" }],
  variable: "--font-display-latin",
  display: "swap",
  adjustFontFallback: "Arial",
  fallback: ["Arial Narrow", "sans-serif"],
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" }],
});

const bebasNeue = localFont({
  src: [{ path: "./bebas-neue-latin-ext-400-normal.woff2", weight: "400", style: "normal" }],
  variable: "--font-display",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["var(--font-display-latin)"],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF" }],
});

const dmSansLatin = localFont({
  src: [{ path: "./dm-sans-latin-wght-normal.woff2", weight: "100 1000", style: "normal" }],
  variable: "--font-body-latin",
  display: "swap",
  adjustFontFallback: "Arial",
  fallback: ["system-ui", "sans-serif"],
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" }],
});

const dmSans = localFont({
  src: [{ path: "./dm-sans-latin-ext-wght-normal.woff2", weight: "100 1000", style: "normal" }],
  variable: "--font-body",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["var(--font-body-latin)"],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF" }],
});

/** Class names that define --font-display and --font-body (put them on <body>). */
export const fontVariables = [
  bebasNeueLatin.variable,
  bebasNeue.variable,
  dmSansLatin.variable,
  dmSans.variable,
].join(" ");
