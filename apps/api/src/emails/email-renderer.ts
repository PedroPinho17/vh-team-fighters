import {
  isSafeEmailLink,
  linkVariableName,
  parseInline,
  type EmailBlock,
  type EmailLayoutAlign,
  type EmailLayoutLogoSize,
  type EmailLayoutTextAlign,
  type EmailLayoutTheme,
  type EmailTemplateContent,
} from "@vh/shared";

/** The club look, already resolved to absolute URLs and plain text. */
export type ResolvedEmailLayout = {
  clubName: string;
  logoUrl: string | null;
  headerImageUrl: string | null;
  primaryColor: string;
  footerText: string | null;
  social: Array<{ label: string; url: string }>;
  legalNote: string | null;
  theme: EmailLayoutTheme;
  logoPosition: EmailLayoutAlign;
  logoSize: EmailLayoutLogoSize;
  footerImageUrl: string | null;
  footerImagePosition: EmailLayoutAlign;
  footerImageLinkUrl: string | null;
  textAlign: EmailLayoutTextAlign;
  signature: string;
};

export type RenderEmailInput = {
  content: EmailTemplateContent;
  layout: ResolvedEmailLayout;
  /** Variable values (plain text; escaped here). */
  vars: Record<string, string>;
  /** Names of the variables whose value is a URL (button / link targets). */
  linkVariables: readonly string[];
  /** Absolute public URL of an uploaded image, or null to leave it out. */
  imageUrl: (key: string) => string | null;
};

export type RenderedEmail = { subject: string; preheader: string; html: string; text: string };

const CONTENT_WIDTH = 536; // 600 − 2 × 32 padding
const FONT = "Arial,Helvetica,sans-serif";

/** Header logo heights — medium is the balanced default; never smaller than the footer logo. */
const LOGO_HEIGHT: Record<EmailLayoutLogoSize, number> = { small: 52, medium: 68, large: 80 };
/** Footer logo stays discreet and always smaller than any header size. */
const FOOTER_LOGO_HEIGHT = 40;

type ThemePalette = {
  pageBg: string;
  cardBg: string;
  text: string;
  muted: string;
  calloutBg: string;
  calloutBorder: string;
  rule: string;
};

function palette(theme: EmailLayoutTheme): ThemePalette {
  if (theme === "dark") {
    return {
      pageBg: "#0b0b0c",
      cardBg: "#18181b",
      text: "#f4f4f5",
      muted: "#a1a1aa",
      calloutBg: "#27272a",
      calloutBorder: "#3f3f46",
      rule: "#3f3f46",
    };
  }
  return {
    pageBg: "#f4f4f5",
    cardBg: "#ffffff",
    text: "#1a1a1a",
    muted: "#52525b",
    calloutBg: "#f4f4f5",
    calloutBorder: "#e4e4e7",
    rule: "#e4e4e7",
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const VAR_RE = /\{([a-z_]+)\}/g;

/**
 * Template text with its {variables} replaced. In HTML mode both the template text and the
 * values are escaped and line breaks become <br>: a value can never add markup.
 */
function fill(text: string, vars: Record<string, string>, html: boolean): string {
  const enc = (s: string) => (html ? escapeHtml(s).replace(/\n/g, "<br>") : s);
  let out = "";
  let last = 0;
  for (const m of text.matchAll(VAR_RE)) {
    const at = m.index ?? 0;
    out += enc(text.slice(last, at));
    const value = vars[m[1]];
    out += enc(value === undefined ? m[0] : value);
    last = at + m[0].length;
  }
  return out + enc(text.slice(last));
}

/** Target of a button or link: a link variable's value (app URL / mailto / tel) or a literal safe link. */
function resolveHref(target: string, input: RenderEmailInput): string | null {
  const v = linkVariableName(target);
  if (v) {
    if (!input.linkVariables.includes(v)) return null;
    const value = input.vars[v]?.trim();
    if (!value) return null;
    // App URLs stay http(s); contact links may be mailto: / tel: from link variables.
    if (/^https?:\/\//i.test(value)) return /["'<>\s\\]/.test(value) ? null : value;
    return isSafeEmailLink(value) ? value : null;
  }
  return isSafeEmailLink(target) ? target : null;
}

function inlineHtml(text: string, input: RenderEmailInput, linkColor: string): string {
  return parseInline(text)
    .map((node) => {
      const body = fill(node.text, input.vars, true);
      if (node.kind === "bold") return `<strong>${body}</strong>`;
      if (node.kind === "italic") return `<em>${body}</em>`;
      if (node.kind === "underline") return `<u>${body}</u>`;
      if (node.kind === "link") {
        const href = resolveHref(node.target, input);
        return href
          ? `<a href="${escapeHtml(href)}" style="color:${linkColor};text-decoration:underline">${body}</a>`
          : body;
      }
      return body;
    })
    .join("");
}

function inlineText(text: string, input: RenderEmailInput): string {
  return parseInline(text)
    .map((node) => {
      const body = fill(node.text, input.vars, false);
      if (node.kind === "link") {
        const href = resolveHref(node.target, input);
        return href && href !== body ? `${body} (${href})` : body;
      }
      return body;
    })
    .join("");
}

function blockHtml(block: EmailBlock, input: RenderEmailInput, colors: ThemePalette): string {
  const color = input.layout.primaryColor;
  const textStyle = `font-family:${FONT};color:${colors.text}`;
  switch (block.type) {
    case "heading":
      return `<h1 class="vh-text" style="margin:0 0 16px;${textStyle};font-size:22px;line-height:1.3;font-weight:700;text-align:${input.layout.textAlign}">${inlineHtml(block.text, input, color)}</h1>`;
    case "paragraph":
      return `<p class="vh-text" style="margin:0 0 16px;${textStyle};font-size:16px;line-height:1.55;text-align:${input.layout.textAlign}">${inlineHtml(block.text, input, color)}</p>`;
    case "callout": {
      const details = calloutDetailsTableHtml(block.text, input, colors, color, textStyle);
      if (details) return details;
      return (
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border-collapse:collapse">` +
        `<tr><td class="vh-callout vh-text" bgcolor="${colors.calloutBg}" style="background:${colors.calloutBg};border-left:4px solid ${color};padding:14px 16px;${textStyle};font-size:16px;line-height:1.55;text-align:${input.layout.textAlign}">` +
        `${inlineHtml(block.text, input, color)}</td></tr></table>`
      );
    }
    case "image": {
      const src = input.imageUrl(block.key);
      if (!src) return "";
      const width = Math.min(Math.max(block.maxWidth, 80), CONTENT_WIDTH);
      return (
        `<p style="margin:0 0 16px;text-align:${input.layout.textAlign}">` +
        `<img src="${escapeHtml(src)}" alt="${escapeHtml(fill(block.alt, input.vars, false))}" width="${width}" ` +
        `style="display:inline-block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none"></p>`
      );
    }
    case "button": {
      const href = resolveHref(block.href, input);
      if (!href) return "";
      const label = fill(block.label, input.vars, true);
      // Full-width row so the CTA never sits beside the signature in Gmail/Outlook/Apple Mail.
      return (
        `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse">` +
        `<tr><td align="center" style="padding:20px 0">` +
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">` +
        `<tr><td bgcolor="${color}" style="background:${color};border-radius:6px">` +
        `<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:6px">${label}</a>` +
        `</td></tr></table>` +
        `</td></tr></table>`
      );
    }
    case "divider":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td class="vh-rule" style="border-top:1px solid ${colors.rule};font-size:0;line-height:0">&nbsp;</td></tr></table>`;
    default:
      return "";
  }
}

function blockText(block: EmailBlock, input: RenderEmailInput): string {
  switch (block.type) {
    case "heading":
    case "paragraph":
    case "callout":
      return inlineText(block.text, input);
    case "button": {
      const href = resolveHref(block.href, input);
      return href ? `${fill(block.label, input.vars, false)}: ${href}` : "";
    }
    case "divider":
      return "----------";
    default:
      return "";
  }
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * When every non-empty callout line is «Label: value» (optional **bold** label), render a
 * two-column table inside the tinted summary block — used by Nova inscrição and account emails.
 */
function parseCalloutDetailRows(text: string): Array<{ label: string; value: string }> | null {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const rows: Array<{ label: string; value: string }> = [];
  for (const line of lines) {
    const bold = /^\*\*(.+?):\*\*\s*(.*)$/.exec(line);
    const plain = /^([^:*\n][^:\n]*):\s*(.*)$/.exec(line);
    const m = bold ?? plain;
    if (!m) return null;
    const label = m[1].trim();
    if (!label) return null;
    rows.push({ label, value: m[2].trim() });
  }
  return rows;
}

function calloutDetailsTableHtml(
  text: string,
  input: RenderEmailInput,
  colors: ThemePalette,
  color: string,
  textStyle: string,
): string | null {
  const rows = parseCalloutDetailRows(text);
  if (!rows) return null;
  const body = rows
    .map((row) => {
      const label = escapeHtml(row.label);
      const value = inlineHtml(row.value || "—", input, color);
      return (
        `<tr>` +
        `<td class="vh-text" style="padding:6px 16px 6px 0;vertical-align:top;width:42%;${textStyle};font-size:15px;line-height:1.45;font-weight:700">${label}</td>` +
        `<td class="vh-text" style="padding:6px 0;vertical-align:top;${textStyle};font-size:15px;line-height:1.45">${value}</td>` +
        `</tr>`
      );
    })
    .join("");
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border-collapse:collapse">` +
    `<tr><td class="vh-callout" bgcolor="${colors.calloutBg}" style="background:${colors.calloutBg};border-left:4px solid ${color};padding:14px 16px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">${body}</table>` +
    `</td></tr></table>`
  );
}

function logoHtml(layout: ResolvedEmailLayout, club: string, colors: ThemePalette): string {
  const height = LOGO_HEIGHT[layout.logoSize];
  const maxW = layout.logoSize === "large" ? 280 : layout.logoSize === "small" ? 200 : 240;
  if (layout.logoUrl) {
    return (
      `<img src="${escapeHtml(layout.logoUrl)}" alt="${club}" height="${height}" ` +
      `style="display:block;max-height:${height}px;width:auto;height:auto;max-width:${maxW}px;margin:0 auto;border:0;outline:none">`
    );
  }
  return `<span class="vh-text" style="font-family:${FONT};font-size:20px;font-weight:700;color:${colors.text}">${club}</span>`;
}

function footerImageHtml(layout: ResolvedEmailLayout): string {
  if (!layout.footerImageUrl) return "";
  const h = FOOTER_LOGO_HEIGHT;
  const img =
    `<img src="${escapeHtml(layout.footerImageUrl)}" alt="" height="${h}" ` +
    `style="display:block;max-height:${h}px;width:auto;height:auto;max-width:160px;margin:0 auto;border:0;outline:none">`;
  const inner =
    layout.footerImageLinkUrl && isSafeEmailLink(layout.footerImageLinkUrl)
      ? `<a href="${escapeHtml(layout.footerImageLinkUrl)}" style="text-decoration:none">${img}</a>`
      : img;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px"><tr><td align="${layout.footerImagePosition}">${inner}</td></tr></table>`;
}

/**
 * Layout + blocks → email HTML (tables, inline styles, 600 px) and the plain-text version.
 * Every value is escaped; links are https / mailto / tel (or app URLs from link variables).
 */
export function renderEmail(input: RenderEmailInput): RenderedEmail {
  const { content, layout } = input;
  const subject = oneLine(fill(content.subject, input.vars, false));
  const preheader = oneLine(fill(content.preheader, input.vars, false));
  const color = layout.primaryColor;
  const club = escapeHtml(layout.clubName);
  const colors = palette(layout.theme);

  const body = content.blocks.map((b) => blockHtml(b, input, colors)).join("");
  // Aparência «Assinatura» (layout.signature). Callers that must omit it (notification) clear the layout field.
  const signatureText = layout.signature.trim() || content.signature.trim();
  const signature = signatureText
    ? `<p class="vh-text" style="margin:24px 0 0;font-family:${FONT};font-size:16px;line-height:1.55;color:${colors.text};text-align:${layout.textAlign}">${fill(signatureText, input.vars, true)}</p>`
    : "";

  const header = layout.headerImageUrl
    ? `<tr><td style="padding:0"><img src="${escapeHtml(layout.headerImageUrl)}" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>`
    : "";

  const footerLines: string[] = [`<strong>${club}</strong>`];
  if (layout.footerText) footerLines.push(escapeHtml(layout.footerText).replace(/\n/g, "<br>"));
  if (layout.social.length) {
    footerLines.push(
      layout.social
        .map((s) => `<a href="${escapeHtml(s.url)}" style="color:${colors.muted};text-decoration:underline">${escapeHtml(s.label)}</a>`)
        .join(" &middot; "),
    );
  }
  if (layout.legalNote) footerLines.push(escapeHtml(layout.legalNote).replace(/\n/g, "<br>"));

  const darkOverrides =
    layout.theme === "light"
      ? `@media (prefers-color-scheme:dark){.vh-bg{background:#0b0b0c!important}.vh-card{background:#18181b!important}` +
        `.vh-text{color:#f4f4f5!important}.vh-muted,.vh-muted a{color:#a1a1aa!important}.vh-callout{background:#27272a!important}.vh-rule{border-color:#3f3f46!important}}`
      : "";

  const html =
    `<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">` +
    `<title>${escapeHtml(subject)}</title>` +
    `<style>@media (max-width:620px){.vh-pad{padding:24px 20px!important}}${darkOverrides}</style></head>` +
    `<body class="vh-bg" style="margin:0;padding:0;background:${colors.pageBg}">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}${"&#8199;&#65279;&#847; ".repeat(preheader ? 20 : 0)}</div>` +
    `<table role="presentation" class="vh-bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${colors.pageBg}" style="background:${colors.pageBg}">` +
    `<tr><td align="center" style="padding:24px 12px">` +
    `<table role="presentation" class="vh-card" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${colors.cardBg}" style="width:100%;max-width:600px;background:${colors.cardBg};border-radius:8px;border-top:4px solid ${color}">` +
    `<tr><td class="vh-pad" align="${layout.logoPosition}" style="padding:24px 32px 8px">${logoHtml(layout, club, colors)}</td></tr>` +
    header +
    `<tr><td class="vh-pad" style="padding:24px 32px 32px">${body}${signature}</td></tr>` +
    `</table>` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">` +
    `<tr><td class="vh-muted" style="padding:16px 32px;font-family:${FONT};font-size:13px;line-height:1.5;color:${colors.muted};text-align:center">` +
    footerImageHtml(layout) +
    footerLines.join("<br>") +
    `</td></tr></table>` +
    `</td></tr></table></body></html>`;

  const textParts = content.blocks.map((b) => blockText(b, input)).filter(Boolean);
  if (signatureText) textParts.push(fill(signatureText, input.vars, false));
  const footerText = [
    layout.clubName,
    layout.footerText,
    ...layout.social.map((s) => `${s.label}: ${s.url}`),
    layout.legalNote,
  ].filter((s): s is string => Boolean(s && s.trim()));
  const text = `${textParts.join("\n\n")}\n\n--\n${footerText.join("\n")}\n`;

  return { subject, preheader, html, text };
}