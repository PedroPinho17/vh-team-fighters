import { describe, expect, it, vi, beforeEach } from "vitest";
import { adminFetch } from "@/lib/admin-api";
import {
  IMPORT_MAX_BYTES,
  buildImportReportCsv,
  commitAthletesImport,
  csvSafeCell,
  importableAthleteCount,
  previewAthletesImport,
} from "./members-import";

vi.mock("@/lib/admin-api", () => ({
  adminFetch: vi.fn(),
  ApiError: class ApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
    }
  },
}));

describe("members-import", () => {
  beforeEach(() => {
    vi.mocked(adminFetch).mockReset();
  });

  it("exposes the 2 MB client limit", () => {
    expect(IMPORT_MAX_BYTES).toBe(2 * 1024 * 1024);
  });

  it("previewAthletesImport sends multipart with file and options", async () => {
    vi.mocked(adminFetch).mockResolvedValueOnce({ totalRows: 0, rows: [], counts: {} });
    const file = new File(["x"], "a.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    await previewAthletesImport(file, { defaultRegistrationMode: "LEGACY" });
    const [, init] = vi.mocked(adminFetch).mock.calls[0];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeInstanceOf(FormData);
    const fd = init?.body as FormData;
    expect(fd.get("file")).toBe(file);
    expect(JSON.parse(String(fd.get("options")))).toEqual({ defaultRegistrationMode: "LEGACY" });
  });

  it("commitAthletesImport includes duplicatePolicy", async () => {
    vi.mocked(adminFetch).mockResolvedValueOnce({ importedCount: 1 });
    const file = new File(["x"], "a.csv", { type: "text/csv" });
    await commitAthletesImport(file, { duplicatePolicy: "skip", defaultRegistrationMode: "CHARGE" });
    const fd = vi.mocked(adminFetch).mock.calls[0][1]?.body as FormData;
    expect(JSON.parse(String(fd.get("options")))).toEqual({
      duplicatePolicy: "skip",
      defaultRegistrationMode: "CHARGE",
    });
  });

  it("csvSafeCell neutralizes formula prefixes like the API", () => {
    expect(csvSafeCell("=1+1")).toBe(`"'=1+1"`);
    expect(csvSafeCell("+351")).toBe(`"'+351"`);
    expect(csvSafeCell("a;b")).toBe('"a;b"');
  });

  it("buildImportReportCsv uses semicolons, BOM and only problem rows", () => {
    const csv = buildImportReportCsv([
      { rowNumber: 1, fullName: "Ok", status: "imported" },
      { rowNumber: 2, fullName: "Dup", status: "skipped", reason: "Duplicado" },
      { rowNumber: 3, fullName: "=evil", status: "error", reason: "Nome inválido" },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Linha;Nome;Estado;Motivo");
    expect(csv).not.toContain(";Ok;");
    expect(csv).toContain("Dup");
    expect(csv).toContain(`"'=evil"`);
  });

  it("importableAthleteCount respects duplicate policy", () => {
    const counts = { ready: 3, duplicate: 2, error: 1 };
    expect(importableAthleteCount(counts, "skip")).toBe(3);
    expect(importableAthleteCount(counts, "create")).toBe(5);
  });
});