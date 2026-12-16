import {
  TRANSLATABLE_FIELDS,
  extractCustomPageBlockFields,
  isListField,
  joinListValue,
  pageEntityRef,
  splitListValue,
  type ContentEntityType,
  type PageBlock,
} from "@vh/shared";

/** One translatable text found in a public payload, tied to the entity it belongs to. */
export type ContentSlot = {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  /** Portuguese source text (lists are joined by a newline). */
  pt: string;
  write: (translated: string) => void;
};

/** node → keys already handled by content slots (the legacy walker must skip them). */
export type CoveredKeys = WeakMap<object, Set<string>>;

export type CollectedSlots = { slots: ContentSlot[]; covered: CoveredKeys };

type Row = Record<string, unknown>;

function isRow(value: unknown): value is Row {
  return !!value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}

function rowsOf(value: unknown): Row[] {
  if (Array.isArray(value)) return value.filter(isRow);
  return isRow(value) ? [value] : [];
}

function collectEntity(
  out: CollectedSlots,
  node: Row,
  entityType: ContentEntityType,
  entityId: unknown,
) {
  if (typeof entityId !== "string" || !entityId) return;
  const covered = out.covered.get(node) ?? new Set<string>();
  out.covered.set(node, covered);
  for (const field of TRANSLATABLE_FIELDS[entityType]) {
    if (!(field in node)) continue;
    const value = node[field];
    if (isListField(entityType, field)) {
      if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) continue;
      covered.add(field);
      const pt = joinListValue(value as string[]);
      if (!pt) continue;
      out.slots.push({
        entityType,
        entityId,
        field,
        pt,
        write: (text) => {
          node[field] = splitListValue(text);
        },
      });
      continue;
    }
    if (typeof value !== "string") continue;
    covered.add(field);
    if (!value.trim()) continue;
    out.slots.push({
      entityType,
      entityId,
      field,
      pt: value,
      write: (text) => {
        node[field] = text;
      },
    });
  }

  if (entityType === "custom_page") {
    collectCustomPageBlockSlots(out, node, entityId);
  }
}

/** Block text fields live inside jsonb `blocks`; apply writes mutate that array in place. */
function collectCustomPageBlockSlots(out: CollectedSlots, node: Row, entityId: string) {
  const raw = node.blocks;
  if (!Array.isArray(raw)) return;
  const blocks = raw as PageBlock[];
  const covered = out.covered.get(node) ?? new Set<string>();
  out.covered.set(node, covered);
  covered.add("blocks");

  for (const slot of extractCustomPageBlockFields(blocks)) {
    out.slots.push({
      entityType: "custom_page",
      entityId,
      field: slot.field,
      pt: slot.pt,
      write: (text) => {
        slot.apply(blocks, text);
      },
    });
  }
}

function collectAll(out: CollectedSlots, value: unknown, entityType: ContentEntityType) {
  for (const row of rowsOf(value)) collectEntity(out, row, entityType, row.id);
}

/** Menu items nest their children, so the walk is recursive. */
function collectNav(out: CollectedSlots, value: unknown, depth = 0) {
  if (depth > 8) return;
  for (const row of rowsOf(value)) {
    collectEntity(out, row, "nav_item", row.id);
    collectNav(out, row.children, depth + 1);
  }
}

/**
 * Walks a public CMS payload and returns every translatable text with its entity
 * reference, so stored translations (manual or DeepL) can be applied per entity.
 *
 * Routes without an entity mapping (schedule) return nothing and stay on the legacy
 * text-based path. Contact data, sponsors and modules are never translated.
 */
export function collectContentSlots(path: string, payload: unknown): CollectedSlots {
  const out: CollectedSlots = { slots: [], covered: new WeakMap() };
  const pathname = path.split("?")[0];
  if (!isRow(payload) && !Array.isArray(payload)) return out;

  if (pathname === "/api/public/home") {
    collectAll(out, payload, "site_home");
  } else if (pathname === "/api/public/site-content" && isRow(payload)) {
    collectAll(out, payload.settings, "site_settings");
    if (isRow(payload.pages)) {
      for (const page of Object.values(payload.pages)) {
        if (!isRow(page) || typeof page.id !== "string" || typeof page.key !== "string") continue;
        const ref = pageEntityRef({ id: page.id, key: page.key });
        collectEntity(out, page, ref.entityType, ref.entityId);
      }
    }
    collectAll(out, payload.modalities, "modality");
    collectAll(out, payload.faq, "faq_item");
  } else if (pathname === "/api/public/people") {
    collectAll(out, payload, "person");
    for (const row of rowsOf(payload)) {
      collectAll(out, row.milestones, "person_milestone");
      collectAll(out, row.credentials, "person_credential");
    }
  } else if (pathname === "/api/public/events" || pathname.startsWith("/api/public/events/")) {
    collectAll(out, payload, "event");
  } else if (pathname === "/api/public/posts" || pathname.startsWith("/api/public/posts/")) {
    collectAll(out, payload, "post");
  } else if (pathname === "/api/public/associacao" && isRow(payload)) {
    collectAll(out, payload.posts, "association_post");
  } else if (pathname === "/api/public/plans") {
    collectAll(out, payload, "plan");
  } else if (pathname === "/api/public/gallery") {
    collectAll(out, payload, "gallery_item");
    // Each photo carries its album ({ id, slug, name }); the name is translated by album id.
    for (const row of rowsOf(payload)) {
      if (isRow(row.album)) collectEntity(out, row.album, "gallery_album", row.album.id);
    }
  } else if (pathname === "/api/public/history" && isRow(payload)) {
    if (isRow(payload.page)) {
      collectEntity(out, payload.page, "history_page", "historia");
    }
    collectAll(out, payload.milestones, "history_milestone");
    // «Quem lidera o clube» copy lives on SiteSettings and is translated by its id.
    collectAll(out, payload.leadership, "site_settings");
  } else if (pathname === "/api/public/nav") {
    collectNav(out, payload);
  } else if (
    pathname === "/api/public/custom-pages" ||
    pathname.startsWith("/api/public/custom-pages/")
  ) {
    collectAll(out, payload, "custom_page");
  }
  return out;
}
