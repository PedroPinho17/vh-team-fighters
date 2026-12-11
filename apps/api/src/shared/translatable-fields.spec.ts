import { describe, expect, it } from "vitest";
import {
  CONTENT_ENTITY_TYPES,
  PUBLIC_LOCALES_NON_PT,
  TRANSLATABLE_FIELDS,
  TRANSLATION_AREAS,
  areaOfEntityType,
  isKnownEntityType,
  isKnownField,
  isKnownLocale,
  isListField,
  joinListValue,
  normalizeSourceText,
  pageEntityRef,
  ptFieldText,
  splitListValue,
  translatableEntityTypes,
  translationStatus,
} from "@vh/shared";
import { HOME_TEXT_FIELDS, PLAN_TEXT_FIELDS, POST_TEXT_FIELDS } from "../translate/public-text-fields";

describe("translatable fields registry", () => {
  it("covers every required entity type", () => {
    expect([...CONTENT_ENTITY_TYPES].sort()).toEqual(
      [
        "site_home",
        "site_settings",
        "page_content",
        "modality",
        "person",
        "person_milestone",
        "person_credential",
        "event",
        "post",
        "faq_item",
        "plan",
        "sponsor",
        "association_post",
        "history_milestone",
        "history_page",
        "contact_settings",
        "gallery_item",
        "gallery_album",
        "nav_item",
        "custom_page",
      ].sort(),
    );
    for (const type of CONTENT_ENTITY_TYPES) expect(TRANSLATABLE_FIELDS[type]).toBeDefined();
  });

  it("only lists human copy: never names, slugs, urls, emails, phones, prices, years, keys or ids", () => {
    const forbidden =
      /^(id|name|fullName|clubName|slug|.*url|.*href|email|phone|nif|address|amountCents|year|.*key|.*Key|date|createdAt|updatedAt)$/i;
    for (const type of CONTENT_ENTITY_TYPES) {
      for (const field of TRANSLATABLE_FIELDS[type]) {
        // modality / plan / gallery album names are copy; person, sponsor and club names are proper names.
        if (field === "name" && (type === "modality" || type === "plan" || type === "gallery_album")) continue;
        expect(field, `${type}.${field}`).not.toMatch(forbidden);
      }
    }
    expect(TRANSLATABLE_FIELDS.person).not.toContain("name");
    expect(TRANSLATABLE_FIELDS.site_settings).not.toContain("clubName");
    expect(TRANSLATABLE_FIELDS.nav_item).toEqual(["label"]);
    expect(TRANSLATABLE_FIELDS.sponsor).toEqual([]);
    expect(TRANSLATABLE_FIELDS.contact_settings).toEqual([]);
  });

  it("matches the public text field lists used by the legacy translator", () => {
    for (const field of HOME_TEXT_FIELDS) expect(TRANSLATABLE_FIELDS.site_home).toContain(field);
    for (const field of PLAN_TEXT_FIELDS) expect(TRANSLATABLE_FIELDS.plan).toContain(field);
    for (const field of POST_TEXT_FIELDS) expect(TRANSLATABLE_FIELDS.post).toContain(field);
  });

  it("validates entity types, fields and locales", () => {
    expect(isKnownEntityType("post")).toBe(true);
    expect(isKnownEntityType("nope")).toBe(false);
    expect(isKnownEntityType(undefined)).toBe(false);
    expect(isKnownField("post", "title")).toBe(true);
    expect(isKnownField("post", "slug")).toBe(false);
    expect(isKnownField("person", "name")).toBe(false);
    expect(isKnownField("sponsor", "name")).toBe(false);
    expect(isKnownField("nope", "title")).toBe(false);
    expect(isKnownField("post", 3)).toBe(false);
    expect(isKnownField("custom_page", "title")).toBe(true);
    expect(isKnownField("custom_page", "b:abc123def456:content")).toBe(true);
    expect(isKnownField("custom_page", "b:abc123def456:item01:question")).toBe(true);
    expect(isKnownField("custom_page", "blocks")).toBe(false);
    expect(isKnownField("custom_page", "b:")).toBe(false);
    expect(PUBLIC_LOCALES_NON_PT).toEqual(["en", "es", "fr"]);
    for (const locale of ["en", "es", "fr"]) expect(isKnownLocale(locale)).toBe(true);
    for (const locale of ["pt", "de", "", null, undefined]) expect(isKnownLocale(locale)).toBe(false);
  });

  it("flags list fields and joins / splits them", () => {
    expect(isListField("person", "titles")).toBe(true);
    expect(isListField("person", "bio")).toBe(false);
    expect(joinListValue([" A ", "", "B"])).toBe("A\nB");
    expect(splitListValue("A\r\n\n B ")).toEqual(["A", "B"]);
    expect(ptFieldText(["A", "B"])).toBe("A\nB");
    expect(ptFieldText(null)).toBe("");
    expect(ptFieldText("texto")).toBe("texto");
  });

  it("normalizes source text (NFC + trim) so hashes are stable", () => {
    expect(normalizeSourceText("  e\u0301  ")).toBe("\u00e9");
    expect(normalizeSourceText("  x \n")).toBe("x");
  });

  it("derives status from the stored hash", () => {
    expect(translationStatus(null, "h")).toBe("missing");
    expect(translationStatus({ source: "deepl", sourceHash: "h" }, "h")).toBe("deepl");
    expect(translationStatus({ source: "manual", sourceHash: "h" }, "h")).toBe("manual");
    expect(translationStatus({ source: "deepl", sourceHash: "old" }, "h")).toBe("stale");
    expect(translationStatus({ source: "manual", sourceHash: "old" }, "h")).toBe("stale");
  });

  it("maps pages to entities, giving the history page its own type", () => {
    expect(pageEntityRef({ id: "x", key: "historia" })).toEqual({
      entityType: "history_page",
      entityId: "historia",
    });
    expect(pageEntityRef({ id: "x", key: "sobre" })).toEqual({ entityType: "page_content", entityId: "x" });
  });

  it("groups entity types into admin areas", () => {
    expect(areaOfEntityType("history_milestone")).toBe("history");
    expect(areaOfEntityType("history_page")).toBe("history");
    expect(areaOfEntityType("post")).toBe("posts");
    expect(areaOfEntityType("nav_item")).toBe("menu");
    expect(areaOfEntityType("sponsor")).toBeNull();
    const covered = Object.values(TRANSLATION_AREAS).flatMap((area) => [...area.entityTypes]);
    expect(covered.sort()).toEqual(translatableEntityTypes().sort());
  });
});
