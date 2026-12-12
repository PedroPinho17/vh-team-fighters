import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, INestApplication, NotFoundException, type Type } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { CustomPagesService } from "../custom-pages/custom-pages.service";
import { CreateNavItemDto, ReorderNavDto, UpdateNavItemDto } from "./nav.dto";
import { NavController } from "./nav.controller";
import { NavService } from "./nav.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const service = {
  listPublic: vi.fn(),
  listAdmin: vi.fn(),
  getAdmin: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  reorder: vi.fn(),
};

const customPages = {
  listNavPageOptions: vi.fn(),
};

describe("nav HTTP", () => {
  let app: INestApplication;

  /** One app per body DTO: the controller has three different ones. */
  async function boot(dto: Type<unknown>) {
    const moduleRef = await Test.createTestingModule({
      controllers: [NavController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: NavService, useValue: service },
        { provide: CustomPagesService, useValue: customPages },
      ],
    }).compile();
    const instance = moduleRef.createNestApplication();
    instance.useGlobalPipes(new BodyValidationPipe(dto));
    await instance.init();
    return instance;
  }
  const apps: Record<string, INestApplication> = {};

  beforeAll(async () => {
    apps.create = await boot(CreateNavItemDto);
    apps.update = await boot(UpdateNavItemDto);
    apps.reorder = await boot(ReorderNavDto);
    app = apps.create;
  });

  afterAll(async () => {
    await Promise.all(Object.values(apps).map((a) => a.close()));
  });

  beforeEach(() => {
    vi.clearAllMocks();
    asRole(UserRole.ADMIN);
    service.listPublic.mockResolvedValue([]);
    service.listAdmin.mockResolvedValue([]);
    service.getAdmin.mockResolvedValue({ id: "n1" });
    service.create.mockResolvedValue({ id: "n1" });
    service.update.mockResolvedValue({ id: "n1" });
    service.remove.mockResolvedValue({ ok: true });
    service.reorder.mockResolvedValue({ ok: true, updated: 1 });
    customPages.listNavPageOptions.mockResolvedValue([]);
  });

  describe("GET /api/public/nav", () => {
    it("is public (no session) and returns the tree", async () => {
      getSession.mockResolvedValue(null);
      service.listPublic.mockResolvedValue([{ id: "nav_home", key: "home", children: [] }]);
      const res = await request(app.getHttpServer()).get("/api/public/nav?lang=en");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([{ id: "nav_home", key: "home", children: [] }]);
    });
  });

  describe("authorisation", () => {
    const calls: Array<[string, string]> = [
      ["get", "/api/admin/nav"],
      ["get", "/api/admin/nav/x"],
      ["post", "/api/admin/nav"],
      ["patch", "/api/admin/nav/x"],
      ["put", "/api/admin/nav/reorder"],
      ["delete", "/api/admin/nav/x"],
    ];

    for (const [method, path] of calls) {
      const call = (a: INestApplication) =>
        (request(a.getHttpServer()) as unknown as Record<string, (p: string) => request.Test>)[method](path);
      const target = () => (path.endsWith("reorder") ? apps.reorder : apps.update);

      it(`${method.toUpperCase()} ${path} → 401 without session`, async () => {
        getSession.mockResolvedValue(null);
        expect((await call(target())).status).toBe(401);
      });

      it(`${method.toUpperCase()} ${path} → 403 for EDITOR`, async () => {
        asRole(UserRole.EDITOR);
        expect((await call(target())).status).toBe(403);
      });
    }

    it("allows SUPER_ADMIN and ADMIN", async () => {
      for (const role of [UserRole.SUPER_ADMIN, UserRole.ADMIN]) {
        asRole(role);
        expect((await request(app.getHttpServer()).get("/api/admin/nav")).status).toBe(200);
      }
    });
  });

  describe("admin reads", () => {
    it("GET /api/admin/nav returns the tree", async () => {
      service.listAdmin.mockResolvedValue([{ id: "a", publicHiddenReason: "history_empty", children: [] }]);
      const res = await request(app.getHttpServer()).get("/api/admin/nav");
      expect(res.status).toBe(200);
      expect(res.body[0].publicHiddenReason).toBe("history_empty");
    });

    it("GET /api/admin/nav/page-options lists custom pages for the picker", async () => {
      customPages.listNavPageOptions.mockResolvedValue([
        { slug: "equipa-junior", title: "Equipa Júnior", status: "DRAFT" },
      ]);
      const res = await request(app.getHttpServer()).get("/api/admin/nav/page-options");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { slug: "equipa-junior", title: "Equipa Júnior", status: "DRAFT" },
      ]);
    });

    it("GET /api/admin/nav/:id → 404 when missing", async () => {
      service.getAdmin.mockRejectedValue(new NotFoundException("Item de menu não encontrado."));
      const res = await request(app.getHttpServer()).get("/api/admin/nav/nope");
      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Item de menu não encontrado.");
    });
  });

  describe("POST /api/admin/nav", () => {
    it("creates an item, trimming text and turning an empty href into null", async () => {
      const res = await request(apps.create.getHttpServer())
        .post("/api/admin/nav")
        .send({ key: "  faq ", label: "  FAQ  ", href: "  ", parentId: "", openInNewTab: true });
      expect(res.status).toBe(201);
      expect(service.create).toHaveBeenCalledTimes(1);
      const [dto, actor] = service.create.mock.calls[0];
      expect(dto).toMatchObject({ key: "faq", label: "FAQ", href: null, parentId: null, openInNewTab: true });
      expect(actor).toEqual({ id: "ADMIN-1", role: "ADMIN" });
    });

    it("accepts site paths and http(s) URLs", async () => {
      for (const href of ["/faq", "https://example.com/x", "http://example.com"]) {
        const res = await request(apps.create.getHttpServer())
          .post("/api/admin/nav")
          .send({ key: "k", label: "L", href });
        expect(res.status).toBe(201);
      }
    });

    const invalid: Array<[string, Record<string, unknown>]> = [
      ["missing key", { label: "L" }],
      ["empty key", { key: "  ", label: "L" }],
      ["key too long", { key: "a".repeat(65), label: "L" }],
      ["key with spaces/uppercase", { key: "My Key", label: "L" }],
      ["empty label", { key: "k", label: "   " }],
      ["label too long", { key: "k", label: "x".repeat(121) }],
      ["javascript href", { key: "k", label: "L", href: "javascript:alert(1)" }],
      ["data href", { key: "k", label: "L", href: "data:text/html,<script>alert(1)</script>" }],
      ["protocol-relative href", { key: "k", label: "L", href: "//evil.example" }],
      ["relative href without slash", { key: "k", label: "L", href: "faq" }],
      ["mailto href", { key: "k", label: "L", href: "mailto:a@b.pt" }],
      ["non-boolean visible", { key: "k", label: "L", visible: "yes" }],
      ["negative sortOrder", { key: "k", label: "L", sortOrder: -1 }],
      ["unknown field", { key: "k", label: "L", role: "x" }],
    ];
    for (const [name, body] of invalid) {
      it(`400 for ${name}`, async () => {
        const res = await request(apps.create.getHttpServer()).post("/api/admin/nav").send(body);
        expect(res.status).toBe(400);
        expect(service.create).not.toHaveBeenCalled();
      });
    }

    it("propagates a duplicate key as 409", async () => {
      service.create.mockRejectedValue(new ConflictException("Já existe um item de menu com esta chave."));
      const res = await request(apps.create.getHttpServer())
        .post("/api/admin/nav")
        .send({ key: "home", label: "Início" });
      expect(res.status).toBe(409);
    });
  });

  describe("PATCH /api/admin/nav/:id", () => {
    it("updates, allowing null to clear the parent", async () => {
      const res = await request(apps.update.getHttpServer())
        .patch("/api/admin/nav/n1")
        .send({ label: " Novo ", parentId: null, visible: false });
      expect(res.status).toBe(200);
      expect(service.update).toHaveBeenCalledWith(
        "n1",
        expect.objectContaining({ label: "Novo", parentId: null, visible: false }),
        { id: "ADMIN-1", role: "ADMIN" },
      );
    });

    it("400 for an invalid body", async () => {
      for (const body of [{ label: "" }, { href: "javascript:alert(1)" }, { key: "Bad Key" }, { id: "x" }]) {
        const res = await request(apps.update.getHttpServer()).patch("/api/admin/nav/n1").send(body);
        expect(res.status).toBe(400);
      }
      expect(service.update).not.toHaveBeenCalled();
    });
  });

  describe("PUT /api/admin/nav/reorder", () => {
    it("reorders", async () => {
      const res = await request(apps.reorder.getHttpServer())
        .put("/api/admin/nav/reorder")
        .send({ items: [{ id: "a", parentId: null, sortOrder: 0 }, { id: "b", parentId: "a", sortOrder: 1 }] });
      expect(res.status).toBe(200);
      expect(service.reorder).toHaveBeenCalledTimes(1);
      expect(res.body).toEqual({ ok: true, updated: 1 });
    });

    it("400 for an empty list, duplicate ids, a bad sortOrder or too many items", async () => {
      const bodies = [
        { items: [] },
        { items: [{ id: "a", parentId: null, sortOrder: 0 }, { id: "a", parentId: null, sortOrder: 1 }] },
        { items: [{ id: "a", parentId: null, sortOrder: -2 }] },
        { items: [{ id: "", parentId: null, sortOrder: 0 }] },
        { items: [{ id: "a", sortOrder: 0 }] },
        { items: Array.from({ length: 501 }, (_, i) => ({ id: `n${i}`, parentId: null, sortOrder: i })) },
        {},
      ];
      for (const body of bodies) {
        const res = await request(apps.reorder.getHttpServer()).put("/api/admin/nav/reorder").send(body);
        expect(res.status).toBe(400);
      }
      expect(service.reorder).not.toHaveBeenCalled();
    });
  });

  describe("DELETE /api/admin/nav/:id", () => {
    it("deletes", async () => {
      const res = await request(app.getHttpServer()).delete("/api/admin/nav/n1");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });

    it("409 when the item has children", async () => {
      service.remove.mockRejectedValue(new ConflictException("Move ou apaga os itens filhos primeiro."));
      const res = await request(app.getHttpServer()).delete("/api/admin/nav/n1");
      expect(res.status).toBe(409);
      expect(res.body.message).toBe("Move ou apaga os itens filhos primeiro.");
    });
  });
});
