import { EMAIL_TEMPLATE_DEFINITIONS, EMAIL_TEMPLATE_KEYS } from "@vh/shared";
import { describe, expect, it } from "vitest";
import { EmailTemplateKey, OPTIONAL_EMAIL_TEMPLATE_KEYS } from "./enums";
import { EmailTemplates1767000000000 } from "./migrations/1767000000000-EmailTemplates";

describe("EmailTemplateKey stays in sync with @vh/shared", () => {
  it("has exactly the shared keys", () => {
    expect([...EMAIL_TEMPLATE_KEYS].sort()).toEqual(Object.values(EmailTemplateKey).sort());
  });

  it("optional keys match the shared definitions", () => {
    const optional = EMAIL_TEMPLATE_DEFINITIONS.filter((d) => d.optional).map((d) => d.key);
    expect([...OPTIONAL_EMAIL_TEMPLATE_KEYS].sort()).toEqual([...optional].sort());
  });

  it("the base migration enum lists keys before athlete_welcome", async () => {
    const sql: string[] = [];
    await new EmailTemplates1767000000000().up({ query: async (q: string) => void sql.push(q) } as never);
    for (const key of Object.values(EmailTemplateKey)) {
      if (key === EmailTemplateKey.ATHLETE_WELCOME) continue;
      expect(sql[0]).toContain(`'${key}'`);
    }
    const check = /"enabled" OR "key" IN \(([^)]*)\)/.exec(sql.join("\n"))?.[1] ?? "";
    expect(check.split(",").map((s) => s.trim().replace(/'/g, "")).sort()).toEqual(
      [...OPTIONAL_EMAIL_TEMPLATE_KEYS].filter((k) => k !== EmailTemplateKey.ATHLETE_WELCOME).sort(),
    );
  });
});
