import { beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceUnavailableException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { ROLES_KEY } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { parsePublicLocale } from "./public-locale";
import { publicTextFields } from "./public-text-fields";
import { DEEPL_FAILED, DEEPL_NOT_CONFIGURED, TranslateService } from "./translate.service";
import { TranslateController } from "./translate.controller";

const { translateText } = vi.hoisted(() => ({ translateText: vi.fn() }));

vi.mock("deepl-node", () => ({
  DeepLClient: class {
    translateText = translateText;
  },
}));

function insertQb() {
  const qb: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of ["insert", "into", "values", "orIgnore"]) {
    qb[name] = vi.fn(() => qb);
  }
  qb.execute = vi.fn().mockResolvedValue({});
  return qb;
}

describe("parsePublicLocale", () => {
  it("accepts pt, en, es and fr and falls back otherwise", () => {
    expect(parsePublicLocale("en")).toBe("en");
    expect(parsePublicLocale(" ES ")).toBe("es");
    expect(parsePublicLocale("fr")).toBe("fr");
    expect(parsePublicLocale(undefined)).toBe("pt");
    expect(parsePublicLocale("de")).toBe("pt");
    expect(parsePublicLocale(["en", "fr"])).toBe("en");
  });
});

describe("public ?lang= routes", () => {
  it("selects text fields for CMS endpoints and ignores contact data", () => {
    expect(publicTextFields("/api/public/home")).toContain("heroTitle");
    expect(publicTextFields("/api/public/site-content")).toEqual(
      expect.arrayContaining(["title", "question", "name", "bodyMarkdown"]),
    );
    expect(publicTextFields("/api/public/schedule")).toContain("modality");
    expect(publicTextFields("/api/public/people")).toContain("bio");
    expect(publicTextFields("/api/public/events/evt-1")).toContain("title");
    expect(publicTextFields("/api/public/posts/treino")).toContain("body");
    expect(publicTextFields("/api/public/associacao")).toContain("description");
    expect(publicTextFields("/api/public/sponsors")).toEqual(["name"]);
    expect(publicTextFields("/api/public/plans")).toContain("description");
    expect(publicTextFields("/api/public/contact")).toBeNull();
    expect(publicTextFields("/api/public/modules")).toBeNull();
    expect(publicTextFields("/api/public/site-content")).not.toContain("slug");
  });
});

describe("TranslateService", () => {
  const cache = { find: vi.fn(), createQueryBuilder: vi.fn() };
  let service: TranslateService;
  let saved: ReturnType<typeof insertQb>;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.DEEPL_API_KEY;
    saved = insertQb();
    cache.find.mockResolvedValue([]);
    cache.createQueryBuilder.mockReturnValue(saved);
    service = new TranslateService(cache as never);
  });

  it("returns Portuguese immediately", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    await expect(service.translateTexts(["Boxe"], "pt")).resolves.toEqual(["Boxe"]);
    expect(cache.find).not.toHaveBeenCalled();
    expect(translateText).not.toHaveBeenCalled();
  });

  it("skips DeepL when the cache already has the text", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    cache.find.mockImplementation(async (opts: { where?: { sourceHash?: { value?: string[]; _value?: string[] } } }) => {
      const op = opts?.where?.sourceHash;
      const hash = op?.value?.[0] ?? op?._value?.[0];
      return [{ sourceHash: hash, translatedText: "Boxing" }];
    });
    await expect(service.translateTexts(["Boxe"], "en")).resolves.toEqual(["Boxing"]);
    expect(translateText).not.toHaveBeenCalled();
    expect(saved.execute).not.toHaveBeenCalled();
  });

  it("calls DeepL once for a cache miss and persists the result", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockResolvedValue([{ text: "Boxing" }]);
    await expect(service.translateTexts(["  Boxe  ", "  Boxe  "], "en")).resolves.toEqual([
      "Boxing",
      "Boxing",
    ]);
    expect(translateText).toHaveBeenCalledTimes(1);
    expect(translateText.mock.calls[0][1]).toBe("pt");
    expect(translateText.mock.calls[0][2]).toBe("en-GB");
    const rows = saved.values.mock.calls[0][0] as Array<{ translatedText: string; targetLang: string }>;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ translatedText: "Boxing", targetLang: "en-GB", sourceText: "Boxe" });
  });

  it("splits DeepL calls at 5000 characters", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockImplementation(async (chunk: string[]) => chunk.map((text) => ({ text: `EN ${text.slice(0, 4)}` })));
    const a = "a".repeat(3000);
    const b = "b".repeat(3000);
    const result = await service.translateTexts([a, b], "fr");
    expect(translateText).toHaveBeenCalledTimes(2);
    expect(translateText.mock.calls[0][2]).toBe("fr");
    expect(result[0].startsWith("EN ")).toBe(true);
    expect(result[1].startsWith("EN ")).toBe(true);
  });

  it("keeps Portuguese when the key is missing or DeepL fails", async () => {
    service.onModuleInit();
    await expect(service.translateTexts(["Boxe"], "es")).resolves.toEqual(["Boxe"]);
    expect(translateText).not.toHaveBeenCalled();

    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockRejectedValue(Object.assign(new Error("quota"), { name: "QuotaExceededError" }));
    await expect(service.translateTexts(["Boxe"], "es")).resolves.toEqual(["Boxe"]);
  });

  it("does not translate slugs, emails or prices", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockImplementation(async (chunk: string[]) => chunk.map((text) => ({ text: `X ${text}` })));
    const localized = await service.localize(
      {
        slug: "boxe",
        email: "club@example.com",
        amountCents: 3500,
        name: "Boxe",
        titles: ["Campeão"],
      },
      "en",
      ["name", "slug", "email", "titles"],
    );
    expect(localized).toMatchObject({
      slug: "boxe",
      email: "club@example.com",
      amountCents: 3500,
      name: "X Boxe",
      titles: ["X Campeão"],
    });
  });

  it("refuses the admin endpoint when DeepL is not configured", async () => {
    service.onModuleInit();
    await expect(service.translateForAdmin(["Boxe"], "en")).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.translateForAdmin(["Boxe"], "en")).rejects.toThrow(DEEPL_NOT_CONFIGURED);
  });

  it("returns a Portuguese 503 when the admin call reaches DeepL and it fails", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockRejectedValue(new Error("timeout"));
    await expect(service.translateForAdmin(["Boxe"], "fr")).rejects.toThrow(DEEPL_FAILED);
  });
});

describe("POST /api/admin/translate guards", () => {
  it("allows SUPER_ADMIN, ADMIN and EDITOR behind AdminGuard and RolesGuard", () => {
    const handler = TranslateController.prototype.preview;
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
    expect(guards).toEqual(expect.arrayContaining([AdminGuard, RolesGuard]));
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      UserRole.SUPER_ADMIN,
      UserRole.ADMIN,
      UserRole.EDITOR,
    ]);
  });
});
