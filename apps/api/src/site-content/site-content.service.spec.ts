import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserRole } from "@vh/database";
import {
  HEADER_BRAND_LINE1_DEFAULT,
  HEADER_BRAND_LINE2_DEFAULT,
  HEADER_BRAND_SUPER_ADMIN_ONLY,
} from "./header-brand";
import { SiteContentService } from "./site-content.service";

describe("SiteContentService", () => {
  const settings = {
    find: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const pages = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const modalities = { find: vi.fn() };
  const faq = { find: vi.fn() };
  const homes = { find: vi.fn() };
  const emailLayouts = { find: vi.fn() };
  const people = { findOneBy: vi.fn() };
  const contacts = { find: vi.fn() };
  const audit = { record: vi.fn() };
  const media = {
    assertObjectExists: vi.fn(),
    tryDeleteBrandingIfUnreferenced: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: SiteContentService;

  beforeEach(() => {
    vi.clearAllMocks();
    homes.find.mockResolvedValue([{ logoKey: "branding/club.png", faviconKey: "branding/fav.png" }]);
    emailLayouts.find.mockResolvedValue([{ logoKey: null }]);
    people.findOneBy.mockResolvedValue(null);
    contacts.find.mockResolvedValue([]);
    delete process.env.ENROLLMENT_NOTIFY_TO;
    media.assertObjectExists.mockResolvedValue(undefined);
    media.tryDeleteBrandingIfUnreferenced.mockResolvedValue(undefined);
    service = new SiteContentService(
      settings as never,
      pages as never,
      modalities as never,
      faq as never,
      homes as never,
      emailLayouts as never,
      people as never,
      contacts as never,
      media as never,
      redis as never,
      modules as never,
      translations as never,
      audit as never,
    );
  });

  it("getPublicBundle returns a cache hit without querying Postgres", async () => {
    redis.getJson.mockResolvedValue({ settings: null, pages: {}, modalities: [], faq: [] });
    await expect(service.getPublicBundle()).resolves.toEqual({
      settings: null,
      pages: {},
      modalities: [],
      faq: [],
    });
    expect(settings.find).not.toHaveBeenCalled();
  });

  it("getPublicBundle falls back to Postgres when Redis fails", async () => {
    redis.getJson.mockRejectedValue(new Error("down"));
    settings.find.mockResolvedValue([{ id: "1", clubName: "VH" }]);
    pages.find.mockResolvedValue([{ key: "sobre", title: "Sobre" }]);
    modalities.find.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(false);
    const bundle = await service.getPublicBundle();
    expect(bundle).toMatchObject({
      settings: { clubName: "VH", founder: null },
      pages: { sobre: { title: "Sobre" } },
      faq: [],
    });
    expect(
      (bundle as { settings: Record<string, unknown> }).settings,
    ).not.toHaveProperty("historyFounderPersonId");
    expect(faq.find).not.toHaveBeenCalled();
  });

  it("getPublicBundle falls back to the FAQ module default when the flag lookup fails", async () => {
    redis.getJson.mockResolvedValue(null);
    settings.find.mockResolvedValue([]);
    pages.find.mockResolvedValue([]);
    modalities.find.mockResolvedValue([]);
    faq.find.mockResolvedValue([{ id: "f1", question: "Q", answer: "A" }]);
    modules.isEnabled.mockRejectedValue(new Error("down"));
    const bundle = (await service.getPublicBundle()) as { faq: unknown[] };
    expect(Array.isArray(bundle.faq)).toBe(true);
  });

  it("getSettingsAdmin returns the first row (with enrollmentNotifyReady) or null", async () => {
    settings.find.mockResolvedValue([{ id: "1", clubName: "VH" }]);
    await expect(service.getSettingsAdmin(UserRole.SUPER_ADMIN)).resolves.toEqual({
      id: "1",
      clubName: "VH",
      enrollmentNotifyReady: false,
    });
    settings.find.mockResolvedValue([]);
    await expect(service.getSettingsAdmin(UserRole.SUPER_ADMIN)).resolves.toBeNull();
  });

  it("enrollmentNotifyReady follows setting → env → contact email", async () => {
    settings.find.mockResolvedValue([{ id: "1", enrollmentNotifyEmail: "inscricoes@clube.pt" }]);
    await expect(service.getSettingsAdmin(UserRole.SUPER_ADMIN)).resolves.toMatchObject({ enrollmentNotifyReady: true });

    settings.find.mockResolvedValue([{ id: "1", enrollmentNotifyEmail: null }]);
    contacts.find.mockResolvedValue([{ email: "geral@clube.pt" }]);
    await expect(service.getSettingsAdmin(UserRole.SUPER_ADMIN)).resolves.toMatchObject({ enrollmentNotifyReady: true });

    contacts.find.mockResolvedValue([{ email: null }]);
    process.env.ENROLLMENT_NOTIFY_TO = "equipa@clube.pt";
    await expect(service.getSettingsAdmin(UserRole.SUPER_ADMIN)).resolves.toMatchObject({ enrollmentNotifyReady: true });
  });

  it("never exposes enrollmentNotifyEmail in the public bundle", async () => {
    redis.getJson.mockResolvedValue(null);
    settings.find.mockResolvedValue([
      {
        id: "1",
        clubName: "VH",
        enrollmentNotifyEmail: "privado@clube.pt",
        historyFounderPersonId: "p1",
        homeEventsCount: 4,
      },
    ]);
    pages.find.mockResolvedValue([]);
    modalities.find.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(false);
    const bundle = (await service.getPublicBundle()) as { settings: Record<string, unknown> };
    expect(bundle.settings).not.toHaveProperty("enrollmentNotifyEmail");
    expect(bundle.settings).not.toHaveProperty("historyFounderPersonId");
    expect(bundle.settings.homeEventsCount).toBe(4);
    expect(JSON.stringify(bundle)).not.toContain("privado@clube.pt");
    expect(JSON.stringify(redis.setJson.mock.calls)).not.toContain("privado@clube.pt");
  });

  it("leaves the «Quem lidera o clube» fields to /api/public/history", async () => {
    redis.getJson.mockResolvedValue(null);
    settings.find.mockResolvedValue([
      {
        id: "1",
        clubName: "VH",
        leadershipEnabled: false,
        presidentName: "Ana Silva",
        presidentQuote: "Rascunho",
        presidentPhotoKey: "people/ana.jpg",
        founderBlurb: "Texto",
      },
    ]);
    pages.find.mockResolvedValue([]);
    modalities.find.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(false);
    const bundle = (await service.getPublicBundle()) as { settings: Record<string, unknown> };
    for (const key of ["leadershipEnabled", "presidentName", "presidentQuote", "presidentPhotoKey", "founderBlurb"]) {
      expect(bundle.settings).not.toHaveProperty(key);
    }
    expect(bundle.settings.clubName).toBe("VH");
  });

  it("getHomeFeaturedMax reads the stored value with the default as fallback", async () => {
    settings.find.mockResolvedValue([{ homeFeaturedMax: 6 }]);
    await expect(service.getHomeFeaturedMax()).resolves.toBe(6);
    settings.find.mockResolvedValue([]);
    await expect(service.getHomeFeaturedMax()).resolves.toBe(3);
  });

  describe("enrollmentNotifyEmail audit", () => {
    beforeEach(() => {
      settings.save.mockImplementation(async (entity) => entity);
    });

    it("records a change by field name only (never the address)", async () => {
      settings.find.mockResolvedValue([{ id: "1", enrollmentNotifyEmail: "antigo@clube.pt" }]);
      const saved = await service.updateSettings(
        { enrollmentNotifyEmail: "novo@clube.pt" } as never,
        UserRole.SUPER_ADMIN,
        "u1",
      );
      expect(saved).toMatchObject({ enrollmentNotifyEmail: "novo@clube.pt", enrollmentNotifyReady: true });
      expect(audit.record).toHaveBeenCalledTimes(1);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: "u1",
          action: "SITE_SETTINGS_UPDATED",
          metadata: { fields: ["enrollmentNotifyEmail"] },
        }),
      );
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain("@clube.pt");
      expect(redis.del).toHaveBeenCalledWith(
      "public:site-content",
      "public:associacao",
      "public:associacao:ementa",
    );
    });

    it("does not audit when the address is unchanged or omitted", async () => {
      settings.find.mockResolvedValue([{ id: "1", enrollmentNotifyEmail: "igual@clube.pt" }]);
      await service.updateSettings({ enrollmentNotifyEmail: "igual@clube.pt" } as never, UserRole.SUPER_ADMIN, "u1");
      await service.updateSettings({ homeNewsCount: 5 } as never, "ADMIN", "u1");
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe("enrollmentNotifyEmail is Super Admin only", () => {
    beforeEach(() => {
      settings.save.mockImplementation(async (entity) => entity);
      settings.find.mockResolvedValue([{ id: "1", clubName: "VH", enrollmentNotifyEmail: "privado@clube.pt" }]);
    });

    it("getSettingsAdmin gives the email and readiness flag to Super Admin only", async () => {
      await expect(service.getSettingsAdmin(UserRole.SUPER_ADMIN)).resolves.toMatchObject({
        enrollmentNotifyEmail: "privado@clube.pt",
        enrollmentNotifyReady: true,
      });
      for (const role of [UserRole.ADMIN, UserRole.EDITOR, UserRole.NONE, undefined, null]) {
        const row = (await service.getSettingsAdmin(role)) as Record<string, unknown>;
        expect(row).toMatchObject({ id: "1", clubName: "VH" });
        expect(row).not.toHaveProperty("enrollmentNotifyEmail");
        expect(row).not.toHaveProperty("enrollmentNotifyReady");
        expect(JSON.stringify(row)).not.toContain("privado@clube.pt");
      }
    });

    it("updateSettings answers 403 when a non Super Admin sends the field (even null)", async () => {
      for (const role of [UserRole.ADMIN, UserRole.EDITOR, undefined]) {
        for (const value of ["novo@clube.pt", null, ""]) {
          await expect(
            service.updateSettings({ enrollmentNotifyEmail: value } as never, role, "u1"),
          ).rejects.toBeInstanceOf(ForbiddenException);
        }
      }
      expect(settings.save).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("lets other roles save other fields without leaking or touching the email", async () => {
      const saved = (await service.updateSettings(
        { homeNewsCount: 5 } as never,
        UserRole.ADMIN,
        "u1",
      )) as Record<string, unknown>;
      expect(settings.save).toHaveBeenCalledWith(
        expect.objectContaining({ homeNewsCount: 5, enrollmentNotifyEmail: "privado@clube.pt" }),
      );
      expect(saved).toMatchObject({ homeNewsCount: 5 });
      expect(saved).not.toHaveProperty("enrollmentNotifyEmail");
      expect(saved).not.toHaveProperty("enrollmentNotifyReady");
    });
  });

  it("listPagesAdmin and getPageAdmin load stored pages", async () => {
    pages.find.mockResolvedValue([{ key: "sobre", title: "Sobre" }]);
    await expect(service.listPagesAdmin()).resolves.toEqual([{ key: "sobre", title: "Sobre" }]);

    pages.findOneBy.mockResolvedValue({ key: "sobre", title: "Sobre" });
    await expect(service.getPageAdmin("sobre")).resolves.toEqual({ key: "sobre", title: "Sobre" });

    pages.findOneBy.mockResolvedValue(null);
    await expect(service.getPageAdmin("missing")).rejects.toMatchObject({ status: 404 });
  });

  it("includes published FAQ when faq module is enabled", async () => {
    redis.getJson.mockResolvedValue(null);
    settings.find.mockResolvedValue([]);
    pages.find.mockResolvedValue([]);
    modalities.find.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(true);
    faq.find.mockResolvedValue([{ id: "f1", question: "Q?" }]);
    const bundle = (await service.getPublicBundle()) as {
      faq: unknown[];
      settings: unknown;
    };
    expect(bundle.faq).toHaveLength(1);
    expect(bundle.settings).toBeNull();
  });

  it("updateSettings preserves omitted fields via stripUndefined", async () => {
    settings.find.mockResolvedValue([
      {
        id: "1",
        clubName: "VH Team Fighters",
        footerSlogan: "Kickboxing com atitude",
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
      },
    ]);
    settings.save.mockImplementation(async (entity) => entity);
    const saved = await service.updateSettings({
      clubName: "VH Team Fighters",
      footerSlogan: undefined,
    } as never);
    expect(saved).toMatchObject({
      clubName: "VH Team Fighters",
      footerSlogan: "Kickboxing com atitude",
      associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
    });
    // Settings feed both the site bundle and the association page.
    expect(redis.del).toHaveBeenCalledWith(
      "public:site-content",
      "public:associacao",
      "public:associacao:ementa",
    );
  });

  describe("upsertPage", () => {
    it("rejects keys outside PAGE_CONTENT_KEYS with 404 and writes nothing", async () => {
      await expect(service.upsertPage("anything", { title: "x" } as never)).rejects.toMatchObject({
        status: 404,
      });
      expect(pages.findOneBy).not.toHaveBeenCalled();
      expect(pages.save).not.toHaveBeenCalled();
      expect(redis.del).not.toHaveBeenCalled();
    });

    it("updates a known key, keeps omitted fields and clears the public bundle", async () => {
      pages.findOneBy.mockResolvedValue({ key: "sobre", title: "Sobre", intro: "Mantém" });
      pages.save.mockImplementation(async (x) => x);
      const saved = await service.upsertPage("sobre", { title: "Sobre nós", intro: undefined } as never);
      expect(saved).toMatchObject({ key: "sobre", title: "Sobre nós", intro: "Mantém" });
      expect(redis.del).toHaveBeenCalledWith("public:site-content");
    });

    it("queues the stale DeepL refresh with the right entity reference", async () => {
      pages.save.mockImplementation(async (x) => x);
      pages.findOneBy.mockResolvedValue({ id: "pg1", key: "sobre", title: "Sobre" });
      await service.upsertPage("sobre", { title: "Sobre nós" } as never);
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenLastCalledWith("page_content", "pg1");

      pages.findOneBy.mockResolvedValue({ id: "pg2", key: "historia", title: "História" });
      await service.upsertPage("historia", { title: "A nossa história" } as never);
      expect(translations.enqueueStaleDeeplRefresh).toHaveBeenLastCalledWith(
        "history_page",
        "historia",
      );
    });

    it("creates a missing known key", async () => {
      pages.findOneBy.mockResolvedValue(null);
      pages.save.mockImplementation(async (x) => x);
      await service.upsertPage("patrocinadores", { title: "Patrocinadores" } as never);
      expect(pages.create).toHaveBeenCalledWith(
        expect.objectContaining({ key: "patrocinadores", title: "Patrocinadores" }),
      );
    });
  });

  it("updateSettings still succeeds when Redis invalidation fails", async () => {
    settings.find.mockResolvedValue([{ id: "s1", clubName: "VH" }]);
    settings.save.mockImplementation(async (x) => x);
    redis.del.mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(service.updateSettings({ clubName: "VH Team" } as never)).resolves.toMatchObject({
      clubName: "VH Team",
    });
  });

  describe("header brand wordmark", () => {
    const row = {
      id: "s1",
      clubName: "VH Team Fighters",
      headerBrandLine1: HEADER_BRAND_LINE1_DEFAULT,
      headerBrandLine2: HEADER_BRAND_LINE2_DEFAULT,
    };

    beforeEach(() => {
      settings.find.mockResolvedValue([{ ...row }]);
      settings.save.mockImplementation(async (x) => x);
    });

    it("exposes defaults on create when wordmark fields are omitted", async () => {
      settings.find.mockResolvedValue([]);
      const saved = await service.updateSettings(
        { clubName: "VH Team Fighters" } as never,
        UserRole.ADMIN,
      );
      expect(saved).toMatchObject({
        headerBrandLine1: HEADER_BRAND_LINE1_DEFAULT,
        headerBrandLine2: HEADER_BRAND_LINE2_DEFAULT,
      });
    });

    it("lets SUPER_ADMIN change both lines", async () => {
      const saved = await service.updateSettings(
        { headerBrandLine1: "VH TEAM", headerBrandLine2: "BOXE" } as never,
        UserRole.SUPER_ADMIN,
      );
      expect(saved).toMatchObject({
        headerBrandLine1: "VH TEAM",
        headerBrandLine2: "BOXE",
      });
    });

    it("rejects non-SUPER_ADMIN changes with 403", async () => {
      await expect(
        service.updateSettings({ headerBrandLine2: "BOXE" } as never, UserRole.ADMIN),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.updateSettings({ headerBrandLine1: "OUTRO" } as never, UserRole.EDITOR),
      ).rejects.toThrow(HEADER_BRAND_SUPER_ADMIN_ONLY);
      expect(settings.save).not.toHaveBeenCalled();
    });

    it("allows non-SUPER_ADMIN when wordmark fields are omitted or unchanged", async () => {
      await expect(
        service.updateSettings({ clubName: "VH Team Fighters" } as never, UserRole.ADMIN),
      ).resolves.toMatchObject({ clubName: "VH Team Fighters" });
      await expect(
        service.updateSettings(
          {
            footerSlogan: "Novo slogan",
            headerBrandLine1: "VH TEAM",
            headerBrandLine2: "FIGHTERS",
          } as never,
          UserRole.ADMIN,
        ),
      ).resolves.toMatchObject({ footerSlogan: "Novo slogan" });
    });
  });

  describe("association logo", () => {
    beforeEach(() => {
      settings.find.mockResolvedValue([
        {
          id: "s1",
          clubName: "VH Team Fighters",
          associationLogoKey: null,
        },
      ]);
      settings.save.mockImplementation(async (x) => x);
    });

    it("saves a valid branding key after assertObjectExists", async () => {
      const saved = await service.updateSettings({
        associationLogoKey: "branding/assoc.png",
      } as never);
      expect(media.assertObjectExists).toHaveBeenCalledWith("branding/assoc.png");
      expect(saved).toMatchObject({ associationLogoKey: "branding/assoc.png" });
      expect(redis.del).toHaveBeenCalledWith(
      "public:site-content",
      "public:associacao",
      "public:associacao:ementa",
    );
      expect(media.tryDeleteBrandingIfUnreferenced).not.toHaveBeenCalled();
    });

    it("rejects non-branding media keys", async () => {
      await expect(
        service.updateSettings({ associationLogoKey: "gallery/x.png" } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(media.assertObjectExists).not.toHaveBeenCalled();
      expect(settings.save).not.toHaveBeenCalled();
    });

    it("rejects when the object is missing in storage", async () => {
      media.assertObjectExists.mockRejectedValue(
        new BadRequestException("A imagem indicada não existe no armazenamento."),
      );
      await expect(
        service.updateSettings({ associationLogoKey: "branding/missing.png" } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(settings.save).not.toHaveBeenCalled();
    });

    it("replaces the logo and deletes the previous key when unreferenced", async () => {
      settings.find.mockResolvedValue([
        { id: "s1", clubName: "VH", associationLogoKey: "branding/old.png" },
      ]);
      homes.find.mockResolvedValue([{ logoKey: "branding/club.png", faviconKey: null }]);

      const saved = await service.updateSettings({
        associationLogoKey: "branding/new.png",
      } as never);

      expect(saved.associationLogoKey).toBe("branding/new.png");
      expect(media.tryDeleteBrandingIfUnreferenced).toHaveBeenCalledWith("branding/old.png", [
        "branding/new.png",
        "branding/club.png",
        null,
        null,
      ]);
    });

    it("does not delete the previous key when SiteHome still references it", async () => {
      settings.find.mockResolvedValue([
        { id: "s1", clubName: "VH", associationLogoKey: "branding/shared.png" },
      ]);
      homes.find.mockResolvedValue([
        { logoKey: "branding/shared.png", faviconKey: "branding/fav.png" },
      ]);

      await service.updateSettings({ associationLogoKey: "branding/new.png" } as never);

      expect(media.tryDeleteBrandingIfUnreferenced).toHaveBeenCalledWith("branding/shared.png", [
        "branding/new.png",
        "branding/shared.png",
        "branding/fav.png",
        null,
      ]);
    });

    it("does not delete the previous key when EmailLayout still references it", async () => {
      settings.find.mockResolvedValue([
        { id: "s1", clubName: "VH", associationLogoKey: "branding/shared.png" },
      ]);
      homes.find.mockResolvedValue([{ logoKey: "branding/club.png", faviconKey: null }]);
      emailLayouts.find.mockResolvedValue([{ logoKey: "branding/shared.png" }]);

      await service.updateSettings({ associationLogoKey: "branding/new.png" } as never);

      expect(media.tryDeleteBrandingIfUnreferenced).toHaveBeenCalledWith("branding/shared.png", [
        "branding/new.png",
        "branding/club.png",
        null,
        "branding/shared.png",
      ]);
    });

    it("clears the logo with null/empty and deletes when unreferenced", async () => {
      settings.find.mockResolvedValue([
        { id: "s1", clubName: "VH", associationLogoKey: "branding/old.png" },
      ]);

      const clearedNull = await service.updateSettings({ associationLogoKey: null } as never);
      expect(clearedNull.associationLogoKey).toBeNull();
      expect(media.assertObjectExists).not.toHaveBeenCalled();
      expect(media.tryDeleteBrandingIfUnreferenced).toHaveBeenCalledWith("branding/old.png", [
        null,
        "branding/club.png",
        "branding/fav.png",
        null,
      ]);

      vi.clearAllMocks();
      homes.find.mockResolvedValue([{ logoKey: null, faviconKey: null }]);
      emailLayouts.find.mockResolvedValue([{ logoKey: null }]);
      media.tryDeleteBrandingIfUnreferenced.mockResolvedValue(undefined);
      settings.find.mockResolvedValue([
        { id: "s1", clubName: "VH", associationLogoKey: "branding/old.png" },
      ]);
      settings.save.mockImplementation(async (x) => x);

      const clearedEmpty = await service.updateSettings({ associationLogoKey: "" } as never);
      expect(clearedEmpty.associationLogoKey).toBeNull();
      expect(media.tryDeleteBrandingIfUnreferenced).toHaveBeenCalledWith("branding/old.png", [
        null,
        null,
        null,
        null,
      ]);
    });
  });

  describe("fighters world titles", () => {
    beforeEach(() => {
      settings.find.mockResolvedValue([
        {
          id: "s1",
          clubName: "VH Team Fighters",
          fightersWorldTitlesCount: null,
          fightersWorldTitlesLabel: null,
        },
      ]);
      settings.save.mockImplementation(async (x) => x);
    });

    it("saves count and label and invalidates public:site-content", async () => {
      const saved = await service.updateSettings({
        fightersWorldTitlesCount: 12,
        fightersWorldTitlesLabel: "títulos mundiais",
      } as never);
      expect(saved).toMatchObject({
        fightersWorldTitlesCount: 12,
        fightersWorldTitlesLabel: "títulos mundiais",
      });
      expect(redis.del).toHaveBeenCalledWith(
      "public:site-content",
      "public:associacao",
      "public:associacao:ementa",
    );
    });

    it("clears count and label with null", async () => {
      settings.find.mockResolvedValue([
        {
          id: "s1",
          clubName: "VH",
          fightersWorldTitlesCount: 3,
          fightersWorldTitlesLabel: "world titles",
        },
      ]);
      const saved = await service.updateSettings({
        fightersWorldTitlesCount: null,
        fightersWorldTitlesLabel: null,
      } as never);
      expect(saved.fightersWorldTitlesCount).toBeNull();
      expect(saved.fightersWorldTitlesLabel).toBeNull();
    });
  });
});
