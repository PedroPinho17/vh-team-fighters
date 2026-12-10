import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_PLAIN_PT_RULES } from "@/lib/admin-plain-pt.spec";

const MODAL_SOURCE = readFileSync(
  join(process.cwd(), "src/components/admin/import-athletes-modal.tsx"),
  "utf8",
);

/** Strings shown to admins in step 1 (file + defaults). */
function step1UserVisibleCopy(source: string): string {
  const markers = [
    "Descarrega o modelo",
    "Descarregar modelo (.xlsx)",
    "Taxa de inscrição por omissão",
    "Modalidades por omissão",
    "Pré-visualizar importação",
  ];
  const chunks = markers.map((m) => {
    const i = source.indexOf(m);
    expect(i, `missing marker ${m}`).toBeGreaterThanOrEqual(0);
    return source.slice(i, i + 120);
  });
  return chunks.join("\n");
}

describe("ImportAthletesModal", () => {
  it("implements the three-step import wizard", () => {
    expect(MODAL_SOURCE).toContain("ImportAthletesModal");
    expect(MODAL_SOURCE).toContain('size="xl"');
    expect(MODAL_SOURCE).toContain("Ficheiro e opções");
    expect(MODAL_SOURCE).toContain("Mapeamento e pré-visualização");
    expect(MODAL_SOURCE).toContain("Descarregar relatório (CSV)");
    expect(MODAL_SOURCE).toContain("onCompleted");
  });

  it("exposes step 1 actions and copy in pt-PT", () => {
    expect(MODAL_SOURCE).toContain("Descarregar modelo (.xlsx)");
    expect(MODAL_SOURCE).toContain("Pré-visualizar importação");
    expect(MODAL_SOURCE).toContain("Confirmar e importar");
    expect(MODAL_SOURCE).toContain("IMPORT_MAX_BYTES");
  });

  it("step 1 user-visible copy passes admin-plain-pt rules", () => {
    const copy = step1UserVisibleCopy(MODAL_SOURCE);
    const hits: string[] = [];
    for (const rule of ADMIN_PLAIN_PT_RULES) {
      rule.re.lastIndex = 0;
      if (rule.re.test(copy)) hits.push(rule.name);
    }
    expect(hits).toEqual([]);
  });
});