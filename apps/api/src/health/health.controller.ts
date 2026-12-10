import { Controller, Get, HttpException, HttpStatus, Inject } from "@nestjs/common";
import { DataSource } from "typeorm";
import { MediaService } from "../media/media.service";
import { RedisService } from "../redis/redis.service";

const S3_READY_CACHE_MS = 10_000;

@Controller("api")
export class HealthController {
  private s3ReadyCache: { at: number; ok: boolean } | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly redis: RedisService,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  @Get("health")
  async check() {
    return this.buildStatus(false);
  }

  /** Readiness: Postgres + Redis + S3 (para orquestradores / Coolify). */
  @Get("ready")
  async ready() {
    return this.buildStatus(true);
  }

  private async buildStatus(requireS3: boolean) {
    const checks: Record<string, "ok" | "error" | "skipped"> = {
      postgres: "ok",
      redis: "ok",
      s3: "skipped",
    };

    try {
      await this.dataSource.query("SELECT 1");
    } catch {
      checks.postgres = "error";
    }

    try {
      const pong = await this.redis.client.ping();
      if (pong !== "PONG") checks.redis = "error";
    } catch {
      checks.redis = "error";
    }

    if (requireS3 || process.env.HEALTH_CHECK_S3 === "true") {
      checks.s3 = (await this.pingS3Cached()) ? "ok" : "error";
    }

    const relevant = Object.entries(checks).filter(([, v]) => v !== "skipped");
    const healthy = relevant.every(([, v]) => v === "ok");
    const body = {
      status: healthy ? "ok" : "degraded",
      service: "vh-api",
      checks,
      ts: new Date().toISOString(),
    };

    if (!healthy) {
      throw new HttpException(body, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return body;
  }

  private async pingS3Cached(): Promise<boolean> {
    const now = Date.now();
    if (this.s3ReadyCache && now - this.s3ReadyCache.at < S3_READY_CACHE_MS) {
      return this.s3ReadyCache.ok;
    }
    const ok = await this.media.pingBucket();
    this.s3ReadyCache = { at: now, ok };
    return ok;
  }
}
