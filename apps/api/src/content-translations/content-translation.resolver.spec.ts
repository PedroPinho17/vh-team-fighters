import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_DEEPL_BUDGET_MS } from "../translate/translate.service";
import { hashSourceText } from "./content-hash";
import { ContentTranslationResolver } from "./content-translation.resolver";
import { staleRefreshQuery } from "./stale-refresh-query";

function insertQb() {
  const qb: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of ["insert", "into", "values", "orIgnore"]) qb[name] = vi.fn(() => qb);
  qb.execute = vi.fn().mockResolvedValue({});
  return qb;
}

type Row = {
  id: string;
  entityType: string;
  entityId: string;
  field: string;
  locale: string;
  value: string;
  source: "deepl" | "manual";
  sourceHash: string;
};

function row(partial: Partial<Row> & Pick<Row, "field" | "value" | "source" | "sourceHash">): Row {
  return {
    id: `row-${partial.field}-${partial.source}`,
    entityType: "post",
    entityId: "p1",
    locale: "en",
    ...partial,
  };
}

const POST = { id: "p1", slug: "treino", title: "Treino de boxe", excerpt: "Resumo", body: "Corpo" };

describe("staleRefreshQuery", () => {
  it("numbers the placeholders and keeps user text out of the SQL", () => {
    const [sql, params] = staleRefreshQuery([
      { id: "a", value: "x'; DROP TABLE y; --", sourceHash: "h" },
      { id: "b", value: "z", sourceHash: "k" },
    ]);
    expect(sql).toContain("($1::text, $2::text, $3::text), ($4::text, $5::text, $6::text)");
    expect(sql).not.toContain("DROP TABLE");
    expect(params).toEqual(["a", "x'; DROP TABLE y; --", "h", "b", "z", "k"]);
  });
});

describe("ContentTranslationResolver precedence", () => {
  const rows = { find: vi.fn(), createQueryBuilder: vi.fn(), update: vi.fn(), query: vi.fn() };
  const translate = {
    translateTextsWithStatus: vi.fn(),
    localizeInPlace: vi.fn(),
    isConfigured: vi.fn(),
  };
  let qb: ReturnType<typeof insertQb>;
  let resolver: ContentTranslationResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    qb = insertQb();
    rows.find.mockResolvedValue([]);
    rows.createQueryBuilder.mockReturnValue(qb);
    rows.update.mockResolvedValue({});
    rows.query.mockResolvedValue([]);
    translate.isConfigured.mockReturnValue(true);
    translate.localizeInPlace.mockResolvedValue(true);
    translate.translateTextsWithStatus.mockImplementation(async (texts: string[]) => ({
      texts: texts.map((text) => `EN:${text}`),
      complete: true,
    }));
    resolver = new ContentTranslationResolver(rows as never, translate as never);
  });

  it("returns Portuguese untouched and never reads the database", async () => {
    const result = await resolver.localize(POST, "/api/public/posts/treino", "pt", ["title"]);
    expect(result).toEqual({ value: POST, complete: true });
    expect(rows.find).not.toHaveBeenCalled();
  });

  it("translates nested menu labels per item and falls back to the default label", async () => {
    translate.isConfigured.mockReturnValue(false);
    translate.translateTextsWithStatus.mockImplementation(async (texts: string[]) => ({
      texts: [...texts],
      complete: true,
    }));
    const tree = [
      {
        id: "nav_club",
        key: "club",
        label: "O Clube",
        href: null,
        children: [
          { id: "nav_history", key: "history", label: "História", href: "/historia", children: [] },
          { id: "nav_coaches", key: "coaches", label: "Coaches", href: "/coaches", children: [] },
        ],
      },
    ];
    rows.find.mockResolvedValue([
      row({
        entityType: "nav_item",
        entityId: "nav_history",
        field: "label",
        value: "History",
        source: "manual",
        sourceHash: hashSourceText("História"),
      }),
    ]);
    const { value } = await resolver.localize(tree, "/api/public/nav?lang=en", "en", ["label"]);
    expect(value[0].children[0]).toMatchObject({ label: "History", href: "/historia", key: "history" });
    // No stored row and DeepL off: the default (Portuguese) label stays.
    expect(value[0].label).toBe("O Clube");
    expect(value[0].children[1].label).toBe("Coaches");
    expect(rows.find).toHaveBeenCalledWith({
      where: { entityType: "nav_item", entityId: expect.anything(), locale: "en" },
    });
    // The caller's tree is never mutated.
    expect(tree[0].children[0].label).toBe("História");
  });

  it("translates album names inside the gallery by album id and keeps Portuguese without a row", async () => {
    translate.isConfigured.mockReturnValue(false);
    translate.translateTextsWithStatus.mockImplementation(async (texts: string[]) => ({
      texts: [...texts],
      complete: true,
    }));
    const gallery = [
      { id: "g1", alt: "", album: { id: "al1", slug: "treinos", name: "Treinos" } },
      { id: "g2", alt: "", album: { id: "al1", slug: "treinos", name: "Treinos" } },
      { id: "g3", alt: "", album: { id: "al2", slug: "torneios", name: "Torneios" } },
      { id: "g4", alt: "", album: null },
    ];
    rows.find.mockImplementation(async ({ where }: { where: { entityType: string } }) =>
      where.entityType === "gallery_album"
        ? [
            row({
              entityType: "gallery_album",
              entityId: "al1",
              field: "name",
              value: "Training",
              source: "manual",
              sourceHash: hashSourceText("Treinos"),
            }),
          ]
        : [],
    );
    const { value } = await resolver.localize(gallery, "/api/public/gallery?lang=en", "en", ["alt"]);
    expect(value[0].album).toEqual({ id: "al1", slug: "treinos", name: "Training" });
    expect(value[1].album).toEqual({ id: "al1", slug: "treinos", name: "Training" });
    // No translation stored and DeepL off: the Portuguese album name stays; id and slug never change.
    expect(value[2].album).toEqual({ id: "al2", slug: "torneios", name: "Torneios" });
    expect(value[3].album).toBeNull();
    expect(gallery[0].album?.name).toBe("Treinos");
  });

  it("1. a manual override wins, even when the Portuguese changed since (stale)", async () => {
    rows.find.mockResolvedValue([
      row({ field: "title", value: "Boxing class", source: "manual", sourceHash: "old-hash" }),
      row({ field: "excerpt", value: "Summary", source: "manual", sourceHash: hashSourceText("Resumo") }),
      row({ field: "body", value: "Body", source: "manual", sourceHash: hashSourceText("Corpo") }),
    ]);
    const { value } = await resolver.localize(POST, "/api/public/posts/treino", "en", ["title"]);
    expect(value).toMatchObject({ title: "Boxing class", excerpt: "Summary", body: "Body", slug: "treino" });
    expect(translate.translateTextsWithStatus).not.toHaveBeenCalled();
  });

  it("2. a DeepL row whose hash matches the current Portuguese is used without calling DeepL", async () => {
    rows.find.mockResolvedValue([
      row({ field: "title", value: "Boxing class", source: "deepl", sourceHash: hashSourceText(POST.title) }),
      row({ field: "excerpt", value: "Summary", source: "deepl", sourceHash: hashSourceText(POST.excerpt) }),
      row({ field: "body", value: "Body", source: "deepl", sourceHash: hashSourceText(POST.body) }),
    ]);
    const { value, complete } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(value).toMatchObject({ title: "Boxing class", excerpt: "Summary", body: "Body" });
    expect(complete).toBe(true);
    expect(translate.translateTextsWithStatus).not.toHaveBeenCalled();
    expect(qb.execute).not.toHaveBeenCalled();
  });

  it("3. a missing field goes to live DeepL and is stored as a deepl row with the source hash", async () => {
    rows.find.mockResolvedValue([
      row({ field: "title", value: "Boxing class", source: "manual", sourceHash: hashSourceText(POST.title) }),
    ]);
    const { value } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(translate.translateTextsWithStatus).toHaveBeenCalledWith(["Resumo", "Corpo"], "en");
    expect(value).toMatchObject({ title: "Boxing class", excerpt: "EN:Resumo", body: "EN:Corpo" });
    expect(qb.values).toHaveBeenCalledWith([
      expect.objectContaining({
        entityType: "post",
        entityId: "p1",
        field: "excerpt",
        locale: "en",
        value: "EN:Resumo",
        source: "deepl",
        sourceHash: hashSourceText("Resumo"),
      }),
      expect.objectContaining({ field: "body", value: "EN:Corpo", source: "deepl" }),
    ]);
    expect(qb.orIgnore).toHaveBeenCalled();
  });

  it("a stale DeepL row is retranslated and updated in place, only while it is still deepl", async () => {
    rows.find.mockResolvedValue([
      row({ field: "title", value: "Old title", source: "deepl", sourceHash: "old-hash", id: "r-title" }),
      row({ field: "excerpt", value: "Summary", source: "deepl", sourceHash: hashSourceText("Resumo") }),
      row({ field: "body", value: "Body", source: "deepl", sourceHash: hashSourceText("Corpo") }),
    ]);
    const { value } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(translate.translateTextsWithStatus).toHaveBeenCalledWith(["Treino de boxe"], "en");
    expect(value).toMatchObject({ title: "EN:Treino de boxe", excerpt: "Summary" });
    expect(rows.update).not.toHaveBeenCalled();
    expect(rows.query).toHaveBeenCalledTimes(1);
    const [sql, params] = rows.query.mock.calls[0] as [string, string[]];
    expect(sql).toMatch(/UPDATE "ContentTranslation" AS ct SET .* FROM \(VALUES \(\$1::text, \$2::text, \$3::text\)\) AS v/);
    expect(sql).toContain(`ct."source" = 'deepl'`);
    expect(params).toEqual(["r-title", "EN:Treino de boxe", hashSourceText("Treino de boxe")]);
    expect(qb.execute).not.toHaveBeenCalled();
  });

  it("refreshes several stale rows with ONE parameterized UPDATE ... FROM (VALUES ...)", async () => {
    rows.find.mockResolvedValue([
      row({ field: "title", value: "Old title", source: "deepl", sourceHash: "h1", id: "r-title" }),
      row({ field: "excerpt", value: "Old summary", source: "deepl", sourceHash: "h2", id: "r-excerpt" }),
      row({ field: "body", value: "Old body", source: "deepl", sourceHash: "h3", id: "r-body" }),
    ]);
    await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(rows.query).toHaveBeenCalledTimes(1);
    const [sql, params] = rows.query.mock.calls[0] as [string, string[]];
    expect(sql.match(/\(\$\d+::text/g)).toHaveLength(3);
    expect(params).toHaveLength(9);
    expect(params.filter((_, index) => index % 3 === 0)).toEqual(["r-title", "r-excerpt", "r-body"]);
    expect(rows.update).not.toHaveBeenCalled();
  });

  it("4. without a DeepL key the Portuguese stays and nothing is stored", async () => {
    translate.isConfigured.mockReturnValue(false);
    translate.translateTextsWithStatus.mockImplementation(async (texts: string[]) => ({
      texts,
      complete: true,
    }));
    const { value, complete } = await resolver.localize(POST, "/api/public/posts/treino", "fr", []);
    expect(value).toEqual(POST);
    expect(complete).toBe(true);
    expect(qb.execute).not.toHaveBeenCalled();
    expect(rows.update).not.toHaveBeenCalled();
  });

  it("an incomplete DeepL answer only stores what was really translated and reports incomplete", async () => {
    translate.translateTextsWithStatus.mockResolvedValue({
      texts: ["Treino de boxe", "Summary", "Corpo"],
      complete: false,
    });
    const { value, complete } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(complete).toBe(false);
    expect(value).toMatchObject({ title: "Treino de boxe", excerpt: "Summary", body: "Corpo" });
    expect(qb.values).toHaveBeenCalledWith([
      expect.objectContaining({ field: "excerpt", value: "Summary" }),
    ]);
  });

  it("keeps serving live translations when the translations table cannot be read", async () => {
    rows.find.mockRejectedValue(new Error("db down"));
    const { value } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(value).toMatchObject({ title: "EN:Treino de boxe" });
  });

  it("does not fail the response when storing the translations fails", async () => {
    qb.execute.mockRejectedValue(new Error("write failed"));
    const { value } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(value).toMatchObject({ excerpt: "EN:Resumo" });
  });

  it("applies per-entity translations in a list and keeps names, ids and slugs as typed", async () => {
    const people = [
      { id: "a", name: "Ana Silva", bio: "Lutadora", titles: ["Campeã nacional", "Faixa preta"] },
      { id: "b", name: "Rui", bio: "Treinador", titles: [] },
    ];
    rows.find.mockResolvedValue([
      row({
        entityType: "person",
        entityId: "a",
        field: "titles",
        value: "National champion\nBlack belt",
        source: "manual",
        sourceHash: hashSourceText("Campeã nacional\nFaixa preta"),
      }),
      row({
        entityType: "person",
        entityId: "a",
        field: "bio",
        value: "Fighter",
        source: "manual",
        sourceHash: hashSourceText("Lutadora"),
      }),
      row({
        entityType: "person",
        entityId: "b",
        field: "bio",
        value: "Coach",
        source: "manual",
        sourceHash: hashSourceText("Treinador"),
      }),
    ]);
    const { value } = await resolver.localize(people, "/api/public/people", "en", ["bio", "titles"]);
    expect(value).toEqual([
      { id: "a", name: "Ana Silva", bio: "Fighter", titles: ["National champion", "Black belt"] },
      { id: "b", name: "Rui", bio: "Coach", titles: [] },
    ]);
    expect(translate.translateTextsWithStatus).not.toHaveBeenCalled();
  });

  it("hands the legacy text walker the covered keys so entity fields are never translated twice", async () => {
    rows.find.mockResolvedValue([]);
    await resolver.localize(POST, "/api/public/posts/treino", "en", ["title", "body"]);
    const call = translate.localizeInPlace.mock.calls[0];
    expect(call[1]).toBe("en");
    expect(call[2]).toEqual(["title", "body"]);
    expect(call[3]).toBeInstanceOf(WeakMap);
  });

  it("routes without entities (schedule) fall back to the legacy walker only", async () => {
    const slots = [{ id: "s1", modality: "Boxe", level: "Todos" }];
    const result = await resolver.localize(slots, "/api/public/schedule", "en", ["modality", "level"]);
    expect(rows.find).not.toHaveBeenCalled();
    expect(translate.localizeInPlace).toHaveBeenCalledWith(
      expect.anything(),
      "en",
      ["modality", "level"],
      expect.any(WeakMap),
    );
    expect(result.complete).toBe(true);
  });

  it("reports incomplete when the legacy walker could not translate everything", async () => {
    translate.localizeInPlace.mockResolvedValue(false);
    const result = await resolver.localize(POST, "/api/public/posts/treino", "en", ["title"]);
    expect(result.complete).toBe(false);
  });

  it("does not mutate the cached payload it was given", async () => {
    const original = structuredClone(POST);
    await resolver.localize(POST, "/api/public/posts/treino", "en", []);
    expect(POST).toEqual(original);
  });

  describe("a slow or failing DeepL never blocks the render", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("answers with the Portuguese text within the public budget when DeepL never replies", async () => {
      vi.useFakeTimers();
      translate.translateTextsWithStatus.mockReturnValue(new Promise(() => {}));
      let settled = false;
      const pending = resolver
        .localize(POST, "/api/public/posts/treino", "en", [])
        .then((result) => {
          settled = true;
          return result;
        });

      await vi.advanceTimersByTimeAsync(PUBLIC_DEEPL_BUDGET_MS - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      const { value, complete } = await pending;

      expect(PUBLIC_DEEPL_BUDGET_MS).toBe(2500);
      expect(value).toMatchObject({ title: POST.title, excerpt: POST.excerpt, body: POST.body });
      expect(complete).toBe(false);
      // Nothing was translated, so nothing is stored.
      expect(qb.execute).not.toHaveBeenCalled();
      expect(rows.query).not.toHaveBeenCalled();
    });

    it("keeps a manual translation and falls back to Portuguese only for the slow fields", async () => {
      vi.useFakeTimers();
      rows.find.mockResolvedValue([
        row({ field: "title", value: "Boxing class", source: "manual", sourceHash: hashSourceText(POST.title) }),
      ]);
      translate.translateTextsWithStatus.mockReturnValue(new Promise(() => {}));
      const pending = resolver.localize(POST, "/api/public/posts/treino", "en", []);
      await vi.advanceTimersByTimeAsync(PUBLIC_DEEPL_BUDGET_MS);
      const { value } = await pending;
      expect(value).toMatchObject({ title: "Boxing class", excerpt: POST.excerpt, body: POST.body });
    });

    it("falls back to Portuguese when the DeepL call rejects", async () => {
      translate.translateTextsWithStatus.mockRejectedValue(new Error("boom"));
      const { value, complete } = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
      expect(value).toMatchObject({ title: POST.title });
      expect(complete).toBe(false);
    });

    it("does not await persistence: the response returns while the INSERT is still pending", async () => {
      let release!: () => void;
      qb.execute.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
      const result = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
      expect(result.value).toMatchObject({ title: "EN:Treino de boxe" });
      expect(qb.execute).toHaveBeenCalledTimes(1);
      release();
    });

    it("does not await the stale-row UPDATE either", async () => {
      rows.find.mockResolvedValue([
        row({ field: "title", value: "Old", source: "deepl", sourceHash: "old-hash", id: "r-title" }),
        row({ field: "excerpt", value: "Summary", source: "deepl", sourceHash: hashSourceText("Resumo") }),
        row({ field: "body", value: "Body", source: "deepl", sourceHash: hashSourceText("Corpo") }),
      ]);
      rows.query.mockReturnValue(new Promise(() => {}));
      const result = await resolver.localize(POST, "/api/public/posts/treino", "en", []);
      expect(result.value).toMatchObject({ title: "EN:Treino de boxe" });
      expect(rows.query).toHaveBeenCalledTimes(1);
    });
  });
});
