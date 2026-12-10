import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpException, HttpStatus } from "@nestjs/common";
import { HealthController } from "./health.controller";

describe("HealthController", () => {
  const dataSource = {
    query: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
  };
  const redis = {
    client: {
      ping: vi.fn().mockResolvedValue("PONG"),
    },
  };
  const media = {
    pingBucket: vi.fn().mockResolvedValue(true),
  };
  let controller: HealthController;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.HEALTH_CHECK_S3;
    controller = new HealthController(dataSource as never, redis as never, media as never);
    dataSource.query.mockResolvedValue([{ "?column?": 1 }]);
    redis.client.ping.mockResolvedValue("PONG");
    media.pingBucket.mockResolvedValue(true);
  });

  it("health returns ok when postgres and redis are up", async () => {
    const body = await controller.check();
    expect(body.status).toBe("ok");
    expect(body.checks.postgres).toBe("ok");
    expect(body.checks.redis).toBe("ok");
    expect(body.checks.s3).toBe("skipped");
    expect(media.pingBucket).not.toHaveBeenCalled();
  });

  it("ready throws SERVICE_UNAVAILABLE when postgres fails", async () => {
    dataSource.query.mockRejectedValue(new Error("db down"));
    await expect(controller.ready()).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      response: expect.objectContaining({
        status: "degraded",
        checks: expect.objectContaining({ postgres: "error" }),
      }),
    });
  });

  it("ready throws when redis ping is not PONG", async () => {
    redis.client.ping.mockResolvedValue("NOPE");
    await expect(controller.ready()).rejects.toBeInstanceOf(HttpException);
  });

  it("ready returns ok when all dependencies including S3 are healthy", async () => {
    const body = await controller.ready();
    expect(body.status).toBe("ok");
    expect(body.checks.s3).toBe("ok");
    expect(media.pingBucket).toHaveBeenCalledTimes(1);
  });

  it("ready is degraded when S3 HeadBucket fails", async () => {
    media.pingBucket.mockResolvedValue(false);
    await expect(controller.ready()).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      response: expect.objectContaining({
        checks: expect.objectContaining({ s3: "error" }),
      }),
    });
  });

  it("caches the S3 readiness ping for 10 seconds", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1_000_000);
    await controller.ready();
    await controller.ready();
    expect(media.pingBucket).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + 11_000);
    await controller.ready();
    expect(media.pingBucket).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });
});
