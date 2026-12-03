import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { QueryFailedError } from "typeorm";
import { ModalitiesService } from "./modalities.service";
import { UpsertModalityDto } from "./modalities.dto";

function uniqueViolation() {
  return new QueryFailedError(
    'INSERT INTO "Modality"',
    [],
    Object.assign(new Error('duplicate key value violates unique constraint "Modality_slug_key"'), {
      code: "23505",
    }),
  );
}

describe("ModalitiesService", () => {
  const repo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const siteContent = { invalidatePublic: vi.fn() };
  let service: ModalitiesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ModalitiesService(repo as never, siteContent as never);
  });

  it("create maps a duplicate slug (23505) to 409 with a pt-PT message", async () => {
    repo.save.mockRejectedValue(uniqueViolation());
    const error = await service
      .create({ slug: "boxe", name: "Boxe" } as never)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getStatus()).toBe(409);
    expect((error as ConflictException).message).toBe("Já existe uma modalidade com este slug.");
    expect(siteContent.invalidatePublic).not.toHaveBeenCalled();
  });

  it("update maps a duplicate slug (23505) to 409", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe" });
    repo.save.mockRejectedValue(uniqueViolation());
    await expect(
      service.update("m1", { slug: "kickboxing", name: "Boxe" } as never),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rethrows other database errors", async () => {
    const other = new QueryFailedError("INSERT", [], Object.assign(new Error("x"), { code: "23502" }));
    repo.save.mockRejectedValue(other);
    await expect(service.create({ slug: "boxe", name: "Boxe" } as never)).rejects.toBe(other);
  });

  it("successful writes clear the public site-content bundle", async () => {
    repo.save.mockImplementation(async (x) => ({ id: "m1", ...x }));
    await service.create({ slug: "muay-thai", name: "Muay Thai" } as never);
    expect(siteContent.invalidatePublic).toHaveBeenCalledTimes(1);
  });

  it("update of an unknown id → 404", async () => {
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.update("x", { slug: "a", name: "A" } as never)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe("UpsertModalityDto.slug", () => {
  async function slugErrors(slug: unknown) {
    const errors = await validate(plainToInstance(UpsertModalityDto, { slug, name: "X" }));
    return errors.filter((e) => e.property === "slug");
  }

  it.each(["boxe", "kickboxing", "muay-thai", "k1", "mma-2026"])("accepts %j", async (slug) => {
    expect(await slugErrors(slug)).toHaveLength(0);
  });

  it.each(["Boxe", "muay thai", "muay--thai", "-boxe", "boxe-", "../admin", "boxe/1", "ação", ""])(
    "rejects %j",
    async (slug) => {
      expect(await slugErrors(slug)).not.toHaveLength(0);
    },
  );
});
