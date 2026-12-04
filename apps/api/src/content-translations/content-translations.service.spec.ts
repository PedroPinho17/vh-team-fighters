import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { PageContent, Post, SiteHome } from "@vh/database";
import { hashSourceText } from "./content-hash";
import {
  ContentTranslationsService,
  EMPTY_SOURCE,
  EMPTY_TRANSLATION,
  OVERVIEW_LIMIT,
} from "./content-translations.service";

type Row = {
  id: string;
  entityType: string;
  entityId: string;
  field: string;
  locale: string;
  value: string;
  source: "deepl" | "manual";
  sourceHash: string;
  updatedAt: Date;
  updatedBy: string | null;
};

const NOW = new Date("2026-01-01T00:00:00Z");

function row(partial: Partial<Row> & Pick<Row, "field" | "locale" | "source" | "sourceHash">): Row {
  return {
    id: `${partial.field}-${partial.locale}`,
    entityType: "post",
    entityId: "p1",
    value: `${partial.locale}:${partial.field}`,
    updatedAt: NOW,
    updatedBy: null,
    ...partial,
  };
}

describe("ContentTranslationsService", () => {
  let post: Record<string, unknown> | null;
  let stored: Row[];
  const posts = { findOneBy: vi.fn(), find: vi.fn() };
  const pages = { findOneBy: vi.fn(), find: vi.fn() };
  const homes = { findOneBy: vi.fn(), find: vi.fn() };
  const rows = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((value: object) => ({ ...value })),
    save: vi.fn(),
    delete: vi.fn(),
  };
  const dataSource = {
    getRepository: vi.fn((target: unknown) =>
      target === Post ? posts : target === PageContent ? pages : target === SiteHome ? homes : null,
    ),
  };
  const translate = {
    isConfigured: vi.fn(),
    translateForContent: vi.fn(),
  };
  const redis = { del: vi.fn() };
  let service: ContentTranslationsService;

  beforeEach(() => {
    vi.clearAllMocks();
    post = { id: "p1", title: "Treino", slug: "treino", excerpt: "Resumo", body: "Corpo" };
    stored = [];
    posts.findOneBy.mockImplementation(async ({ id }: { id: string }) =>
      post && post.id === id ? post : null,
    );
    posts.find.mockImplementation(async () => (post ? [post] : []));
    pages.findOneBy.mockResolvedValue(null);
    pages.find.mockResolvedValue([]);
    homes.find.mockResolvedValue([]);
    rows.find.mockImplementation(async () => stored);
    rows.findOneBy.mockImplementation(
      async (key: Pick<Row, "field" | "locale">) =>
        stored.find((r) => r.field === key.field && r.locale === key.locale) ?? null,
    );
    rows.save.mockImplementation(async (value: unknown) => value);
    rows.delete.mockResolvedValue({ affected: 1 });
    translate.isConfigured.mockReturnValue(true);
    translate.translateForContent.mockImplementation(async (texts: string[], locale: string) =>
      texts.map((text) => `${locale}:${text}`),
    );
    redis.del.mockResolvedValue(undefined);
    service = new ContentTranslationsService(
      rows as never,
      dataSource as never,
      translate as never,
      redis as never,
    );
  });

  describe("listByEntity", () => {
    it("reports missing for every field and language when nothing is stored", async () => {
      const result = await service.listByEntity("post", "p1");
      expect(result.pt).toEqual({ title: "Treino", excerpt: "Resumo", body: "Corpo" });
      expect(result.items).toHaveLength(9);
      expect(result.items.every((item) => item.status === "missing" && item.value === "")).toBe(true);
    });

    it("computes deepl, manual and stale from the stored hash", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "deepl", sourceHash: hashSourceText("Treino") }),
        row({ field: "title", locale: "es", source: "manual", sourceHash: hashSourceText("Treino") }),
        row({ field: "title", locale: "fr", source: "manual", sourceHash: hashSourceText("Treino antigo") }),
      ];
      const { items } = await service.listByEntity("post", "p1");
      const status = (field: string, locale: string) =>
        items.find((i) => i.field === field && i.locale === locale)?.status;
      expect(status("title", "en")).toBe("deepl");
      expect(status("title", "es")).toBe("manual");
      expect(status("title", "fr")).toBe("stale");
      expect(status("body", "en")).toBe("missing");
    });

    it("a change in the Portuguese makes an existing DeepL translation stale", async () => {
      stored = [
        row({ field: "body", locale: "en", source: "deepl", sourceHash: hashSourceText("Corpo") }),
      ];
      let { items } = await service.listByEntity("post", "p1");
      expect(items.find((i) => i.field === "body" && i.locale === "en")?.status).toBe("deepl");

      post = { ...post, body: "Corpo atualizado" };
      ({ items } = await service.listByEntity("post", "p1"));
      expect(items.find((i) => i.field === "body" && i.locale === "en")?.status).toBe("stale");
    });

    it("404 for an unknown entity and 400 for types without translatable text", async () => {
      await expect(service.listByEntity("post", "nope")).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.listByEntity("sponsor", "x")).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.listByEntity("contact_settings", "x")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("joins list fields (person titles) into one Portuguese text", async () => {
      const people = { findOneBy: vi.fn().mockResolvedValue({ id: "a", name: "Ana", bio: "B", titles: ["X", "Y"] }) };
      dataSource.getRepository.mockReturnValueOnce(people as never);
      const result = await service.listByEntity("person", "a");
      expect(result.pt).toEqual({ bio: "B", titles: "X\nY" });
      expect(result.label).toBe("Ana");
    });

    it("history_page resolves the historia PageContent by key (or its id)", async () => {
      pages.findOneBy.mockResolvedValue({ id: "pg9", key: "historia", title: "História", intro: null });
      const byKey = await service.listByEntity("history_page", "historia");
      expect(byKey.entityId).toBe("historia");
      expect(byKey.pt.title).toBe("História");
      expect(pages.findOneBy).toHaveBeenCalledWith({ key: "historia" });
      expect((await service.listByEntity("history_page", "pg9")).entityId).toBe("historia");
      await expect(service.listByEntity("history_page", "other")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("page_content never addresses the history page", async () => {
      pages.findOneBy.mockResolvedValue({ id: "pg9", key: "historia", title: "História" });
      await expect(service.listByEntity("page_content", "pg9")).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("upsertManual", () => {
    it("saves source=manual stamped with the hash of the current Portuguese", async () => {
      const { item, tags } = await service.upsertManual(
        { entityType: "post", entityId: "p1", field: "title", locale: "en", value: "  Boxing  " },
        "user-1",
      );
      expect(rows.save).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "post",
          entityId: "p1",
          field: "title",
          locale: "en",
          value: "Boxing",
          source: "manual",
          sourceHash: hashSourceText("Treino"),
          updatedBy: "user-1",
        }),
      );
      expect(item.status).toBe("manual");
      expect(tags).toEqual(["posts"]);
      expect(redis.del).toHaveBeenCalledWith("public:posts");
    });

    it("overwrites a DeepL row of the same cell instead of creating a second one", async () => {
      const existing = row({ field: "title", locale: "en", source: "deepl", sourceHash: "x", id: "keep-me" });
      stored = [existing];
      await service.upsertManual(
        { entityType: "post", entityId: "p1", field: "title", locale: "en", value: "Mine" },
        "u",
      );
      expect(rows.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: "keep-me", source: "manual", value: "Mine" }),
      );
    });

    it("rejects an empty translation, an empty Portuguese source and unknown entities", async () => {
      const base = { entityType: "post" as const, entityId: "p1", field: "title", locale: "en" as const };
      await expect(service.upsertManual({ ...base, value: "   " }, "u")).rejects.toThrow(EMPTY_TRANSLATION);
      post = { ...post, excerpt: "" };
      await expect(
        service.upsertManual({ ...base, field: "excerpt", value: "Summary" }, "u"),
      ).rejects.toThrow(EMPTY_SOURCE);
      await expect(
        service.upsertManual({ ...base, entityId: "nope", value: "x" }, "u"),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(rows.save).not.toHaveBeenCalled();
    });
  });

  describe("deleteOverride", () => {
    const query = { entityType: "post" as const, entityId: "p1", field: "title", locale: "en" as const };

    it("deletes only the manual row by default", async () => {
      const result = await service.deleteOverride(query);
      expect(rows.delete).toHaveBeenCalledWith({
        entityType: "post",
        entityId: "p1",
        field: "title",
        locale: "en",
        source: "manual",
      });
      expect(result).toEqual({ deleted: 1, tags: ["posts"] });
    });

    it("can delete the DeepL row too", async () => {
      await service.deleteOverride(query, { includeDeepl: true });
      expect(rows.delete).toHaveBeenCalledWith({
        entityType: "post",
        entityId: "p1",
        field: "title",
        locale: "en",
      });
    });

    it("404 when the entity is gone", async () => {
      await expect(service.deleteOverride({ ...query, entityId: "nope" })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe("generate", () => {
    it("fills every empty field in all three languages and stores source=deepl with the hash", async () => {
      const result = await service.generate({ entityType: "post", entityId: "p1" }, "user-1");
      expect(result.generated).toBe(9);
      expect(result.skipped).toBe(0);
      expect(translate.translateForContent).toHaveBeenCalledTimes(3);
      expect(translate.translateForContent).toHaveBeenCalledWith(["Treino", "Resumo", "Corpo"], "en");
      const saved = rows.save.mock.calls[0][0] as Row[];
      expect(saved).toHaveLength(9);
      expect(saved).toContainEqual(
        expect.objectContaining({
          field: "title",
          locale: "es",
          value: "es:Treino",
          source: "deepl",
          sourceHash: hashSourceText("Treino"),
          updatedBy: "user-1",
        }),
      );
      expect(result.tags).toEqual(["posts"]);
    });

    it("skips fresh manual, fresh deepl and stale manual; regenerates stale deepl (no field given)", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "manual", sourceHash: hashSourceText("Treino") }),
        row({ field: "excerpt", locale: "en", source: "deepl", sourceHash: hashSourceText("Resumo") }),
        row({ field: "body", locale: "en", source: "manual", sourceHash: "old" }),
        row({ field: "body", locale: "es", source: "deepl", sourceHash: "old", id: "stale-es-body" }),
      ];
      const result = await service.generate(
        { entityType: "post", entityId: "p1", locale: "en" },
        "u",
      );
      expect(result.generated).toBe(0);
      expect(result.skipped).toBe(3);
      expect(translate.translateForContent).not.toHaveBeenCalled();

      const all = await service.generate({ entityType: "post", entityId: "p1", locale: "es" }, "u");
      const saved = rows.save.mock.calls.at(-1)?.[0] as Row[];
      expect(all.generated).toBe(3);
      expect(saved.find((r) => r.field === "body")).toMatchObject({ id: "stale-es-body", source: "deepl", value: "es:Corpo" });
    });

    it("with a field it refreshes DeepL text but still keeps a fresh manual override", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "deepl", sourceHash: hashSourceText("Treino"), id: "fresh-deepl" }),
        row({ field: "title", locale: "es", source: "manual", sourceHash: hashSourceText("Treino") }),
      ];
      const result = await service.generate(
        { entityType: "post", entityId: "p1", field: "title" },
        "u",
      );
      expect(result.skipped).toBe(1);
      expect(result.generated).toBe(2);
      const saved = rows.save.mock.calls[0][0] as Row[];
      expect(saved.map((r) => r.locale).sort()).toEqual(["en", "fr"]);
      expect(saved.find((r) => r.locale === "en")?.id).toBe("fresh-deepl");
    });

    it("never sends empty Portuguese fields to DeepL", async () => {
      post = { ...post, excerpt: null, body: "   " };
      const result = await service.generate({ entityType: "post", entityId: "p1", locale: "en" }, "u");
      expect(translate.translateForContent).toHaveBeenCalledWith(["Treino"], "en");
      expect(result.generated).toBe(1);
    });

    it("propagates 503 when DeepL is not configured and saves nothing", async () => {
      translate.translateForContent.mockRejectedValue(new ServiceUnavailableException("sem chave"));
      await expect(service.generate({ entityType: "post", entityId: "p1" }, "u")).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(rows.save).not.toHaveBeenCalled();
    });

    it("404 for an unknown entity", async () => {
      await expect(service.generate({ entityType: "post", entityId: "nope" }, "u")).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe("listStaleMissing", () => {
    it("lists every (entity, field, language) with Portuguese text, with counts per language", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "deepl", sourceHash: hashSourceText("Treino") }),
        row({ field: "title", locale: "es", source: "manual", sourceHash: "old" }),
      ];
      const overview = await service.listStaleMissing({ area: "posts" });
      expect(overview.total).toBe(9);
      expect(overview.truncated).toBe(false);
      expect(overview.counts.en).toEqual({ missing: 2, deepl: 1, manual: 0, stale: 0 });
      expect(overview.counts.es).toEqual({ missing: 2, deepl: 0, manual: 0, stale: 1 });
      expect(overview.counts.fr).toEqual({ missing: 3, deepl: 0, manual: 0, stale: 0 });
      expect(overview.items[0]).toMatchObject({ area: "posts", entityType: "post", entityId: "p1", label: "Treino" });
    });

    it("filters by locale and status but keeps counts for all languages", async () => {
      stored = [row({ field: "title", locale: "es", source: "manual", sourceHash: "old" })];
      const overview = await service.listStaleMissing({ area: "posts", locale: "es", status: "stale" });
      expect(overview.items).toEqual([
        expect.objectContaining({ field: "title", locale: "es", status: "stale" }),
      ]);
      expect(overview.total).toBe(1);
      expect(overview.counts.en.missing).toBe(3);
    });

    it("skips fields without Portuguese text", async () => {
      post = { ...post, excerpt: null, body: "" };
      const overview = await service.listStaleMissing({ area: "posts" });
      expect(overview.total).toBe(3);
      expect(overview.items.every((item) => item.field === "title")).toBe(true);
    });

    it("caps the list but reports the real total", async () => {
      const many = Array.from({ length: 400 }, (_, i) => ({ id: `p${i}`, title: `T${i}`, excerpt: "e", body: "b" }));
      posts.find.mockResolvedValue(many);
      const overview = await service.listStaleMissing({ area: "posts" });
      expect(overview.total).toBe(400 * 9);
      expect(overview.items).toHaveLength(OVERVIEW_LIMIT);
      expect(overview.truncated).toBe(true);
    });

    it("excludes the history page from the generic pages area", async () => {
      pages.find.mockResolvedValue([
        { id: "a", key: "sobre", title: "Sobre", intro: null },
        { id: "b", key: "historia", title: "História", intro: null },
      ]);
      const overview = await service.listStaleMissing({ area: "pages" });
      expect(overview.items.map((i) => i.entityId)).toEqual(["a", "a", "a"]);
    });
  });

  describe("invalidateCachesFor", () => {
    it("maps entity types to Redis keys and web tags", async () => {
      expect(await service.invalidateCachesFor("faq_item")).toEqual(["faq"]);
      expect(redis.del).toHaveBeenLastCalledWith("public:site-content");
      expect(await service.invalidateCachesFor("plan")).toEqual(["plans"]);
      expect(await service.invalidateCachesFor("history_milestone")).toEqual(["history"]);
      expect(redis.del).toHaveBeenLastCalledWith("public:history");
      expect(await service.invalidateCachesFor("person")).toEqual(["people"]);
      expect(redis.del).toHaveBeenLastCalledWith(
        "public:people:all",
        "public:people:FIGHTER",
        "public:people:COACH",
      );
    });

    it("never fails a save when Redis is down", async () => {
      redis.del.mockRejectedValue(new Error("redis down"));
      await expect(service.invalidateCachesFor("post")).resolves.toEqual(["posts"]);
    });
  });
});
