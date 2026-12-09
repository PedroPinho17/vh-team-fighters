import {
  EMAIL_BLOCK_LABEL,
  EMAIL_MIN_CONTRAST,
  EMAIL_TEMPLATE_GROUPS,
  contrastWithWhite,
  formatContrast,
  type EmailBlock,
  type EmailBlockType,
  type EmailLayoutInput,
  type EmailTemplateContent,
  type EmailTemplateGroup,
  type EmailTemplateKey,
} from "@vh/shared";

export type EmailTemplateSummary = {
  key: EmailTemplateKey;
  group: EmailTemplateGroup;
  label: string;
  description: string;
  optional: boolean;
  customised: boolean;
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type EmailTemplateDetail = EmailTemplateSummary & {
  variables: Array<{ key: string; label: string; link: boolean }>;
  required: string[];
  content: EmailTemplateContent;
  defaults: EmailTemplateContent;
};

export type EmailLayoutView = EmailLayoutInput & {
  customised: boolean;
  siteLogoKey: string | null;
  updatedAt: string | null;
};

export type EmailPreview = { subject: string; preheader: string; html: string; text: string; errors: string[] };

/** Editor blocks always carry a local id (React keys, focus after a move). */
export type EditorBlock = EmailBlock & { id: string };

export const EMAIL_BLOCK_TYPES: readonly EmailBlockType[] = [
  "heading",
  "paragraph",
  "image",
  "button",
  "divider",
  "callout",
];

export { EMAIL_BLOCK_LABEL };

let seq = 0;
export function newBlockId(): string {
  seq += 1;
  return `b${Date.now().toString(36)}${seq}`;
}

export function withIds(blocks: EmailBlock[]): EditorBlock[] {
  return blocks.map((b) => ({ ...b, id: b.id && /^[\w-]{1,40}$/.test(b.id) ? b.id : newBlockId() }) as EditorBlock);
}

/** A new, empty block of a type (the first link variable for buttons). */
export function newBlock(type: EmailBlockType, linkVariables: string[] = []): EditorBlock {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type, text: "" };
    case "paragraph":
      return { id, type, text: "" };
    case "callout":
      return { id, type, text: "" };
    case "image":
      return { id, type, key: "", alt: "", maxWidth: 536 };
    case "button":
      return { id, type, label: "", href: linkVariables[0] ? `{${linkVariables[0]}}` : "" };
    default:
      return { id, type: "divider" };
  }
}

/** Move a block from one position to another (drag and drop or the arrow buttons). */
export function moveBlock<T>(blocks: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= blocks.length || to < 0 || to >= blocks.length) return blocks;
  const next = [...blocks];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function duplicateBlock(blocks: EditorBlock[], index: number): EditorBlock[] {
  const source = blocks[index];
  if (!source) return blocks;
  const next = [...blocks];
  next.splice(index + 1, 0, { ...source, id: newBlockId() });
  return next;
}

export function removeBlock<T>(blocks: T[], index: number): T[] {
  return blocks.filter((_, i) => i !== index);
}

/** Content sent to the API (local ids kept: the API accepts and stores them). */
export function contentForApi(content: { subject: string; preheader: string; signature: string; blocks: EditorBlock[] }) {
  return {
    subject: content.subject,
    preheader: content.preheader,
    signature: content.signature,
    blocks: content.blocks,
  };
}

/** Same content, ignoring the local block ids (dirty check, «Original» detection). */
export function sameContent(a: EmailTemplateContent, b: EmailTemplateContent): boolean {
  const strip = (c: EmailTemplateContent) =>
    JSON.stringify({
      ...c,
      blocks: c.blocks.map((b) => {
        const rest: Record<string, unknown> = { ...b };
        delete rest.id;
        return rest;
      }),
    });
  return strip(a) === strip(b);
}

/** Templates in the order of their groups (Pagamentos, Inscrições, Conta, Avisos). */
export function groupTemplates(list: EmailTemplateSummary[]) {
  return EMAIL_TEMPLATE_GROUPS.map((g) => ({
    ...g,
    items: list.filter((t) => t.group === g.key),
  })).filter((g) => g.items.length > 0);
}

export function formatEditDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Lisbon",
  }).format(d);
}

/** «Editado a 08/12/2026, 22:00 por Marta» / «Texto original». */
export function lastEditLabel(t: Pick<EmailTemplateSummary, "customised" | "updatedAt" | "updatedBy">): string {
  if (!t.customised || !t.updatedAt) return "Texto original";
  const when = formatEditDate(t.updatedAt);
  return t.updatedBy ? `Editado a ${when} por ${t.updatedBy}` : `Editado a ${when}`;
}

/** Short summary of a block for its card header and screen readers. */
export function blockSummary(block: EmailBlock): string {
  const label = EMAIL_BLOCK_LABEL[block.type];
  const text =
    block.type === "heading" || block.type === "paragraph" || block.type === "callout"
      ? block.text
      : block.type === "button"
        ? block.label
        : block.type === "image"
          ? block.alt
          : "";
  const short = text.replace(/\s+/g, " ").trim();
  return short ? `${label}: ${short.length > 40 ? `${short.slice(0, 40)}…` : short}` : label;
}

export type PreviewDevice = "desktop" | "mobile";

export const PREVIEW_WIDTH: Record<PreviewDevice, number> = { desktop: 680, mobile: 375 };

export const EMAIL_LAYOUT_SAMPLE_NOTE = "Pré-visualização com o email «Lembrete antes do vencimento» e dados de exemplo.";

/** «Bom contraste (4,7:1)» / «Pouco contraste (2,1:1)…» for the colour field. */
export function contrastLabel(hex: string): { ok: boolean; text: string } {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { ok: false, text: "Cor no formato #RRGGBB." };
  const ratio = contrastWithWhite(hex);
  return ratio >= EMAIL_MIN_CONTRAST
    ? { ok: true, text: `Bom contraste com o texto branco dos botões (${formatContrast(ratio)}).` }
    : {
        ok: false,
        text: `Pouco contraste com o texto branco dos botões (${formatContrast(ratio)}). Escolhe uma cor mais escura (mínimo ${formatContrast(EMAIL_MIN_CONTRAST)}).`,
      };
}
