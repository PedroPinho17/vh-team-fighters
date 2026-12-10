/**
 * PDFKit's built-in Helvetica uses WinAnsi. Characters outside that encoding
 * render as missing-glyph boxes (□). Normalize list/export copy before drawing.
 */

const REPLACEMENTS: Array<[RegExp, string]> = [
  [/[\u2018\u2019\u2032]/g, "'"], // ‘ ’ ′
  [/[\u201C\u201D\u2033]/g, '"'], // “ ” ″
  [/[\u2013\u2014\u2015]/g, "-"], // – — ―
  [/\u2026/g, "..."], // …
  [/[\u2022\u2023\u25CF\u25E6]/g, "*"], // bullets
  [/\u00A0/g, " "], // nbsp
  [/\u202F/g, " "], // narrow nbsp
  [/[\u200B\u200C\u200D\uFEFF]/g, ""], // zero-width
  [/\s*\u00B7\s*/g, " | "], // · middle dot (keep WinAnsi-safe separator)
  [/[\u00AB\u00BB]/g, '"'], // « »
];

/** Map unsupported Unicode to WinAnsi-safe ASCII-friendly text for Helvetica. */
export function toPdfText(value: string | null | undefined): string {
  if (value == null) return "";
  let out = String(value);
  for (const [pattern, replacement] of REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  // Drop any remaining non-WinAnsi code points (keep Latin-1 / common accents).
  out = out.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
  return out;
}

/** Join filter/subtitle fragments with a WinAnsi-safe separator. */
export function joinPdfParts(parts: Array<string | null | undefined>): string {
  return parts
    .map((p) => (p == null ? "" : String(p).trim()))
    .filter(Boolean)
    .map(toPdfText)
    .join(" | ");
}
