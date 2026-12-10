import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import {
  CUSTOM_PAGE_MESSAGES,
  CustomPagesService,
} from "./custom-pages.service";

const actor = {
  id: "u1",
  role: "ADMIN",
  email: "a@b.pt",
  name: "A",
  mustChangePassword: false,
};

function uniqueViolation() {
  return new QueryFailedError("q", [], Object.assign(new Error("dup"), { code: "23505" }));
}

describe("CustomPagesService", () => {
  const pages = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x) => ({ ...x })),
    save: vi.fn(async (x) => ({ id: x.id ?? "p1", createdAt: new Date(), updatedAt: new Date(), ...x })),
    remove: vi.fn(),
  };
  const audit = { record: vi.fn().mockResolvedValue({}) };
  const translations = {
    enqueueStaleDeeplRefresh: vi.fn().mockResolvedValue(true),
    deleteForEntity: vi.fn().mockResolvedValue(0),
    deleteOrphanCustomPageBlockFields: vi.fn().mockResolvedValue(0),
  };
  const redis = {
    getJson: vi.fn().mockResolvedValue(null),
    setJson: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
  };
  let service: CustomPagesService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.getJson.mockResolvedValue(null);
    service = new CustomPagesService(
      pages as never,
      audit as never,
      translations as never,
      redis as never,
    );
  });

  it("listAdmin maps blockCount and orders by updatedAt DESC", async () => {
    pages.find.mockResolvedValue([
      {
        id: "p1",
        slug: "a",
        title: "A",
        status: "DRAFT",
        publishedAt: null,
        blocks: [{ id: "1", type: "heading", level: 2, text: "T" }],
        updatedAt: new Date(),
        createdAt: new Date(),
      },
    ]);
    const list = await service.listAdmin();
    expect(pages.find).toHaveBeenCalledWith({ order: { updatedAt: "DESC" } });
    expect(list[0]?.blockCount).toBe(1);
  });

  it("rejects reserved and invalid addresses", async () => {
    await expect(
      service.create({ title: "Admin", slug: "admin" } as never, actor as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({ title: "X", slug: "A" } as never, actor as never),
    ).rejects.toThrow(CUSTOM_PAGE_MESSAGES.invalidSlug);
  });

  it("auto-slugifies from title and audits create", async () => {
    const saved = await service.create(
      {
        title: "Equipa Júnior",
        status: "PUBLISHED",
        blocks: [
          { id: "h1", type: "heading", level: 2, text: "Bem-vindos" },
          { id: "t1", type: "text", content: "Texto" },
        ],
      } as never,
      actor as never,
    );
    expect(pages.create).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "equipa-junior",
        status: "PUBLISHED",
        publishedAt: expect.any(Date),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CUSTOM_PAGE_CREATED", entityId: saved.id }),
    );
  });

  it("returns 409 on duplicate slug", async () => {
    pages.save.mockRejectedValueOnce(uniqueViolation());
    await expect(
      service.create({ title: "Dup", slug: "dup" } as never, actor as never),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("validates callout href with isSafeHref", async () => {
    await expect(
      service.create(
        {
          title: "X",
          slug: "pagina-x",
          blocks: [
            {
              id: "c1",
              type: "callout",
              text: "Olá",
              buttonText: "Ir",
              buttonHref: "javascript:alert(1)",
            },
          ],
        } as never,
        actor as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("getPublishedBySlug 404s drafts and returns published", async () => {
    pages.findOneBy.mockResolvedValueOnce(null);
    await expect(service.getPublishedBySlug("rascunho")).rejects.toBeInstanceOf(NotFoundException);

    pages.findOneBy.mockResolvedValueOnce({
      id: "p1",
      slug: "ok",
      status: "PUBLISHED",
      title: "OK",
      blocks: [],
    });
    await expect(service.getPublishedBySlug("ok")).resolves.toMatchObject({ slug: "ok" });
    expect(pages.findOneBy).toHaveBeenCalledWith({ slug: "ok", status: "PUBLISHED" });
  });

  it("update refreshes translations on text changes and sets publishedAt once", async () => {
    pages.findOneBy.mockResolvedValue({
      id: "p1",
      slug: "antiga",
      title: "Antiga",
      status: "DRAFT",
      publishedAt: null,
      intro: null,
      seoTitle: null,
      seoDescription: null,
      blocks: [],
    });
    const saved = await service.update(
      "p1",
      { title: "Nova", status: "PUBLISHED" } as never,
      actor as never,
    );
    expect(saved.publishedAt).toEqual(expect.any(Date));
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("custom_page", "p1");
    expect(translations.deleteOrphanCustomPageBlockFields).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CUSTOM_PAGE_UPDATED" }),
    );
  });

  it("update refreshes translations and cleans orphan block fields when only blocks change", async () => {
    pages.findOneBy.mockResolvedValue({
      id: "p1",
      slug: "pagina",
      title: "Página",
      status: "PUBLISHED",
      publishedAt: new Date(),
      intro: null,
      seoTitle: null,
      seoDescription: null,
      blocks: [
        { id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", type: "heading", level: 2, text: "Velho" },
      ],
    });
    await service.update(
      "p1",
      {
        blocks: [
          {
            id: "11111111-2222-3333-4444-555555555555",
            type: "split",
            imagePosition: "left",
            content: "Novo texto",
            imageUrl: "/media/pages/a.jpg",
            alt: "Foto",
          },
        ],
      } as never,
      actor as never,
    );
    expect(translations.deleteOrphanCustomPageBlockFields).toHaveBeenCalledWith(
      "p1",
      expect.arrayContaining([expect.stringMatching(/^b:[a-zA-Z0-9_-]+:(content|alt)$/)]),
    );
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("custom_page", "p1");
  });

  it("rejects unsafe split button destinations and gallery image addresses", async () => {
    await expect(
      service.create(
        {
          title: "X",
          slug: "pagina-y",
          blocks: [
            {
              id: "s1",
              type: "split",
              imagePosition: "right",
              content: "Texto",
              imageUrl: "/media/pages/ok.jpg",
              alt: "Alt",
              buttonText: "Ir",
              buttonHref: "javascript:alert(1)",
            },
          ],
        } as never,
        actor as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create(
        {
          title: "X",
          slug: "pagina-z",
          blocks: [
            {
              id: "g1",
              type: "gallery",
              columns: 2,
              items: [
                {
                  id: "i1",
                  imageUrl: "javascript:alert(1)",
                  alt: "X",
                },
              ],
            },
          ],
        } as never,
        actor as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("accepts faq and stats blocks", async () => {
    await service.create(
      {
        title: "Factos",
        slug: "factos",
        blocks: [
          {
            id: "f1",
            type: "faq",
            title: "Perguntas",
            items: [{ id: "q1", question: "Quando?", answer: "Amanhã" }],
          },
          {
            id: "n1",
            type: "stats",
            items: [{ id: "s1", value: "15+", caption: "Anos" }],
          },
        ],
      } as never,
      actor as never,
    );
    expect(pages.create).toHaveBeenCalledWith(
      expect.objectContaining({
        blocks: expect.arrayContaining([
          expect.objectContaining({ type: "faq" }),
          expect.objectContaining({ type: "stats" }),
        ]),
      }),
    );
  });

  it("remove deletes translations and audits", async () => {
    pages.findOneBy.mockResolvedValue({
      id: "p1",
      slug: "x",
      title: "X",
      status: "DRAFT",
      blocks: [],
    });
    await expect(service.remove("p1", actor as never)).resolves.toEqual({ ok: true });
    expect(translations.deleteForEntity).toHaveBeenCalledWith("custom_page", "p1");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CUSTOM_PAGE_DELETED" }),
    );
  });

  it("draftPagePaths returns /slug set for drafts", async () => {
    pages.find.mockResolvedValue([{ slug: "rascunho" }, { slug: "outra" }]);
    await expect(service.draftPagePaths()).resolves.toEqual(
      new Set(["/rascunho", "/outra"]),
    );
  });

  it("listPublishedPublic caches the published list", async () => {
    pages.find.mockResolvedValue([
      { slug: "a", title: "A", updatedAt: new Date("2026-01-01T00:00:00Z") },
    ]);
    const list = await service.listPublishedPublic();
    expect(list).toHaveLength(1);
    expect(redis.setJson).toHaveBeenCalled();

    redis.getJson.mockResolvedValueOnce([{ slug: "cached", title: "C", updatedAt: new Date() }]);
    await expect(service.listPublishedPublic()).resolves.toEqual([
      expect.objectContaining({ slug: "cached" }),
    ]);
  });
});
