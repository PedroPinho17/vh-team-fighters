import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import {
  DeleteTranslationQueryDto,
  GenerateMissingTranslationsDto,
  GenerateTranslationsDto,
  GetTranslationsQueryDto,
  TRANSLATION_VALUE_MAX,
  TranslationSummaryQueryDto,
  TranslationsOverviewQueryDto,
  UpsertTranslationDto,
} from "./content-translations.dto";

async function errorProps(Cls: new () => object, plain: Record<string, unknown>) {
  const errors = await validate(plainToInstance(Cls, plain));
  return errors.map((e) => e.property).sort();
}

const valid = { entityType: "post", entityId: "p1", field: "title", locale: "en", value: "Boxing" };

describe("content translation DTOs", () => {
  it("accepts a valid upsert", async () => {
    expect(await errorProps(UpsertTranslationDto, valid)).toEqual([]);
  });

  it("rejects an unknown entity type", async () => {
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityType: "user" })).toContain("entityType");
    expect(await errorProps(GetTranslationsQueryDto, { entityType: "user", entityId: "1" })).toEqual([
      "entityType",
    ]);
  });

  it("rejects a field that is not translatable for that entity", async () => {
    for (const field of ["slug", "id", "publishedAt", "name", "nope"]) {
      expect(await errorProps(UpsertTranslationDto, { ...valid, field })).toEqual(["field"]);
    }
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityType: "person", field: "name" })).toEqual([
      "field",
    ]);
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityType: "person", field: "bio" })).toEqual([]);
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityType: "person", field: "rank" })).toEqual([]);
    expect(
      await errorProps(UpsertTranslationDto, {
        ...valid,
        entityType: "person_milestone",
        field: "title",
      }),
    ).toEqual([]);
    expect(
      await errorProps(UpsertTranslationDto, {
        ...valid,
        entityType: "person_credential",
        field: "issuer",
      }),
    ).toEqual(["field"]);
    // sponsors and contact settings have no translatable text at all
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityType: "sponsor" })).toEqual(["field"]);
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityType: "contact_settings", field: "phone" })).toEqual([
      "field",
    ]);
  });

  it("rejects Portuguese and unknown locales (PT is the source)", async () => {
    for (const locale of ["pt", "de", "", "EN"]) {
      expect(await errorProps(UpsertTranslationDto, { ...valid, locale })).toEqual(["locale"]);
    }
  });

  it("limits the value to 20000 characters and requires a string", async () => {
    expect(TRANSLATION_VALUE_MAX).toBe(20000);
    expect(await errorProps(UpsertTranslationDto, { ...valid, value: "x".repeat(20000) })).toEqual([]);
    expect(await errorProps(UpsertTranslationDto, { ...valid, value: "x".repeat(20001) })).toEqual(["value"]);
    expect(await errorProps(UpsertTranslationDto, { ...valid, value: 12 })).toEqual(["value"]);
  });

  it("requires a non-empty entityId", async () => {
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityId: "" })).toEqual(["entityId"]);
    expect(await errorProps(UpsertTranslationDto, { ...valid, entityId: "x".repeat(129) })).toEqual(["entityId"]);
  });

  it("generate: field and locale are optional but validated when present", async () => {
    expect(await errorProps(GenerateTranslationsDto, { entityType: "post", entityId: "p1" })).toEqual([]);
    expect(
      await errorProps(GenerateTranslationsDto, { entityType: "post", entityId: "p1", field: "body", locale: "fr" }),
    ).toEqual([]);
    expect(
      await errorProps(GenerateTranslationsDto, { entityType: "post", entityId: "p1", field: "slug" }),
    ).toEqual(["field"]);
    expect(
      await errorProps(GenerateTranslationsDto, { entityType: "post", entityId: "p1", locale: "pt" }),
    ).toEqual(["locale"]);
  });

  it("delete query needs entity, field and locale", async () => {
    expect(
      await errorProps(DeleteTranslationQueryDto, { entityType: "post", entityId: "p1", field: "title", locale: "es" }),
    ).toEqual([]);
    expect(await errorProps(DeleteTranslationQueryDto, { entityType: "post", entityId: "p1" })).toEqual([
      "field",
      "locale",
    ]);
  });

  it("generate: overwriteManual is an optional boolean that defaults to nothing", async () => {
    const base = { entityType: "post", entityId: "p1" };
    expect(await errorProps(GenerateTranslationsDto, { ...base, overwriteManual: true })).toEqual([]);
    expect(await errorProps(GenerateTranslationsDto, { ...base, overwriteManual: false })).toEqual([]);
    expect(await errorProps(GenerateTranslationsDto, { ...base, overwriteManual: "yes" })).toEqual([
      "overwriteManual",
    ]);
    expect(plainToInstance(GenerateTranslationsDto, base).overwriteManual).toBeUndefined();
  });

  it("delete query: regenerate comes from the query string as text", async () => {
    const base = { entityType: "post", entityId: "p1", field: "title", locale: "es" };
    expect(plainToInstance(DeleteTranslationQueryDto, { ...base, regenerate: "true" }).regenerate).toBe(true);
    expect(plainToInstance(DeleteTranslationQueryDto, { ...base, regenerate: "false" }).regenerate).toBe(false);
    expect(plainToInstance(DeleteTranslationQueryDto, base).regenerate).toBeUndefined();
    expect(await errorProps(DeleteTranslationQueryDto, { ...base, regenerate: "true" })).toEqual([]);
  });

  it("overview pagination: limit 1..500 and offset >= 0", async () => {
    expect(await errorProps(TranslationsOverviewQueryDto, { limit: "100", offset: "0" })).toEqual([]);
    expect(await errorProps(TranslationsOverviewQueryDto, { limit: "500" })).toEqual([]);
    expect(await errorProps(TranslationsOverviewQueryDto, { limit: "501" })).toEqual(["limit"]);
    expect(await errorProps(TranslationsOverviewQueryDto, { limit: "0", offset: "-1" })).toEqual([
      "limit",
      "offset",
    ]);
    expect(await errorProps(TranslationsOverviewQueryDto, { limit: "abc" })).toEqual(["limit"]);
  });

  it("overview filters are optional and constrained", async () => {
    expect(await errorProps(TranslationsOverviewQueryDto, {})).toEqual([]);
    expect(
      await errorProps(TranslationsOverviewQueryDto, { area: "posts", locale: "en", status: "stale" }),
    ).toEqual([]);
    expect(
      await errorProps(TranslationsOverviewQueryDto, { area: "nope", locale: "pt", status: "weird" }),
    ).toEqual(["area", "locale", "status"]);
  });

  it("summary requires a known entityType", async () => {
    expect(await errorProps(TranslationSummaryQueryDto, { entityType: "post" })).toEqual([]);
    expect(await errorProps(TranslationSummaryQueryDto, {})).toEqual(["entityType"]);
    expect(await errorProps(TranslationSummaryQueryDto, { entityType: "nope" })).toEqual(["entityType"]);
  });

  it("generate-missing filters are optional and limit is 1..50", async () => {
    expect(await errorProps(GenerateMissingTranslationsDto, {})).toEqual([]);
    expect(
      await errorProps(GenerateMissingTranslationsDto, {
        area: "posts",
        entityType: "post",
        locale: "en",
        limit: "25",
      }),
    ).toEqual([]);
    expect(await errorProps(GenerateMissingTranslationsDto, { limit: "0" })).toEqual(["limit"]);
    expect(await errorProps(GenerateMissingTranslationsDto, { limit: "51" })).toEqual(["limit"]);
    expect(
      await errorProps(GenerateMissingTranslationsDto, { area: "nope", locale: "pt", entityType: "user" }),
    ).toEqual(["area", "entityType", "locale"]);
  });
});
