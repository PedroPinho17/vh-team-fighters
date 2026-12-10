import { describe, expect, it } from "vitest";
import { escapeHtml, markdownToHtml, PRIVACY_POLICY_MARKDOWN } from "@vh/shared";

const bt = String.fromCharCode(96);
const backslash = String.fromCharCode(92);

/** No attribute other than href/target/rel may ever appear on rendered links. */
function attributesOf(html: string): string[] {
  return [...html.matchAll(/<a\s([^>]*)>/g)].flatMap((m) =>
    [...m[1].matchAll(/([a-zA-Z-]+)=/g)].map((a) => a[1].toLowerCase()),
  );
}

describe("markdownToHtml (XSS safety)", () => {
  it("cannot break out of href with a quote (attribute injection)", () => {
    const html = markdownToHtml(`[clica](https://a.pt"onmouseover="alert${bt}1${bt})`);
    expect(html).not.toMatch(/<a\s/); // not rendered as a link at all
    expect(html).not.toMatch(/onmouseover="/);
    expect(html).toContain("&quot;onmouseover=&quot;");
  });

  it("cannot inject style or other attributes", () => {
    for (const md of [
      `[x](https://a.pt"style="position:fixed;inset:0")`,
      `[x](https://a.pt'onfocus='alert(1)')`,
      `[x](https://a.pt/<script>)`,
    ]) {
      const html = markdownToHtml(md);
      expect(attributesOf(html).filter((a) => !["href", "target", "rel"].includes(a))).toEqual([]);
      expect(html).not.toMatch(/<script/i);
    }
  });

  it.each([
    "[x](javascript:alert(1))",
    "[x](JavaScript:alert(1))",
    "[x](data:text/html;base64,PHNjcmlwdD4=)",
    "[x](vbscript:msgbox(1))",
    "[x](//evil.example)",
    `[x](/${backslash}evil.example)`,
    "[x](mailto:a@b.pt)",
  ])("does not render unsafe link %s", (md) => {
    const html = markdownToHtml(md);
    expect(html).not.toMatch(/<a\s/);
    expect(html).not.toMatch(/href=/);
  });

  it("escapes raw HTML, including quotes", () => {
    const html = markdownToHtml(`<script>alert(1)</script> <img src=x onerror="alert('x')">`);
    expect(html).not.toMatch(/<script|<img/i);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;alert(&#39;x&#39;)&quot;");
  });

  it("emphasis inside a URL never leaks markup into the href", () => {
    const html = markdownToHtml("[doc](https://a.pt/*x*/y)");
    expect(html).toBe(
      '<p><a href="https://a.pt/*x*/y" target="_blank" rel="noopener noreferrer">doc</a></p>',
    );
  });

  it("forged placeholders (NUL characters) are ignored", () => {
    const nul = String.fromCharCode(0);
    expect(markdownToHtml(`a${nul}0${nul}b`)).toBe("<p>a0b</p>");
  });
});

describe("markdownToHtml (rendering)", () => {
  it("renders same-site paths in the same tab", () => {
    expect(markdownToHtml("Ver [/contactos](/contactos).")).toBe(
      '<p>Ver <a href="/contactos">/contactos</a>.</p>',
    );
  });

  it("renders external links in a new tab with noopener noreferrer", () => {
    expect(markdownToHtml("[Instagram](https://www.instagram.com/vh?a=1&b=2)")).toBe(
      '<p><a href="https://www.instagram.com/vh?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Instagram</a></p>',
    );
  });

  it("renders headings, emphasis, lists and line breaks", () => {
    expect(markdownToHtml("## Título\n\n**forte** e *itálico*\nlinha 2\n\n- um\n- dois")).toBe(
      "<h2>Título</h2><p><strong>forte</strong> e <em>itálico</em><br />linha 2</p><ul><li>um</li><li>dois</li></ul>",
    );
  });

  it("renders a list immediately below a heading without a blank line", () => {
    expect(markdownToHtml("## Secção\n- um\n- dois")).toBe(
      "<h2>Secção</h2><ul><li>um</li><li>dois</li></ul>",
    );
  });

  it("escapeHtml escapes all five characters", () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
    );
  });

  it("the shared privacy policy renders 7 sections and a clickable /contactos link", () => {
    const html = markdownToHtml(PRIVACY_POLICY_MARKDOWN);
    expect(html.match(/<h2>/g)).toHaveLength(7);
    expect(html).toContain('<a href="/contactos">/contactos</a>');
  });
});
