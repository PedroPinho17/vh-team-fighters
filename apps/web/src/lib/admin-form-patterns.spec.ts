import { readFeatureSource } from "@/test-support/feature-source";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function read(rel: string) {
  return readFeatureSource(join(ROOT, rel));
}

/** Smoke: each touched form type uses the shared UX primitives. */
describe("admin form UX patterns (per form type)", () => {
  it("CMS list form (modalidades): FieldLabel, focus, list body, named delete", () => {
    const src = read("src/app/admin/(panel)/modalidades/page.tsx");
    expect(src).toContain("FieldLabel");
    expect(src).toContain("focusFirstInvalidField");
    expect(src).toContain("AdminListBody");
    expect(src).toContain("buildDeleteConfirm");
    expect(src).toContain("normalizeTextInput");
  });

  it("events form: FieldLabel + empty/skeleton shell", () => {
    const src = read("src/app/admin/(panel)/events/page.tsx");
    expect(src).toContain("FieldLabel");
    expect(src).toContain("AdminListBody");
    expect(src).toContain("focusFirstInvalidField");
  });

  it("money form (planos / patrocinadores): EuroInput", () => {
    expect(read("src/app/admin/(panel)/planos/page.tsx")).toContain("EuroInput");
    expect(read("src/app/admin/(panel)/patrocinadores/page.tsx")).toContain("EuroInput");
  });

  it("contact settings: email normalize + FieldLabel", () => {
    const src = read("src/app/admin/(panel)/contact/page.tsx");
    expect(src).toContain("FieldLabel");
    expect(src).toContain('normalizeTextInput');
    expect(src).toMatch(/email/i);
  });

  it("billing overlays use AdminModal", () => {
    const pagamentos = read("src/app/admin/(panel)/pagamentos/page.tsx");
    const enrollments = read("src/app/admin/(panel)/enrollments/page.tsx");
    expect(pagamentos).toContain("AdminModal");
    expect(enrollments).toContain("AdminModal");
    expect(pagamentos).not.toMatch(/function Modal\(/);
  });

  it("members-grid uses EuroInput and email normalize", () => {
    const src = read("src/components/admin/members-grid.tsx");
    expect(src).toContain("EuroInput");
    expect(src).toContain("normalizeTextInput");
  });

  it("historia delete names the milestone", () => {
    const src = read("src/app/admin/(panel)/historia/page.tsx");
    expect(src).toContain("buildDeleteConfirm");
    expect(src).not.toMatch(/Apagar este marco\?/);
  });
});
