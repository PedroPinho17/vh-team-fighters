import { describe, expect, it } from "vitest";
import {
  HISTORY_PAGE_KEY,
  TRANSLATABLE_FIELDS,
  isListField,
  ptFieldText,
  translatableEntityTypes,
  type ContentEntityType,
} from "@vh/shared";
import { hashSourceText } from "./content-hash";
import { collectContentSlots } from "./public-entity-map";

/**
 * The admin side (ContentTranslationsService) and the public side (ContentTranslationResolver)
 * must derive the very same hash from the same Portuguese text, otherwise every translation
 * would show up as "desatualizada" or be retranslated on each request. Both go through
 * ptFieldText / joinListValue + hashSourceText; this pins that for every registry type.
 */

/** Public payload that contains `row` the way the real endpoint returns it. */
function publicPayload(type: ContentEntityType, row: Record<string, unknown>) {
  switch (type) {
    case "site_home":
      return { path: "/api/public/home", payload: row };
    case "site_settings":
      return { path: "/api/public/site-content", payload: { settings: row } };
    case "page_content":
      return { path: "/api/public/site-content", payload: { pages: { sobre: row } } };
    case "modality":
      return { path: "/api/public/site-content", payload: { modalities: [row] } };
    case "faq_item":
      return { path: "/api/public/site-content", payload: { faq: [row] } };
    case "person":
      return { path: "/api/public/people", payload: [row] };
    case "person_milestone":
      return {
        path: "/api/public/people",
        payload: [{ id: "person-host", bio: "x", milestones: [row] }],
      };
    case "person_credential":
      return {
        path: "/api/public/people",
        payload: [{ id: "person-host", bio: "x", credentials: [row] }],
      };
    case "event":
      return { path: "/api/public/events", payload: [row] };
    case "post":
      return { path: "/api/public/posts", payload: [row] };
    case "plan":
      return { path: "/api/public/plans", payload: [row] };
    case "gallery_item":
      return { path: "/api/public/gallery", payload: [row] };
    case "gallery_album":
      return { path: "/api/public/gallery", payload: [{ id: "photo-host", imageKey: "k", album: row }] };
    case "association_post":
      return { path: "/api/public/associacao", payload: { posts: [row] } };
    case "history_milestone":
      return { path: "/api/public/history", payload: { milestones: [row] } };
    case "history_page":
      return { path: "/api/public/history", payload: { page: row } };
    case "nav_item":
      return { path: "/api/public/nav", payload: [{ ...row, children: [] }] };
    case "custom_page":
      return { path: `/api/public/custom-pages/${row.slug ?? "pagina"}`, payload: row };
    default:
      throw new Error(`no public payload for ${type}`);
  }
}

/** Decomposed accents and stray spaces: the hash must ignore both. */
const messy = (field: string) => `  Treino de ${field} — Campeã  `.normalize("NFD");

function rowFor(type: ContentEntityType): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: `${type}-1`,
    ...(type === "history_page" ? { key: HISTORY_PAGE_KEY } : {}),
    ...(type === "page_content" ? { key: "sobre" } : {}),
  };
  for (const field of TRANSLATABLE_FIELDS[type]) {
    row[field] = isListField(type, field)
      ? [messy("um"), "  ", messy("dois")]
      : messy(field);
  }
  return row;
}

describe("one hash for the admin and the public side", () => {
  const types = translatableEntityTypes();

  it("covers every translatable entity type of the registry", () => {
    expect(types.length).toBeGreaterThanOrEqual(13);
  });

  it.each(types)("%s: every field hashes the same on both sides", (type) => {
    const row = rowFor(type);
    const { path, payload } = publicPayload(type, row);
    const { slots } = collectContentSlots(path, structuredClone(payload));

    const ofType = slots.filter((slot) => slot.entityType === type);
    expect(ofType.map((slot) => slot.field).sort()).toEqual([...TRANSLATABLE_FIELDS[type]].sort());

    for (const slot of ofType) {
      const adminHash = hashSourceText(ptFieldText(row[slot.field]));
      expect(hashSourceText(slot.pt)).toBe(adminHash);
    }
  });

  it("list fields (a person's titles) are joined one per line and ignore blank items", () => {
    const row = { id: "a", bio: "B", titles: ["Campeã nacional", "  ", "Faixa preta"] };
    const { slots } = collectContentSlots("/api/public/people", [row]);
    const titles = slots.find((slot) => slot.field === "titles");
    expect(titles?.pt).toBe("Campeã nacional\nFaixa preta");
    expect(hashSourceText(titles?.pt ?? "")).toBe(hashSourceText(ptFieldText(row.titles)));
  });

  it("the hash is stable under NFC/NFD and surrounding whitespace, and changes with the text", () => {
    expect(hashSourceText("  Campeã ")).toBe(hashSourceText("Campeã".normalize("NFD")));
    expect(hashSourceText("Campeã")).not.toBe(hashSourceText("Campeao"));
    expect(hashSourceText("")).toMatch(/^[0-9a-f]{64}$/);
  });
});
