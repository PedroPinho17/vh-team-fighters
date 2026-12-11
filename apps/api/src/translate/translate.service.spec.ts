import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceUnavailableException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { AdminGuard } from "../auth/auth.guard";
import { PERMISSION_KEY } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { parsePublicLocale } from "./public-locale";
import { publicTextFields } from "./public-text-fields";
import {
  DEEPL_FAILED,
  DEEPL_NOT_CONFIGURED,
  PUBLIC_DEEPL_BUDGET_MS,
  TranslateService,
  withBudget,
} from "./translate.service";
import {
  ADMIN_TRANSLATE_LIMIT,
  ADMIN_TRANSLATE_RATE_LIMITED,
  TranslateController,
} from "./translate.controller";

const { translateText } = vi.hoisted(() => ({ translateText: vi.fn() }));

vi.mock("deepl-node", () => ({
  DeepLClient: class {
    translateText = translateText;
    options: unknown;
    constructor(_key: string, options: unknown) {
      this.options = options;
    }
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
    const homeFields = publicTextFields("/api/public/home") ?? [];
    for (const field of [
      "clubHeading",
      "clubLinkLabel",
      "clubPillar1Title",
      "clubPillar1Text",
      "clubPillar2Title",
      "clubPillar2Text",
      "clubPillar3Title",
      "clubPillar3Text",
    ]) {
      expect(homeFields).toContain(field);
    }
    expect(homeFields).not.toContain("clubPillar1Icon");
    expect(homeFields).not.toContain("clubPillar2Icon");
    expect(homeFields).not.toContain("clubPillar3Icon");
    expect(publicTextFields("/api/public/site-content")).toEqual(
      expect.arrayContaining(["title", "question", "modalities.name", "bodyMarkdown"]),
    );
    expect(publicTextFields("/api/public/schedule")).toContain("modality");
    expect(publicTextFields("/api/public/people")).toContain("bio");
    expect(publicTextFields("/api/public/events/evt-1")).toContain("title");
    expect(publicTextFields("/api/public/posts/treino")).toContain("body");
    expect(publicTextFields("/api/public/associacao")).toContain("description");
    expect(publicTextFields("/api/public/sponsors")).toBeNull();
    expect(publicTextFields("/api/public/plans")).toContain("description");
    expect(publicTextFields("/api/public/history")).toContain("milestones.body");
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

  describe("public render budget", () => {
    const optionsOfCall = (index: number) =>
      (translateText.mock.contexts[index] as { options: unknown }).options;

    afterEach(() => {
      vi.useRealTimers();
    });

    it("public requests use a client without retries; admin generation keeps retries and a long timeout", async () => {
      process.env.DEEPL_API_KEY = "unit-test-key";
      service.onModuleInit();
      translateText.mockResolvedValue([{ text: "Boxing" }]);

      await service.translateTexts(["Boxe"], "en");
      expect(optionsOfCall(0)).toEqual({ maxRetries: 0, minTimeout: PUBLIC_DEEPL_BUDGET_MS });

      await service.translateForContent(["Luta"], "en");
      expect(optionsOfCall(1)).toEqual({ maxRetries: 1, minTimeout: 8000 });
      expect(PUBLIC_DEEPL_BUDGET_MS).toBe(2500);
    });

    it("a DeepL that never answers returns the Portuguese text within the budget (incomplete)", async () => {
      process.env.DEEPL_API_KEY = "unit-test-key";
      service.onModuleInit();
      translateText.mockReturnValue(new Promise(() => {}));
      vi.useFakeTimers();

      const pending = service.translateTextsWithStatus(["Boxe"], "en");
      await vi.advanceTimersByTimeAsync(PUBLIC_DEEPL_BUDGET_MS);
      await expect(pending).resolves.toEqual({ texts: ["Boxe"], complete: false });
    });

    it("withBudget resolves with the work when it is fast and clears its timer", async () => {
      vi.useFakeTimers();
      await expect(withBudget(Promise.resolve("ok"), 2500, () => "late")).resolves.toEqual({
        value: "ok",
        timedOut: false,
      });
      expect(vi.getTimerCount()).toBe(0);
    });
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

  it("sends markdown with tag_handling=xml and restores links and prices verbatim", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockImplementation(async (chunk: string[], _from: string, _to: string, opts: { tagHandling?: string }) =>
      chunk.map((text) => ({
        text: opts?.tagHandling === "xml"
          ? text.replace("Vê os", "See the").replace("horários", "schedule").replace("por", "for")
          : `EN ${text}`,
      })),
    );
    const localized = await service.localize(
      { title: "Treinos", bodyMarkdown: "Vê os [horários](/horarios) por 35 €" },
      "en",
      ["title", "bodyMarkdown"],
    );
    expect(localized).toEqual({
      title: "EN Treinos",
      bodyMarkdown: "See the [schedule](/horarios) for 35 €",
    });
    const xmlCall = translateText.mock.calls.find((call) => call[3]?.tagHandling === "xml");
    expect(xmlCall?.[0]).toEqual(['Vê os [horários<x i="0"/> por <x i="1"/>']);
    const plainCall = translateText.mock.calls.find((call) => !call[3]?.tagHandling);
    expect(plainCall?.[0]).toEqual(["Treinos"]);
  });

  it("keeps Portuguese (not broken markup) when DeepL drops a placeholder", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockResolvedValueOnce([{ text: "See the schedule" }]);
    const result = await service.localizeWithStatus(
      { bodyMarkdown: "Vê os [horários](/horarios)" },
      "en",
      ["bodyMarkdown"],
    );
    expect(result.value).toEqual({ bodyMarkdown: "Vê os [horários](/horarios)" });
    expect(saved.execute).not.toHaveBeenCalled();
  });

  it("reports an incomplete translation when DeepL is configured but fails", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockRejectedValueOnce(Object.assign(new Error("down"), { name: "ConnectionError" }));
    await expect(
      service.localizeWithStatus({ heroTitle: "Boxe" }, "fr", ["heroTitle"]),
    ).resolves.toEqual({ value: { heroTitle: "Boxe" }, complete: false });
    expect(saved.execute).not.toHaveBeenCalled();
  });

  it("treats Portuguese as final (complete) when no DeepL key is configured", async () => {
    service.onModuleInit();
    await expect(
      service.localizeWithStatus({ heroTitle: "Boxe" }, "es", ["heroTitle"]),
    ).resolves.toEqual({ value: { heroTitle: "Boxe" }, complete: true });
  });

  it("is complete when every text comes from DeepL or the cache", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockResolvedValueOnce([{ text: "Boxing" }]);
    await expect(
      service.localizeWithStatus({ heroTitle: "Boxe" }, "en", ["heroTitle"]),
    ).resolves.toEqual({ value: { heroTitle: "Boxing" }, complete: true });
  });

  it.each(["en", "es", "fr"] as const)(
    "never changes image keys or updatedAt on the home payload (%s)",
    async (locale) => {
      process.env.DEEPL_API_KEY = "unit-test-key";
      service.onModuleInit();
      translateText.mockImplementation(async (chunk: string[]) =>
        chunk.map((text) => ({ text: `[${locale}] ${text}` })),
      );
      const home = {
        id: "h1",
        heroTitle: "Treina connosco",
        heroImageKey: "home/f522ea1e.jpg",
        heroImagePosition: "top left",
        heroImageMode: "FEATURE",
        logoKey: "branding/logo.png",
        faviconKey: "branding/fav.png",
        updatedAt: "2026-12-04T09:00:00.000Z",
      };
      // Every key named in the payload, as if a field list included them by mistake.
      const localized = await service.localize(home, locale, [
        ...publicTextFields("/api/public/home")!,
        "heroImageKey",
        "heroImagePosition",
        "heroImageMode",
        "logoKey",
        "faviconKey",
        "updatedAt",
      ]);
      expect(localized).toEqual({ ...home, heroTitle: `[${locale}] Treina connosco` });
      expect(localized.heroImageMode).toBe("FEATURE");
      expect(home.heroTitle).toBe("Treina connosco");
      const sent = translateText.mock.calls.flatMap((call) => call[0] as string[]);
      expect(sent.join(" ")).not.toMatch(/home\/|branding\/|2026-12-04|top left|FEATURE/);
    },
  );

  it("keeps heroImageMode identical across pt/en/es/fr on the public home payload", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockImplementation(async (chunk: string[]) =>
      chunk.map((text) => ({ text: `[xx] ${text}` })),
    );
    const home = {
      id: "h1",
      heroTitle: "Treina",
      heroImageMode: "FEATURE",
      heroImageKey: "home/crest.png",
    };
    const fields = [...publicTextFields("/api/public/home")!, "heroImageMode"];
    expect(home.heroImageMode).toBe("FEATURE");
    for (const locale of ["en", "es", "fr"] as const) {
      const localized = await service.localize(home, locale, fields);
      expect(localized.heroImageMode).toBe("FEATURE");
      expect(localized.heroImageKey).toBe("home/crest.png");
    }
  });

  it.each(["en", "es", "fr"] as const)(
    "translates only title/body text on the history payload and keeps year, founder, imageKey and updatedAt (%s)",
    async (locale) => {
      process.env.DEEPL_API_KEY = "unit-test-key";
      service.onModuleInit();
      translateText.mockImplementation(async (chunk: string[]) =>
        chunk.map((text) => ({ text: `[${locale}] ${text}` })),
      );
      const history = {
        page: {
          key: "historia",
          title: "A nossa história",
          intro: "Desde sempre",
          bodyMarkdown: "Fundado há anos",
          seoTitle: "História do clube",
          seoDescription: "Conheça o clube",
          updatedAt: "2026-12-04T09:00:00.000Z",
        },
        foundedYear: 2008,
        founderName: "Mestre Silva",
        milestones: [
          {
            id: "m1",
            year: 2010,
            title: "Primeiro título",
            body: "Ganhámos o campeonato",
            imageKey: "history/m1.jpg",
            sortOrder: 0,
            updatedAt: "2026-12-04T09:00:00.000Z",
          },
        ],
      };
      const snapshot = structuredClone(history);

      const fields = publicTextFields("/api/public/history")!;
      const localized = (await service.localize(history, locale, fields)) as typeof history;

      expect(localized.page.title).toBe(`[${locale}] A nossa história`);
      expect(localized.page.bodyMarkdown).toBe(`[${locale}] Fundado há anos`);
      expect(localized.milestones[0].title).toBe(`[${locale}] Primeiro título`);
      expect(localized.milestones[0].body).toBe(`[${locale}] Ganhámos o campeonato`);

      expect(localized.foundedYear).toBe(2008);
      expect(localized.founderName).toBe("Mestre Silva");
      expect(localized.milestones[0].year).toBe(2010);
      expect(localized.milestones[0].imageKey).toBe("history/m1.jpg");
      expect(localized.milestones[0].updatedAt).toBe("2026-12-04T09:00:00.000Z");
      expect(localized.page.updatedAt).toBe("2026-12-04T09:00:00.000Z");
      expect(localized.milestones[0].id).toBe("m1");

      // The input is never mutated, and none of the protected values reach DeepL.
      expect(history).toEqual(snapshot);
      const sent = translateText.mock.calls.flatMap((call) => call[0] as string[]);
      expect(sent.join(" ")).not.toMatch(/Mestre Silva|history\/m1|2026-12-04|2008|2010/);
    },
  );

  it("never lists founder name, year or image keys among the history text fields", () => {
    const fields = publicTextFields("/api/public/history")!;
    for (const protectedField of ["founderName", "foundedYear", "year", "imageKey", "updatedAt", "id"]) {
      expect(fields).not.toContain(protectedField);
      expect(fields).not.toContain(`milestones.${protectedField}`);
    }
    expect(fields).toEqual(
      expect.arrayContaining(["page.title", "milestones.title", "milestones.body"]),
    );
  });

  it("admin previews call DeepL but never write TranslationCache", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockResolvedValue([{ text: "Free trial class" }]);
    await expect(service.translateForAdmin(["Aula experimental grátis"], "en")).resolves.toEqual([
      "Free trial class",
    ]);
    expect(translateText).toHaveBeenCalledTimes(1);
    expect(cache.createQueryBuilder).not.toHaveBeenCalled();
    expect(saved.execute).not.toHaveBeenCalled();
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

describe("proper names are never sent to DeepL", () => {
  it("keeps club, people, sponsor and opponent names in the original", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    const repo = {
      find: vi.fn().mockResolvedValue([]),
      createQueryBuilder: vi.fn(() => insertQb()),
    };
    const svc = new TranslateService(repo as never);
    svc.onModuleInit();
    translateText.mockReset();
    translateText.mockImplementation(async (chunk: string[]) =>
      chunk.map((text) => ({ text: `EN ${text}` })),
    );

    const fields = (path: string) => publicTextFields(path) ?? [];
    const site = await svc.localize(
      {
        settings: { clubName: "VH Team Fighters", footerSlogan: "Treina connosco" },
        pages: { home: { title: "Início" } },
        modalities: [{ name: "Boxe", shortDescription: "Boxe olímpico" }],
        faq: [],
      },
      "en",
      fields("/api/public/site-content"),
    );
    const people = await svc.localize(
      [{ name: "Rosa Branco", bio: "Campeã nacional", titles: ["Campeã"] }],
      "en",
      fields("/api/public/people"),
    );
    const sponsorsFields = publicTextFields("/api/public/sponsors");
    const events = await svc.localize(
      [{ title: "Gala", opponent: "Mário Leão", result: "Vitória" }],
      "en",
      fields("/api/public/events"),
    );
    const assoc = await svc.localize(
      { clubName: "VH Team Fighters", title: "Associação" },
      "en",
      fields("/api/public/associacao"),
    );

    const sent = translateText.mock.calls.flatMap((call) => call[0] as string[]);
    for (const name of ["VH Team Fighters", "Rosa Branco", "Mário Leão"]) {
      expect(sent).not.toContain(name);
    }
    expect(sponsorsFields).toBeNull();
    expect(site).toMatchObject({
      settings: { clubName: "VH Team Fighters", footerSlogan: "EN Treina connosco" },
      modalities: [{ name: "EN Boxe" }],
    });
    expect(people[0]).toMatchObject({ name: "Rosa Branco", bio: "EN Campeã nacional" });
    expect(events[0]).toMatchObject({ opponent: "Mário Leão", title: "EN Gala" });
    expect(assoc).toMatchObject({ clubName: "VH Team Fighters", title: "EN Associação" });
    delete process.env.DEEPL_API_KEY;
  });
});

describe("POST /api/admin/translate rate limit", () => {
  it("allows the per-user preview budget, then answers 429", async () => {
    const translate = { translateForAdmin: vi.fn(async (texts: string[]) => texts) };
    // No Redis client: the limiter uses its in-memory window.
    const controller = new TranslateController(translate as never, { client: null } as never);
    controller.onModuleInit();
    const dto = { texts: ["Boxe"], targetLocale: "en" as const };
    const editor = { id: "editor-1", role: "EDITOR" } as never;
    for (let i = 0; i < ADMIN_TRANSLATE_LIMIT; i += 1) {
      await expect(controller.preview(dto, editor)).resolves.toEqual({ texts: ["Boxe"] });
    }
    const error = await controller.preview(dto, editor).catch((e: unknown) => e);
    expect((error as { getStatus: () => number }).getStatus()).toBe(429);
    expect((error as Error).message).toBe(ADMIN_TRANSLATE_RATE_LIMITED);
    expect(translate.translateForAdmin).toHaveBeenCalledTimes(ADMIN_TRANSLATE_LIMIT);
    // Another user has their own budget.
    await expect(controller.preview(dto, { id: "admin-2", role: "ADMIN" } as never)).resolves.toEqual({
      texts: ["Boxe"],
    });
  });
});

describe("POST /api/admin/translate guards", () => {
  it("requires sistema.traducoes behind AdminGuard and PermissionGuard", () => {
    const handler = TranslateController.prototype.preview;
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
    expect(guards).toEqual(expect.arrayContaining([AdminGuard, PermissionGuard]));
    expect(Reflect.getMetadata(PERMISSION_KEY, handler)).toBe("sistema.traducoes");
  });
});

describe("TranslateService content helpers", () => {
  const cache = { find: vi.fn(), createQueryBuilder: vi.fn() };
  let service: TranslateService;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.DEEPL_API_KEY;
    cache.find.mockResolvedValue([]);
    cache.createQueryBuilder.mockReturnValue(insertQb());
    service = new TranslateService(cache as never);
  });

  it("translateForContent is a 503 without a key and never returns Portuguese as a translation", async () => {
    service.onModuleInit();
    await expect(service.translateForContent(["Boxe"], "en")).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(translateText).not.toHaveBeenCalled();
  });

  it("translateForContent is strict: DeepL failures are a 503, not a silent fallback", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockRejectedValue(Object.assign(new Error("quota"), { name: "QuotaExceededError" }));
    await expect(service.translateForContent(["Boxe"], "en")).rejects.toThrow(DEEPL_FAILED);
  });

  it("translateForContent translates and keeps the result in TranslationCache", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockResolvedValue([{ text: "Boxing" }]);
    await expect(service.translateForContent(["Boxe"], "en")).resolves.toEqual(["Boxing"]);
    expect(cache.createQueryBuilder).toHaveBeenCalled();
  });

  it("localizeInPlace skips keys covered by entity translations", async () => {
    process.env.DEEPL_API_KEY = "unit-test-key";
    service.onModuleInit();
    translateText.mockImplementation(async (chunk: string[]) => chunk.map((text) => ({ text: `EN ${text}` })));
    const node = { title: "Já traduzido", note: "Nota" };
    const covered = new WeakMap<object, Set<string>>([[node, new Set(["title"])]]);
    const complete = await service.localizeInPlace({ rows: [node] }, "en", ["title", "note"], covered);
    expect(complete).toBe(true);
    expect(node).toEqual({ title: "Já traduzido", note: "EN Nota" });
    expect(translateText.mock.calls[0][0]).toEqual(["Nota"]);
  });
});