import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { QueryFailedError } from "typeorm";
import {
  MODALITY_FEATURED_LIMIT,
  MODALITY_HAS_GRADUATIONS,
  MODALITY_IN_USE,
  ModalitiesService,
} from "./modalities.service";
import { SetHomeFeaturedDto, UpsertModalityDto } from "./modalities.dto";
import { fakeSlugRedirects } from "../testing/fake-slug-redirects";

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
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const siteContent = { invalidatePublic: vi.fn(), getHomeFeaturedMax: vi.fn(async () => 3) };
  const memberModalities = { count: vi.fn() };
  const graduationRanks = { count: vi.fn() };
  const memberGraduations = { count: vi.fn() };
  const slots = { update: vi.fn() };
  const redis = { del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: ModalitiesService;
  let slugRedirects: ReturnType<typeof fakeSlugRedirects>;

  beforeEach(() => {
    vi.clearAllMocks();
    slugRedirects = fakeSlugRedirects();
    memberModalities.count.mockResolvedValue(0);
    graduationRanks.count.mockResolvedValue(0);
    memberGraduations.count.mockResolvedValue(0);
    repo.count.mockResolvedValue(0);
    slots.update.mockResolvedValue({ affected: 0 });
    redis.del.mockResolvedValue(undefined);
    repo.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    service = new ModalitiesService(
      repo as never,
      siteContent as never,
      memberModalities as never,
      slots as never,
      redis as never,
      translations as never,
      slugRedirects as never,
      graduationRanks as never,
      memberGraduations as never,
    );
  });

  it("a slug change keeps the old address resolving to the new slug", async () => {
    repo.findOneBy.mockResolvedValueOnce({ id: "m1", slug: "muay-tay", name: "Muay tay", published: true });
    repo.save.mockImplementation(async (x) => x);
    await service.update("m1", { slug: "muay-thai", name: "Muay Thai" } as never);
    expect(slugRedirects.rows).toEqual([expect.objectContaining({ oldSlug: "muay-tay", modalityId: "m1", postId: null })]);

    repo.findOneBy.mockImplementation(async (where: { slug?: string; id?: string }) =>
      where.id === "m1" || where.slug === "muay-thai" ? { id: "m1", slug: "muay-thai", published: true } : null,
    );
    await expect(service.resolvePublicSlug("muay-tay")).resolves.toEqual({ slug: "muay-thai" });
    await expect(service.resolvePublicSlug("muay-thai")).resolves.toEqual({ slug: "muay-thai" });
    await expect(service.resolvePublicSlug("karate")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("resolve hides unpublished modalities, also behind an old slug", async () => {
    await slugRedirects.save({ oldSlug: "old", modalityId: "m1", postId: null });
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.resolvePublicSlug("old")).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findOneBy).toHaveBeenCalledWith({ id: "m1", published: true });
  });

  it("an update that keeps the slug stores no redirect", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe" });
    repo.save.mockImplementation(async (x) => x);
    await service.update("m1", { slug: "boxe", name: "Boxe" } as never);
    expect(slugRedirects.rows).toHaveLength(0);
  });

  it("a failed slug change (duplicate) stores no redirect", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe" });
    repo.save.mockRejectedValue(uniqueViolation());
    await service.update("m1", { slug: "kickboxing", name: "Boxe" } as never).catch(() => undefined);
    expect(slugRedirects.rows).toHaveLength(0);
  });

  it("remove refuses with 409 when members are (or were) enrolled", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", name: "Boxe" });
    memberModalities.count.mockResolvedValue(3);
    const error = await service.remove("m1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).message).toBe(MODALITY_IN_USE);
    expect(repo.remove).not.toHaveBeenCalled();
    expect(memberModalities.count).toHaveBeenCalledWith({ where: { modalityId: "m1" } });
  });

  it("remove refuses with 409 when belt ranks or member graduations exist", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", name: "Boxe" });
    graduationRanks.count.mockResolvedValue(2);
    await expect(service.remove("m1")).rejects.toThrow(MODALITY_HAS_GRADUATIONS);
    expect(repo.remove).not.toHaveBeenCalled();

    graduationRanks.count.mockResolvedValue(0);
    memberGraduations.count.mockResolvedValue(1);
    await expect(service.remove("m1")).rejects.toBeInstanceOf(ConflictException);
  });

  it("remove maps a racing FK violation (23503) to the same 409", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", name: "Boxe" });
    repo.remove.mockRejectedValue(
      new QueryFailedError("DELETE", [], Object.assign(new Error("fk"), { code: "23503" })),
    );
    await expect(service.remove("m1")).rejects.toThrow(MODALITY_IN_USE);
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("getAdmin returns the modality by id", async () => {
    const row = { id: "m1", name: "Boxe", published: false };
    repo.findOneBy.mockResolvedValue(row);
    await expect(service.getAdmin("m1")).resolves.toBe(row);
    expect(repo.findOneBy).toHaveBeenCalledWith({ id: "m1" });
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("remove deletes an unused modality", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", name: "Boxe" });
    repo.remove.mockResolvedValue(undefined);
    await expect(service.remove("m1")).resolves.toEqual({ ok: true });
    expect(siteContent.invalidatePublic).toHaveBeenCalledTimes(1);
    expect(translations.deleteForEntity).toHaveBeenCalledWith("modality", "m1");
  });

  it("an update queues a refresh of the stale DeepL translations", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe" });
    repo.save.mockImplementation(async (x) => x);
    await service.update("m1", { slug: "boxe", name: "Boxe", description: "x" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("modality", "m1");
  });

  it("renaming a modality updates linked training slots and clears the schedule cache", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe" });
    repo.save.mockImplementation(async (x) => x);
    slots.update.mockResolvedValue({ affected: 2 });
    await service.update("m1", { slug: "boxe", name: "Boxe Olímpico" } as never);
    expect(slots.update).toHaveBeenCalledWith({ modalityId: "m1" }, { modality: "Boxe Olímpico" });
    expect(redis.del).toHaveBeenCalledWith("public:schedule");
  });

  it("an update that keeps the name leaves training slots alone", async () => {
    repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe" });
    repo.save.mockImplementation(async (x) => x);
    await service.update("m1", { slug: "boxe", name: "Boxe", description: "x" } as never);
    expect(slots.update).not.toHaveBeenCalled();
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
  describe("«Mostrar na página inicial» (max 3)", () => {
    it("the limit message is clear pt-PT and names the maximum", () => {
      expect(MODALITY_FEATURED_LIMIT).toBe(
        "Só é possível destacar 3 modalidades na página inicial. Retira o destaque a outra modalidade antes de destacar esta.",
      );
    });

    it("create featuring a 4th modality → 409 and nothing is saved", async () => {
      repo.count.mockResolvedValue(3);
      const err = await service
        .create({ slug: "boxe", name: "Boxe", featuredOnHome: true } as never)
        .catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toBe(MODALITY_FEATURED_LIMIT);
      expect(repo.count).toHaveBeenCalledWith({ where: { featuredOnHome: true } });
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("uses the stored homeFeaturedMax (5) for the limit and the message", async () => {
      siteContent.getHomeFeaturedMax.mockResolvedValueOnce(5);
      repo.count.mockResolvedValue(5);
      const err = await service
        .create({ slug: "boxe", name: "Boxe", featuredOnHome: true } as never)
        .catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toContain("destacar 5 modalidades");

      siteContent.getHomeFeaturedMax.mockResolvedValueOnce(5);
      repo.count.mockResolvedValue(4);
      repo.save.mockImplementation(async (x) => x);
      await expect(
        service.create({ slug: "boxe", name: "Boxe", featuredOnHome: true } as never),
      ).resolves.toMatchObject({ featuredOnHome: true });
    });

    it("create featuring the 3rd modality is allowed", async () => {
      repo.count.mockResolvedValue(2);
      repo.save.mockImplementation(async (x) => x);
      await expect(
        service.create({ slug: "boxe", name: "Boxe", featuredOnHome: true } as never),
      ).resolves.toMatchObject({ featuredOnHome: true });
      expect(siteContent.invalidatePublic).toHaveBeenCalled();
    });

    it("create without the flag never counts", async () => {
      repo.save.mockImplementation(async (x) => x);
      await service.create({ slug: "boxe", name: "Boxe" } as never);
      expect(repo.count).not.toHaveBeenCalled();
    });

    it("update turning the flag on counts the others (not itself)", async () => {
      repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe", featuredOnHome: false });
      repo.count.mockResolvedValue(3);
      await expect(
        service.update("m1", { slug: "boxe", name: "Boxe", featuredOnHome: true } as never),
      ).rejects.toBeInstanceOf(ConflictException);
      const where = repo.count.mock.calls[0][0].where;
      expect(where.featuredOnHome).toBe(true);
      expect(where.id).toMatchObject({ _type: "not", _value: "m1" });
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("update of an already featured modality does not re-check the limit", async () => {
      repo.findOneBy.mockResolvedValue({ id: "m1", slug: "boxe", name: "Boxe", featuredOnHome: true });
      repo.save.mockImplementation(async (x) => x);
      repo.count.mockResolvedValue(5);
      await service.update("m1", { slug: "boxe", name: "Boxe 2", featuredOnHome: true } as never);
      expect(repo.count).not.toHaveBeenCalled();
      expect(repo.save).toHaveBeenCalled();
    });

    it("setHomeFeatured turns the flag on, saves and invalidates the public bundle", async () => {
      repo.findOneBy.mockResolvedValue({ id: "m1", featuredOnHome: false });
      repo.save.mockImplementation(async (x) => x);
      await expect(service.setHomeFeatured("m1", { featuredOnHome: true })).resolves.toMatchObject({
        featuredOnHome: true,
      });
      expect(siteContent.invalidatePublic).toHaveBeenCalled();
    });

    it("setHomeFeatured refuses a 4th with the pt-PT message", async () => {
      repo.findOneBy.mockResolvedValue({ id: "m4", featuredOnHome: false });
      repo.count.mockResolvedValue(3);
      await expect(service.setHomeFeatured("m4", { featuredOnHome: true })).rejects.toThrow(
        MODALITY_FEATURED_LIMIT,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("setHomeFeatured turning it off never counts", async () => {
      repo.findOneBy.mockResolvedValue({ id: "m1", featuredOnHome: true });
      repo.save.mockImplementation(async (x) => x);
      repo.count.mockResolvedValue(9);
      await expect(service.setHomeFeatured("m1", { featuredOnHome: false })).resolves.toMatchObject({
        featuredOnHome: false,
      });
      expect(repo.count).not.toHaveBeenCalled();
    });

    it("setHomeFeatured with no change does not write", async () => {
      repo.findOneBy.mockResolvedValue({ id: "m1", featuredOnHome: true });
      await service.setHomeFeatured("m1", { featuredOnHome: true });
      expect(repo.save).not.toHaveBeenCalled();
      expect(siteContent.invalidatePublic).not.toHaveBeenCalled();
    });

    it("setHomeFeatured of an unknown id → 404", async () => {
      repo.findOneBy.mockResolvedValue(null);
      await expect(service.setHomeFeatured("x", { featuredOnHome: true })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});

describe("SetHomeFeaturedDto", () => {
  it("requires a boolean", async () => {
    expect(await validate(plainToInstance(SetHomeFeaturedDto, { featuredOnHome: true }))).toHaveLength(0);
    expect(await validate(plainToInstance(SetHomeFeaturedDto, {}))).not.toHaveLength(0);
    expect(
      await validate(plainToInstance(SetHomeFeaturedDto, { featuredOnHome: "sim" })),
    ).not.toHaveLength(0);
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

describe("UpsertModalityDto.category", () => {
  const errorsFor = async (category: unknown) =>
    validate(plainToInstance(UpsertModalityDto, { slug: "boxe", name: "Boxe", category }));

  it("accepts the fixed list, null (clears it) and no value", async () => {
    for (const category of ["MARTIAL_ARTS", "FITNESS", "OTHER", null, undefined]) {
      expect(await errorsFor(category)).toHaveLength(0);
    }
  });

  it("refuses anything else with a Portuguese message", async () => {
    const errors = await errorsFor("YOGA");
    expect(errors[0]?.constraints?.isIn).toBe("Escolhe uma categoria da lista.");
  });
});
