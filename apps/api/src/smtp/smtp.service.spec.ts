import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { randomBytes } from "node:crypto";
import {
  invalidateMailConfigCache,
  registerMailConfigLoader,
  SMTP_DEV_LIKE_PRODUCTION,
} from "../reminders/mail";
import { SmtpService, SMTP_SUPER_ADMIN_ONLY } from "./smtp.service";

describe("SmtpService", () => {
  const settings = {
    findOne: vi.fn(),
    create: vi.fn((x) => ({ ...x })),
    save: vi.fn(async (x) => x),
  };
  const audit = { record: vi.fn(async () => ({})) };
  let service: SmtpService;
  const keyB64 = randomBytes(32).toString("base64");
  const prevEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...prevEnv };
    process.env.SETTINGS_ENCRYPTION_KEY = keyB64;
    process.env.SMTP_HOST = "smtp.env.example";
    process.env.SMTP_FROM = "Env Club <env@example.pt>";
    process.env.NODE_ENV = "test";
    invalidateMailConfigCache();
    registerMailConfigLoader(null);
    settings.findOne.mockResolvedValue(null);
    settings.save.mockImplementation(async (row) => {
      settings.findOne.mockResolvedValue(row);
      return row;
    });
    service = new SmtpService(settings as never, audit as never);
    service.onModuleInit();
  });

  it("rejects ADMIN (even with sistema.emails / sistema.definicoes) on get/update/test", async () => {
    // Gate is isSuperAdmin(role) — backoffice permissions do not unlock SMTP.
    await expect(service.getAdminView(UserRole.ADMIN)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getAdminView(UserRole.ADMIN)).rejects.toThrow(SMTP_SUPER_ADMIN_ONLY);
    await expect(
      service.update(
        { enabled: false, secure: false },
        { id: "a1", role: UserRole.ADMIN },
      ),
    ).rejects.toThrow(SMTP_SUPER_ADMIN_ONLY);
    await expect(
      service.sendTestEmail({ id: "a1", role: UserRole.ADMIN, email: "a@x.pt" }),
    ).rejects.toThrow(SMTP_SUPER_ADMIN_ONLY);
  });

  it("GET never returns a password field", async () => {
    const view = await service.getAdminView(UserRole.SUPER_ADMIN);
    expect(view).toMatchObject({ passwordSet: false, passwordUnreadable: false });
    expect(view).not.toHaveProperty("password");
    expect(JSON.stringify(view)).not.toMatch(/passwordCiphertext|SMTP_PASS/i);
  });

  it("saves an encrypted password and reports passwordSet", async () => {
    const view = await service.update(
      {
        enabled: true,
        secure: true,
        host: "smtp.resend.com",
        port: 465,
        username: "resend",
        password: "re_secret",
        fromName: "VH",
        fromAddress: "noreply@vh.pt",
      },
      { id: "sa1", role: UserRole.SUPER_ADMIN },
    );
    expect(view.passwordSet).toBe(true);
    expect(settings.save).toHaveBeenCalled();
    const saved = settings.save.mock.calls[0][0] as {
      passwordCiphertext: string;
      passwordIv: string;
      passwordAuthTag: string;
    };
    expect(saved.passwordCiphertext).toBeTruthy();
    expect(saved.passwordIv).toBeTruthy();
    expect(saved.passwordAuthTag).toBeTruthy();
    expect(JSON.stringify(saved)).not.toContain("re_secret");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "SMTP_SETTINGS_UPDATED",
        metadata: expect.objectContaining({
          password: "set",
          fields: expect.arrayContaining(["password", "host"]),
        }),
      }),
    );
  });

  it("keeps the password when the field is blank and clears with clearPassword", async () => {
    settings.findOne.mockResolvedValue({
      id: "club",
      enabled: true,
      host: "smtp.example.com",
      port: 587,
      secure: false,
      username: "u",
      passwordCiphertext: "c",
      passwordIv: "i",
      passwordAuthTag: "t",
      fromName: "VH",
      fromAddress: "a@b.pt",
    });
    await service.update(
      { enabled: true, secure: false, password: "" },
      { id: "sa1", role: UserRole.SUPER_ADMIN },
    );
    let saved = settings.save.mock.calls.at(-1)![0] as {
      passwordCiphertext: string | null;
      passwordIv: string | null;
      passwordAuthTag: string | null;
    };
    expect(saved.passwordCiphertext).toBe("c");

    await service.update(
      { enabled: true, secure: false, clearPassword: true },
      { id: "sa1", role: UserRole.SUPER_ADMIN },
    );
    saved = settings.save.mock.calls.at(-1)![0] as {
      passwordCiphertext: string | null;
      passwordIv: string | null;
      passwordAuthTag: string | null;
    };
    expect(saved.passwordCiphertext).toBeNull();
    expect(saved.passwordIv).toBeNull();
    expect(saved.passwordAuthTag).toBeNull();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ password: "cleared" }),
      }),
    );
  });

  it("falls back to env and flags passwordUnreadable when decrypt fails", async () => {
    settings.findOne.mockResolvedValue({
      id: "club",
      enabled: true,
      host: "smtp.db.example",
      port: 465,
      secure: true,
      username: "u",
      passwordCiphertext: Buffer.from("bad").toString("base64"),
      passwordIv: Buffer.alloc(12).toString("base64"),
      passwordAuthTag: Buffer.alloc(16).toString("base64"),
      fromName: "DB",
      fromAddress: "db@example.pt",
      updatedAt: new Date(),
    });
    const view = await service.getAdminView(UserRole.SUPER_ADMIN);
    expect(view.passwordUnreadable).toBe(true);
    expect(view.passwordSet).toBe(true);
    expect(view.effectiveSource).toBe("env");
  });

  it("rejects saving a password without SETTINGS_ENCRYPTION_KEY", async () => {
    delete process.env.SETTINGS_ENCRYPTION_KEY;
    await expect(
      service.update(
        {
          enabled: true,
          secure: false,
          host: "smtp.example.com",
          fromAddress: "a@b.pt",
          password: "secret",
        },
        { id: "sa1", role: UserRole.SUPER_ADMIN },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("blocks test email when production SMTP is dev-like", async () => {
    process.env.NODE_ENV = "production";
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    invalidateMailConfigCache();
    await expect(
      service.sendTestEmail({
        id: "sa1",
        role: UserRole.SUPER_ADMIN,
        email: "sa@vh.pt",
      }),
    ).rejects.toThrow(SMTP_DEV_LIKE_PRODUCTION);
  });
});
