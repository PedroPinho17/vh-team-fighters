import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { getQueueToken } from "@nestjs/bullmq";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { EmailLayout, EmailTemplate, SiteHome, SiteSettings, UserRole } from "@vh/database";
import { defaultEmailContent } from "@vh/shared";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RedisService } from "../redis/redis.service";
import { EMAIL_REMINDERS_QUEUE, EMAIL_TEST_JOB } from "../reminders/reminders.constants";
import { EmailsController } from "./emails.controller";
import { MediaService } from "../media/media.service";
import { EmailsService, TEST_SEND_RATE_LIMIT } from "./emails.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

let userSeq = 0;
function asRole(role: string, email = "admin@vhteamfighters.pt") {
  userSeq += 1;
  getSession.mockResolvedValue({
    user: { id: `${role}-${userSeq}`, role, email, name: "Admin", mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

/** Map-backed repository: enough of TypeORM for the service. */
function memoryRepo<T extends Record<string, unknown>>(pk: string) {
  const rows = new Map<string, T>();
  return {
    rows,
    create: (x: Partial<T>) => ({ ...x }) as T,
    save: vi.fn(async (x: T) => {
      const row = { ...rows.get(String(x[pk])), ...x, updatedAt: new Date("2026-12-08T22:00:00Z") } as T;
      rows.set(String(x[pk]), row);
      return row;
    }),
    find: vi.fn(async () => [...rows.values()]),
    findOneBy: vi.fn(async (where: Record<string, unknown>) => rows.get(String(where[pk])) ?? null),
    findOne: vi.fn(async ({ where }: { where: Record<string, unknown> }) => rows.get(String(where[pk])) ?? null),
    delete: vi.fn(async (where: Record<string, unknown>) => {
      rows.delete(String(where[pk]));
      return { affected: 1 };
    }),
  };
}

describe("emails HTTP", () => {
  let app: INestApplication;
  const templates = memoryRepo<Record<string, unknown>>("key");
  const layouts = memoryRepo<Record<string, unknown>>("id");
  const siteSettings = {
    find: vi.fn(async () => [
      { clubName: "VH Team Fighters", associationAddress: "Rua do Clube, 1", associationInstagram: "@vhteamfighters", associationWhatsapp: "912 345 678" },
    ]),
  };
  const siteHome = { find: vi.fn(async () => [{ logoKey: "branding/logo.png" }]) };
  const queue = { add: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [EmailsController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        EmailsService,
        { provide: getRepositoryToken(EmailTemplate), useValue: templates },
        { provide: getRepositoryToken(EmailLayout), useValue: layouts },
        { provide: getRepositoryToken(SiteSettings), useValue: siteSettings },
        { provide: getRepositoryToken(SiteHome), useValue: siteHome },
        { provide: getQueueToken(EMAIL_REMINDERS_QUEUE), useValue: queue },
        { provide: RedisService, useValue: { client: null } },
        { provide: MediaService, useValue: { ensureEmailSafeImage: vi.fn(async (k: string) => k) } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    templates.rows.clear();
    layouts.rows.clear();
    asRole(UserRole.ADMIN);
  });

  const http = () => request(app.getHttpServer());

  describe("permissions", () => {
    it.each([UserRole.EDITOR, UserRole.NONE])("%s gets 403 on every endpoint", async (role) => {
      asRole(role);
      for (const [method, path] of [
        ["get", "/api/admin/emails/templates"],
        ["get", "/api/admin/emails/templates/password_reset"],
        ["put", "/api/admin/emails/templates/password_reset"],
        ["delete", "/api/admin/emails/templates/password_reset"],
        ["post", "/api/admin/emails/templates/password_reset/preview"],
        ["post", "/api/admin/emails/templates/password_reset/test"],
        ["get", "/api/admin/emails/layout"],
        ["put", "/api/admin/emails/layout"],
      ] as const) {
        const res = await http()[method](path).send({});
        expect(res.status, `${role} ${method} ${path}`).toBe(403);
      }
      expect(queue.add).not.toHaveBeenCalled();
      expect(templates.save).not.toHaveBeenCalled();
    });

    it("no session gets 401", async () => {
      getSession.mockResolvedValue(null);
      expect((await http().get("/api/admin/emails/templates")).status).toBe(401);
    });

    it("SUPER_ADMIN and ADMIN can read", async () => {
      for (const role of [UserRole.SUPER_ADMIN, UserRole.ADMIN]) {
        asRole(role);
        expect((await http().get("/api/admin/emails/templates")).status).toBe(200);
      }
    });
  });

  describe("templates", () => {
    it("lists every email grouped, all «Original» at first", async () => {
      const res = await http().get("/api/admin/emails/templates");
      expect(res.body).toHaveLength(10);
      expect(res.body.map((t: { group: string }) => t.group)).toEqual(
        expect.arrayContaining(["payments", "enrollments", "account", "notices"]),
      );
      expect(res.body.every((t: { customised: boolean }) => !t.customised)).toBe(true);
    });

    it("returns the defaults, variables and required variables of one email", async () => {
      const res = await http().get("/api/admin/emails/templates/password_reset");
      expect(res.body.content).toEqual(defaultEmailContent("password_reset"));
      expect(res.body.required).toEqual(["link"]);
      expect(res.body.variables).toContainEqual({ key: "link", label: "Ligação para repor a palavra-passe", link: true });
      expect(res.body.optional).toBe(false);
    });

    it("404 for an unknown email", async () => {
      expect((await http().get("/api/admin/emails/templates/nada")).status).toBe(404);
    });

    it("saves an edit (marked «Personalizado» with who and when) and «Repor original» deletes it", async () => {
      const content = { ...defaultEmailContent("payment_overdue"), subject: "Atraso: {tipo}" };
      const saved = await http().put("/api/admin/emails/templates/payment_overdue").send({ ...content, enabled: false });
      expect(saved.status).toBe(200);
      expect(saved.body.customised).toBe(true);
      expect(saved.body.enabled).toBe(false);
      expect(saved.body.content.subject).toBe("Atraso: {tipo}");
      expect(templates.rows.get("payment_overdue")).toMatchObject({ updatedByUserId: expect.stringMatching(/^ADMIN-/) });

      const list = await http().get("/api/admin/emails/templates");
      expect(list.body.find((t: { key: string }) => t.key === "payment_overdue")).toMatchObject({ customised: true, enabled: false });

      const reset = await http().delete("/api/admin/emails/templates/payment_overdue");
      expect(reset.body.customised).toBe(false);
      expect(reset.body.content).toEqual(defaultEmailContent("payment_overdue"));
      expect(templates.rows.size).toBe(0);
    });

    it("rejects unknown variables with a pt-PT error", async () => {
      const res = await http()
        .put("/api/admin/emails/templates/payment_overdue")
        .send({ ...defaultEmailContent("payment_overdue"), subject: "Olá {nme}" });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/^Variável desconhecida neste email: \{nme\}\./);
      expect(templates.save).not.toHaveBeenCalled();
    });

    it("cannot save the reset email without {link}", async () => {
      const content = defaultEmailContent("password_reset");
      content.blocks = content.blocks.filter((b) => b.type !== "button");
      const res = await http().put("/api/admin/emails/templates/password_reset").send(content);
      expect(res.status).toBe(400);
      expect(res.body.errors).toEqual(["Este email precisa da variável {link}."]);
    });

    it("account / transactional emails cannot be disabled", async () => {
      const res = await http()
        .put("/api/admin/emails/templates/password_reset")
        .send({ ...defaultEmailContent("password_reset"), enabled: false });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Este email é necessário e não pode ser desativado.");
    });

    it("rejects image keys outside the media folders", async () => {
      const res = await http()
        .put("/api/admin/emails/templates/payment_overdue")
        .send({
          ...defaultEmailContent("payment_overdue"),
          blocks: [{ type: "image", key: "segredo/x.png", alt: "x", maxWidth: 300 }, { type: "paragraph", text: "Olá" }],
        });
      expect(res.status).toBe(400);
      expect(res.body.errors).toContain("O bloco 1 (Imagem) não tem uma imagem carregada.");
    });

    it("stores only the validated blocks (no HTML, no extra fields)", async () => {
      await http()
        .put("/api/admin/emails/templates/payment_overdue")
        .send({
          ...defaultEmailContent("payment_overdue"),
          blocks: [{ type: "paragraph", text: "<b>Olá</b> {nome}", style: "x", html: "<script>" }],
        });
      expect(templates.rows.get("payment_overdue")?.blocks).toEqual([{ type: "paragraph", text: "<b>Olá</b> {nome}" }]);
    });
  });

  describe("preview", () => {
    it("renders the draft with sample data and returns its errors without saving", async () => {
      const res = await http()
        .post("/api/admin/emails/templates/payment_overdue/preview")
        .send({ content: { ...defaultEmailContent("payment_overdue"), subject: "Atraso de {nome} {x}" } });
      expect(res.status).toBe(201);
      expect(res.body.subject).toBe("Atraso de Vitor Hugo {x}");
      expect(res.body.errors[0]).toMatch(/Variável desconhecida neste email: \{x\}/);
      expect(res.body.html).toContain("/media/branding/logo.png");
      expect(res.body.html).not.toContain("localhost");
      expect(res.body.text).toContain("Instagram: https://instagram.com/vhteamfighters");
      expect(templates.save).not.toHaveBeenCalled();
    });

    it("layout preview uses the draft look", async () => {
      const res = await http()
        .post("/api/admin/emails/layout/preview")
        .send({ layout: { primaryColor: "#1d4ed8", footerText: "Morada nova", legalNote: "Nota" } });
      expect(res.body.html).toContain("border-top:4px solid #1d4ed8");
      expect(res.body.text).toContain("Morada nova");
    });
  });

  describe("«Enviar teste para mim»", () => {
    it("queues one email to the signed-in admin only, marked [TESTE], ignoring any address in the body", async () => {
      asRole(UserRole.ADMIN, "eu@vhteamfighters.pt");
      const res = await http()
        .post("/api/admin/emails/templates/password_reset/test")
        .send({ to: "outra@pessoa.pt", content: defaultEmailContent("password_reset") });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ sentTo: "eu@vhteamfighters.pt" });
      expect(queue.add).toHaveBeenCalledTimes(1);
      const [name, data] = queue.add.mock.calls[0];
      expect(name).toBe(EMAIL_TEST_JOB);
      expect(data.to).toBe("eu@vhteamfighters.pt");
      expect(data.name).toBe("Admin");
      expect(data.subject).toBe("[TESTE] Repor palavra-passe — VH Team Fighters");
      expect(data.html).toContain("Repor palavra-passe</a>");
      expect(data.text).toContain("Repor palavra-passe:");
    });

    it("is rate-limited per admin", async () => {
      for (let i = 0; i < TEST_SEND_RATE_LIMIT.limit; i += 1) {
        expect((await http().post("/api/admin/emails/templates/payment_overdue/test").send({})).status).toBe(201);
      }
      const res = await http().post("/api/admin/emails/templates/payment_overdue/test").send({});
      expect(res.status).toBe(429);
      expect(res.body.message).toMatch(/muitos emails de teste/);
      expect(queue.add).toHaveBeenCalledTimes(TEST_SEND_RATE_LIMIT.limit);
    });
  });

  describe("layout", () => {
    it("defaults come from the site (logo, address, Instagram, WhatsApp, club colour)", async () => {
      const res = await http().get("/api/admin/emails/layout");
      expect(res.body).toMatchObject({
        customised: false,
        logoKey: null,
        siteLogoKey: "branding/logo.png",
        primaryColor: "#e11d2e",
        footerText: "Rua do Clube, 1",
        instagramUrl: "https://instagram.com/vhteamfighters",
        whatsappNumber: "351912345678",
      });
    });

    it("rejects a colour with poor contrast and non-https social links", async () => {
      const res = await http()
        .put("/api/admin/emails/layout")
        .send({ primaryColor: "#ffd700", facebookUrl: "http://facebook.com/x" });
      expect(res.status).toBe(400);
      expect(res.body.errors).toEqual([
        "A cor principal tem pouco contraste com o texto branco dos botões (1,4:1). Escolhe uma cor mais escura (mínimo 4,5:1).",
        "O Facebook tem de ser um endereço completo a começar por https://.",
      ]);
    });

    it("saves and resets the look", async () => {
      const res = await http()
        .put("/api/admin/emails/layout")
        .send({ primaryColor: "#B01020", logoKey: "branding/novo.png", websiteUrl: "https://vhteamfighters.pt" });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ customised: true, primaryColor: "#b01020", logoKey: "branding/novo.png" });
      const reset = await http().delete("/api/admin/emails/layout");
      expect(reset.body.customised).toBe(false);
    });
  });
});
