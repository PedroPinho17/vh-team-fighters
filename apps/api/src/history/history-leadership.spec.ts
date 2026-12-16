import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { PageContent, PersonRole, SiteSettings } from "@vh/database";
import { collectContentSlots } from "../content-translations/public-entity-map";
import { LEADERSHIP_LIMITS, UpdateHistoryMetaDto } from "./history.dto";
import { HistoryService, toPublicLeadership } from "./history.service";

async function errorsOf(plain: Record<string, unknown>) {
  const errors = await validate(plainToInstance(UpdateHistoryMetaDto, plain));
  return errors.map((e) => e.property);
}

describe("UpdateHistoryMetaDto — «Quem lidera o clube»", () => {
  it("accepts every field at its limit", async () => {
    expect(
      await errorsOf({
        leadershipEnabled: true,
        leadershipTitle: "t".repeat(LEADERSHIP_LIMITS.leadershipTitle),
        leadershipIntro: "i".repeat(LEADERSHIP_LIMITS.leadershipIntro),
        presidentName: "n".repeat(80),
        presidentRoleLabel: "r".repeat(80),
        presidentQuote: "q".repeat(280),
        presidentPhotoKey: "people/abc-123.webp",
        leadershipShowFounder: false,
        founderBlurb: "f".repeat(200),
      }),
    ).toEqual([]);
  });

  it("rejects texts over their limit", async () => {
    expect(
      await errorsOf({
        presidentName: "n".repeat(81),
        presidentRoleLabel: "r".repeat(81),
        presidentQuote: "q".repeat(281),
        founderBlurb: "f".repeat(201),
      }),
    ).toEqual(["presidentName", "presidentRoleLabel", "presidentQuote", "founderBlurb"]);
  });

  it("only accepts a president photo from the people folder", async () => {
    expect(await errorsOf({ presidentPhotoKey: "branding/logo.png" })).toEqual(["presidentPhotoKey"]);
    expect(await errorsOf({ presidentPhotoKey: "people/../secret" })).toEqual(["presidentPhotoKey"]);
    expect(await errorsOf({ presidentPhotoKey: "https://example.com/a.jpg" })).toEqual([
      "presidentPhotoKey",
    ]);
    expect(await errorsOf({ presidentPhotoKey: null })).toEqual([]);
  });

  it("rejects non-boolean toggles", async () => {
    expect(await errorsOf({ leadershipEnabled: "yes", leadershipShowFounder: 1 })).toEqual([
      "leadershipEnabled",
      "leadershipShowFounder",
    ]);
  });

  it("trims texts and turns blanks into null (the site then uses its default copy)", () => {
    const dto = plainToInstance(UpdateHistoryMetaDto, {
      leadershipTitle: "   ",
      presidentName: "  Ana Silva  ",
      presidentPhotoKey: "",
    });
    expect(dto.leadershipTitle).toBeNull();
    expect(dto.presidentName).toBe("Ana Silva");
    expect(dto.presidentPhotoKey).toBeNull();
  });
});

describe("toPublicLeadership", () => {
  const founder = { id: "coach-1", name: "Vítor Hugo", photoKey: "people/vh.jpg" };
  const base = {
    id: "settings-1",
    leadershipEnabled: true,
    leadershipTitle: "Quem manda",
    leadershipIntro: null,
    presidentName: "Ana Silva",
    presidentRoleLabel: "Presidente",
    presidentQuote: "Juntos.",
    presidentPhotoKey: "people/ana.jpg",
    leadershipShowFounder: true,
    founderBlurb: "Fundou o clube.",
    enrollmentNotifyEmail: "privado@example.pt",
  } as unknown as SiteSettings;

  it("is null when the section is off", () => {
    expect(toPublicLeadership({ ...base, leadershipEnabled: false } as SiteSettings, founder)).toBeNull();
    expect(toPublicLeadership(undefined, founder)).toBeNull();
  });

  it("returns only the fields the site needs", () => {
    expect(toPublicLeadership(base, founder)).toEqual({
      id: "settings-1",
      leadershipTitle: "Quem manda",
      leadershipIntro: null,
      presidentName: "Ana Silva",
      presidentRoleLabel: "Presidente",
      presidentQuote: "Juntos.",
      presidentPhotoKey: "people/ana.jpg",
      showFounder: true,
      founderBlurb: "Fundou o clube.",
    });
  });

  it("drops the president card without a name", () => {
    const out = toPublicLeadership({ ...base, presidentName: "  " } as SiteSettings, founder);
    expect(out).toMatchObject({
      presidentName: null,
      presidentQuote: null,
      presidentPhotoKey: null,
      showFounder: true,
    });
  });

  it("drops the founder card when switched off or without a public coach", () => {
    expect(
      toPublicLeadership({ ...base, leadershipShowFounder: false } as SiteSettings, founder),
    ).toMatchObject({ showFounder: false, founderBlurb: null });
    expect(toPublicLeadership(base, null)).toMatchObject({ showFounder: false, founderBlurb: null });
  });

  it("is null when neither card has content", () => {
    expect(toPublicLeadership({ ...base, presidentName: null } as SiteSettings, null)).toBeNull();
  });

  it("is translated as site_settings by id, never the president name", () => {
    const payload = { page: null, milestones: [], leadership: toPublicLeadership(base, founder) };
    const { slots } = collectContentSlots("/api/public/history", payload);
    const fields = slots.filter((s) => s.entityType === "site_settings").map((s) => s.field);
    expect(fields).toEqual(["leadershipTitle", "presidentRoleLabel", "presidentQuote", "founderBlurb"]);
    expect(slots.every((s) => s.entityType !== "site_settings" || s.entityId === "settings-1")).toBe(true);
  });
});

describe("HistoryService.updateMeta — «Quem lidera o clube»", () => {
  const pages = { findOneBy: vi.fn(), save: vi.fn(), create: vi.fn((x) => x) };
  const settings = { find: vi.fn(), save: vi.fn(async (x) => x), create: vi.fn((x) => x) };
  const people = { findOneBy: vi.fn() };
  const milestones = { find: vi.fn() };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const txManager = {
    getRepository: vi.fn((entity: unknown) =>
      entity === PageContent ? pages : entity === SiteSettings ? settings : undefined,
    ),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(txManager)) };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: HistoryService;

  beforeEach(() => {
    vi.clearAllMocks();
    pages.findOneBy.mockResolvedValue({ key: "historia", title: "História" });
    milestones.find.mockResolvedValue([]);
    people.findOneBy.mockResolvedValue(null);
    service = new HistoryService(
      milestones as never,
      pages as never,
      settings as never,
      people as never,
      redis as never,
      dataSource as never,
      translations as never,
    );
  });

  it("saves the leadership fields without touching the page and queues their translation", async () => {
    const row = { id: "settings-1", presidentPhotoKey: "people/old.jpg" };
    settings.find.mockResolvedValue([row]);
    const dto = plainToInstance(UpdateHistoryMetaDto, {
      leadershipEnabled: true,
      presidentName: "Ana Silva",
      presidentQuote: "Juntos.",
      presidentPhotoKey: null,
      leadershipShowFounder: false,
    });

    await service.updateMeta(dto);

    expect(pages.save).not.toHaveBeenCalled();
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "settings-1",
        leadershipEnabled: true,
        presidentName: "Ana Silva",
        presidentQuote: "Juntos.",
        presidentPhotoKey: null,
        leadershipShowFounder: false,
      }),
    );
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("site_settings", "settings-1");
    expect(translations.enqueueStaleDeeplRefresh).not.toHaveBeenCalledWith("history_page", "historia");
  });

  it("keeps fields that were not sent", async () => {
    const row = { id: "settings-1", presidentName: "Ana Silva", founderBlurb: "Texto" };
    settings.find.mockResolvedValue([row]);
    await service.updateMeta(plainToInstance(UpdateHistoryMetaDto, { leadershipEnabled: false }));
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ presidentName: "Ana Silva", founderBlurb: "Texto", leadershipEnabled: false }),
    );
    expect(translations.enqueueStaleDeeplRefresh).not.toHaveBeenCalled();
  });

  it("returns the leadership fields to the admin page", async () => {
    settings.find.mockResolvedValue([
      {
        id: "settings-1",
        leadershipEnabled: true,
        presidentName: "Ana Silva",
        leadershipShowFounder: true,
        historyFounderPersonId: "coach-1",
      },
    ]);
    people.findOneBy.mockResolvedValue({
      id: "coach-1",
      name: "Vítor Hugo",
      role: PersonRole.COACH,
      published: true,
      publicationConsent: true,
    });
    const admin = await service.getAdmin();
    expect(admin.leadership).toMatchObject({
      settingsId: "settings-1",
      leadershipEnabled: true,
      presidentName: "Ana Silva",
      presidentQuote: null,
      leadershipShowFounder: true,
    });
  });
});
