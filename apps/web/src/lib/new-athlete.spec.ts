import { describe, expect, it } from "vitest";
import { ApiError } from "./admin-api";
import {
  type AthletePricing,
  type NewAthleteForm,
  REACTIVATE_CONFIRM_TEXT,
  applyProrationRatio,
  buildNewAthleteBody,
  buildReactivateBody,
  canReactivate,
  duplicateConflict,
  emptyNewAthleteForm,
  firstPaymentSummary,
  matchedByLabel,
  monthNamePt,
  newAthleteFormError,
} from "./new-athlete";

const pricing: AthletePricing = {
  period: "2026-12",
  monthlyCents: 3000,
  firstMonthCents: 3000,
  prorationRatio: null,
  priced: true,
  missingPriceGroup: false,
  registrationFeeCents: 2500,
};

function form(partial: Partial<NewAthleteForm> = {}): NewAthleteForm {
  return {
    ...emptyNewAthleteForm("2026-12-08"),
    fullName: "Ana Silva",
    modalityIds: ["boxe"],
    registrationEuros: "25,00",
    ...partial,
  };
}

describe("«Novo atleta» summary", () => {
  it("adds the registration and this month's fee, as the spec example", () => {
    expect(firstPaymentSummary(form(), pricing)).toMatch(
      /Primeiro pagamento: 25,00\s*€ \(inscrição\) \+ 30,00\s*€ \(mensalidade de dezembro\) = 55,00\s*€\./,
    );
  });

  it("uses the fee the admin typed", () => {
    expect(firstPaymentSummary(form({ registrationEuros: "10" }), pricing)).toMatch(/10,00\s*€ \(inscrição\)/);
  });

  it("charges only the month for «Anterior à app» and «Isenta», and says why", () => {
    expect(firstPaymentSummary(form({ registrationMode: "LEGACY" }), pricing)).toMatch(
      /Primeiro pagamento: 30,00\s*€ \(mensalidade de dezembro\)\. Inscrição anterior à app: não é cobrada\./,
    );
    expect(firstPaymentSummary(form({ registrationMode: "EXEMPT" }), pricing)).toMatch(/isenta: não é cobrada/);
  });

  it("marks a prorated first month and prorates a fee typed by hand", () => {
    const prorated = { ...pricing, firstMonthCents: 1161, prorationRatio: "12/31" };
    expect(firstPaymentSummary(form(), prorated)).toMatch(
      /11,61\s*€ \(mensalidade de dezembro, proporcional\)/,
    );
    const unpriced = { ...pricing, priced: false, monthlyCents: 0, firstMonthCents: 0, prorationRatio: "12/31" };
    expect(firstPaymentSummary(form({ monthlyEuros: "31,00" }), unpriced)).toMatch(/12,00\s*€ \(mensalidade/);
    expect(applyProrationRatio(3000, "12/31")).toBe(1161);
    expect(applyProrationRatio(3000, null)).toBe(3000);
  });

  it("shows nothing until there is a modality and a price", () => {
    expect(firstPaymentSummary(form({ modalityIds: [] }), pricing)).toBeNull();
    expect(firstPaymentSummary(form(), null)).toBeNull();
    expect(firstPaymentSummary(form(), { ...pricing, priced: false, firstMonthCents: 0 })).toBeNull();
  });

  it("names the months in pt-PT", () => {
    expect(monthNamePt("2026-03")).toBe("março");
    expect(monthNamePt("2026-12")).toBe("dezembro");
  });
});

describe("«Novo atleta» validation", () => {
  it("needs a modality, a fee to charge, a reason to exempt and a price", () => {
    expect(newAthleteFormError(form({ modalityIds: [] }), pricing)).toBe("Escolhe pelo menos uma modalidade.");
    expect(newAthleteFormError(form({ registrationEuros: "abc" }), pricing)).toMatch(/inscrição válido/);
    expect(newAthleteFormError(form({ registrationMode: "EXEMPT" }), pricing)).toBe("Indica o motivo da isenção.");
    expect(newAthleteFormError(form({ registrationMode: "EXEMPT", exemptReason: "Filho de treinador" }), pricing)).toBeNull();
    const unpriced = { ...pricing, priced: false, firstMonthCents: 0 };
    expect(newAthleteFormError(form(), unpriced)).toMatch(/Indica o valor da mensalidade/);
    expect(newAthleteFormError(form({ monthlyEuros: "30" }), unpriced)).toBeNull();
    expect(newAthleteFormError(form(), pricing)).toBeNull();
    expect(newAthleteFormError(form({ phone: "951234567" }), pricing)).toMatch(/telefone inválido/i);
    expect(newAthleteFormError(form({ phone: "912345678" }), pricing)).toBeNull();
  });
});

describe("«Novo atleta» request body", () => {
  it("sends one POST with the modalities and the registration choice", () => {
    const body = buildNewAthleteBody(form({ email: " Ana@Exemplo.PT ", notes: " Vem do site " }), pricing);
    expect(body).toMatchObject({
      fullName: "Ana Silva",
      email: "ana@exemplo.pt",
      modalityIds: ["boxe"],
      isAthlete: true,
      isMember: false,
      status: "ACTIVE",
      notes: "Vem do site",
      registration: { mode: "CHARGE", amountCents: 2500 },
    });
    expect(body).not.toHaveProperty("trainingPlanId");
    expect(body).not.toHaveProperty("monthlyFeeCents");
    expect(body).not.toHaveProperty("force");
  });

  it("sends LEGACY without an amount, EXEMPT with its reason", () => {
    expect(buildNewAthleteBody(form({ registrationMode: "LEGACY" }), pricing).registration).toEqual({ mode: "LEGACY" });
    expect(
      buildNewAthleteBody(form({ registrationMode: "EXEMPT", exemptReason: " Filho de treinador " }), pricing)
        .registration,
    ).toEqual({ mode: "EXEMPT", reason: "Filho de treinador" });
  });

  it("links a request, forces a duplicate and sends a typed monthly fee when unpriced", () => {
    const unpriced = { ...pricing, priced: false, firstMonthCents: 0 };
    const body = buildNewAthleteBody(form({ monthlyEuros: "42,00" }), unpriced, { enrollmentId: "e1", force: true });
    expect(body).toMatchObject({ enrollmentId: "e1", force: true, monthlyFeeCents: 4200 });
  });

  it("prefills from a request (name, email, phone, message as notes)", () => {
    const prefilled = emptyNewAthleteForm("2026-12-08", {
      fullName: "Rui",
      email: "rui@exemplo.pt",
      phone: "912 345 678",
      notes: "Quero experimentar boxe",
      enrollmentId: "e1",
    });
    expect(prefilled).toMatchObject({
      fullName: "Rui",
      email: "rui@exemplo.pt",
      phone: "912 345 678",
      notes: "Quero experimentar boxe",
      joinedAt: "2026-12-08",
      registrationMode: "CHARGE",
    });
  });
});

describe("duplicates", () => {
  const match = {
    id: "m1",
    fullName: "Ana Silva",
    status: "LEFT" as const,
    isAthlete: true,
    isMember: false,
    matchedBy: ["email", "phone"] as Array<"email" | "phone">,
  };

  it("reads the 409 matches from the API error body", () => {
    const err = new ApiError(409, "Já existe um atleta com este email e telefone.", {
      code: "DUPLICATE_MEMBER",
      matches: [match],
    });
    expect(duplicateConflict(err)).toEqual({
      message: "Já existe um atleta com este email e telefone.",
      matches: [match],
    });
    expect(duplicateConflict(new ApiError(409, "Outro conflito.", { code: "X" }))).toBeNull();
    expect(duplicateConflict(new ApiError(400, "x", { code: "DUPLICATE_MEMBER", matches: [match] }))).toBeNull();
    expect(duplicateConflict(new Error("x"))).toBeNull();
  });

  it("offers «Reativar» only to returning athletes, and reopens with the chosen modalities", () => {
    expect(canReactivate(match)).toBe(true);
    expect(canReactivate({ ...match, status: "ACTIVE" })).toBe(false);
    expect(canReactivate({ ...match, isAthlete: false })).toBe(false);
    expect(matchedByLabel(match)).toBe("email e telefone");
    expect(buildReactivateBody(form({ modalityIds: ["a", "b"] }), "e1")).toEqual({
      status: "ACTIVE",
      modalityIds: ["a", "b"],
      enrollmentId: "e1",
    });
    expect(REACTIVATE_CONFIRM_TEXT).toBe("Ao reativar, é cobrada apenas a mensalidade deste mês.");
  });
});
