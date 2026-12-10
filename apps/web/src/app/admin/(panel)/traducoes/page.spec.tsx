import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bulkGenerateSummary, type GenerateMissingResult } from "@/lib/content-translations";

const pageSource = readFileSync(join(__dirname, "page.tsx"), "utf8");

describe("/admin/traducoes bulk translate", () => {
  it("offers Traduzir tudo em falta with a confirmation dialog", () => {
    expect(pageSource).toContain("Traduzir tudo em falta");
    expect(pageSource).toContain("Traduzir tudo em falta (filtro atual)");
    expect(pageSource).toContain("Traduzir tudo em falta?");
    expect(pageSource).toContain("As traduções manuais nunca serão substituídas.");
    expect(pageSource).toContain("generateMissingTranslations");
    expect(pageSource).toContain("AdminModal");
  });

  it("shows a result summary and a next-batch action when entities remain", () => {
    expect(pageSource).toContain("bulkGenerateSummary");
    expect(pageSource).toContain("Traduzir lote seguinte");
    expect(pageSource).toContain("remainingEntities");
  });

  it("deep-links Editar with entity id and focus on translations", () => {
    expect(pageSource).toContain("editHrefForEntity(item.entityType, item.entityId");
    expect(pageSource).toContain("focusTranslations: true");
  });
});

describe("bulkGenerateSummary", () => {
  const base: GenerateMissingResult = {
    processedEntities: 2,
    translatedFields: 5,
    skippedManual: 1,
    failedEntities: [],
    remainingEntities: 3,
    tags: ["posts"],
  };

  it("describes fields, items and preserved manuals in plain pt-PT", () => {
    expect(bulkGenerateSummary(base)).toBe(
      "5 campos traduzidos · 2 itens processados. 1 tradução manual preservada.",
    );
    expect(
      bulkGenerateSummary({
        ...base,
        translatedFields: 1,
        processedEntities: 1,
        skippedManual: 0,
      }),
    ).toBe("1 campo traduzido · 1 item processado.");
  });
});
