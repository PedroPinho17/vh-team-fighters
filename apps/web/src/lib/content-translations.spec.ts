import { describe, expect, it } from "vitest";
import { TRANSLATABLE_FIELDS } from "@vh/shared";
import { ADMIN_AREA_TAGS, SITE_TAGS } from "@/lib/cache-tags";
import {
  AREA_FILTER_OPTIONS,
  DEEPL_UNAVAILABLE_HINT,
  FIELD_LABELS_PT,
  SAVE_PT_FIRST_HINT,
  STATUS_FILTER_OPTIONS,
  attentionCount,
  editHrefForEntity,
  fieldActionState,
  fieldLabel,
  findItem,
  generateSummary,
  isDraftDirty,
  statusBadge,
  statusLabelLower,
  tabValue,
  translationTagsForEntity,
  type TranslationItem,
} from "@/lib/content-translations";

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
    expect(translationTagsForEntity("history_page")).toEqual(ADMIN_AREA_TAGS.history);
    expect(translationTagsForEntity("site_settings")).toEqual(expect.arrayContaining(["site-settings", "associacao"]));
  });

  it("links every translatable entity to its edit screen", () => {
    for (const type of Object.keys(TRANSLATABLE_FIELDS) as Array<keyof typeof TRANSLATABLE_FIELDS>) {
      if (TRANSLATABLE_FIELDS[type].length > 0) expect(editHrefForEntity(type)).toMatch(/^\/admin\//);
    }
    expect(editHrefForEntity("history_milestone")).toBe("/admin/historia");
    expect(editHrefForEntity("sponsor")).toBeNull();
  });

  it("labels every translatable field in Portuguese", () => {
    for (const fields of Object.values(TRANSLATABLE_FIELDS)) {
      for (const field of fields) expect(FIELD_LABELS_PT[field], field).toBeTruthy();
    }
    expect(fieldLabel("unknownField")).toBe("unknownField");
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
});
