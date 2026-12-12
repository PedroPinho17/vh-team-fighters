import { describe, expect, it } from "vitest";
import { PDF_BRAND } from "./pdf-brand";
import { renderBrandedTablePdf } from "./pdf-table";
import { toPdfText } from "./pdf-text";

/** PDFKit stores text as hex TJ arrays — decode them for assertions. */
function pdfHaystack(buf: Buffer): string {
  const raw = buf.toString("latin1");
  const decoded = [...raw.matchAll(/<([0-9a-fA-F]+)>/g)]
    .map((m) => Buffer.from(m[1]!, "hex").toString("latin1"))
    .join("");
  return `${raw}\n${decoded}`;
}

/**
 * Only the text strings (hex TJ arrays). Binary streams and the random file /ID in the
 * trailer can hold any byte, such as 0xB7, so they are left out.
 */
function pdfStrings(buf: Buffer): string {
  const raw = buf.toString("latin1").replace(/\/ID\s*\[[^\]]*\]/g, "");
  return [...raw.matchAll(/<([0-9a-fA-F]+)>/g)]
    .map((m) => Buffer.from(m[1]!, "hex").toString("latin1"))
    .join("");
}

type Row = { name: string; joinedAt: string; owed: string };

describe("renderBrandedTablePdf", () => {
  const columns = [
    { label: "Nome", width: 180, get: (r: Row) => r.name },
    { label: "Data de entrada", width: 90, get: (r: Row) => r.joinedAt },
    { label: "Valor em falta", width: 80, align: "right" as const, get: (r: Row) => r.owed },
  ];

  it("produces a valid %PDF with brand colours, page footer and summary", async () => {
    const pdf = await renderBrandedTablePdf(
      [
        { name: "Ana Silva", joinedAt: "10/01/2026", owed: "35,00 €" },
        { name: "Bruno Costa", joinedAt: "02/02/2026", owed: "0,00 €" },
      ],
      {
        title: "Lista de inscritos",
        filters: "Estado: por pagar | Modalidade: Boxe",
        generatedAt: new Date("2026-12-10T15:00:00.000Z"),
        brand: {
          name: "VH Team Fighters",
          address: "Rua São Roque 214, 4525-099 Várzea/Canedo",
          logo: null,
        },
        columns,
        summary: "2 atletas | Total em falta: 35,00 €",
        layout: "portrait",
      },
    );

    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    const text = pdfHaystack(pdf);
    expect(text).toContain("VH Team Fighters");
    expect(text).toContain("Lista de inscritos");
    expect(text).toContain("Data de entrada");
    expect(text).toContain("Ana Silva");
    expect(text).toMatch(/P[aá]gina 1 de 1/i);
    expect(PDF_BRAND.accent).toBe("#DC2626");
    // Accent rule colour appears as a PDF colour operator (approx 0.86 0.15 0.15 RG).
    expect(text).toMatch(/0\.8[56]\d*\s+0\.1[45]\d*\s+0\.1[45]\d*/);
    expect(text).not.toContain("\u2014");
    expect(text).not.toContain("□");
  });

  it("sanitizes unsupported glyphs in cell and filter text", async () => {
    const pdf = await renderBrandedTablePdf(
      [{ name: "João — teste", joinedAt: "01/03/2026", owed: "10,00 €" }],
      {
        title: "Cobranças — em falta",
        filters: "Filtro · completo",
        columns,
        summary: "1 cobrança · Total",
      },
    );
    const text = pdfHaystack(pdf);
    expect(text).toContain(toPdfText("João — teste"));
    expect(text).toContain(toPdfText("Cobranças — em falta"));
    expect(pdfStrings(pdf)).not.toMatch(/[\u2013\u2014\u00B7]/);
    expect(text).not.toContain("□");
  });

  it("paginates and repeats the table header on the next page", async () => {
    const rows: Row[] = Array.from({ length: 60 }, (_, i) => ({
      name: `Atleta ${i + 1}`,
      joinedAt: "10/01/2026",
      owed: "5,00 €",
    }));
    const pdf = await renderBrandedTablePdf(rows, {
      title: "Lista longa",
      brand: { name: "VH Team Fighters", address: "Lisboa" },
      columns,
      summary: "60 atletas",
      layout: "portrait",
    });
    const text = pdfHaystack(pdf);
    expect(text).toMatch(/P[aá]gina 1 de [2-9]/i);
    expect(text).toMatch(/P[aá]gina 2 de [2-9]/i);
    // Header label appears more than once (repeated on page 2).
    expect(text.split("Data de entrada").length).toBeGreaterThan(2);
  });

  it("survives a missing or corrupt logo without failing", async () => {
    const ok = await renderBrandedTablePdf([], {
      title: "Vazio",
      brand: { name: "VH Team Fighters", logo: Buffer.from("not-an-image") },
      columns,
      emptyText: "Sem registos.",
    });
    expect(ok.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdfHaystack(ok)).toContain("Sem registos.");
  });
});
