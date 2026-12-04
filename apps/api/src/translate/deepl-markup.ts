/**
 * Shields the parts of CMS text that DeepL must never touch (URLs, markdown link targets,
 * code, HTML tags, emails, prices) behind XML placeholders, so the text can be sent with
 * tag_handling=xml and put back together afterwards.
 *
 *   "Ver [horários](/horarios) por 35 €"  ->  'Ver [horários]<x i="0"/> por <x i="1"/>'
 */

const PROTECTED = new RegExp(
  [
    "```[\\s\\S]*?```", // fenced code
    "`[^`\\n]+`", // inline code
    "<[^<>\\n]+>", // HTML tags and <https://autolinks>
    "\\]\\([^)\\s]*(?:\\s+\"[^\"]*\")?\\)", // markdown link / image target: ](url "title")
    "^\\s{0,3}\\[[^\\]\\n]+\\]:[^\\n]*$", // markdown reference definition
    "\\bhttps?:\\/\\/[^\\s<>()\\[\\]]+", // bare URL
    "\\bwww\\.[^\\s<>()\\[\\]]+",
    "[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+", // email
    "€\\s?\\d+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?\\s?€", // price in euros
  ].join("|"),
  "gm",
);

const PLACEHOLDER = /<x i="(\d+)"\s*\/>/g;

/** True when the text has something to shield, i.e. it needs the XML path. */
export function needsMarkupProtection(text: string): boolean {
  PROTECTED.lastIndex = 0;
  return PROTECTED.test(text) || /[<>&]/.test(text);
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function unescapeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export type ProtectedText = { xml: string; tokens: string[] };

export function protectMarkup(text: string): ProtectedText {
  const tokens: string[] = [];
  let xml = "";
  let last = 0;
  PROTECTED.lastIndex = 0;
  for (let match = PROTECTED.exec(text); match; match = PROTECTED.exec(text)) {
    if (match[0].length === 0) {
      PROTECTED.lastIndex += 1;
      continue;
    }
    xml += escapeXml(text.slice(last, match.index));
    xml += `<x i="${tokens.length}"/>`;
    tokens.push(match[0]);
    last = match.index + match[0].length;
  }
  xml += escapeXml(text.slice(last));
  return { xml, tokens };
}

/**
 * Puts the shielded parts back. Returns null when DeepL dropped, duplicated or invented
 * a placeholder: the caller then keeps the Portuguese source instead of broken markup.
 */
export function restoreMarkup(translatedXml: string, tokens: string[]): string | null {
  const seen = new Set<number>();
  let broken = false;
  const restored = translatedXml.replace(PLACEHOLDER, (_all, raw: string) => {
    const index = Number(raw);
    if (index >= tokens.length || seen.has(index)) {
      broken = true;
      return "";
    }
    seen.add(index);
    return `\u0000${index}\u0000`;
  });
  if (broken || seen.size !== tokens.length) return null;
  // Unescape the translated text first, then insert the tokens verbatim.
  return unescapeXml(restored).replace(/\u0000(\d+)\u0000/g, (_all, raw: string) => tokens[Number(raw)]);
}
