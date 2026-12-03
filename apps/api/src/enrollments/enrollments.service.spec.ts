import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpException } from "@nestjs/common";
import { IsNull } from "typeorm";

vi.mock("@vh/database", () => ({
  Enrollment: class Enrollment {},
  EnrollmentStatus: {
    NEW: "NEW",
    SENT: "SENT",
    FAILED: "FAILED",
    HANDLED: "HANDLED",
  },
}));

import { EnrollmentsService } from "./enrollments.service";

describe("EnrollmentsService", () => {
  const enrollments = {
    create: vi.fn((x) => x),
    save: vi.fn(),
    find: vi.fn(),
    findOneBy: vi.fn(),
  };
  const redis = { client: null };
  const queue = { add: vi.fn().mockResolvedValue(undefined) };
  let service: EnrollmentsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new EnrollmentsService(enrollments as never, redis as never, queue as never);
    service.onModuleInit();
  });

  it("ignores honeypot submissions", async () => {
    const res = await service.create(
      {
        name: "Bot",
        email: "bot@example.com",
        privacyConsent: true,
        website: "http://spam",
      },
      "1.1.1.1",
    );
    expect(res).toEqual({ ok: true, id: "ignored" });
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("creates enrollment when consent is given", async () => {
    enrollments.save.mockResolvedValue({ id: "e1" });
    const res = await service.create(
      {
        name: "Ana",
        email: "ana@example.com",
        privacyConsent: true,
        phone: "910000000",
        message: "Olá",
      },
      "9.9.9.9",
    );
    expect(res).toEqual({ ok: true, id: "e1" });
    expect(enrollments.save).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalled();
  });

  it("rate-limits after 5 requests from same IP", async () => {
    enrollments.save.mockResolvedValue({ id: "e" });
    for (let i = 0; i < 5; i++) {
      await service.create(
        { name: "A", email: "a@example.com", privacyConsent: true },
        "8.8.8.8",
      );
    }
    await expect(
      service.create(
        { name: "A", email: "a@example.com", privacyConsent: true },
        "8.8.8.8",
      ),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it("erases personal data for GDPR", async () => {
    const row = {
      id: "e2",
      erasedAt: null,
      status: "NEW",
    };
    enrollments.findOneBy.mockResolvedValue(row);
    enrollments.save.mockResolvedValue({});
    await service.eraseGdpr("e2");
    expect(enrollments.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Apagado (RGPD)",
        phone: null,
        message: null,
      }),
    );
  });

  it("exports GDPR JSON for an active enrollment", async () => {
    enrollments.findOneBy.mockResolvedValue({
      id: "e3",
      erasedAt: null,
      name: "Ana",
      email: "ana@example.com",
      phone: null,
      message: "x",
      status: "NEW",
      privacyConsent: true,
      consentAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const payload = await service.exportGdpr("e3");
    expect(payload.format).toBe("vh-enrollment-gdpr-v1");
    expect(payload.enrollment.email).toBe("ana@example.com");
  });

  it("updates status and retries email", async () => {
    enrollments.findOneBy
      .mockResolvedValueOnce({
        id: "e4",
        erasedAt: null,
        status: "FAILED",
      })
      .mockResolvedValueOnce({
        id: "e4",
        erasedAt: null,
        status: "FAILED",
      });
    enrollments.save.mockResolvedValue({ id: "e4", status: "HANDLED" });
    await service.updateStatus("e4", { status: "HANDLED" });
    await service.retryEmail("e4");
    expect(queue.add).toHaveBeenCalled();
  });

  it("lists only non-erased enrollments", async () => {
    enrollments.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(enrollments.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { erasedAt: IsNull() } }),
    );
  });
});
