import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { INestApplication, Type } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { AssociationMenuCategory, AssociationMenuItem, SiteSettings, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { AssociationMenuController } from "./associacao-menu.controller";
import {
  CreateMenuCategoryDto,
  CreateMenuItemDto,
  ReorderMenuDto,
  SetMenuItemAvailabilityDto,
  UpdateMenuCategoryDto,
  UpdateMenuItemDto,
} from "./associacao-menu.dto";
import { AssociationMenuService, latestUpdate, menuSlugBase } from "./associacao-menu.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const CACHE_KEY = "public:associacao:ementa";

function category(overrides: Partial<AssociationMenuCategory> = {}) {
  return {
    id: "c1",
    name: "Pratos do dia",
    subtitle: "Almoço e jantar, até esgotar.",
    slug: "pratos-do-dia",
    compact: false,
    sortOrder: 1,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-01T10:00:00Z"),
    ...overrides,
  };
}

function item(overrides: Partial<AssociationMenuItem> = {}) {
  return {
    id: "i1",
    categoryId: "c1",
    name: "Prego em prato",
    description: "Bife da vazia grelhado.",
    priceCents: 1150,
    imageUrl: null,
    available: true,
    featured: false,
    sortOrder: 1,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-20T11:40:00Z"),
    ...overrides,
  };
}

const txUpdate = vi.fn();
function repoMock() {
  return {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(async (x) => x),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
    countBy: vi.fn(),
    createQueryBuilder: vi.fn(),
    target: {},
    manager: { transaction: vi.fn(async (cb: (tx: unknown) => Promise<void>) => cb({ update: txUpdate })) },
  };
}

const categories = repoMock();
const items = repoMock();
const settings = { find: vi.fn() };
const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
const modules = { isEnabled: vi.fn() };

const apps = new Map<Type<unknown> | null, INestApplication>();

/** One app per body DTO (Vitest has no decorator metadata; see BodyValidationPipe). */
async function server(dto: Type<unknown> | null = null) {
  let app = apps.get(dto);
  if (!app) {
    const moduleRef = await Test.createTestingModule({
      controllers: [AssociationMenuController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        AssociationMenuService,
        { provide: getRepositoryToken(AssociationMenuCategory), useValue: categories },
        { provide: getRepositoryToken(AssociationMenuItem), useValue: items },
        { provide: getRepositoryToken(SiteSettings), useValue: settings },
        { provide: RedisService, useValue: redis },
        { provide: ModulesService, useValue: modules },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    if (dto) app.useGlobalPipes(new BodyValidationPipe(dto));
    await app.init();
    apps.set(dto, app);
  }
  return request(app.getHttpServer());
}

function maxQuery(max: number | null) {
  const qb = {
    select: vi.fn(),
    where: vi.fn(),
    getRawOne: vi.fn().mockResolvedValue({ max }),
  };
  qb.select.mockReturnValue(qb);
  qb.where.mockReturnValue(qb);
  return qb;
}

afterAll(async () => {
  for (const app of apps.values()) await app.close();
});

beforeEach(() => {
  vi.clearAllMocks();
  modules.isEnabled.mockResolvedValue(true);
  redis.getJson.mockResolvedValue(null);
  settings.find.mockResolvedValue([{ clubName: "VH Team Fighters", associationLogoKey: " branding/assoc.png " }]);
  categories.find.mockResolvedValue([category()]);
  items.find.mockResolvedValue([item()]);
  categories.createQueryBuilder.mockReturnValue(maxQuery(null));
  items.createQueryBuilder.mockReturnValue(maxQuery(null));
  asRole(UserRole.EDITOR);
});

describe("public menu", () => {
  it("404 when the association_menu module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await (await server()).get("/api/public/associacao/ementa");
    expect(res.status).toBe(404);
    expect(modules.isEnabled).toHaveBeenCalledWith("association_menu");
  });

  it("returns ordered categories with their dishes, skips empty ones and caches the result", async () => {
    categories.find.mockResolvedValue([
      category({ id: "c2", name: "Petiscos", slug: "petiscos", subtitle: null, sortOrder: 2 }),
      category(),
      category({ id: "c3", name: "Vazia", slug: "vazia", sortOrder: 3 }),
    ]);
    items.find.mockResolvedValue([
      item({ id: "i2", categoryId: "c1", sortOrder: 2, name: "Arroz de pato", available: false }),
      item(),
      item({ id: "i3", categoryId: "c2", name: "Moelas", priceCents: 650 }),
    ]);
    const res = await (await server()).get("/api/public/associacao/ementa");
    expect(res.status).toBe(200);
    expect(res.body.clubName).toBe("VH Team Fighters");
    expect(res.body.associationLogoKey).toBe("branding/assoc.png");
    expect(res.body.updatedAt).toBe("2026-12-20T11:40:00.000Z");
    expect(res.body.categories.map((c: { slug: string }) => c.slug)).toEqual(["pratos-do-dia", "petiscos"]);
    expect(res.body.categories[0].items.map((i: { id: string }) => i.id)).toEqual(["i1", "i2"]);
    expect(res.body.categories[0].items[1]).toMatchObject({ available: false });
    expect(res.body.categories[0].items[0]).not.toHaveProperty("createdAt");
    expect(redis.setJson).toHaveBeenCalledWith(CACHE_KEY, expect.any(Object), 120);
  });

  it("serves the cached copy without reading the database", async () => {
    redis.getJson.mockResolvedValue({ clubName: "Cache", associationLogoKey: null, updatedAt: null, categories: [] });
    const res = await (await server()).get("/api/public/associacao/ementa");
    expect(res.body.clubName).toBe("Cache");
    expect(categories.find).not.toHaveBeenCalled();
  });

  it("works with no site settings and an empty menu", async () => {
    settings.find.mockResolvedValue([]);
    categories.find.mockResolvedValue([]);
    items.find.mockResolvedValue([]);
    const res = await (await server()).get("/api/public/associacao/ementa");
    expect(res.body).toEqual({ clubName: null, associationLogoKey: null, updatedAt: null, categories: [] });
  });
});

describe("admin menu access", () => {
  it("403 when the module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await (await server()).get("/api/admin/associacao/ementa");
    expect(res.status).toBe(403);
  });

  it("401 without a session and 403 for a role without site.associacao", async () => {
    getSession.mockResolvedValue(null);
    expect((await (await server()).get("/api/admin/associacao/ementa")).status).toBe(401);
    asRole(UserRole.NONE);
    expect((await (await server()).get("/api/admin/associacao/ementa")).status).toBe(403);
  });

  it("lists categories and dishes for an editor", async () => {
    const res = await (await server()).get("/api/admin/associacao/ementa");
    expect(res.status).toBe(200);
    expect(res.body.categories).toHaveLength(1);
    expect(res.body.items).toHaveLength(1);
  });
});

describe("categories", () => {
  it("creates with a slug from the name, the next order and clears the cache", async () => {
    categories.findOneBy.mockResolvedValue(null);
    categories.createQueryBuilder.mockReturnValue(maxQuery(4));
    const res = await (await server(CreateMenuCategoryDto))
      .post("/api/admin/associacao/ementa/categorias")
      .send({ name: "  Sextas-feiras ", subtitle: "  ", compact: true });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Sextas-feiras", slug: "sextas-feiras", subtitle: null, compact: true, sortOrder: 5 });
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
  });

  it("adds -2 when the slug is taken and keeps an explicit order", async () => {
    categories.findOneBy.mockImplementation(async ({ slug }: { slug: string }) =>
      slug === "bebidas" ? category({ slug: "bebidas" }) : null,
    );
    const res = await (await server(CreateMenuCategoryDto))
      .post("/api/admin/associacao/ementa/categorias")
      .send({ name: "Bebidas", sortOrder: 0 });
    expect(res.body).toMatchObject({ slug: "bebidas-2", sortOrder: 0 });
  });

  it("400 on a blank name or an invalid slug", async () => {
    const app = await server(CreateMenuCategoryDto);
    expect((await app.post("/api/admin/associacao/ementa/categorias").send({ name: "   " })).status).toBe(400);
    expect((await app.post("/api/admin/associacao/ementa/categorias").send({ name: "" })).status).toBe(400);
    expect(
      (await app.post("/api/admin/associacao/ementa/categorias").send({ name: "Bebidas", slug: "Não válido" })).status,
    ).toBe(400);
  });

  it("updates name, subtitle, compact and order", async () => {
    categories.findOneBy.mockResolvedValue(category());
    const res = await (await server(UpdateMenuCategoryDto))
      .put("/api/admin/associacao/ementa/categorias/c1")
      .send({ name: " Almoços ", subtitle: "Só ao almoço.", compact: true, sortOrder: 3 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "Almoços", subtitle: "Só ao almoço.", compact: true, sortOrder: 3, slug: "pratos-do-dia" });
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
  });

  it("clears the subtitle with null and 404s an unknown category", async () => {
    categories.findOneBy.mockResolvedValueOnce(category());
    const app = await server(UpdateMenuCategoryDto);
    const cleared = await app.put("/api/admin/associacao/ementa/categorias/c1").send({ subtitle: null });
    expect(cleared.body.subtitle).toBeNull();
    categories.findOneBy.mockResolvedValueOnce(null);
    expect((await app.put("/api/admin/associacao/ementa/categorias/x").send({ name: "A" })).status).toBe(404);
  });

  it("refuses to delete a category that still has dishes", async () => {
    categories.findOneBy.mockResolvedValue(category());
    items.count.mockResolvedValue(2);
    const res = await (await server()).delete("/api/admin/associacao/ementa/categorias/c1");
    expect(res.status).toBe(400);
    expect(res.body.message).toContain("ainda tem 2 pratos");
    expect(categories.remove).not.toHaveBeenCalled();
    items.count.mockResolvedValue(1);
    const one = await (await server()).delete("/api/admin/associacao/ementa/categorias/c1");
    expect(one.body.message).toContain("ainda tem 1 prato.");
  });

  it("deletes an empty category", async () => {
    categories.findOneBy.mockResolvedValue(category());
    items.count.mockResolvedValue(0);
    const res = await (await server()).delete("/api/admin/associacao/ementa/categorias/c1");
    expect(res.status).toBe(200);
    expect(categories.remove).toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
  });

  it("reorders categories in a transaction", async () => {
    categories.countBy.mockResolvedValue(2);
    const res = await (await server(ReorderMenuDto))
      .patch("/api/admin/associacao/ementa/categorias/reordenar")
      .send({ ids: ["c2", "c1"] });
    expect(res.status).toBe(200);
    expect(categories.manager.transaction).toHaveBeenCalled();
    expect(txUpdate).toHaveBeenNthCalledWith(1, categories.target, { id: "c2" }, { sortOrder: 1 });
    expect(txUpdate).toHaveBeenNthCalledWith(2, categories.target, { id: "c1" }, { sortOrder: 2 });
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
  });
});

describe("dishes", () => {
  it("creates a dish at the end of its category", async () => {
    categories.findOneBy.mockResolvedValue(category());
    items.createQueryBuilder.mockReturnValue(maxQuery(3));
    const res = await (await server(CreateMenuItemDto))
      .post("/api/admin/associacao/ementa/pratos")
      .send({ name: " Bitoque ", categoryId: "c1", priceCents: 990, description: "", imageUrl: "associacao/bitoque.webp" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: "Bitoque",
      priceCents: 990,
      description: null,
      imageUrl: "associacao/bitoque.webp",
      available: true,
      featured: false,
      sortOrder: 4,
    });
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
  });

  it("400 for a negative or decimal price, an unsafe image or an unknown category", async () => {
    const app = await server(CreateMenuItemDto);
    const base = { name: "Bitoque", categoryId: "c1", priceCents: 990 };
    expect((await app.post("/api/admin/associacao/ementa/pratos").send({ ...base, priceCents: -1 })).status).toBe(400);
    expect((await app.post("/api/admin/associacao/ementa/pratos").send({ ...base, priceCents: 9.5 })).status).toBe(400);
    expect(
      (await app.post("/api/admin/associacao/ementa/pratos").send({ ...base, imageUrl: "javascript:alert(1)" })).status,
    ).toBe(400);
    categories.findOneBy.mockResolvedValue(null);
    const unknown = await app.post("/api/admin/associacao/ementa/pratos").send(base);
    expect(unknown.status).toBe(400);
    expect(unknown.body.message).toBe("A categoria escolhida já não existe.");
  });

  it("updates a dish and moves it to the end of a new category", async () => {
    items.findOneBy.mockResolvedValue(item());
    categories.findOneBy.mockResolvedValue(category({ id: "c2" }));
    items.createQueryBuilder.mockReturnValue(maxQuery(7));
    const res = await (await server(UpdateMenuItemDto))
      .put("/api/admin/associacao/ementa/pratos/i1")
      .send({
        categoryId: "c2",
        name: "Prego no prato",
        priceCents: 1200,
        description: "  Novo.  ",
        imageUrl: null,
        available: false,
        featured: true,
      });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      categoryId: "c2",
      sortOrder: 8,
      name: "Prego no prato",
      priceCents: 1200,
      description: "Novo.",
      imageUrl: null,
      available: false,
      featured: true,
    });
  });

  it("keeps an explicit order on update and 404s an unknown dish", async () => {
    items.findOneBy.mockResolvedValueOnce(item());
    const app = await server(UpdateMenuItemDto);
    const res = await app.put("/api/admin/associacao/ementa/pratos/i1").send({ categoryId: "c1", sortOrder: 9 });
    expect(res.body.sortOrder).toBe(9);
    expect(categories.findOneBy).not.toHaveBeenCalled();
    items.findOneBy.mockResolvedValueOnce(null);
    expect((await app.put("/api/admin/associacao/ementa/pratos/x").send({ name: "A" })).status).toBe(404);
  });

  it("toggles availability with one request", async () => {
    items.findOneBy.mockResolvedValue(item());
    const res = await (await server(SetMenuItemAvailabilityDto))
      .patch("/api/admin/associacao/ementa/pratos/i1/disponibilidade")
      .send({ available: false });
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(false);
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
    const bad = await (await server(SetMenuItemAvailabilityDto))
      .patch("/api/admin/associacao/ementa/pratos/i1/disponibilidade")
      .send({ available: "sim" });
    expect(bad.status).toBe(400);
  });

  it("reorders dishes and rejects repeated or missing ids", async () => {
    const app = await server(ReorderMenuDto);
    items.countBy.mockResolvedValue(2);
    const ok = await app.patch("/api/admin/associacao/ementa/pratos/reordenar").send({ ids: ["i2", "i1"] });
    expect(ok.status).toBe(200);
    expect(txUpdate).toHaveBeenCalledWith(items.target, { id: "i2" }, { sortOrder: 1 });
    expect((await app.patch("/api/admin/associacao/ementa/pratos/reordenar").send({ ids: ["i1", "i1"] })).status).toBe(400);
    items.countBy.mockResolvedValue(1);
    const missing = await app.patch("/api/admin/associacao/ementa/pratos/reordenar").send({ ids: ["i1", "gone"] });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toContain("já não existem");
    expect((await app.patch("/api/admin/associacao/ementa/pratos/reordenar").send({ ids: [] })).status).toBe(400);
  });

  it("deletes a dish and bumps its category so «Atualizada» moves", async () => {
    items.findOneBy.mockResolvedValue(item());
    const res = await (await server()).delete("/api/admin/associacao/ementa/pratos/i1");
    expect(res.status).toBe(200);
    expect(items.remove).toHaveBeenCalled();
    expect(categories.update).toHaveBeenCalledWith({ id: "c1" }, { updatedAt: expect.any(Date) });
    expect(redis.del).toHaveBeenCalledWith(CACHE_KEY);
  });
});

describe("helpers", () => {
  it("latestUpdate picks the newest valid date", () => {
    expect(latestUpdate([])).toBeNull();
    expect(
      latestUpdate([{ updatedAt: "2026-01-01T00:00:00Z" }, { updatedAt: "nope" }, { updatedAt: new Date("2026-02-01T00:00:00Z") }]),
    ).toBe("2026-02-01T00:00:00.000Z");
  });

  it("menuSlugBase uses the explicit slug, else the name, else a fallback", () => {
    expect(menuSlugBase("Pratos do dia")).toBe("pratos-do-dia");
    expect(menuSlugBase("Pratos", " especial ")).toBe("especial");
    expect(menuSlugBase("!!!")).toBe("categoria");
    expect(menuSlugBase("a".repeat(120))).toHaveLength(80);
  });
});
