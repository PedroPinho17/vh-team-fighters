/**
 * Test helpers for PDFs made by PDFKit with `compress: false`.
 *
 * Only page content streams are read: streams whose dictionary names a /Subtype (images),
 * a /Filter (compressed data) or font data (/Length1, /FontFile) are skipped, and so is the
 * rest of the file (the random trailer /ID, binary objects). Text is taken only from text
 * objects (`BT … ET`), so a stray byte elsewhere can never match an assertion.
 */

const SKIPPED_STREAM = /\/(?:Subtype|Filter|Length1|Length2|Length3|FontFile\d?)\b/;

/** Page content streams (drawing operators and text objects), in file order. */
export function pdfContentStreams(buf: Buffer): string[] {
  const raw = buf.toString("latin1");
  const streams: string[] = [];
  const marker = /\bstream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) break;
    const objectStart = raw.lastIndexOf(" obj", match.index);
    const dictionary = raw.slice(objectStart < 0 ? 0 : objectStart, match.index);
    if (!SKIPPED_STREAM.test(dictionary)) streams.push(raw.slice(start, end));
    marker.lastIndex = end + "endstream".length;
  }
  return streams;
}

/** Decode a PDF literal string body: `\(`, `\)`, `\\`, `\n`… and octal escapes. */
function decodeLiteral(body: string): string {
  return body.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, esc: string) => {
    const simple: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };
    if (simple[esc]) return simple[esc]!;
    if (/^[0-7]+$/.test(esc)) return String.fromCharCode(parseInt(esc, 8));
    return esc;
  });
}

/** The strings shown by the text objects (hex `<…>` and literal `(…)`), decoded as WinAnsi/Latin-1. */
export function pdfTextObjects(buf: Buffer): string {
  const parts: string[] = [];
  for (const stream of pdfContentStreams(buf)) {
    for (const textObject of stream.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)) {
      const body = textObject[1]!;
      for (const s of body.matchAll(/<([0-9a-fA-F\s]*)>|\(((?:\\.|[^\\)])*)\)/g)) {
        if (s[1] !== undefined) parts.push(Buffer.from(s[1].replace(/\s+/g, ""), "hex").toString("latin1"));
        else parts.push(decodeLiteral(s[2] ?? ""));
      }
    }
  }
  return parts.join("");
}

/** Content operators plus decoded text: for colour / drawing checks and text checks together. */
export function pdfContentText(buf: Buffer): string {
  return `${pdfContentStreams(buf).join("\n")}\n${pdfTextObjects(buf)}`;
}
