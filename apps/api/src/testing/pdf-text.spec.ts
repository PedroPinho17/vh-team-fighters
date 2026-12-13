import { describe, expect, it } from "vitest";
import { pdfContentStreams, pdfContentText, pdfTextObjects } from "./pdf-text";

/** A hand-made uncompressed PDF: a page content stream, an image, a font file and a trailer /ID. */
function fakePdf(): Buffer {
  const content = "q 0.86 0.15 0.15 RG Q\nBT /F1 12 Tf [<4a6f e36f> 40 <202d20>] TJ (\\(ok\\) \\351) Tj ET\n";
  const parts = [
    "%PDF-1.3",
    `4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj`,
    // Image and font data can hold any byte (0xB7 = «·»), also text-like operators.
    "5 0 obj\n<< /Type /XObject /Subtype /Image /Length 12 >>\nstream\nBT <b7> Tj ET\nendstream\nendobj",
    "6 0 obj\n<< /Length 12 /Length1 12 >>\nstream\nBT (\xb7) Tj ET\nendstream\nendobj",
    "trailer\n<< /ID [<b7b7b7> <b7b7b7>] >>\n%%EOF",
  ];
  return Buffer.from(parts.join("\n"), "latin1");
}

describe("pdf test text helpers", () => {
  it("reads only page content streams", () => {
    const streams = pdfContentStreams(fakePdf());
    expect(streams).toHaveLength(1);
    expect(streams[0]).toContain("0.86 0.15 0.15 RG");
  });

  it("decodes hex and literal strings of BT…ET text objects only", () => {
    const text = pdfTextObjects(fakePdf());
    expect(text).toBe("João - (ok) é");
    expect(text).not.toContain("·");
  });

  it("content text keeps drawing operators and the decoded strings", () => {
    const text = pdfContentText(fakePdf());
    expect(text).toMatch(/0\.86 0\.15 0\.15 RG/);
    expect(text).toContain("João - (ok) é");
    expect(text).not.toContain("·");
  });

  it("an unterminated stream is ignored", () => {
    expect(pdfContentStreams(Buffer.from("1 0 obj\n<< >>\nstream\nBT (x) Tj ET", "latin1"))).toEqual([]);
  });
});
