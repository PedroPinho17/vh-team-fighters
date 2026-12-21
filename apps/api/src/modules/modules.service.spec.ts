import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import {
  AssociationMenu1771000000000,
  ClubHistory1765400000000,
  MODULE_FLAG_DEFAULTS,
  MODULE_FLAG_KEYS,
  PaymentReceiptsModuleFlag1768400000000,
  PlansModuleFlag1766900000000,
  RolesAndModuleFlags1764900000000,
} from "@vh/database";
import { allPublicChatContextCacheKeys } from "../common/cache-keys";
import { CACHE_KEY_ADMIN, CACHE_KEY_PUBLIC, ModulesService } from "./modules.service";

describe("ModulesService", () => {
  const insertChain = {
    insert: vi.fn(),
    into: vi.fn(),
    values: vi.fn(),
    orIgnore: vi.fn(),
    execute: vi.fn(),
  };
  const flags = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x) => ({ ...x })),
    save: vi.fn(),
    createQueryBuilder: vi.fn(() => insertChain),
  };
  const redis = {
    getJson: vi.fn(),
    setJson: vi.fn(),
    del: vi.fn(),
  };
  let service: ModulesService;

  beforeEach(() => {
    vi.clearAllMocks();
    for (const fn of ["insert", "into", "values", "orIgnore"] as const) {
      insertChain[fn].mockReturnValue(insertChain);
    }
    insertChain.execute.mockResolvedValue({});
    redis.getJson.mockResolvedValue(null);
    redis.setJson.mockResolvedValue(undefined);
    redis.del.mockResolvedValue(undefined);
    flags.find.mockResolvedValue([
      { key: "events", enabled: false },
      { key: "payments", enabled: true },
    ]);
    flags.save.mockImplementation(async (x) => x);
    service = new ModulesService(flags as never, redis as never);
  });

  it("returns cached public map without hitting the database", async () => {
    redis.getJson.mockResolvedValue({ events: true });
    await expect(service.listPublicEnabledMap()).resolves.toEqual({ events: true });
    expect(flags.find).not.toHaveBeenCalled();
  });

  it("cache miss builds the full map from the database (code defaults for missing rows) and caches it", async () => {
    const map = await service.listPublicEnabledMap();
    expect(Object.keys(map).sort()).toEqual([...MODULE_FLAG_KEYS].sort());
    expect(map.events).toBe(false);
    expect(map.payments).toBe(true);
    expect(map.news).toBe(MODULE_FLAG_DEFAULTS.news);
    expect(redis.setJson).toHaveBeenCalledWith(CACHE_KEY_PUBLIC, map, 60);
  });

  it("never writes to the database on the request path (no concurrent insert races)", async () => {
    await service.listPublicEnabledMap();
    await service.listAdmin();
    await service.isEnabled("events");
    expect(flags.save).not.toHaveBeenCalled();
    expect(flags.createQueryBuilder).not.toHaveBeenCalled();
    expect(flags.findOneBy).not.toHaveBeenCalled();
  });

  it("isEnabled falls back to the database when Redis rejects", async () => {
    redis.getJson.mockRejectedValue(new Error("ECONNREFUSED"));
    redis.setJson.mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(service.isEnabled("events")).resolves.toBe(false);
    await expect(service.isEnabled("payments")).resolves.toBe(true);
    expect(flags.find).toHaveBeenCalled();
  });

  it("listAdmin falls back to the database when Redis rejects", async () => {
    redis.getJson.mockRejectedValue(new Error("timeout"));
    const rows = [{ key: "events", enabled: true }];
    flags.find.mockResolvedValue(rows);
    await expect(service.listAdmin()).resolves.toEqual(rows);
    expect(flags.find).toHaveBeenCalledWith({ order: { key: "ASC" } });
  });

  it("invalidates module caches, site-content, and all public-chat context keys on toggle", async () => {
    flags.findOneBy.mockResolvedValue({ key: "events", enabled: true, updatedBy: null });
    await service.setEnabled("events", false, "u1");
    expect(flags.save).toHaveBeenCalledWith(
      expect.objectContaining({ key: "events", enabled: false, updatedBy: "u1" }),
    );
    const chatKeys = allPublicChatContextCacheKeys();
    expect(chatKeys).toHaveLength(16);
    expect(chatKeys[0]).toBe("public-chat:context:0000");
    expect(chatKeys[15]).toBe("public-chat:context:1111");
    expect(redis.del).toHaveBeenCalledWith(
      CACHE_KEY_PUBLIC,
      CACHE_KEY_ADMIN,
      "public:site-content",
      ...chatKeys,
    );
  });

  it("toggle still succeeds when Redis invalidation fails", async () => {
    flags.findOneBy.mockResolvedValue({ key: "events", enabled: true, updatedBy: null });
    redis.del.mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(service.setEnabled("events", false, "u1")).resolves.toMatchObject({
      key: "events",
      enabled: false,
    });
  });

  it("toggle creates the row when it is missing", async () => {
    flags.findOneBy.mockResolvedValue(null);
    await service.setEnabled("faq", true, "u1");
    expect(flags.create).toHaveBeenCalledWith({ key: "faq", enabled: true, updatedBy: "u1" });
    expect(flags.save).toHaveBeenCalledWith({ key: "faq", enabled: true, updatedBy: "u1" });
  });

  it("rejects unknown module keys with 404 before touching the database", async () => {
    await expect(service.setEnabled("bitcoin", true, "u1")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(flags.findOneBy).not.toHaveBeenCalled();
    expect(flags.save).not.toHaveBeenCalled();
  });

  it("onModuleInit backfills defaults once with INSERT … ON CONFLICT DO NOTHING", async () => {
    await service.onModuleInit();
    expect(insertChain.values).toHaveBeenCalledWith(
      MODULE_FLAG_KEYS.map((key) => ({ key, enabled: MODULE_FLAG_DEFAULTS[key] })),
    );
    expect(insertChain.orIgnore).toHaveBeenCalled();
    expect(insertChain.execute).toHaveBeenCalledTimes(1);
  });

  it("onModuleInit does not crash startup if the backfill fails", async () => {
    insertChain.execute.mockRejectedValue(new Error("db down"));
    await expect(service.onModuleInit()).resolves.toBeUndefined();
  });
});

describe("RolesAndModuleFlags migration", () => {
  it("seeds exactly MODULE_FLAG_DEFAULTS and keeps existing toggles (ON CONFLICT DO NOTHING)", async () => {
    const sql: string[] = [];
    const runner = {
      query: async (q: string) => {
        sql.push(q);
        return [];
      },
    } as never;
    await new RolesAndModuleFlags1764900000000().up(runner);
    await new ClubHistory1765400000000().up(runner);
    await new PlansModuleFlag1766900000000().up(runner);
    await new PaymentReceiptsModuleFlag1768400000000().up(runner);
    await new AssociationMenu1771000000000().up(runner);
    const inserts = sql.filter((q) => q.includes('INSERT INTO "ModuleFlag"'));
    expect(inserts.length).toBeGreaterThan(0);
    for (const insert of inserts) {
      expect(insert).toMatch(/ON CONFLICT \("key"\) DO NOTHING/);
    }
    const seeded = Object.fromEntries(
      inserts.flatMap((insert) =>
        [...insert.matchAll(/\('([a-z_]+)', (true|false)/g)].map((m) => [m[1], m[2] === "true"]),
      ),
    );
    expect(seeded).toEqual(MODULE_FLAG_DEFAULTS);
  });
});
