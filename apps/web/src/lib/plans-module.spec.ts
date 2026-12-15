import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readFeatureSource } from "@/test-support/feature-source";
import { ADMIN_SECTIONS, filterAdminSections } from "./admin-nav";
import {
  PLANS_MODULE_DESCRIPTION,
  PLANS_REDIRECT_PATH,
  PUBLIC_MODULE_DEFAULTS,
  trainingPlansOn,
  type PublicModules,
} from "./modules";
import {
  buildNewAthleteBody,
  emptyNewAthleteForm,
  firstPaymentSummary,
  pricingPath,
  type AthletePricing,
} from "./new-athlete";

const mods = (partial: Partial<PublicModules>): PublicModules => ({ ...PUBLIC_MODULE_DEFAULTS, ...partial });
const read = (rel: string) => readFileSync(join(__dirname, "..", rel), "utf8");

describe("«plans» module flag", () => {
  it("is off by default and needs «payments» too", () => {
    expect(PUBLIC_MODULE_DEFAULTS.plans).toBe(false);
    expect(trainingPlansOn(mods({ payments: true, plans: false }))).toBe(false);
    expect(trainingPlansOn(mods({ payments: false, plans: true }))).toBe(false);
    expect(trainingPlansOn(mods({ payments: true, plans: true }))).toBe(true);
  });

  it("explains in Módulos what it changes and that turning it off keeps the data", () => {
    expect(PLANS_MODULE_DESCRIPTION).toMatch(/substitui o das modalidades/);
    expect(PLANS_MODULE_DESCRIPTION).toMatch(/Desligar não apaga planos nem atribuições/);
    expect(read("app/admin/(panel)/modulos/page.tsx")).toContain("description: PLANS_MODULE_DESCRIPTION");
  });
});

describe("Planos in the menu", () => {
  const hrefs = (m: Partial<PublicModules>) =>
    filterAdminSections(ADMIN_SECTIONS, "ADMIN", mods(m)).map((s) => s.href);

  it("is hidden with «plans» off and no sócios, even with payments on", () => {
    expect(hrefs({ payments: true, plans: false, membership: false })).not.toContain("/admin/planos");
  });

  it("shows with «plans» on, or for quota plans with sócios on", () => {
    expect(hrefs({ payments: true, plans: true })).toContain("/admin/planos");
    expect(hrefs({ membership: true, plans: false })).toContain("/admin/planos");
  });

  it("the page sends the admin to Módulos with a notice when there is nothing to manage", () => {
    const page = read("app/admin/(panel)/planos/page.tsx");
    expect(PLANS_REDIRECT_PATH).toBe("/admin/modulos?aviso=planos");
    expect(page).toContain("const nothingToManage = access.ready && !trainingOn && !access.membership;");
    expect(page).toContain("router.replace(PLANS_REDIRECT_PATH)");
    // Training plans only listed / creatable with the module on.
    expect(page).toContain('if (trainingOn) k.push("TRAINING");');
    expect(read("app/admin/(panel)/modulos/page.tsx")).toContain('get("aviso") === "planos"');
  });
});

describe("new athlete with a plan", () => {
  const pricing: AthletePricing = {
    period: "2026-12",
    monthlyCents: 2800,
    firstMonthCents: 2800,
    prorationRatio: null,
    priced: true,
    missingPriceGroup: false,
    feeSource: "plan",
    registrationFeeCents: 2500,
  };
  const form = { ...emptyNewAthleteForm("2026-12-08"), fullName: "Ana", modalityIds: ["boxe"], trainingPlanId: "plan_m" };

  it("asks the API for the plan price (same precedence as billing)", () => {
    expect(pricingPath(["boxe", "bjj"])).toBe("/api/admin/members/pricing?modalityIds=boxe%2Cbjj");
    expect(pricingPath(["boxe"], "plan_m")).toBe("/api/admin/members/pricing?modalityIds=boxe&planId=plan_m");
  });

  it("«Primeiro pagamento» names the plan", () => {
    expect(firstPaymentSummary(form, pricing, "Mensalidade")).toMatch(
      /Primeiro pagamento: 25,00\s*€ \(inscrição\) \+ 28,00\s*€ \(mensalidade de dezembro, plano «Mensalidade»\) = 53,00\s*€\./,
    );
    expect(firstPaymentSummary(form, { ...pricing, feeSource: "modalities" }, "Mensalidade")).not.toMatch(/plano/);
  });

  it("sends trainingPlanId only with the module on", () => {
    expect(buildNewAthleteBody(form, pricing)).not.toHaveProperty("trainingPlanId");
    expect(buildNewAthleteBody(form, pricing, { plansEnabled: true })).toMatchObject({ trainingPlanId: "plan_m" });
    expect(buildNewAthleteBody({ ...form, trainingPlanId: "" }, pricing, { plansEnabled: true })).toMatchObject({
      trainingPlanId: null,
    });
  });
});

describe("public price list copy works for plans and price groups", () => {
  it("does not promise «planos» in the intro / empty state", () => {
    const i18n = readFeatureSource(join(__dirname, "i18n.ts"));
    expect(i18n).toContain("Os preços ainda não estão publicados. Contacta-nos para saberes as mensalidades.");
    expect(i18n).not.toContain("Escolhe o plano que se adequa");
  });
});
