import { describe, expect, it } from "vitest";
import { joinPdfParts, toPdfText } from "./pdf-text";

describe("toPdfText", () => {
  it("replaces em dashes, bullets and smart quotes with WinAnsi-safe characters", () => {
    expect(toPdfText("Mensalidade — dezembro")).toBe("Mensalidade - dezembro");
    expect(toPdfText("A • B")).toBe("A * B");
    expect(toPdfText("«olá»")).toBe('"olá"');
    expect(toPdfText("“cita”")).toBe('"cita"');
    expect(toPdfText("mais…")).toBe("mais...");
  });

  it("turns middle dots into a pipe separator", () => {
    expect(toPdfText("3 cobranças · Total")).toBe("3 cobranças | Total");
  });

  it("keeps Portuguese accents that Helvetica can draw", () => {
    expect(toPdfText("Inscrição")).toContain("ç");
    expect(toPdfText("Página")).toContain("á");
    expect(toPdfText("sócio")).toContain("ó");
  });

  it("handles nullish input", () => {
    expect(toPdfText(null)).toBe("");
    expect(toPdfText(undefined)).toBe("");
  });
});

describe("joinPdfParts", () => {
  it("joins non-empty parts with a safe separator", () => {
    expect(joinPdfParts(["Período 2026-12", null, "Em falta", "  "])).toBe(
      "Período 2026-12 | Em falta",
    );
  });
});
