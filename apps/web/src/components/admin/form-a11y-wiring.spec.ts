import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * docs/ux-checklist.md §2 on the forms that were «Parcial»: errors under the field
 * (FieldError), aria-invalid / aria-describedby, focus on the first invalid field, and no
 * native browser bubbles (noValidate, no reportValidity) so the pt-PT message is the one read.
 */
const root = join(__dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const FORMS: Array<[label: string, file: string, fields: string[]]> = [
  ["Utilizadores", "app/admin/(panel)/utilizadores/page.tsx", ["name", "email", "role"]],
  [
    "Atletas / Sócios",
    "components/admin/members-grid.tsx",
    ["fullName", "email", "phone", "nif", "modalityIds", "monthlyFee", "memberNumber", "guardianPhone"],
  ],
  [
    "Novo atleta",
    "components/admin/new-athlete-modal.tsx",
    ["fullName", "email", "phone", "joinedAt", "modalityIds", "registrationEuros", "exemptReason", "monthlyEuros"],
  ],
  [
    "Pagamentos",
    "app/admin/(panel)/pagamentos/page.tsx",
    ["genPeriod", "payAmount", "waiveReason", "editPayAmount", "editPayDate", "editDue", "newMember", "newAmount", "newDue"],
  ],
  [
    "Definições de pagamentos",
    "app/admin/(panel)/definicoes/pagamentos/page.tsx",
    ["registrationFee", "monthlyDueDay", "monthlyGenerateDay", "graceDays", "groupName", "groupMonthly"],
  ],
];

describe("form accessibility wiring", () => {
  for (const [label, file, fields] of FORMS) {
    it(`${label}: every validated field has FieldError + aria wiring`, () => {
      const src = read(file);
      expect(src).toContain("useFieldErrors(");
      expect(src).not.toContain("reportValidity()");
      const forms = src.match(/<form\b[^>]*>/g) ?? [];
      expect(forms.length).toBeGreaterThan(0);
      for (const field of fields) {
        // aria-invalid + aria-describedby come from `.field("name")` (fieldA11y).
        expect(src, `${field} wiring`).toMatch(new RegExp(`\\.field\\(\\s*"${field}"`));
        expect(src, `${field} error`).toMatch(new RegExp(`errorId\\("${field}"\\)`));
      }
    });
  }

  it("the edited forms skip native bubbles (noValidate)", () => {
    const count = (file: string) => (read(file).match(/\bnoValidate\b/g) ?? []).length;
    expect(count("app/admin/(panel)/pagamentos/page.tsx")).toBeGreaterThanOrEqual(6);
    expect(count("app/admin/(panel)/definicoes/pagamentos/page.tsx")).toBeGreaterThanOrEqual(4);
    expect(count("app/admin/(panel)/definicoes/page.tsx")).toBeGreaterThanOrEqual(1);
    expect(count("app/admin/(panel)/utilizadores/page.tsx")).toBeGreaterThanOrEqual(1);
    expect(count("components/admin/members-grid.tsx")).toBeGreaterThanOrEqual(1);
    expect(count("components/admin/new-athlete-modal.tsx")).toBeGreaterThanOrEqual(1);
  });

  it("Definições gerais: name, coordinates and titles show an inline error", () => {
    const src = read("app/admin/(panel)/definicoes/page.tsx");
    expect(src).not.toContain("reportValidity()");
    for (const field of ["clubName", "associationLatitude", "associationLongitude", "fightersWorldTitlesCount"]) {
      expect(src).toContain(`aria-invalid={fieldErrors.${field} ? true : undefined}`);
      expect(src).toContain(`<FieldError id="settings-${field}-error">`);
    }
  });
});
