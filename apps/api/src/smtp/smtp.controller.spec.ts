import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpException, HttpStatus } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { SmtpController, SMTP_TEST_RATE_LIMITED } from "./smtp.controller";

vi.mock("../common/rate-limit", () => ({
  RedisRateLimiter: class {
    allow = vi.fn(async () => true);
  },
}));

describe("SmtpController", () => {
  const smtp = {
    getAdminView: vi.fn(async () => ({ id: "club" })),
    update: vi.fn(async () => ({ id: "club" })),
    sendTestEmail: vi.fn(async () => ({ ok: true })),
  };
  const redis = { client: null };
  let controller: SmtpController;
  const superAdmin = {
    id: "sa1",
    role: UserRole.SUPER_ADMIN,
    email: "sa@vh.pt",
    name: "Super Admin",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new SmtpController(smtp as never, redis as never);
    controller.onModuleInit();
  });

  it("delegates GET/PUT to the service with the caller role", async () => {
    await controller.get(superAdmin as never);
    expect(smtp.getAdminView).toHaveBeenCalledWith(UserRole.SUPER_ADMIN);

    const dto = { enabled: true, secure: false };
    await controller.update(dto as never, superAdmin as never);
    expect(smtp.update).toHaveBeenCalledWith(dto, {
      id: "sa1",
      role: UserRole.SUPER_ADMIN,
    });
  });

  it("delegates test email when rate limit allows", async () => {
    const dto = { to: "test@vh.pt" };
    await controller.test(dto as never, superAdmin as never);
    expect(smtp.sendTestEmail).toHaveBeenCalledWith(
      { id: "sa1", role: UserRole.SUPER_ADMIN, email: "sa@vh.pt", name: "Super Admin" },
      dto,
    );
  });

  it("returns 429 when the test-email rate limit is exceeded", async () => {
    const limiter = (controller as unknown as { testLimiter: { allow: ReturnType<typeof vi.fn> } })
      .testLimiter;
    limiter.allow.mockResolvedValue(false);
    let caught: unknown;
    try {
      await controller.test({} as never, superAdmin as never);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(HttpException);
    expect((caught as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect((caught as HttpException).message).toBe(SMTP_TEST_RATE_LIMITED);
    expect(smtp.sendTestEmail).not.toHaveBeenCalled();
  });
});


