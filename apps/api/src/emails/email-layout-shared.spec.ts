import { describe, expect, it } from "vitest";
import { parseInline, sanitizeEmailHtml } from "@vh/shared";

describe("parseInline underline", () => {
  it("parses __sublinhado__ between other markers", () => {
    expect(parseInline("**a** __b__ *c*")).toEqual([
      { kind: "bold", text: "a" },
      { kind: "text", text: " " },
      { kind: "underline", text: "b" },
      { kind: "text", text: " " },
      { kind: "italic", text: "c" },
    ]);
  });
});

describe("sanitizeEmailHtml", () => {
  it("keeps allowed tags and safe links", () => {
    const html = "<p>Olá <strong>mundo</strong> <a href=\"https://vhteamfighters.pt\">site</a></p>";
    expect(sanitizeEmailHtml(html)).toBe(html);
  });

  it("strips script, style and on* handlers", () => {
    const out = sanitizeEmailHtml('<p onclick="x()">a</p><script>alert(1)</script><style>.x{}</style><b>ok</b>');
    expect(out).not.toMatch(/script|style|onclick/i);
    expect(out).toContain("<b>ok</b>");
  });

  it("drops unsafe link schemes", () => {
    expect(sanitizeEmailHtml('<a href="javascript:alert(1)">x</a>')).toBe("x");
    expect(sanitizeEmailHtml('<a href="mailto:geral@vhteamfighters.pt">e</a>')).toContain("mailto:");
  });
});