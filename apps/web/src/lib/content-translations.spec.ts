import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATABLE_FIELDS } from "@vh/shared";
import { ADMIN_AREA_TAGS, SITE_TAGS } from "@/lib/cache-tags";
import {
  AREA_FILTER_OPTIONS,
  CONFIRM_OVERWRITE_MANUAL,
  DEEPL_UNAVAILABLE_HINT,
  FIELD_LABELS_PT,
  OVERVIEW_PAGE_SIZE,
  RESET_NOT_REGENERATED_MESSAGE,
  SAVE_PT_FIRST_HINT,
  STATUS_FILTER_OPTIONS,
  anyDirty,
  attentionCount,
  combinedDirty,
  editHrefForEntity,
  fetchTranslationsOverview,
  fieldActionState,
  fieldLabel,
  findItem,
  generateSummary,
  generateTranslations,
  hasUnsavedDrafts,
  isDraftDirty,
  nextTabLocale,
  overviewPageInfo,
  resetTranslation,
  statusBadge,
  statusLabelLower,
  tabValue,
  translationPanelId,
  translationTabId,
  translationTagsForEntity,
  type TranslationItem,
} from "@/lib/content-translations";

const { adminFetch } = vi.hoisted(() => ({ adminFetch: vi.fn() }));
vi.mock("@/lib/admin-api", () => ({ adminFetch }));

function item(partial: Partial<TranslationItem> = {}): TranslationItem {
  return {
    entityType: "post",
    entityId: "p1",
    field: "title",
    locale: "en",
    value: "Boxing",
    source: "deepl",
    status: "deepl",
    sourceHash: "h",
    updatedAt: null,
    updatedBy: null,
    ...partial,
  };
}

const base = { ptValue: "Boxe", deeplConfigured: true, busy: false, disabled: false };

describe("statusBadge", () => {
  it("uses the pt-PT copy of the brief", () => {
    expect(statusBadge("deepl").label).toBe("Automática");
    expect(statusBadge("manual").label).toBe("Manual");
    expect(statusBadge("stale").label).toBe("Desatualizada");
    expect(statusBadge("missing").label).toBe("Em falta");
    expect(statusLabelLower("missing")).toBe("em falta");
  });

  it("gives every status its own colours", () => {
    const classes = (["missing", "deepl", "manual", "stale"] as const).map((s) => statusBadge(s).className);
    expect(new Set(classes).size).toBe(4);
  });

  it("filter options cover all four statuses", () => {
    expect(STATUS_FILTER_OPTIONS.map((o) => o.value).sort()).toEqual(["deepl", "manual", "missing", "stale"]);
    expect(AREA_FILTER_OPTIONS.length).toBeGreaterThanOrEqual(10);
  });
});

describe("fieldActionState", () => {
  it("allows generating when DeepL is configured and there is Portuguese text", () => {
    const state = fieldActionState({ ...base, item: undefined, draft: undefined });
    expect(state).toMatchObject({ canGenerate: true, canSave: false, canReset: false, hint: null });
  });

  it("disables DeepL with a hint when it is not configured, but still allows a manual save", () => {
    const state = fieldActionState({
      ...base,
      deeplConfigured: false,
      item: undefined,
      draft: "Boxing",
    });
    expect(state.canGenerate).toBe(false);
    expect(state.canSave).toBe(true);
    expect(state.hint).toBe(DEEPL_UNAVAILABLE_HINT);
  });

  it("needs Portuguese text before anything can be translated", () => {
    const state = fieldActionState({ ...base, ptValue: "  ", item: undefined, draft: "x" });
    expect(state).toMatchObject({ canGenerate: false, canSave: false, hint: SAVE_PT_FIRST_HINT });
  });

  it("saving needs a changed, non-empty draft", () => {
    const stored = item({ value: "Boxing" });
    expect(fieldActionState({ ...base, item: stored, draft: undefined }).canSave).toBe(false);
    expect(fieldActionState({ ...base, item: stored, draft: "Boxing" }).canSave).toBe(false);
    expect(fieldActionState({ ...base, item: stored, draft: "Kickboxing" }).canSave).toBe(true);
    expect(fieldActionState({ ...base, item: stored, draft: "   " }).canSave).toBe(false);
  });

  it("«Repor automática» only exists for manual overrides", () => {
    expect(fieldActionState({ ...base, item: item({ source: "deepl" }), draft: undefined }).canReset).toBe(false);
    expect(
      fieldActionState({ ...base, item: item({ source: "manual", status: "manual" }), draft: undefined }).canReset,
    ).toBe(true);
    expect(
      fieldActionState({ ...base, item: item({ source: "manual", status: "stale" }), draft: undefined }).canReset,
    ).toBe(true);
  });

  it("blocks every action while busy or disabled (unsaved Portuguese, unsaved entity)", () => {
    for (const patch of [{ busy: true }, { disabled: true }]) {
      const state = fieldActionState({
        ...base,
        ...patch,
        item: item({ source: "manual", status: "manual" }),
        draft: "other",
      });
      expect(state).toMatchObject({ canSave: false, canGenerate: false, canReset: false });
    }
  });
});

describe("draft helpers", () => {
  it("shows the draft over the stored value and detects changes", () => {
    const stored = item({ value: "Boxing" });
    expect(tabValue(stored, undefined)).toBe("Boxing");
    expect(tabValue(stored, "Box")).toBe("Box");
    expect(tabValue(undefined, undefined)).toBe("");
    expect(isDraftDirty(stored, undefined)).toBe(false);
    expect(isDraftDirty(stored, "Boxing")).toBe(false);
    expect(isDraftDirty(stored, "Box")).toBe(true);
    expect(isDraftDirty(undefined, "")).toBe(false);
  });

  it("finds an item by field and locale", () => {
    const items = [item({ field: "title", locale: "en" }), item({ field: "title", locale: "fr", value: "Boxe" })];
    expect(findItem(items, "title", "fr")?.value).toBe("Boxe");
    expect(findItem(items, "body", "fr")).toBeUndefined();
    expect(findItem(null, "title", "fr")).toBeUndefined();
  });
});

describe("entity helpers", () => {
  it("every translation save revalidates real site tags", () => {
    for (const type of Object.keys(TRANSLATABLE_FIELDS) as Array<keyof typeof TRANSLATABLE_FIELDS>) {
      const tags = translationTagsForEntity(type);
      expect(tags.length).toBeGreaterThan(0);
      for (const tag of tags) expect(SITE_TAGS).toContain(tag);
    }
    expect(translationTagsForEntity("post")).toEqual(ADMIN_AREA_TAGS.posts);
    expect(translationTagsForEntity("history_milestone")).toEqual(ADMIN_AREA_TAGS.history);
    // The history page copy is also part of the aggregated site-content payload ("pages").
    expect(translationTagsForEntity("history_page")).toEqual([
      ...ADMIN_AREA_TAGS.history,
      ...ADMIN_AREA_TAGS.pages,
    ]);
    expect(translationTagsForEntity("history_page")).toEqual(expect.arrayContaining(["pages", "history"]));
    expect(translationTagsForEntity("site_settings")).toEqual(expect.arrayContaining(["site-settings", "associacao"]));
  });

  it("links every translatable entity to its edit screen", () => {
    for (const type of Object.keys(TRANSLATABLE_FIELDS) as Array<keyof typeof TRANSLATABLE_FIELDS>) {
      if (TRANSLATABLE_FIELDS[type].length > 0) expect(editHrefForEntity(type)).toMatch(/^\/admin\//);
    }
    expect(editHrefForEntity("history_milestone")).toBe("/admin/historia");
    expect(editHrefForEntity("history_milestone", "m1")).toBe("/admin/historia?edit=m1");
    expect(editHrefForEntity("sponsor")).toBeNull();
  });

  it("labels every translatable field in Portuguese", () => {
    for (const fields of Object.values(TRANSLATABLE_FIELDS)) {
      for (const field of fields) expect(FIELD_LABELS_PT[field], field).toBeTruthy();
    }
    expect(fieldLabel("unknownField")).toBe("unknownField");
  });
});

describe("unsaved drafts", () => {
  const stored = [item({ field: "title", locale: "en", value: "Boxing" })];

  it("a typed, unsaved translation makes the field dirty", () => {
    expect(hasUnsavedDrafts(stored, "title", {})).toBe(false);
    expect(hasUnsavedDrafts(stored, "title", { en: "Box" })).toBe(true);
    expect(hasUnsavedDrafts(stored, "title", { es: "Boxeo" })).toBe(true);
  });

  it("a draft equal to what is stored is not a change", () => {
    expect(hasUnsavedDrafts(stored, "title", { en: "Boxing" })).toBe(false);
    expect(hasUnsavedDrafts(null, "title", { fr: "" })).toBe(false);
  });

  it("aggregates fields and combines with the form's own flag", () => {
    expect(anyDirty({})).toBe(false);
    expect(anyDirty({ title: false, body: false })).toBe(false);
    expect(anyDirty({ title: false, body: true })).toBe(true);
    expect(combinedDirty(false, false)).toBe(false);
    expect(combinedDirty(true, false)).toBe(true);
    expect(combinedDirty(false, true)).toBe(true);
  });
});

describe("tabs keyboard model", () => {
  it("arrows move and wrap around PT | EN | ES | FR", () => {
    expect(nextTabLocale("pt", "ArrowRight")).toBe("en");
    expect(nextTabLocale("fr", "ArrowRight")).toBe("pt");
    expect(nextTabLocale("pt", "ArrowLeft")).toBe("fr");
    expect(nextTabLocale("es", "ArrowLeft")).toBe("en");
    expect(nextTabLocale("en", "ArrowDown")).toBe("es");
    expect(nextTabLocale("en", "ArrowUp")).toBe("pt");
  });

  it("Home and End jump to the first and last tab", () => {
    expect(nextTabLocale("es", "Home")).toBe("pt");
    expect(nextTabLocale("en", "End")).toBe("fr");
  });

  it("ignores other keys so Tab and typing keep working", () => {
    for (const key of ["Tab", "Enter", " ", "a", "Escape"]) {
      expect(nextTabLocale("en", key)).toBeNull();
    }
  });

  it("builds ids that tie each tab to its panel", () => {
    expect(translationTabId("tr-post-title", "es")).toBe("tr-post-title-tab-es");
    expect(translationPanelId("tr-post-title")).toBe("tr-post-title-panel");
  });
});

describe("overview pagination", () => {
  const items = (count: number) => Array.from({ length: count }, () => ({}));

  it("describes the first, a middle and the last page", () => {
    expect(overviewPageInfo({ total: 240, limit: 100, offset: 0, items: items(100) })).toMatchObject({
      from: 1,
      to: 100,
      hasPrev: false,
      hasNext: true,
      nextOffset: 100,
    });
    expect(overviewPageInfo({ total: 240, limit: 100, offset: 100, items: items(100) })).toMatchObject({
      from: 101,
      to: 200,
      hasPrev: true,
      hasNext: true,
      prevOffset: 0,
    });
    expect(overviewPageInfo({ total: 240, limit: 100, offset: 200, items: items(40) })).toMatchObject({
      from: 201,
      to: 240,
      hasPrev: true,
      hasNext: false,
    });
  });

  it("handles an empty result", () => {
    expect(overviewPageInfo({ total: 0, limit: 100, offset: 0, items: [] })).toMatchObject({
      from: 0,
      to: 0,
      hasPrev: false,
      hasNext: false,
    });
  });
});

describe("API calls", () => {
  beforeEach(() => {
    adminFetch.mockReset();
    adminFetch.mockResolvedValue({ tags: [] });
  });

  it("generate never sends overwriteManual unless asked to", async () => {
    await generateTranslations({ entityType: "post", entityId: "p1" });
    expect(JSON.parse(adminFetch.mock.calls[0][1].body)).toEqual({ entityType: "post", entityId: "p1" });
    await generateTranslations({
      entityType: "post",
      entityId: "p1",
      field: "title",
      locale: "en",
      overwriteManual: true,
    });
    expect(JSON.parse(adminFetch.mock.calls[1][1].body)).toMatchObject({ overwriteManual: true });
  });

  it("«Repor automática» is one DELETE with regenerate=true", async () => {
    await resetTranslation({ entityType: "post", entityId: "p1", field: "title", locale: "en" });
    expect(adminFetch).toHaveBeenCalledTimes(1);
    const [url, init] = adminFetch.mock.calls[0];
    expect(init.method).toBe("DELETE");
    expect(url).toContain("/api/admin/translations?");
    expect(new URLSearchParams(url.split("?")[1]).get("regenerate")).toBe("true");
  });

  it("the overview asks for a page", async () => {
    await fetchTranslationsOverview({ status: "missing", offset: 200 });
    const query = new URLSearchParams(adminFetch.mock.calls[0][0].split("?")[1]);
    expect(query.get("status")).toBe("missing");
    expect(query.get("limit")).toBe(String(OVERVIEW_PAGE_SIZE));
    expect(query.get("offset")).toBe("200");
  });

  it("the not-regenerated copy tells the admin what the page shows", () => {
    expect(RESET_NOT_REGENERATED_MESSAGE).toBe(
      "Tradução manual removida. O DeepL não respondeu, a página mostra o texto em português até gerar de novo.",
    );
  });

  it("confirm copy for replacing a manual translation", () => {
    expect(CONFIRM_OVERWRITE_MANUAL).toBe("Substituir a tradução manual pela do DeepL?");
  });
});

describe("summaries", () => {
  it("counts what needs attention", () => {
    expect(attentionCount({ missing: 3, stale: 2, deepl: 10, manual: 4 })).toBe(5);
  });

  it("describes the result of «Traduzir tudo»", () => {
    expect(generateSummary({ generated: 0, skipped: 4 })).toContain("Nada para traduzir");
    expect(generateSummary({ generated: 1, skipped: 0 })).toContain("1 tradução gerada");
    expect(generateSummary({ generated: 6, skipped: 2 })).toContain("6 traduções geradas (2 mantidas");
  });

  it("describes Guardar e traduzir outcomes", async () => {
    const { saveAndTranslateSummary, saveButTranslateFailed } = await import("./content-translations");
    expect(saveAndTranslateSummary(0)).toBe("Guardado. As traduções já estavam atualizadas.");
    expect(saveAndTranslateSummary(6)).toBe(
      "Guardado e traduzido automaticamente (6 campos atualizados).",
    );
    expect(saveButTranslateFailed("timeout")).toContain("a tradução automática falhou: timeout");
  });
});

describe("summary and bulk API helpers", () => {
  beforeEach(() => {
    adminFetch.mockReset();
    adminFetch.mockResolvedValue({ tags: [] });
  });

  it("fetchTranslationSummary and generateMissingTranslations hit the right routes", async () => {
    const { fetchTranslationSummary, generateMissingTranslations } = await import(
      "./content-translations"
    );
    await fetchTranslationSummary("post");
    expect(adminFetch.mock.calls[0][0]).toContain("/api/admin/translations/summary?entityType=post");
    await generateMissingTranslations({ area: "posts", locale: "en", limit: 10 });
    expect(adminFetch.mock.calls[1][0]).toContain("/api/admin/translations/generate-missing");
    expect(JSON.parse(adminFetch.mock.calls[1][1].body)).toEqual({
      area: "posts",
      locale: "en",
      limit: 10,
    });
  });
});
