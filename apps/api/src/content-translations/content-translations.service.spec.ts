import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { CustomPage, PageContent, Post, SiteHome } from "@vh/database";
import { DEEPL_NOT_CONFIGURED } from "../translate/translate.service";
import { hashSourceText } from "./content-hash";
import {
  computeLocaleSummaryStatus,
  ContentTranslationsService,
  EMPTY_SOURCE,
  EMPTY_TRANSLATION,
  RESET_NOT_REGENERATED,
} from "./content-translations.service";
import { OVERVIEW_PAGE_SIZE } from "./content-translations.dto";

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
  const customPages = { findOneBy: vi.fn(), find: vi.fn() };
  const homes = { findOneBy: vi.fn(), find: vi.fn() };
  const rows = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((value: object) => ({ ...value })),
    save: vi.fn(),
    delete: vi.fn(),
    query: vi.fn(),
  };
  const queue = { add: vi.fn(), getJob: vi.fn().mockResolvedValue(null) };
  const dataSource = {
    getRepository: vi.fn((target: unknown) =>
      target === Post
        ? posts
        : target === PageContent
          ? pages
          : target === CustomPage
            ? customPages
            : target === SiteHome
              ? homes
              : null,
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
    customPages.findOneBy.mockResolvedValue(null);
    customPages.find.mockResolvedValue([]);
    homes.find.mockResolvedValue([]);
    rows.find.mockImplementation(async () => stored);
    rows.findOneBy.mockImplementation(
      async (key: Pick<Row, "field" | "locale">) =>
        stored.find((r) => r.field === key.field && r.locale === key.locale) ?? null,
    );
    rows.save.mockImplementation(async (value: unknown) => value);
    rows.delete.mockResolvedValue({ affected: 1 });
    rows.query.mockResolvedValue([]);
    queue.add.mockResolvedValue({});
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
      queue as never,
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
      expect(result.pt).toEqual({ bio: "B", titles: "X\nY", rank: "" });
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

    describe("manual translations are never overwritten by default", () => {
      const staleManual = () =>
        row({ field: "title", locale: "en", source: "manual", sourceHash: "old-hash", id: "man-en", value: "My title" });

      it("a stale manual row is kept and flagged, with or without a field", async () => {
        stored = [staleManual()];
        const withField = await service.generate(
          { entityType: "post", entityId: "p1", field: "title", locale: "en" },
          "u",
        );
        expect(translate.translateForContent).not.toHaveBeenCalled();
        expect(rows.save).not.toHaveBeenCalled();
        expect(withField.generated).toBe(0);
        expect(withField.skipped).toBe(1);
        expect(withField.keptManual).toEqual([
          expect.objectContaining({ field: "title", locale: "en", source: "manual", status: "stale", value: "My title" }),
        ]);

        const bulk = await service.generate({ entityType: "post", entityId: "p1", locale: "en" }, "u");
        expect(bulk.keptManual).toHaveLength(1);
        expect(rows.save.mock.calls.flatMap((call) => call[0] as Row[]).some((r) => r.id === "man-en")).toBe(false);
      });

      it("a fresh manual row is kept even when the field is asked for explicitly", async () => {
        stored = [row({ field: "title", locale: "en", source: "manual", sourceHash: hashSourceText("Treino") })];
        const result = await service.generate(
          { entityType: "post", entityId: "p1", field: "title", locale: "en", overwriteManual: false },
          "u",
        );
        expect(result.generated).toBe(0);
        expect(result.keptManual[0]?.status).toBe("manual");
      });

      it("overwriteManual: true replaces the manual row with the DeepL text", async () => {
        stored = [staleManual()];
        const result = await service.generate(
          { entityType: "post", entityId: "p1", field: "title", locale: "en", overwriteManual: true },
          "u",
        );
        expect(translate.translateForContent).toHaveBeenCalledWith(["Treino"], "en");
        expect(result.generated).toBe(1);
        expect(result.keptManual).toEqual([]);
        expect(rows.save.mock.calls[0][0]).toEqual([
          expect.objectContaining({
            id: "man-en",
            source: "deepl",
            value: "en:Treino",
            sourceHash: hashSourceText("Treino"),
          }),
        ]);
      });
    });
  });

  describe("resetToAutomatic", () => {
    const query = { entityType: "post" as const, entityId: "p1", field: "title", locale: "en" as const };

    it("deletes the manual row, asks DeepL once and reports regenerated", async () => {
      stored = [];
      const result = await service.resetToAutomatic(query, "u");
      expect(rows.delete).toHaveBeenCalledWith(expect.objectContaining({ source: "manual", field: "title", locale: "en" }));
      expect(translate.translateForContent).toHaveBeenCalledWith(["Treino"], "en");
      expect(result).toMatchObject({ deleted: 1, regenerated: true, tags: ["posts"] });
      expect(result.message).toBeUndefined();
    });

    it("still succeeds (regenerated: false + message) when DeepL fails: the manual row is gone", async () => {
      translate.translateForContent.mockRejectedValue(new ServiceUnavailableException("DeepL em baixo"));
      const result = await service.resetToAutomatic(query, "u");
      expect(rows.delete).toHaveBeenCalled();
      expect(rows.save).not.toHaveBeenCalled();
      expect(result).toEqual({
        deleted: 1,
        regenerated: false,
        message: RESET_NOT_REGENERATED,
        tags: ["posts"],
      });
    });

    it("never touches other fields or languages", async () => {
      await service.resetToAutomatic(query, "u");
      const saved = (rows.save.mock.calls[0]?.[0] ?? []) as Row[];
      expect(saved.every((r) => r.field === "title" && r.locale === "en")).toBe(true);
    });
  });

  describe("deleteForEntity", () => {
    it("deletes every translation of the entity and drops its caches", async () => {
      rows.delete.mockResolvedValue({ affected: 4 });
      await expect(service.deleteForEntity("post", "p1")).resolves.toBe(4);
      expect(rows.delete).toHaveBeenCalledWith({ entityType: "post", entityId: "p1" });
      expect(redis.del).toHaveBeenCalledWith("public:posts");
    });

    it("skips the cache work when there was nothing to delete", async () => {
      rows.delete.mockResolvedValue({ affected: 0 });
      await expect(service.deleteForEntity("post", "p1")).resolves.toBe(0);
      expect(redis.del).not.toHaveBeenCalled();
    });

    it("never fails the caller when the database errors", async () => {
      rows.delete.mockRejectedValue(new Error("db down"));
      await expect(service.deleteForEntity("post", "p1")).resolves.toBe(0);
    });
  });

  describe("stale DeepL refresh job", () => {
    it("enqueues one deduplicated job per entity (job id without a colon)", async () => {
      await expect(service.enqueueStaleDeeplRefresh("post", "p1")).resolves.toBe(true);
      expect(queue.add).toHaveBeenCalledWith(
        "refresh",
        { entityType: "post", entityId: "p1" },
        expect.objectContaining({ jobId: "post-p1", delay: expect.any(Number) }),
      );
    });

    it("is skipped without a DeepL key and for types without translatable text", async () => {
      translate.isConfigured.mockReturnValue(false);
      await expect(service.enqueueStaleDeeplRefresh("post", "p1")).resolves.toBe(false);
      translate.isConfigured.mockReturnValue(true);
      await expect(service.enqueueStaleDeeplRefresh("sponsor", "s1")).resolves.toBe(false);
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("never fails a save when the queue is down", async () => {
      queue.add.mockRejectedValue(new Error("redis down"));
      await expect(service.enqueueStaleDeeplRefresh("post", "p1")).resolves.toBe(false);
    });

    it("removes a failed prior job before re-queueing the same jobId", async () => {
      const remove = vi.fn().mockResolvedValue(undefined);
      queue.getJob.mockResolvedValue({
        getState: vi.fn().mockResolvedValue("failed"),
        remove,
      });
      await expect(service.enqueueStaleDeeplRefresh("post", "p1")).resolves.toBe(true);
      expect(remove).toHaveBeenCalled();
      expect(queue.add).toHaveBeenCalledWith(
        "refresh",
        { entityType: "post", entityId: "p1" },
        expect.objectContaining({ jobId: "post-p1" }),
      );
    });

    it("refreshes only stale deepl rows, in one batched UPDATE restricted to source = deepl", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "deepl", sourceHash: "old", id: "d-title-en" }),
        row({ field: "excerpt", locale: "en", source: "deepl", sourceHash: hashSourceText("Resumo"), id: "d-fresh" }),
        row({ field: "body", locale: "es", source: "deepl", sourceHash: "old", id: "d-body-es" }),
      ];
      const result = await service.refreshStaleDeepl("post", "p1");
      expect(result).toEqual({ refreshed: 2 });
      // The lookup itself only asks for deepl rows: a manual row is never a candidate.
      expect(rows.find).toHaveBeenCalledWith({
        where: { entityType: "post", entityId: "p1", source: "deepl" },
      });
      expect(translate.translateForContent).toHaveBeenCalledWith(["Treino"], "en");
      expect(translate.translateForContent).toHaveBeenCalledWith(["Corpo"], "es");
      expect(rows.query).toHaveBeenCalledTimes(2);
      const [sql, params] = rows.query.mock.calls[0] as [string, string[]];
      expect(sql).toContain(`"source" = 'deepl'`);
      expect(params).toEqual(["d-title-en", "en:Treino", hashSourceText("Treino")]);
      expect(redis.del).toHaveBeenCalledWith("public:posts");
    });

    it("does nothing without a key, for a deleted entity or when nothing is stale", async () => {
      translate.isConfigured.mockReturnValue(false);
      await expect(service.refreshStaleDeepl("post", "p1")).resolves.toEqual({ refreshed: 0 });
      translate.isConfigured.mockReturnValue(true);
      await expect(service.refreshStaleDeepl("post", "gone")).resolves.toEqual({ refreshed: 0 });
      stored = [row({ field: "title", locale: "en", source: "deepl", sourceHash: hashSourceText("Treino") })];
      await expect(service.refreshStaleDeepl("post", "p1")).resolves.toEqual({ refreshed: 0 });
      expect(translate.translateForContent).not.toHaveBeenCalled();
    });

    it("stores the languages that worked and rethrows so BullMQ retries the rest", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "deepl", sourceHash: "old", id: "a" }),
        row({ field: "title", locale: "es", source: "deepl", sourceHash: "old", id: "b" }),
      ];
      translate.translateForContent.mockImplementation(async (texts: string[], locale: string) => {
        if (locale === "en") throw new ServiceUnavailableException("down");
        return texts.map((text) => `${locale}:${text}`);
      });
      await expect(service.refreshStaleDeepl("post", "p1")).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(rows.query).toHaveBeenCalledTimes(1);
      expect((rows.query.mock.calls[0][1] as string[])[0]).toBe("b");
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
      expect(overview.limit).toBe(OVERVIEW_PAGE_SIZE);
      expect(overview.offset).toBe(0);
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

    it("returns one page (default 100) but reports the real total and counts", async () => {
      const many = Array.from({ length: 400 }, (_, i) => ({ id: `p${i}`, title: `T${i}`, excerpt: "e", body: "b" }));
      posts.find.mockResolvedValue(many);
      const overview = await service.listStaleMissing({ area: "posts" });
      expect(overview.total).toBe(400 * 9);
      expect(overview.items).toHaveLength(OVERVIEW_PAGE_SIZE);
      expect(overview.counts.en.missing).toBe(400 * 3);
    });

    it("pages with limit and offset", async () => {
      const many = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, title: `T${i}`, excerpt: "e", body: "b" }));
      posts.find.mockResolvedValue(many);
      const first = await service.listStaleMissing({ area: "posts", limit: 4, offset: 0 });
      const second = await service.listStaleMissing({ area: "posts", limit: 4, offset: 4 });
      expect(first.items).toHaveLength(4);
      expect(second.items).toHaveLength(4);
      expect(second.offset).toBe(4);
      expect(second.items[0]).not.toEqual(first.items[0]);
      const last = await service.listStaleMissing({ area: "posts", limit: 50, offset: 80 });
      expect(last.items).toHaveLength(10);
      expect(last.total).toBe(90);
    });

    it("selects only the id, the translatable columns and the label columns", async () => {
      await service.listStaleMissing({ area: "posts" });
      expect(posts.find).toHaveBeenCalledWith(
        expect.objectContaining({ select: ["id", "title", "excerpt", "body"] }),
      );
      expect(rows.find).toHaveBeenCalledWith(
        expect.objectContaining({ select: ["entityId", "field", "locale", "source", "sourceHash"] }),
      );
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
      // The history page is a PageContent: the pages bundle (site-content) lists it too.
      expect(await service.invalidateCachesFor("history_page")).toEqual(["history", "pages"]);
      expect(redis.del).toHaveBeenLastCalledWith("public:history", "public:site-content");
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

  describe("computeLocaleSummaryStatus", () => {
    it("maps field statuses to empty, missing, stale or complete", () => {
      expect(computeLocaleSummaryStatus([])).toBe("empty");
      expect(computeLocaleSummaryStatus(["missing", "deepl"])).toBe("missing");
      expect(computeLocaleSummaryStatus(["stale", "manual"])).toBe("stale");
      expect(computeLocaleSummaryStatus(["deepl", "manual"])).toBe("complete");
      expect(computeLocaleSummaryStatus(["missing", "stale"])).toBe("missing");
    });
  });

  describe("summarizeEntityType", () => {
    it("reports empty when the entity has no Portuguese text", async () => {
      post = { id: "p1", title: "", excerpt: null, body: "   " };
      const summary = await service.summarizeEntityType("post");
      expect(summary.items.p1).toEqual({
        en: "empty",
        es: "empty",
        fr: "empty",
        missingCount: 0,
        staleCount: 0,
      });
    });

    it("reports missing, stale and complete per locale with field counts", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "deepl", sourceHash: hashSourceText("Treino") }),
        row({ field: "excerpt", locale: "en", source: "deepl", sourceHash: hashSourceText("Resumo") }),
        row({ field: "body", locale: "en", source: "manual", sourceHash: hashSourceText("Corpo") }),
        row({ field: "title", locale: "es", source: "deepl", sourceHash: "old" }),
        row({ field: "excerpt", locale: "es", source: "deepl", sourceHash: hashSourceText("Resumo") }),
        row({ field: "body", locale: "es", source: "deepl", sourceHash: hashSourceText("Corpo") }),
      ];
      const summary = await service.summarizeEntityType("post");
      expect(summary.entityType).toBe("post");
      expect(summary.items.p1).toEqual({
        en: "complete",
        es: "stale",
        fr: "missing",
        missingCount: 3,
        staleCount: 1,
      });
    });

    it("loads entities and translations in two queries (no N+1)", async () => {
      const many = Array.from({ length: 5 }, (_, i) => ({
        id: `p${i}`,
        title: `T${i}`,
        excerpt: "e",
        body: "b",
      }));
      posts.find.mockResolvedValue(many);
      await service.summarizeEntityType("post");
      expect(posts.find).toHaveBeenCalledTimes(1);
      expect(rows.find).toHaveBeenCalledTimes(1);
      expect(posts.find).toHaveBeenCalledWith(
        expect.objectContaining({ select: ["id", "title", "excerpt", "body"] }),
      );
      // Admin badges include drafts: no published filter.
      expect(posts.find.mock.calls[0][0]).not.toHaveProperty("where");
    });

    it("returns an empty map for types without translatable text", async () => {
      await expect(service.summarizeEntityType("sponsor")).resolves.toEqual({
        entityType: "sponsor",
        items: {},
      });
      expect(posts.find).not.toHaveBeenCalled();
    });
  });

  describe("generateMissing", () => {
    it("fails fast with 503 when DeepL is not configured", async () => {
      translate.isConfigured.mockReturnValue(false);
      await expect(service.generateMissing({ area: "posts" }, "u")).rejects.toThrow(DEEPL_NOT_CONFIGURED);
      expect(translate.translateForContent).not.toHaveBeenCalled();
    });

    it("filters by area, entityType and locale", async () => {
      const result = await service.generateMissing(
        { area: "posts", entityType: "post", locale: "en", limit: 10 },
        "u",
      );
      expect(result.processedEntities).toBe(1);
      expect(result.translatedFields).toBe(3);
      expect(translate.translateForContent).toHaveBeenCalledWith(["Treino", "Resumo", "Corpo"], "en");
      expect(translate.translateForContent).toHaveBeenCalledTimes(1);
      expect(result.tags).toEqual(["posts"]);
    });

    it("never overwrites manual translations", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "manual", sourceHash: "old", id: "man", value: "Mine" }),
      ];
      const result = await service.generateMissing({ entityType: "post", locale: "en" }, "u");
      expect(result.skippedManual).toBe(1);
      const saved = (rows.save.mock.calls[0]?.[0] ?? []) as Row[];
      expect(saved.some((r) => r.id === "man")).toBe(false);
      expect(saved.every((r) => r.source === "deepl")).toBe(true);
    });

    it("skips entities that only have stale manual rows for the target locale", async () => {
      stored = [
        row({ field: "title", locale: "en", source: "manual", sourceHash: "old" }),
        row({ field: "excerpt", locale: "en", source: "manual", sourceHash: "old" }),
        row({ field: "body", locale: "en", source: "manual", sourceHash: "old" }),
      ];
      const result = await service.generateMissing({ entityType: "post", locale: "en" }, "u");
      expect(result.processedEntities).toBe(0);
      expect(result.translatedFields).toBe(0);
      expect(translate.translateForContent).not.toHaveBeenCalled();
    });

    it("preserves partial progress when a later entity fails", async () => {
      const many = [
        { id: "p1", title: "A", excerpt: "e", body: "b" },
        { id: "p2", title: "B", excerpt: "e", body: "b" },
        { id: "p3", title: "C", excerpt: "e", body: "b" },
      ];
      posts.find.mockResolvedValue(many);
      posts.findOneBy.mockImplementation(async ({ id }: { id: string }) => many.find((p) => p.id === id) ?? null);
      translate.translateForContent.mockImplementation(async (texts: string[], locale: string) => {
        if (texts[0] === "B") throw new ServiceUnavailableException("DeepL falhou");
        return texts.map((text) => `${locale}:${text}`);
      });
      const result = await service.generateMissing({ entityType: "post", locale: "en", limit: 10 }, "u");
      expect(result.processedEntities).toBe(3);
      expect(result.failedEntities).toEqual([
        expect.objectContaining({ entityId: "p2", label: "B", reason: "DeepL falhou" }),
      ]);
      expect(result.translatedFields).toBe(6);
      expect(rows.save).toHaveBeenCalledTimes(2);
    });

    it("reports remainingEntities beyond the batch limit", async () => {
      const many = Array.from({ length: 5 }, (_, i) => ({
        id: `p${i}`,
        title: `T${i}`,
        excerpt: "e",
        body: "b",
      }));
      posts.find.mockResolvedValue(many);
      posts.findOneBy.mockImplementation(async ({ id }: { id: string }) => many.find((p) => p.id === id) ?? null);
      const result = await service.generateMissing({ entityType: "post", locale: "fr", limit: 2 }, "u");
      expect(result.processedEntities).toBe(2);
      expect(result.remainingEntities).toBe(3);
      expect(result.translatedFields).toBe(6);
    });

    it("returns empty when area and entityType do not overlap", async () => {
      const result = await service.generateMissing({ area: "faq", entityType: "post" }, "u");
      expect(result).toEqual({
        processedEntities: 0,
        translatedFields: 0,
        skippedManual: 0,
        failedEntities: [],
        remainingEntities: 0,
        tags: [],
      });
    });
  });

  describe("custom_page block fields", () => {
    const page = {
      id: "cp1",
      slug: "equipa",
      title: "Equipa",
      intro: "Intro",
      seoTitle: null,
      seoDescription: null,
      blocks: [
        {
          id: "aaaaaaaa-1111-2222-3333-444444444444",
          type: "heading",
          level: 2,
          text: "Título do bloco",
        },
        {
          id: "bbbbbbbb-1111-2222-3333-444444444444",
          type: "split",
          imagePosition: "left",
          content: "Texto longo",
          imageUrl: "/media/pages/a.jpg",
          alt: "Foto",
        },
      ],
    };

    beforeEach(() => {
      customPages.findOneBy.mockImplementation(async ({ id }: { id: string }) =>
        id === page.id ? page : null,
      );
      customPages.find.mockResolvedValue([page]);
    });

    it("lists static and block fields with friendly labels", async () => {
      const result = await service.listByEntity("custom_page", "cp1");
      expect(result.pt.title).toBe("Equipa");
      expect(result.pt.intro).toBe("Intro");
      const blockFields = Object.keys(result.pt).filter((field) => field.startsWith("b:"));
      expect(blockFields.length).toBeGreaterThanOrEqual(3);
      expect(blockFields.every((field) => field.length <= 60)).toBe(true);
      expect(result.fieldLabels).toEqual(
        expect.objectContaining({
          [blockFields[0]!]: expect.stringMatching(/^Bloco /),
        }),
      );
      expect(result.items.some((item) => item.field.startsWith("b:") && item.status === "missing")).toBe(
        true,
      );
    });

    it("generates DeepL for block fields without overwriting manual ones", async () => {
      const headingField = Object.keys(
        (await service.listByEntity("custom_page", "cp1")).pt,
      ).find((field) => field.endsWith(":text"));
      expect(headingField).toBeTruthy();
      stored = [
        {
          id: "man-block",
          entityType: "custom_page",
          entityId: "cp1",
          field: headingField!,
          locale: "en",
          value: "Manual heading",
          source: "manual",
          sourceHash: "old",
          updatedAt: NOW,
          updatedBy: "u",
        },
      ];
      const result = await service.generate(
        { entityType: "custom_page", entityId: "cp1", locale: "en", overwriteManual: false },
        "u",
      );
      expect(result.keptManual.some((item) => item.field === headingField)).toBe(true);
      const saved = (rows.save.mock.calls[0]?.[0] ?? []) as Row[];
      expect(saved.every((row) => row.id !== "man-block")).toBe(true);
      expect(saved.some((row) => row.field.startsWith("b:") && row.source === "deepl")).toBe(true);
    });

    it("includes block fields in the entity summary", async () => {
      const summary = await service.summarizeEntityType("custom_page");
      expect(summary.items.cp1?.missingCount).toBeGreaterThan(3);
      expect(summary.items.cp1?.en).toBe("missing");
    });

    it("deleteOrphanCustomPageBlockFields removes only obsolete b: rows", async () => {
      stored = [
        {
          id: "keep",
          entityType: "custom_page",
          entityId: "cp1",
          field: "b:aaaaaaaa1111:text",
          locale: "en",
          value: "Keep",
          source: "deepl",
          sourceHash: "h",
          updatedAt: NOW,
          updatedBy: null,
        },
        {
          id: "drop",
          entityType: "custom_page",
          entityId: "cp1",
          field: "b:goneblock000:content",
          locale: "en",
          value: "Drop",
          source: "deepl",
          sourceHash: "h",
          updatedAt: NOW,
          updatedBy: null,
        },
        {
          id: "title-en",
          entityType: "custom_page",
          entityId: "cp1",
          field: "title",
          locale: "en",
          value: "Team",
          source: "deepl",
          sourceHash: "h",
          updatedAt: NOW,
          updatedBy: null,
        },
      ];
      rows.find.mockResolvedValueOnce(stored);
      rows.delete.mockResolvedValue({ affected: 1 });
      const deleted = await service.deleteOrphanCustomPageBlockFields("cp1", [
        "b:aaaaaaaa1111:text",
      ]);
      expect(deleted).toBe(1);
      expect(rows.delete).toHaveBeenCalledWith(["drop"]);
    });
  });
});
