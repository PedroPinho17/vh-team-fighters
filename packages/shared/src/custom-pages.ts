import { SLUG_PATTERN } from "./form-helpers";
import { isSafeHref } from "./safe-href";

export type CustomPageStatus = "DRAFT" | "PUBLISHED";

export const CUSTOM_PAGE_STATUSES = ["DRAFT", "PUBLISHED"] as const;

export const CUSTOM_PAGE_BLOCK_LIMIT = 30;

/** ContentTranslation.field is varchar(60); block keys must stay within this. */
export const CUSTOM_PAGE_BLOCK_FIELD_MAX = 60;

/** First-level routes that must never be claimed by a custom page address. */
export const RESERVED_CUSTOM_PAGE_SLUGS = [
  "admin",
  "api",
  "associacao",
  "coaches",
  "contactos",
  "eventos",
  "faq",
  "favicon.ico",
  "galeria",
  "graduacoes",
  "historia",
  "horarios",
  "icons",
  "inscricao",
  "lutadores",
  "media",
  "modalidades",
  "noticias",
  "offline",
  "p",
  "patrocinadores",
  "planos",
  "privacidade",
  "robots.txt",
  "sitemap.xml",
  "sw",
  "termos",
  "_next",
] as const;

export type ReservedCustomPageSlug = (typeof RESERVED_CUSTOM_PAGE_SLUGS)[number];

export type HeadingBlock = {
  id: string;
  type: "heading";
  level: 2 | 3;
  text: string;
};

export type TextBlock = {
  id: string;
  type: "text";
  content: string;
};

export type ImageBlock = {
  id: string;
  type: "image";
  imageUrl: string;
  alt: string;
  caption?: string;
};

export type CalloutBlock = {
  id: string;
  type: "callout";
  title?: string;
  text: string;
  buttonText?: string;
  buttonHref?: string;
};

export type SplitBlock = {
  id: string;
  type: "split";
  imagePosition: "left" | "right";
  title?: string;
  content: string;
  imageUrl: string;
  alt: string;
  buttonText?: string;
  buttonHref?: string;
};

export type GalleryBlockItem = {
  id: string;
  imageUrl: string;
  alt: string;
  caption?: string;
};

export type GalleryBlock = {
  id: string;
  type: "gallery";
  columns: 2 | 3;
  items: GalleryBlockItem[];
};

export type FaqBlockItem = {
  id: string;
  question: string;
  answer: string;
};

export type FaqBlock = {
  id: string;
  type: "faq";
  title?: string;
  items: FaqBlockItem[];
};

export type StatsBlockItem = {
  id: string;
  value: string;
  caption: string;
  note?: string;
};

export type StatsBlock = {
  id: string;
  type: "stats";
  title?: string;
  items: StatsBlockItem[];
};

export type PageBlock =
  | HeadingBlock
  | TextBlock
  | ImageBlock
  | CalloutBlock
  | SplitBlock
  | GalleryBlock
  | FaqBlock
  | StatsBlock;

export const PAGE_BLOCK_TYPES = [
  "heading",
  "text",
  "image",
  "callout",
  "split",
  "gallery",
  "faq",
  "stats",
] as const;
export type PageBlockType = (typeof PAGE_BLOCK_TYPES)[number];

export function isValidCustomPageSlug(slug: string): boolean {
  if (typeof slug !== "string") return false;
  if (slug.length < 2 || slug.length > 100) return false;
  if (!SLUG_PATTERN.test(slug)) return false;
  return !(RESERVED_CUSTOM_PAGE_SLUGS as readonly string[]).includes(slug);
}

export function isCustomPageStatus(value: unknown): value is CustomPageStatus {
  return value === "DRAFT" || value === "PUBLISHED";
}

/** Storage key from media presign, same-site /media/… path, or absolute https URL. */
const MEDIA_KEY_RE =
  /^(?:uploads|gallery|people|posts|events|branding|home|sponsors|associacao|modalities|members|history|avatars|pages)\/[A-Za-z0-9._-]+$/;

export function isSafeImageUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 500) return false;
  if (MEDIA_KEY_RE.test(value)) return true;
  if (value.startsWith("/media/") && !value.startsWith("//") && isSafeHref(value)) return true;
  return isSafeHref(value) && /^https:\/\//i.test(value);
}

export type BlockValidationIssue = { index: number; message: string };

function optionalTrimmedString(value: unknown): string | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function validatePairedButton(
  issues: BlockValidationIssue[],
  index: number,
  buttonText: string | undefined | null,
  buttonHref: string | undefined | null,
  context: string,
) {
  if (
    buttonText === null ||
    (buttonText !== undefined && (buttonText.length === 0 || buttonText.length > 80))
  ) {
    issues.push({
      index,
      message: `O texto do botão ${context} é inválido (máx. 80 caracteres).`,
    });
  }
  if (buttonHref === null || (typeof buttonHref === "string" && !isSafeHref(buttonHref))) {
    issues.push({ index, message: `A ligação do botão ${context} é inválida.` });
  }
  if ((buttonText && !buttonHref) || (!buttonText && buttonHref)) {
    issues.push({
      index,
      message: `O botão ${context} precisa do texto e da ligação em conjunto.`,
    });
  }
  if (typeof buttonHref === "string" && buttonHref.length > 300) {
    issues.push({
      index,
      message: `A ligação do botão ${context} é demasiado longa (máx. 300 caracteres).`,
    });
  }
}

/**
 * Validate a blocks array for persistence. Returns issues in Portuguese;
 * an empty array means the payload is acceptable.
 */
export function validatePageBlocks(blocks: unknown): BlockValidationIssue[] {
  if (!Array.isArray(blocks)) {
    return [{ index: -1, message: "Os blocos têm de ser uma lista." }];
  }
  if (blocks.length > CUSTOM_PAGE_BLOCK_LIMIT) {
    return [
      {
        index: -1,
        message: `Uma página pode ter no máximo ${CUSTOM_PAGE_BLOCK_LIMIT} blocos.`,
      },
    ];
  }

  const issues: BlockValidationIssue[] = [];
  const seenIds = new Set<string>();

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (!block || typeof block !== "object") {
      issues.push({ index, message: "Bloco inválido." });
      continue;
    }
    const row = block as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id || id.length > 80) {
      issues.push({ index, message: "Cada bloco precisa de um identificador." });
      continue;
    }
    if (seenIds.has(id)) {
      issues.push({ index, message: "Há blocos com o mesmo identificador." });
    }
    seenIds.add(id);

    const type = row.type;
    if (type === "heading") {
      const level = row.level;
      const text = typeof row.text === "string" ? row.text.trim() : "";
      if (level !== 2 && level !== 3) {
        issues.push({ index, message: "O nível do título tem de ser 2 ou 3." });
      }
      if (!text || text.length > 160) {
        issues.push({ index, message: "O texto do título é obrigatório (máx. 160 caracteres)." });
      }
    } else if (type === "text") {
      const content = typeof row.content === "string" ? row.content : "";
      if (!content.trim() || content.length > 10_000) {
        issues.push({
          index,
          message: "O bloco de texto é obrigatório (máx. 10 000 caracteres).",
        });
      }
    } else if (type === "image") {
      const imageUrl = typeof row.imageUrl === "string" ? row.imageUrl.trim() : "";
      const alt = typeof row.alt === "string" ? row.alt.trim() : "";
      const caption = optionalTrimmedString(row.caption);
      if (!isSafeImageUrl(imageUrl)) {
        issues.push({
          index,
          message: "A imagem tem de ser um caminho /media/… ou um endereço https válido.",
        });
      }
      if (!alt || alt.length > 200) {
        issues.push({
          index,
          message: "A descrição da imagem é obrigatória (máx. 200 caracteres).",
        });
      }
      if (caption === null || (caption !== undefined && caption.length > 300)) {
        issues.push({ index, message: "A legenda da imagem é inválida (máx. 300 caracteres)." });
      }
    } else if (type === "callout") {
      const title = optionalTrimmedString(row.title);
      const text = typeof row.text === "string" ? row.text.trim() : "";
      const buttonText = optionalTrimmedString(row.buttonText);
      const buttonHref =
        row.buttonHref === undefined || row.buttonHref === null || row.buttonHref === ""
          ? undefined
          : typeof row.buttonHref === "string"
            ? row.buttonHref.trim()
            : null;
      if (title === null || (title !== undefined && title.length > 160)) {
        issues.push({ index, message: "O título do destaque é inválido (máx. 160 caracteres)." });
      }
      if (!text || text.length > 1_500) {
        issues.push({
          index,
          message: "O texto do destaque é obrigatório (máx. 1 500 caracteres).",
        });
      }
      validatePairedButton(issues, index, buttonText, buttonHref, "do destaque");
    } else if (type === "split") {
      const imagePosition = row.imagePosition;
      const title = optionalTrimmedString(row.title);
      const content = typeof row.content === "string" ? row.content : "";
      const imageUrl = typeof row.imageUrl === "string" ? row.imageUrl.trim() : "";
      const alt = typeof row.alt === "string" ? row.alt.trim() : "";
      const buttonText = optionalTrimmedString(row.buttonText);
      const buttonHref =
        row.buttonHref === undefined || row.buttonHref === null || row.buttonHref === ""
          ? undefined
          : typeof row.buttonHref === "string"
            ? row.buttonHref.trim()
            : null;
      if (imagePosition !== "left" && imagePosition !== "right") {
        issues.push({
          index,
          message: "A posição da imagem tem de ser «esquerda» ou «direita».",
        });
      }
      if (title === null || (title !== undefined && title.length > 160)) {
        issues.push({
          index,
          message: "O título do bloco texto e imagem é inválido (máx. 160 caracteres).",
        });
      }
      if (!content.trim() || content.length > 6_000) {
        issues.push({
          index,
          message: "O texto do bloco texto e imagem é obrigatório (máx. 6 000 caracteres).",
        });
      }
      if (!isSafeImageUrl(imageUrl)) {
        issues.push({
          index,
          message: "A imagem do bloco texto e imagem é inválida.",
        });
      }
      if (!alt || alt.length > 200) {
        issues.push({
          index,
          message: "A descrição da imagem é obrigatória (máx. 200 caracteres).",
        });
      }
      validatePairedButton(issues, index, buttonText, buttonHref, "do bloco texto e imagem");
    } else if (type === "gallery") {
      const columns = row.columns;
      if (columns !== 2 && columns !== 3) {
        issues.push({ index, message: "A galeria tem de ter 2 ou 3 colunas." });
      }
      if (!Array.isArray(row.items) || row.items.length < 1 || row.items.length > 12) {
        issues.push({
          index,
          message: "A galeria precisa de 1 a 12 imagens.",
        });
      } else {
        const itemIds = new Set<string>();
        for (const item of row.items) {
          if (!item || typeof item !== "object") {
            issues.push({ index, message: "Há uma imagem inválida na galeria." });
            continue;
          }
          const entry = item as Record<string, unknown>;
          const itemId = typeof entry.id === "string" ? entry.id.trim() : "";
          const imageUrl = typeof entry.imageUrl === "string" ? entry.imageUrl.trim() : "";
          const alt = typeof entry.alt === "string" ? entry.alt.trim() : "";
          const caption = optionalTrimmedString(entry.caption);
          if (!itemId || itemId.length > 80 || itemIds.has(itemId)) {
            issues.push({ index, message: "Cada imagem da galeria precisa de um identificador único." });
          } else {
            itemIds.add(itemId);
          }
          if (!isSafeImageUrl(imageUrl)) {
            issues.push({ index, message: "Há uma imagem inválida na galeria." });
          }
          if (!alt || alt.length > 200) {
            issues.push({
              index,
              message: "A descrição de cada imagem da galeria é obrigatória (máx. 200).",
            });
          }
          if (caption === null || (caption !== undefined && caption.length > 300)) {
            issues.push({ index, message: "Há uma legenda inválida na galeria (máx. 300)." });
          }
        }
      }
    } else if (type === "faq") {
      const title = optionalTrimmedString(row.title);
      if (title === null || (title !== undefined && title.length > 160)) {
        issues.push({
          index,
          message: "O título das perguntas frequentes é inválido (máx. 160 caracteres).",
        });
      }
      if (!Array.isArray(row.items) || row.items.length < 1 || row.items.length > 20) {
        issues.push({
          index,
          message: "As perguntas frequentes precisam de 1 a 20 perguntas.",
        });
      } else {
        const itemIds = new Set<string>();
        for (const item of row.items) {
          if (!item || typeof item !== "object") {
            issues.push({ index, message: "Há uma pergunta inválida." });
            continue;
          }
          const entry = item as Record<string, unknown>;
          const itemId = typeof entry.id === "string" ? entry.id.trim() : "";
          const question = typeof entry.question === "string" ? entry.question.trim() : "";
          const answer = typeof entry.answer === "string" ? entry.answer.trim() : "";
          if (!itemId || itemId.length > 80 || itemIds.has(itemId)) {
            issues.push({
              index,
              message: "Cada pergunta precisa de um identificador único.",
            });
          } else {
            itemIds.add(itemId);
          }
          if (!question || question.length > 240) {
            issues.push({
              index,
              message: "A pergunta é obrigatória (máx. 240 caracteres).",
            });
          }
          if (!answer || answer.length > 3_000) {
            issues.push({
              index,
              message: "A resposta é obrigatória (máx. 3 000 caracteres).",
            });
          }
        }
      }
    } else if (type === "stats") {
      const title = optionalTrimmedString(row.title);
      if (title === null || (title !== undefined && title.length > 160)) {
        issues.push({
          index,
          message: "O título dos números é inválido (máx. 160 caracteres).",
        });
      }
      if (!Array.isArray(row.items) || row.items.length < 1 || row.items.length > 6) {
        issues.push({
          index,
          message: "Os números precisam de 1 a 6 cartões.",
        });
      } else {
        const itemIds = new Set<string>();
        for (const item of row.items) {
          if (!item || typeof item !== "object") {
            issues.push({ index, message: "Há um cartão de número inválido." });
            continue;
          }
          const entry = item as Record<string, unknown>;
          const itemId = typeof entry.id === "string" ? entry.id.trim() : "";
          const value = typeof entry.value === "string" ? entry.value.trim() : "";
          const caption = typeof entry.caption === "string" ? entry.caption.trim() : "";
          const note = optionalTrimmedString(entry.note);
          if (!itemId || itemId.length > 80 || itemIds.has(itemId)) {
            issues.push({
              index,
              message: "Cada cartão de número precisa de um identificador único.",
            });
          } else {
            itemIds.add(itemId);
          }
          if (!value || value.length > 40) {
            issues.push({
              index,
              message: "O valor do número é obrigatório (máx. 40 caracteres).",
            });
          }
          if (!caption || caption.length > 100) {
            issues.push({
              index,
              message: "A descrição curta do número é obrigatória (máx. 100 caracteres).",
            });
          }
          if (note === null || (note !== undefined && note.length > 160)) {
            issues.push({
              index,
              message: "A nota do número é inválida (máx. 160 caracteres).",
            });
          }
        }
      }
    } else {
      issues.push({ index, message: "Tipo de bloco desconhecido." });
    }
  }

  return issues;
}

function normalizeOptional(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

/** Normalize a validated blocks array into a typed PageBlock[]. */
export function normalizePageBlocks(blocks: unknown): PageBlock[] {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((raw) => {
    const row = raw as Record<string, unknown>;
    const id = String(row.id).trim();
    if (row.type === "heading") {
      return {
        id,
        type: "heading",
        level: row.level === 3 ? 3 : 2,
        text: String(row.text).trim().slice(0, 160),
      };
    }
    if (row.type === "text") {
      return {
        id,
        type: "text",
        content: String(row.content).slice(0, 10_000),
      };
    }
    if (row.type === "image") {
      const caption = normalizeOptional(row.caption, 300);
      return {
        id,
        type: "image",
        imageUrl: String(row.imageUrl).trim().slice(0, 500),
        alt: String(row.alt).trim().slice(0, 200),
        ...(caption ? { caption } : {}),
      };
    }
    if (row.type === "split") {
      const title = normalizeOptional(row.title, 160);
      const buttonText = normalizeOptional(row.buttonText, 80);
      const buttonHref = normalizeOptional(row.buttonHref, 300);
      return {
        id,
        type: "split",
        imagePosition: row.imagePosition === "right" ? "right" : "left",
        content: String(row.content).slice(0, 6_000),
        imageUrl: String(row.imageUrl).trim().slice(0, 500),
        alt: String(row.alt).trim().slice(0, 200),
        ...(title ? { title } : {}),
        ...(buttonText ? { buttonText } : {}),
        ...(buttonHref ? { buttonHref } : {}),
      };
    }
    if (row.type === "gallery") {
      const items = Array.isArray(row.items)
        ? row.items.map((item) => {
            const entry = item as Record<string, unknown>;
            const caption = normalizeOptional(entry.caption, 300);
            return {
              id: String(entry.id).trim(),
              imageUrl: String(entry.imageUrl).trim().slice(0, 500),
              alt: String(entry.alt).trim().slice(0, 200),
              ...(caption ? { caption } : {}),
            };
          })
        : [];
      return {
        id,
        type: "gallery",
        columns: row.columns === 3 ? 3 : 2,
        items,
      };
    }
    if (row.type === "faq") {
      const title = normalizeOptional(row.title, 160);
      const items = Array.isArray(row.items)
        ? row.items.map((item) => {
            const entry = item as Record<string, unknown>;
            return {
              id: String(entry.id).trim(),
              question: String(entry.question).trim().slice(0, 240),
              answer: String(entry.answer).trim().slice(0, 3_000),
            };
          })
        : [];
      return {
        id,
        type: "faq",
        items,
        ...(title ? { title } : {}),
      };
    }
    if (row.type === "stats") {
      const title = normalizeOptional(row.title, 160);
      const items = Array.isArray(row.items)
        ? row.items.map((item) => {
            const entry = item as Record<string, unknown>;
            const note = normalizeOptional(entry.note, 160);
            return {
              id: String(entry.id).trim(),
              value: String(entry.value).trim().slice(0, 40),
              caption: String(entry.caption).trim().slice(0, 100),
              ...(note ? { note } : {}),
            };
          })
        : [];
      return {
        id,
        type: "stats",
        items,
        ...(title ? { title } : {}),
      };
    }
    const title = normalizeOptional(row.title, 160);
    const buttonText = normalizeOptional(row.buttonText, 80);
    const buttonHref = normalizeOptional(row.buttonHref, 300);
    return {
      id,
      type: "callout",
      text: String(row.text).trim().slice(0, 1_500),
      ...(title ? { title } : {}),
      ...(buttonText ? { buttonText } : {}),
      ...(buttonHref ? { buttonHref } : {}),
    };
  });
}

/** Compact deterministic id token for translation field keys (alphanumeric, max 12). */
export function shortBlockToken(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9]/g, "");
  if (cleaned.length >= 8) return cleaned.slice(0, 12);
  // Fallback: pad with a stable hash of the original id so uniqueness is preserved.
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return `${cleaned || "x"}${hash.toString(36)}`.slice(0, 12);
}

export const CUSTOM_PAGE_BLOCK_FIELD_PATTERN =
  /^b:[a-zA-Z0-9_-]+:[a-zA-Z0-9_:-]+$/;

export function isCustomPageBlockFieldKey(field: string): boolean {
  return (
    typeof field === "string" &&
    field.length > 0 &&
    field.length <= CUSTOM_PAGE_BLOCK_FIELD_MAX &&
    CUSTOM_PAGE_BLOCK_FIELD_PATTERN.test(field)
  );
}

export type CustomPageBlockFieldSlot = {
  field: string;
  labelPt: string;
  pt: string;
  longText?: boolean;
  apply: (targetBlocks: PageBlock[], translated: string) => void;
};

function pushSlot(
  out: CustomPageBlockFieldSlot[],
  seen: Set<string>,
  slot: CustomPageBlockFieldSlot,
) {
  if (!slot.pt.trim()) return;
  if (slot.field.length > CUSTOM_PAGE_BLOCK_FIELD_MAX) {
    throw new Error(`Chave de tradução demasiado longa: ${slot.field}`);
  }
  if (seen.has(slot.field)) {
    throw new Error(`Chave de tradução duplicada: ${slot.field}`);
  }
  seen.add(slot.field);
  out.push(slot);
}

function findBlock(blocks: PageBlock[], blockId: string): PageBlock | undefined {
  return blocks.find((block) => block.id === blockId);
}

/**
 * Ordered list of non-empty block text fields for ContentTranslation.
 * Keys are always <= 60 chars: `b:<shortId>:<prop>` or `b:<shortId>:<shortItemId>:<prop>`.
 */
export function extractCustomPageBlockFields(blocks: PageBlock[]): CustomPageBlockFieldSlot[] {
  const out: CustomPageBlockFieldSlot[] = [];
  const seen = new Set<string>();
  const usedShort = new Map<string, string>();

  const shortOf = (id: string) => {
    const existing = usedShort.get(id);
    if (existing) return existing;
    let token = shortBlockToken(id);
    let n = 0;
    while ([...usedShort.values()].includes(token)) {
      n += 1;
      token = `${shortBlockToken(id).slice(0, 10)}${n}`.slice(0, 12);
    }
    usedShort.set(id, token);
    return token;
  };

  blocks.forEach((block, blockIndex) => {
    const n = blockIndex + 1;
    const bid = shortOf(block.id);
    const blockId = block.id;

    if (block.type === "heading") {
      pushSlot(out, seen, {
        field: `b:${bid}:text`,
        labelPt: `Bloco ${n} (Título)`,
        pt: block.text,
        apply: (target, translated) => {
          const row = findBlock(target, blockId);
          if (row?.type === "heading") row.text = translated;
        },
      });
    } else if (block.type === "text") {
      pushSlot(out, seen, {
        field: `b:${bid}:content`,
        labelPt: `Bloco ${n} (Texto)`,
        pt: block.content,
        longText: true,
        apply: (target, translated) => {
          const row = findBlock(target, blockId);
          if (row?.type === "text") row.content = translated;
        },
      });
    } else if (block.type === "image") {
      pushSlot(out, seen, {
        field: `b:${bid}:alt`,
        labelPt: `Bloco ${n} (Imagem — descrição)`,
        pt: block.alt,
        apply: (target, translated) => {
          const row = findBlock(target, blockId);
          if (row?.type === "image") row.alt = translated;
        },
      });
      if (block.caption?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:caption`,
          labelPt: `Bloco ${n} (Imagem — legenda)`,
          pt: block.caption,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "image") row.caption = translated;
          },
        });
      }
    } else if (block.type === "callout") {
      if (block.title?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:title`,
          labelPt: `Bloco ${n} (Destaque — título)`,
          pt: block.title,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "callout") row.title = translated;
          },
        });
      }
      pushSlot(out, seen, {
        field: `b:${bid}:text`,
        labelPt: `Bloco ${n} (Destaque — texto)`,
        pt: block.text,
        longText: true,
        apply: (target, translated) => {
          const row = findBlock(target, blockId);
          if (row?.type === "callout") row.text = translated;
        },
      });
      if (block.buttonText?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:buttonText`,
          labelPt: `Bloco ${n} (Destaque — botão)`,
          pt: block.buttonText,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "callout") row.buttonText = translated;
          },
        });
      }
    } else if (block.type === "split") {
      if (block.title?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:title`,
          labelPt: `Bloco ${n} (Texto e imagem — título)`,
          pt: block.title,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "split") row.title = translated;
          },
        });
      }
      pushSlot(out, seen, {
        field: `b:${bid}:content`,
        labelPt: `Bloco ${n} (Texto e imagem — texto)`,
        pt: block.content,
        longText: true,
        apply: (target, translated) => {
          const row = findBlock(target, blockId);
          if (row?.type === "split") row.content = translated;
        },
      });
      pushSlot(out, seen, {
        field: `b:${bid}:alt`,
        labelPt: `Bloco ${n} (Texto e imagem — descrição)`,
        pt: block.alt,
        apply: (target, translated) => {
          const row = findBlock(target, blockId);
          if (row?.type === "split") row.alt = translated;
        },
      });
      if (block.buttonText?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:buttonText`,
          labelPt: `Bloco ${n} (Texto e imagem — botão)`,
          pt: block.buttonText,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "split") row.buttonText = translated;
          },
        });
      }
    } else if (block.type === "gallery") {
      block.items.forEach((item, itemIndex) => {
        const iid = shortOf(item.id);
        const itemId = item.id;
        const itemN = itemIndex + 1;
        pushSlot(out, seen, {
          field: `b:${bid}:${iid}:alt`,
          labelPt: `Bloco ${n} (Galeria — descrição ${itemN})`,
          pt: item.alt,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type !== "gallery") return;
            const entry = row.items.find((x) => x.id === itemId);
            if (entry) entry.alt = translated;
          },
        });
        if (item.caption?.trim()) {
          pushSlot(out, seen, {
            field: `b:${bid}:${iid}:caption`,
            labelPt: `Bloco ${n} (Galeria — legenda ${itemN})`,
            pt: item.caption,
            apply: (target, translated) => {
              const row = findBlock(target, blockId);
              if (row?.type !== "gallery") return;
              const entry = row.items.find((x) => x.id === itemId);
              if (entry) entry.caption = translated;
            },
          });
        }
      });
    } else if (block.type === "faq") {
      if (block.title?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:title`,
          labelPt: `Bloco ${n} (Perguntas — título)`,
          pt: block.title,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "faq") row.title = translated;
          },
        });
      }
      block.items.forEach((item, itemIndex) => {
        const iid = shortOf(item.id);
        const itemId = item.id;
        const itemN = itemIndex + 1;
        pushSlot(out, seen, {
          field: `b:${bid}:${iid}:question`,
          labelPt: `Bloco ${n} (Perguntas — pergunta ${itemN})`,
          pt: item.question,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type !== "faq") return;
            const entry = row.items.find((x) => x.id === itemId);
            if (entry) entry.question = translated;
          },
        });
        pushSlot(out, seen, {
          field: `b:${bid}:${iid}:answer`,
          labelPt: `Bloco ${n} (Perguntas — resposta ${itemN})`,
          pt: item.answer,
          longText: true,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type !== "faq") return;
            const entry = row.items.find((x) => x.id === itemId);
            if (entry) entry.answer = translated;
          },
        });
      });
    } else if (block.type === "stats") {
      if (block.title?.trim()) {
        pushSlot(out, seen, {
          field: `b:${bid}:title`,
          labelPt: `Bloco ${n} (Números — título)`,
          pt: block.title,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type === "stats") row.title = translated;
          },
        });
      }
      block.items.forEach((item, itemIndex) => {
        const iid = shortOf(item.id);
        const itemId = item.id;
        const itemN = itemIndex + 1;
        pushSlot(out, seen, {
          field: `b:${bid}:${iid}:caption`,
          labelPt: `Bloco ${n} (Números — descrição ${itemN})`,
          pt: item.caption,
          apply: (target, translated) => {
            const row = findBlock(target, blockId);
            if (row?.type !== "stats") return;
            const entry = row.items.find((x) => x.id === itemId);
            if (entry) entry.caption = translated;
          },
        });
        if (item.note?.trim()) {
          pushSlot(out, seen, {
            field: `b:${bid}:${iid}:note`,
            labelPt: `Bloco ${n} (Números — nota ${itemN})`,
            pt: item.note,
            apply: (target, translated) => {
              const row = findBlock(target, blockId);
              if (row?.type !== "stats") return;
              const entry = row.items.find((x) => x.id === itemId);
              if (entry) entry.note = translated;
            },
          });
        }
      });
    }
  });

  return out;
}

/** Apply a translated value onto a clone of blocks for the given field key. */
export function applyCustomPageBlockTranslation(
  blocks: PageBlock[],
  field: string,
  translated: string,
): PageBlock[] {
  const slots = extractCustomPageBlockFields(blocks);
  const slot = slots.find((entry) => entry.field === field);
  if (!slot) return blocks;
  const clone = structuredClone(blocks) as PageBlock[];
  slot.apply(clone, translated);
  return clone;
}
