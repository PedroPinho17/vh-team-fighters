import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { MemberStatus } from "@vh/database";
import {
  applyMapping,
  assertImportFileBuffer,
  buildParsedAthleteRow,
  excelSerialToDate,
  parseCsv,
  parseImportBuffer,
  parseIsoOrPtDate,
  parseIsMember,
  parseMonthlyFeeCents,
  parseRegistrationMode,
  parseStatus,
  looksLikeExcelDateNumFmt,
  sanitizeCellText,
  suggestMapping,
  type ImportLookup,
} from "./members-import.parser";
import {
  IMPORT_FILE_TOO_LARGE,
  IMPORT_INVALID_FORMAT,
  IMPORT_MAX_BYTES,
  IMPORT_TOO_MANY_ROWS,
} from "./members-import.constants";

const lookup: ImportLookup = {
  modalities: [
    { id: "m1", name: "Muay Thai", slug: "muay-thai" },
    { id: "m2", name: "Boxe", slug: "boxe" },
  ],
  membershipPlans: [{ id: "p1", name: "Quota Normal" }],
  membershipEnabled: true,
  paymentsEnabled: true,
};

const defaults = {
  defaultRegistrationMode: "LEGACY" as const,
  defaultModalityIds: [] as string[],
  defaultStatus: MemberStatus.ACTIVE,
};

describe("members-import parser", () => {
  it("suggests mapping from Portuguese and English headers", () => {
    const mapping = suggestMapping([
      "Nome completo",
      "Email",
      "Telefone",
      "Modalidades",
      "Taxa de inscrição",
      "Mensalidade (€)",
    ]);
    expect(mapping.fullName).toBe("Nome completo");
    expect(mapping.email).toBe("Email");
    expect(mapping.phone).toBe("Telefone");
    expect(mapping.modalities).toBe("Modalidades");
    expect(mapping.registrationMode).toBe("Taxa de inscrição");
    expect(mapping.monthlyFeeEur).toBe("Mensalidade (€)");
  });

  it("parses dates, euros, status, registration mode and sócio", () => {
    expect(parseIsoOrPtDate("1998-05-14")).toBe("1998-05-14");
    expect(parseIsoOrPtDate("14/05/1998")).toBe("1998-05-14");
    expect(parseIsoOrPtDate("31/02/2020")).toBeNull();
    expect(parseMonthlyFeeCents("35")).toBe(3500);
    expect(parseMonthlyFeeCents("35,50")).toBe(3550);
    expect(parseMonthlyFeeCents("35.50")).toBe(3550);
    expect(parseMonthlyFeeCents("35 €")).toBe(3500);
    expect(parseStatus("Pausado", MemberStatus.ACTIVE)).toBe(MemberStatus.PAUSED);
    expect(parseStatus("LEFT", MemberStatus.ACTIVE)).toBe(MemberStatus.LEFT);
    expect(parseRegistrationMode("Anterior à app", "CHARGE")).toBe("LEGACY");
    expect(parseRegistrationMode("Cobrar", "LEGACY")).toBe("CHARGE");
    expect(parseRegistrationMode("Isenta", "LEGACY")).toBe("EXEMPT");
    expect(parseIsMember("Sim")).toBe(true);
    expect(parseIsMember("Não")).toBe(false);
  });

  it("preserves phone prefixes and converts Excel serial dates", () => {
    expect(sanitizeCellText("=1+1")).toBe("=1+1");
    expect(sanitizeCellText("+351 912 345 678")).toBe("+351 912 345 678");
    expect(sanitizeCellText("-12")).toBe("-12");
    const d = excelSerialToDate(35930); // ~1998-05-14
    expect(d.getUTCFullYear()).toBe(1998);
  });

  it("does not treat accounting formats with [Red] as dates", () => {
    expect(looksLikeExcelDateNumFmt("0.00;[Red]-0.00")).toBe(false);
    expect(looksLikeExcelDateNumFmt('dd/mm/yyyy;[Red]"atrasado"')).toBe(true);
    expect(looksLikeExcelDateNumFmt("yyyy-mm-dd")).toBe(true);
  });

  it("parses CSV with semicolon and comma delimiters", async () => {
    const semi = Buffer.from(
      "Nome completo;Email;Modalidades\nAna Costa;ana@x.pt;Muay Thai\n",
      "utf8",
    );
    const table = parseCsv(semi);
    expect(table.headers[0]).toBe("Nome completo");
    expect(table.rows[0].cells["Email"]).toBe("ana@x.pt");

    const comma = Buffer.from(
      'Nome completo,Email,Modalidades\n"Silva, João",joao@x.pt,"Muay Thai; Boxe"\n',
      "utf8",
    );
    const table2 = parseCsv(comma);
    expect(table2.rows[0].cells["Nome completo"]).toBe("Silva, João");
    expect(table2.rows[0].cells.Modalidades).toContain("Muay Thai");
  });

  it("parses an .xlsx workbook preferring the Atletas sheet", async () => {
    const wb = new ExcelJS.Workbook();
    const other = wb.addWorksheet("Outro");
    other.addRow(["ignore"]);
    const sheet = wb.addWorksheet("Atletas");
    sheet.addRow(["Nome completo", "Email", "Modalidades", "Data de nascimento"]);
    sheet.addRow(["Maria", "maria@x.pt", "boxe", "14/05/1998"]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    expect(buffer.subarray(0, 4).toString("hex")).toBe("504b0304");
    const table = await parseImportBuffer(buffer, "atletas.xlsx");
    expect(table.rows).toHaveLength(1);
    const values = applyMapping(table.rows[0].cells, suggestMapping(table.headers));
    const row = buildParsedAthleteRow(2, values, lookup, defaults);
    expect(row.fullName).toBe("Maria");
    expect(row.modalityIds).toEqual(["m2"]);
    expect(row.birthDate).toBe("1998-05-14");
    expect(row.errors).toEqual([]);
  });

  it("rejects invalid magic bytes, oversized files and too many rows", async () => {
    expect(() => assertImportFileBuffer(Buffer.from([0x00, 0x01, 0x02, 0x03]), "x.xlsx")).toThrow(
      IMPORT_INVALID_FORMAT,
    );
    expect(() => assertImportFileBuffer(Buffer.alloc(IMPORT_MAX_BYTES + 1), "a.csv")).toThrow(
      IMPORT_FILE_TOO_LARGE,
    );
    const lines = ["Nome completo;Email;Modalidades"];
    for (let i = 0; i < 501; i += 1) lines.push(`P${i};p${i}@x.pt;Muay Thai`);
    await expect(parseImportBuffer(Buffer.from(lines.join("\n"), "utf8"), "big.csv")).rejects.toThrow(
      IMPORT_TOO_MANY_ROWS,
    );
  });

  it("builds athlete rows with modality matching and EXEMPT reason", () => {
    const row = buildParsedAthleteRow(
      2,
      {
        fullName: "Pedro",
        modalities: "Muay Thai, Boxe",
        registrationMode: "Isento",
      },
      lookup,
      { ...defaults, defaultExemptReason: "Atleta histórico" },
    );
    expect(row.modalityIds).toEqual(["m1", "m2"]);
    expect(row.registrationMode).toBe("EXEMPT");
    expect(row.exemptReason).toBe("Atleta histórico");
    expect(row.errors).toEqual([]);
  });

  it("flags missing name, bad email and unknown modality", () => {
    const row = buildParsedAthleteRow(
      3,
      { email: "nao-email", modalities: "Kung Fu" },
      lookup,
      defaults,
    );
    expect(row.errors.some((e) => e.includes("nome"))).toBe(true);
    expect(row.errors.some((e) => e.includes("email"))).toBe(true);
    expect(row.errors.some((e) => e.includes("Modalidade desconhecida"))).toBe(true);
  });

  it("validates Portuguese NIF and phone when present", () => {
    const bad = buildParsedAthleteRow(
      4,
      {
        fullName: "Ana",
        modalities: "Muay Thai",
        phone: "951234567",
        nif: "502757192",
        guardianPhone: "912",
      },
      lookup,
      defaults,
    );
    expect(bad.errors.some((e) => e.includes("telefone"))).toBe(true);
    expect(bad.errors.some((e) => e.includes("NIF"))).toBe(true);

    const ok = buildParsedAthleteRow(
      5,
      {
        fullName: "Bruno",
        modalities: "Muay Thai",
        phone: "912 345 678",
        nif: "502 757 191",
        guardianPhone: "+351 212 345 678",
      },
      lookup,
      defaults,
    );
    expect(ok.errors).toEqual([]);
    expect(ok.phone).toBe("912345678");
    expect(ok.nif).toBe("502757191");
    expect(ok.guardianPhone).toBe("+351212345678");
  });
});
