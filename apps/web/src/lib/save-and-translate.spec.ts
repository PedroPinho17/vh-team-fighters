import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveAndTranslate } from "./save-and-translate";

const { generateTranslations, revalidateSite } = vi.hoisted(() => ({
  generateTranslations: vi.fn(),
  revalidateSite: vi.fn(),
}));

vi.mock("@/lib/content-translations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/content-translations")>();
  return { ...actual, generateTranslations };
});

vi.mock("@/lib/revalidate-site", () => ({ revalidateSite }));

describe("saveAndTranslate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    revalidateSite.mockResolvedValue({ ok: true });
  });

  it("saves then translates and reports how many fields were updated", async () => {
    generateTranslations.mockResolvedValue({ generated: 6, skipped: 0, tags: ["posts"], items: [] });
    const outcome = await saveAndTranslate({
      entityType: "post",
      save: async () => "p1",
    });
    expect(outcome).toMatchObject({
      saved: true,
      translated: true,
      entityId: "p1",
      message: "Guardado e traduzido automaticamente (6 campos atualizados).",
    });
    expect(generateTranslations).toHaveBeenCalledWith({
      entityType: "post",
      entityId: "p1",
      overwriteManual: false,
    });
  });

  it("reports when translations were already up to date", async () => {
    generateTranslations.mockResolvedValue({ generated: 0, skipped: 3, tags: [], items: [] });
    const outcome = await saveAndTranslate({
      entityType: "modality",
      save: async () => "m1",
    });
    expect(outcome.message).toBe("Guardado. As traduções já estavam atualizadas.");
    expect(outcome.translated).toBe(true);
  });

  it("keeps the Portuguese save when translation fails", async () => {
    generateTranslations.mockRejectedValue(new Error("DeepL em baixo"));
    const outcome = await saveAndTranslate({
      entityType: "post",
      save: async () => "p1",
    });
    expect(outcome.saved).toBe(true);
    expect(outcome.translated).toBe(false);
    expect(outcome.message).toBe(
      "Guardado em português, mas a tradução automática falhou: DeepL em baixo.",
    );
    expect(revalidateSite).toHaveBeenCalled();
  });
});
