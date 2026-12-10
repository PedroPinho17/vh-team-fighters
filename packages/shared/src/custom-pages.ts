import { SLUG_PATTERN } from "./form-helpers";
import { isSafeHref } from "./safe-href";

export type CustomPageStatus = "DRAFT" | "PUBLISHED";

export const CUSTOM_PAGE_STATUSES = ["DRAFT", "PUBLISHED"] as const;

export const CUSTOM_PAGE_BLOCK_LIMIT = 30;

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

export type PageBlock = HeadingBlock | TextBlock | ImageBlock | CalloutBlock;

export const PAGE_BLOCK_TYPES = ["heading", "text", "image", "callout"] as const;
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
      const caption =
        row.caption === undefined || row.caption === null
          ? undefined
          : typeof row.caption === "string"
            ? row.caption.trim()
            : null;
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
      const title =
        row.title === undefined || row.title === null
          ? undefined
          : typeof row.title === "string"
            ? row.title.trim()
            : null;
      const text = typeof row.text === "string" ? row.text.trim() : "";
      const buttonText =
        row.buttonText === undefined || row.buttonText === null
          ? undefined
          : typeof row.buttonText === "string"
            ? row.buttonText.trim()
            : null;
      const buttonHref =
        row.buttonHref === undefined || row.buttonHref === null || row.buttonHref === ""
          ? undefined
          : typeof row.buttonHref === "string"
            ? row.buttonHref.trim()
            : null;
      if (title === null || (title !== undefined && (title.length === 0 || title.length > 160))) {
        issues.push({ index, message: "O título do destaque é inválido (máx. 160 caracteres)." });
      }
      if (!text || text.length > 1_500) {
        issues.push({
          index,
          message: "O texto do destaque é obrigatório (máx. 1 500 caracteres).",
        });
      }
      if (
        buttonText === null ||
        (buttonText !== undefined && (buttonText.length === 0 || buttonText.length > 80))
      ) {
        issues.push({
          index,
          message: "O texto do botão do destaque é inválido (máx. 80 caracteres).",
        });
      }
      if (buttonHref === null || (typeof buttonHref === "string" && !isSafeHref(buttonHref))) {
        issues.push({
          index,
          message: "A ligação do botão do destaque é inválida.",
        });
      }
      if ((buttonText && !buttonHref) || (!buttonText && buttonHref)) {
        issues.push({
          index,
          message: "O botão do destaque precisa do texto e da ligação em conjunto.",
        });
      }
      if (typeof buttonHref === "string" && buttonHref.length > 300) {
        issues.push({
          index,
          message: "A ligação do botão do destaque é demasiado longa (máx. 300 caracteres).",
        });
      }
    } else {
      issues.push({ index, message: "Tipo de bloco desconhecido." });
    }
  }

  return issues;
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
      const caption =
        typeof row.caption === "string" && row.caption.trim()
          ? row.caption.trim().slice(0, 300)
          : undefined;
      return {
        id,
        type: "image",
        imageUrl: String(row.imageUrl).trim().slice(0, 500),
        alt: String(row.alt).trim().slice(0, 200),
        ...(caption ? { caption } : {}),
      };
    }
    const title =
      typeof row.title === "string" && row.title.trim()
        ? row.title.trim().slice(0, 160)
        : undefined;
    const buttonText =
      typeof row.buttonText === "string" && row.buttonText.trim()
        ? row.buttonText.trim().slice(0, 80)
        : undefined;
    const buttonHref =
      typeof row.buttonHref === "string" && row.buttonHref.trim()
        ? row.buttonHref.trim().slice(0, 300)
        : undefined;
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
