import { describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import { PUBLIC_NAV_CACHE_KEY } from "../common/cache-keys";
import { NAV_MESSAGES, NavService, historyPayloadIsEmpty } from "./nav.service";
import type { CreateNavItemDto, ReorderNavDto, UpdateNavItemDto } from "./nav.dto";

type Row = {
  id: string;
  key: string;
  parentId: string | null;
  href: string | null;
  label: string;
  sortOrder: number;
  visible: boolean;
  openInNewTab: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const NOW = new Date("2026-12-01T10:00:00Z");

function nav(
  id: string,
  parentId: string | null,
  sortOrder: number,
  extra: Partial<Row> = {},
): Row {
  return {
    id,
    key: id.replace(/^nav_/, ""),
    parentId,
    href: `/${id.replace(/^nav_/, "")}`,
    label: id,
    sortOrder,
    visible: true,
    openInNewTab: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
}

function seedRows(): Row[] {
  return [
    nav("nav_home", null, 0, { href: "/", label: "Início" }),
    nav("nav_club", null, 1, { href: null, label: "O Clube" }),
    nav("nav_history", "nav_club", 0, { href: "/historia", label: "História", key: "history" }),
    nav("nav_coaches", "nav_club", 1, { href: "/coaches", label: "Coaches", key: "coaches" }),
    nav("nav_news", null, 2, { href: "/noticias", label: "Notícias", key: "news" }),
  ];
}

/** In-memory NavItem repository with transaction rollback, shared by service and manager. */
function makeStore(initial: Row[]) {
  let rows = initial;
  let counter = 0;
  const repo = {
    find: vi.fn(async () => [...rows].sort((a, b) => a.sortOrder - b.sortOrder)),
    findOneBy: vi.fn(async ({ id }: { id: string }) => rows.find((r) => r.id === id) ?? null),
    count: vi.fn(
      async ({ where }: { where: { parentId: string } }) =>
        rows.filter((r) => r.parentId === where.parentId).length,
    ),
    create: vi.fn((data: Partial<Row>) => ({ ...data }) as Row),
    save: vi.fn(async (input: Row | Row[]) => {
      const list = Array.isArray(input) ? input : [input];
      for (const item of list) {
        if (!item.id) {
          counter += 1;
          item.id = `new_${counter}`;
          item.createdAt = NOW;
          rows.push(item);
        }
        item.updatedAt = NOW;
      }
      return input;
    }),
    remove: vi.fn(async (item: Row) => {
      rows = rows.filter((r) => r.id !== item.id);
      return item;
    }),
  };
  const manager = {
    getRepository: vi.fn(() => repo),
    query: vi.fn(async () => []),
  };
  const dataSource = {
    transaction: vi.fn(async (work: (m: typeof manager) => Promise<unknown>) => {
      const snapshot = rows.map((r) => ({ ...r }));
      try {
        return await work(manager);
      } catch (error) {
        rows = snapshot;
        throw error;
      }
    }),
  };
  manager.getRepository.mockImplementation(() => repo);
  return { repo, manager, dataSource, rows: () => rows };
}

const ACTOR = { id: "admin-1", role: "ADMIN" };

function setup(initial: Row[] = seedRows()) {
  const store = makeStore(initial);
  const exists = () => ({ exists: vi.fn().mockResolvedValue(true) });
  const people = exists();
  const posts = exists();
  const events = exists();
  const gallery = exists();
  const sponsors = exists();
  const redis = {
    getJson: vi.fn().mockResolvedValue(null),
    setJson: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
  };
  const modules = { listPublicEnabledMap: vi.fn().mockResolvedValue({}) };
  const history = {
    getPublic: vi.fn().mockResolvedValue({
      page: null,
      foundedYear: null,
      founderName: null,
      milestones: [{ id: "m1" }],
    }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const translations = {
    enqueueStaleDeeplRefresh: vi.fn().mockResolvedValue(true),
    deleteForEntity: vi.fn().mockResolvedValue(0),
  };
  const customPages = {
    draftPagePaths: vi.fn().mockResolvedValue(new Set<string>()),
    listNavPageOptions: vi.fn().mockResolvedValue([]),
  };
  const service = new NavService(
    store.repo as never,
    people as never,
    posts as never,
    events as never,
    gallery as never,
    sponsors as never,
    store.dataSource as never,
    redis as never,
    modules as never,
    history as never,
    audit as never,
    translations as never,
    customPages as never,
  );
  return {
    service,
    store,
    people,
    posts,
    events,
    gallery,
    sponsors,
    redis,
    modules,
    history,
    audit,
    translations,
    customPages,
  };
}

const keysOf = (nodes: Array<{ key: string; children: unknown[] }>) => nodes.map((n) => n.key);

function dbError(code: string) {
  return new QueryFailedError("q", [], Object.assign(new Error("db"), { code }));
}

describe("historyPayloadIsEmpty", () => {
  it("is empty without milestones, texts or founding data", () => {
    expect(historyPayloadIsEmpty(null)).toBe(true);
    expect(historyPayloadIsEmpty({ page: { intro: " ", bodyMarkdown: "" }, milestones: [] })).toBe(true);
    expect(historyPayloadIsEmpty({ milestones: [{}] })).toBe(false);
    expect(historyPayloadIsEmpty({ page: { intro: "Olá" } })).toBe(false);
    expect(historyPayloadIsEmpty({ page: { bodyMarkdown: "# x" } })).toBe(false);
    expect(historyPayloadIsEmpty({ foundedYear: 2010 })).toBe(false);
    expect(historyPayloadIsEmpty({ founderName: "Vítor" })).toBe(false);
    expect(historyPayloadIsEmpty({ founder: { id: "p1" } })).toBe(false);
  });
});

describe("NavService.listPublic", () => {
  it("returns visible items nested and ordered, caching the tree for 120s", async () => {
    const rows = seedRows().reverse();
    rows.push(nav("nav_hidden", null, 9, { visible: false }));
    rows.push(nav("nav_child_of_hidden", "nav_hidden", 0));
    const { service, redis } = setup(rows);

    const tree = await service.listPublic();

    expect(keysOf(tree)).toEqual(["home", "club", "news"]);
    expect(keysOf(tree[1].children)).toEqual(["history", "coaches"]);
    expect(tree[1].href).toBeNull();
    expect(JSON.stringify(tree)).not.toContain("hidden");
    expect(redis.setJson).toHaveBeenCalledWith(PUBLIC_NAV_CACHE_KEY, expect.any(Array), 120);
  });

  it("serves the cached tree without touching the database", async () => {
    const { service, redis, store } = setup();
    redis.getJson.mockResolvedValue([
      { id: "c1", key: "home", label: "Início", href: "/", openInNewTab: false, children: [] },
    ]);
    const tree = await service.listPublic();
    expect(tree).toHaveLength(1);
    expect(store.repo.find).not.toHaveBeenCalled();
  });

  it("omits História when the history page is empty and keeps it when it has content", async () => {
    const empty = setup();
    empty.history.getPublic.mockResolvedValue({
      page: { intro: "", bodyMarkdown: null },
      foundedYear: null,
      founderName: null,
      milestones: [],
    });
    expect(keysOf((await empty.service.listPublic())[1].children)).toEqual(["coaches"]);

    const filled = setup();
    expect(keysOf((await filled.service.listPublic())[1].children)).toEqual(["history", "coaches"]);
  });

  it("keeps História when the emptiness check throws (fail-open)", async () => {
    const ctx = setup();
    ctx.history.getPublic.mockRejectedValue(new Error("db down"));
    expect(keysOf((await ctx.service.listPublic())[1].children)).toEqual(["history", "coaches"]);
  });

  it("omits items whose module is disabled, by key or by href, without checking their content", async () => {
    const rows = [...seedRows(), nav("nav_custom_events", null, 8, { key: "my_events", href: "/eventos" })];
    const ctx = setup(rows);
    ctx.modules.listPublicEnabledMap.mockResolvedValue({ history: false, news: false, events: false });
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree)).toEqual(["home", "club"]);
    expect(keysOf(tree[1].children)).toEqual(["coaches"]);
    expect(ctx.history.getPublic).not.toHaveBeenCalled();
    expect(ctx.posts.exists).not.toHaveBeenCalled();
    expect(ctx.events.exists).not.toHaveBeenCalled();
  });

  it("omits links to pages without content and drops parents left empty", async () => {
    const ctx = setup();
    ctx.people.exists.mockResolvedValue(false);
    ctx.posts.exists.mockResolvedValue(false);
    ctx.history.getPublic.mockResolvedValue({ page: null, milestones: [] });
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree)).toEqual(["home"]);
    expect(ctx.people.exists).toHaveBeenCalledWith({
      where: { published: true, publicationConsent: true, role: "COACH" },
    });
  });

  it("checks each kind of content with its own published/active filter", async () => {
    const rows = [
      nav("nav_fighters", null, 0, { key: "fighters", href: "/lutadores" }),
      nav("nav_sponsors", null, 1, { key: "sponsors", href: "/patrocinadores" }),
      nav("nav_events", null, 2, { key: "events", href: "/eventos" }),
      nav("nav_gallery", null, 3, { key: "gallery", href: "/galeria" }),
      nav("nav_news", null, 4, { key: "news", href: "/noticias" }),
    ];
    const ctx = setup(rows);
    await ctx.service.listPublic();
    expect(ctx.people.exists).toHaveBeenCalledWith({
      where: { published: true, publicationConsent: true, role: "FIGHTER" },
    });
    expect(ctx.sponsors.exists).toHaveBeenCalledWith({ where: { active: true } });
    expect(ctx.events.exists).toHaveBeenCalledWith({ where: { published: true } });
    expect(ctx.gallery.exists).toHaveBeenCalledWith({ where: { published: true } });
    expect(ctx.posts.exists).toHaveBeenCalledWith({ where: { published: true } });
  });

  it("keeps links when a content or module lookup fails (fail-open)", async () => {
    const ctx = setup();
    ctx.modules.listPublicEnabledMap.mockRejectedValue(new Error("redis+db down"));
    ctx.people.exists.mockRejectedValue(new Error("db"));
    ctx.posts.exists.mockRejectedValue(new Error("db"));
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree)).toEqual(["home", "club", "news"]);
    expect(keysOf(tree[1].children)).toEqual(["history", "coaches"]);
  });

  it("falls back to the default menu when the table is empty (not cached, never 500)", async () => {
    const ctx = setup([]);
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree)).toEqual([
      "home",
      "club",
      "modalities",
      "schedule",
      "news_group",
      "association",
      "contact",
    ]);
    expect(keysOf(tree[1].children)).toEqual(["history", "coaches", "fighters", "sponsors"]);
    expect(ctx.redis.setJson).not.toHaveBeenCalled();
  });

  it("falls back to the default menu (with the same filters) when the query throws", async () => {
    const ctx = setup();
    ctx.store.repo.find.mockRejectedValue(new Error("connection refused"));
    ctx.modules.listPublicEnabledMap.mockResolvedValue({ sponsors: false, news: false });
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree[1].children)).toEqual(["history", "coaches", "fighters"]);
    expect(keysOf(tree[4].children)).toEqual(["events", "gallery"]);
    expect(ctx.redis.setJson).not.toHaveBeenCalled();
  });

  it("still works when Redis reads fail", async () => {
    const ctx = setup();
    ctx.redis.getJson.mockRejectedValue(new Error("redis down"));
    ctx.redis.setJson.mockRejectedValue(new Error("redis down"));
    expect(await ctx.service.listPublic()).not.toHaveLength(0);
  });

  it("honours an admin who hid every item (no fallback to the defaults)", async () => {
    const ctx = setup(seedRows().map((r) => ({ ...r, visible: false })));
    expect(await ctx.service.listPublic()).toEqual([]);
  });

  it("hides menu items that point at a draft custom page", async () => {
    const rows = [
      nav("nav_home", null, 0, { href: "/", label: "Início", key: "home" }),
      nav("nav_custom", null, 1, {
        href: "/equipa-junior",
        label: "Júnior",
        key: "custom_junior",
      }),
    ];
    const ctx = setup(rows);
    ctx.customPages.draftPagePaths.mockResolvedValue(new Set(["/equipa-junior"]));
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree)).toEqual(["home"]);
  });
});

describe("NavService admin reads", () => {
  it("lists the full tree including hidden items, with the public hidden reason", async () => {
    const rows = seedRows();
    rows.push(nav("nav_secret", "nav_club", 5, { visible: false, key: "secret" }));
    const ctx = setup(rows);
    ctx.modules.listPublicEnabledMap.mockResolvedValue({ news: false });
    ctx.history.getPublic.mockResolvedValue({ page: null, milestones: [] });

    const tree = await ctx.service.listAdmin();
    const club = tree.find((n) => n.key === "club");
    expect(keysOf(club?.children ?? [])).toEqual(["history", "coaches", "secret"]);
    expect(club?.children[0].publicHiddenReason).toBe("history_empty");
    expect(club?.children[1].publicHiddenReason).toBeNull();
    expect(club?.children[2].visible).toBe(false);
    expect(tree.find((n) => n.key === "news")?.publicHiddenReason).toBe("module_disabled");
    expect(tree.find((n) => n.key === "home")?.publicHiddenReason).toBeNull();
  });

  it("getAdmin returns the item or 404", async () => {
    const ctx = setup();
    expect((await ctx.service.getAdmin("nav_home")).key).toBe("home");
    await expect(ctx.service.getAdmin("nope")).rejects.toThrow(NotFoundException);
  });

  it("includes unreachable rows in the admin tree so they can be fixed", async () => {
    const rows = [
      ...seedRows(),
      nav("nav_orphan", "ghost", 7, { key: "orphan", label: "Órfão" }),
      nav("nav_cycle_a", "nav_cycle_b", 8, { key: "cycle_a", label: "Ciclo A" }),
      nav("nav_cycle_b", "nav_cycle_a", 9, { key: "cycle_b", label: "Ciclo B" }),
    ];
    const ctx = setup(rows);
    const tree = await ctx.service.listAdmin();
    expect(keysOf(tree)).toContain("orphan");
    expect(keysOf(tree)).toContain("cycle_a");
    expect(keysOf(tree)).toContain("cycle_b");
  });
});

describe("NavService.create", () => {
  const dto = (extra: Partial<CreateNavItemDto> = {}): CreateNavItemDto =>
    ({ key: "faq", label: "FAQ", href: "/faq", ...extra }) as CreateNavItemDto;

  it("appends after the last sibling, audits inside the transaction and clears the cache after commit", async () => {
    const ctx = setup();
    const order: string[] = [];
    ctx.audit.record.mockImplementation(async () => {
      order.push("audit");
    });
    ctx.redis.del.mockImplementation(async () => {
      order.push("cache-del");
    });
    ctx.store.dataSource.transaction.mockImplementationOnce(async (work) => {
      const result = await work(ctx.store.manager);
      order.push("commit");
      return result;
    });

    const created = await ctx.service.create(dto({ parentId: "nav_club" }), ACTOR);

    expect(created).toMatchObject({ key: "faq", label: "FAQ", parentId: "nav_club", sortOrder: 2, visible: true, openInNewTab: false });
    expect(order).toEqual(["audit", "commit", "cache-del"]);
    expect(ctx.redis.del).toHaveBeenCalledWith(PUBLIC_NAV_CACHE_KEY);
    expect(ctx.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "admin-1",
        actorRole: "ADMIN",
        action: "NAV_ITEM_CREATED",
        entityType: "NavItem",
        entityId: created.id,
      }),
      ctx.store.manager,
    );
    expect(ctx.store.manager.query).toHaveBeenCalledWith(
      `SELECT pg_advisory_xact_lock(hashtext('nav_item'))`,
    );
  });

  it("starts at 1 for the first child and honours an explicit sortOrder and flags", async () => {
    const ctx = setup();
    const first = await ctx.service.create(dto({ key: "a", parentId: "nav_home" }), ACTOR);
    expect(first.sortOrder).toBe(1);
    const explicit = await ctx.service.create(
      dto({ key: "b", sortOrder: 7, visible: false, openInNewTab: true, href: "https://x.pt" }),
      ACTOR,
    );
    expect(explicit).toMatchObject({ sortOrder: 7, visible: false, openInNewTab: true, href: "https://x.pt" });
    const parentOnly = await ctx.service.create(dto({ key: "c", href: null }), ACTOR);
    expect(parentOnly.href).toBeNull();
    expect(parentOnly.sortOrder).toBe(8);
  });

  it("rejects a missing parent, a duplicate key and a third level, without audit or cache clear", async () => {
    const ctx = setup();
    await expect(ctx.service.create(dto({ parentId: "ghost" }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.parentNotFound,
    );
    await expect(ctx.service.create(dto({ key: "home" }), ACTOR)).rejects.toThrow(ConflictException);
    await expect(ctx.service.create(dto({ parentId: "nav_history" }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.tooDeep,
    );
    expect(ctx.audit.record).not.toHaveBeenCalled();
    expect(ctx.redis.del).not.toHaveBeenCalled();
    expect(ctx.store.rows()).toHaveLength(5);
  });

  it("maps a unique violation raced past the pre-check to 409", async () => {
    const ctx = setup();
    ctx.store.repo.save.mockRejectedValueOnce(dbError("23505"));
    await expect(ctx.service.create(dto(), ACTOR)).rejects.toThrow(NAV_MESSAGES.keyTaken);
  });

  it("maps a parent FK race to 400 «parent not found»", async () => {
    const ctx = setup();
    ctx.store.repo.save.mockRejectedValueOnce(dbError("23503"));
    await expect(ctx.service.create(dto(), ACTOR)).rejects.toThrow(NAV_MESSAGES.parentNotFound);
  });

  it("rethrows unexpected errors", async () => {
    const ctx = setup();
    ctx.store.repo.save.mockRejectedValueOnce(new Error("boom"));
    await expect(ctx.service.create(dto(), ACTOR)).rejects.toThrow("boom");
  });
});

describe("NavService.update", () => {
  const patch = (value: Partial<UpdateNavItemDto>) => value as UpdateNavItemDto;

  it("updates the given fields, audits them, clears the cache and queues a translation refresh on a new label", async () => {
    const ctx = setup();
    const saved = await ctx.service.update(
      "nav_coaches",
      patch({ label: "Treinadores", visible: false, openInNewTab: true, href: "/equipa", sortOrder: 4, key: "team" }),
      ACTOR,
    );
    expect(saved).toMatchObject({
      label: "Treinadores",
      visible: false,
      openInNewTab: true,
      href: "/equipa",
      sortOrder: 4,
      key: "team",
      parentId: "nav_club",
    });
    expect(ctx.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "NAV_ITEM_UPDATED",
        entityId: "nav_coaches",
        metadata: { fields: ["label", "visible", "openInNewTab", "href", "sortOrder", "key"] },
      }),
      ctx.store.manager,
    );
    expect(ctx.redis.del).toHaveBeenCalledWith(PUBLIC_NAV_CACHE_KEY);
    expect(ctx.translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("nav_item", "nav_coaches");
    expect(ctx.store.manager.query).toHaveBeenCalledWith(
      `SELECT pg_advisory_xact_lock(hashtext('nav_item'))`,
    );
  });

  it("does not queue a refresh when the label is unchanged, and can clear the href", async () => {
    const ctx = setup();
    const saved = await ctx.service.update("nav_news", patch({ visible: false, href: null }), ACTOR);
    expect(saved.href).toBeNull();
    expect(ctx.translations.enqueueStaleDeeplRefresh).not.toHaveBeenCalled();
  });

  it("moves an item to another parent or to the top level", async () => {
    const ctx = setup();
    expect((await ctx.service.update("nav_news", patch({ parentId: "nav_club" }), ACTOR)).parentId).toBe(
      "nav_club",
    );
    expect((await ctx.service.update("nav_coaches", patch({ parentId: null }), ACTOR)).parentId).toBeNull();
  });

  it("404 for an unknown item, 400 for an empty patch", async () => {
    const ctx = setup();
    await expect(ctx.service.update("nope", patch({ label: "x" }), ACTOR)).rejects.toThrow(NotFoundException);
    await expect(ctx.service.update("nav_home", patch({}), ACTOR)).rejects.toThrow(BadRequestException);
    await expect(ctx.service.update("nav_home", patch({ label: undefined }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.emptyUpdate,
    );
  });

  it("rejects cycles and rolls the change back", async () => {
    const ctx = setup();
    await expect(ctx.service.update("nav_club", patch({ parentId: "nav_club" }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.cycle,
    );
    await expect(
      ctx.service.update("nav_club", patch({ parentId: "nav_history" }), ACTOR),
    ).rejects.toThrow(NAV_MESSAGES.cycle);
    expect(ctx.store.rows().find((r) => r.id === "nav_club")?.parentId).toBeNull();
    expect(ctx.audit.record).not.toHaveBeenCalled();
    expect(ctx.redis.del).not.toHaveBeenCalled();
  });

  it("rejects a missing parent, a duplicate key and a third level", async () => {
    const ctx = setup();
    await expect(ctx.service.update("nav_home", patch({ parentId: "ghost" }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.parentNotFound,
    );
    await expect(ctx.service.update("nav_home", patch({ key: "news" }), ACTOR)).rejects.toThrow(
      ConflictException,
    );
    // Keeping its own key is fine.
    await expect(ctx.service.update("nav_home", patch({ key: "home" }), ACTOR)).resolves.toBeDefined();
    // Moving a parent that has children under another parent would create three levels.
    await expect(ctx.service.update("nav_club", patch({ parentId: "nav_news" }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.tooDeep,
    );
  });

  it("maps a parent FK race to 400 «parent not found»", async () => {
    const ctx = setup();
    ctx.store.repo.save.mockRejectedValueOnce(dbError("23503"));
    await expect(ctx.service.update("nav_home", patch({ label: "X" }), ACTOR)).rejects.toThrow(
      NAV_MESSAGES.parentNotFound,
    );
  });
});

describe("NavService.remove", () => {
  it("deletes a leaf, audits, drops its translations and clears the cache", async () => {
    const ctx = setup();
    await expect(ctx.service.remove("nav_news", ACTOR)).resolves.toEqual({ ok: true });
    expect(ctx.store.rows().some((r) => r.id === "nav_news")).toBe(false);
    expect(ctx.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "NAV_ITEM_DELETED", entityId: "nav_news" }),
      ctx.store.manager,
    );
    expect(ctx.translations.deleteForEntity).toHaveBeenCalledWith("nav_item", "nav_news");
    expect(ctx.redis.del).toHaveBeenCalledWith(PUBLIC_NAV_CACHE_KEY);
    expect(ctx.store.manager.query).toHaveBeenCalledWith(
      `SELECT pg_advisory_xact_lock(hashtext('nav_item'))`,
    );
  });

  it("409 «Move ou apaga os itens filhos primeiro.» when the item has children", async () => {
    const ctx = setup();
    const error = await ctx.service.remove("nav_club", ACTOR).catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.message).toBe("Move ou apaga os itens filhos primeiro.");
    expect(ctx.store.repo.remove).not.toHaveBeenCalled();
    expect(ctx.redis.del).not.toHaveBeenCalled();
    expect(ctx.translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("404 for an unknown item, and 409 when the foreign key still blocks the delete", async () => {
    const ctx = setup();
    await expect(ctx.service.remove("nope", ACTOR)).rejects.toThrow(NotFoundException);
    ctx.store.repo.remove.mockRejectedValueOnce(dbError("23503"));
    await expect(ctx.service.remove("nav_news", ACTOR)).rejects.toThrow(NAV_MESSAGES.hasChildren);
  });
});

describe("NavService.reorder", () => {
  const body = (items: ReorderNavDto["items"]) => ({ items }) as ReorderNavDto;

  it("persists the new order and parents in one transaction, then clears the cache", async () => {
    const ctx = setup();
    const result = await ctx.service.reorder(
      body([
        { id: "nav_news", parentId: "nav_club", sortOrder: 0 },
        { id: "nav_history", parentId: "nav_club", sortOrder: 1 },
        { id: "nav_coaches", parentId: "nav_club", sortOrder: 2 },
        { id: "nav_home", parentId: null, sortOrder: 0 },
      ]),
      ACTOR,
    );
    expect(result).toEqual({ ok: true, updated: 3 });
    const rows = ctx.store.rows();
    expect(rows.find((r) => r.id === "nav_news")).toMatchObject({ parentId: "nav_club", sortOrder: 0 });
    expect(rows.find((r) => r.id === "nav_history")?.sortOrder).toBe(1);
    expect(rows.find((r) => r.id === "nav_coaches")?.sortOrder).toBe(2);
    expect(ctx.store.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(ctx.store.repo.save).toHaveBeenCalledTimes(1);
    expect(ctx.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "NAV_ITEM_REORDERED",
        metadata: { count: 4, changed: 3 },
      }),
      ctx.store.manager,
    );
    expect(ctx.redis.del).toHaveBeenCalledWith(PUBLIC_NAV_CACHE_KEY);
    expect(ctx.store.manager.query).toHaveBeenCalledWith(
      `SELECT pg_advisory_xact_lock(hashtext('nav_item'))`,
    );
  });

  it("skips the write when nothing changed", async () => {
    const ctx = setup();
    const result = await ctx.service.reorder(body([{ id: "nav_home", parentId: null, sortOrder: 0 }]), ACTOR);
    expect(result.updated).toBe(0);
    expect(ctx.store.repo.save).not.toHaveBeenCalled();
  });

  it("rejects unknown ids and unknown parents", async () => {
    const ctx = setup();
    await expect(
      ctx.service.reorder(body([{ id: "ghost", parentId: null, sortOrder: 0 }]), ACTOR),
    ).rejects.toThrow(NAV_MESSAGES.unknownItems);
    await expect(
      ctx.service.reorder(body([{ id: "nav_home", parentId: "ghost", sortOrder: 0 }]), ACTOR),
    ).rejects.toThrow(NAV_MESSAGES.parentNotFound);
    expect(ctx.redis.del).not.toHaveBeenCalled();
  });

  it("maps a parent FK race to 400 «parent not found»", async () => {
    const ctx = setup();
    ctx.store.repo.save.mockRejectedValueOnce(dbError("23503"));
    await expect(
      ctx.service.reorder(body([{ id: "nav_home", parentId: null, sortOrder: 1 }]), ACTOR),
    ).rejects.toThrow(NAV_MESSAGES.parentNotFound);
  });

  it("rejects cycles and a third level, leaving the tree untouched", async () => {
    const ctx = setup();
    await expect(
      ctx.service.reorder(
        body([
          { id: "nav_club", parentId: "nav_history", sortOrder: 0 },
          { id: "nav_history", parentId: "nav_club", sortOrder: 0 },
        ]),
        ACTOR,
      ),
    ).rejects.toThrow(NAV_MESSAGES.cycle);
    await expect(
      ctx.service.reorder(body([{ id: "nav_club", parentId: "nav_news", sortOrder: 0 }]), ACTOR),
    ).rejects.toThrow(NAV_MESSAGES.tooDeep);
    const rows = ctx.store.rows();
    expect(rows.find((r) => r.id === "nav_club")?.parentId).toBeNull();
    expect(rows.find((r) => r.id === "nav_history")?.parentId).toBe("nav_club");
    expect(ctx.audit.record).not.toHaveBeenCalled();
    expect(ctx.redis.del).not.toHaveBeenCalled();
  });

  it("still excludes unreachable rows from the public tree", async () => {
    const rows = [
      ...seedRows(),
      nav("nav_orphan", "ghost", 7, { key: "orphan", label: "Órfão" }),
      nav("nav_cycle_a", "nav_cycle_b", 8, { key: "cycle_a", label: "Ciclo A" }),
      nav("nav_cycle_b", "nav_cycle_a", 9, { key: "cycle_b", label: "Ciclo B" }),
    ];
    const ctx = setup(rows);
    const tree = await ctx.service.listPublic();
    expect(keysOf(tree)).not.toContain("orphan");
    expect(keysOf(tree)).not.toContain("cycle_a");
    expect(keysOf(tree)).not.toContain("cycle_b");
  });

});
