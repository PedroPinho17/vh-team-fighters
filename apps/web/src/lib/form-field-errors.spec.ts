import { INVALID_NIF_MESSAGE, INVALID_PHONE_MESSAGE } from "@vh/shared";
import { describe, expect, it } from "vitest";
import { validateUserForm } from "@/lib/admin-users";
import {
  generatePeriodError,
  oneOffFieldErrors,
  paymentUpdateFieldErrors,
} from "@/lib/billing-ui";
import {
  billingRulesErrors,
  noticesErrors,
  priceGroupErrors,
  registrationFeeErrors,
} from "@/lib/billing-settings-form";
import { isPlausibleEmail } from "@/lib/form-ux";
import { emptyNewAthleteForm, newAthleteFieldErrors, newAthleteFormError } from "@/lib/new-athlete";
import { validateMemberForm } from "@/components/admin/members-grid";

/** Per-field validators behind aria-invalid + FieldError (docs/ux-checklist.md §2). */

describe("isPlausibleEmail", () => {
  it("accepts name@domain.tld and rejects the rest", () => {
    expect(isPlausibleEmail(" ana@clube.pt ")).toBe(true);
    for (const bad of ["ana", "ana@clube", "a b@clube.pt", "@clube.pt"]) {
      expect(isPlausibleEmail(bad)).toBe(false);
    }
  });
});

describe("Utilizadores: validateUserForm", () => {
  it("requires the name, and on create a valid email", () => {
    expect(validateUserForm({ name: " ", email: "" }, "create")).toEqual({
      name: "Indica o nome.",
      email: "Indica o email.",
    });
    expect(validateUserForm({ name: "Ana", email: "ana@" }, "create")).toEqual({
      email: "Email inválido. Exemplo: nome@clube.pt.",
    });
    // The email cannot be changed when editing.
    expect(validateUserForm({ name: "Ana", email: "" }, "edit")).toEqual({});
  });
});

describe("Atletas: validateMemberForm", () => {
  const base = {
    fullName: "Rui Costa",
    email: "",
    phone: "",
    nif: "",
    isAthlete: true,
    isMember: false,
    modalityIds: ["m1"],
    monthlyFeeEuros: "",
    memberNumber: "",
    membershipPlanId: "",
    showGuardian: false,
    guardianPhone: "",
    guardianEmail: "",
  };
  const athlete = { mode: "athlete" as const, membershipEnabled: true };

  it("a valid athlete has no errors", () => {
    expect(validateMemberForm(base, athlete)).toEqual({});
  });

  it("puts each problem under its own field", () => {
    expect(
      validateMemberForm(
        {
          ...base,
          fullName: "",
          email: "x@",
          phone: "12",
          nif: "123456780",
          modalityIds: [],
          monthlyFeeEuros: "abc",
          isMember: true,
          showGuardian: true,
          guardianPhone: "1",
          guardianEmail: "nope",
        },
        athlete,
      ),
    ).toEqual({
      fullName: "Indica o nome completo.",
      email: "Email inválido. Exemplo: nome@clube.pt.",
      phone: INVALID_PHONE_MESSAGE,
      nif: INVALID_NIF_MESSAGE,
      modalityIds: "Escolhe pelo menos uma modalidade.",
      monthlyFee: "Indica uma mensalidade válida ou deixa o campo vazio.",
      memberNumber: "Indica o número de sócio.",
      guardianPhone: INVALID_PHONE_MESSAGE,
      guardianEmail: "Email inválido. Exemplo: nome@clube.pt.",
    });
  });

  it("members need a quota plan; the number only where the field is shown", () => {
    const member = { ...base, isAthlete: false, isMember: true, memberNumber: "12" };
    expect(validateMemberForm(member, { mode: "member", membershipEnabled: false })).toEqual({
      membershipPlanId: "Seleciona um plano de quota.",
    });
    expect(
      validateMemberForm({ ...base, isMember: true }, { mode: "athlete", membershipEnabled: false }),
    ).toEqual({});
  });

  it("guardian fields are ignored while the section is closed", () => {
    expect(validateMemberForm({ ...base, guardianPhone: "1", guardianEmail: "x" }, athlete)).toEqual({});
  });
});

describe("Novo atleta: newAthleteFieldErrors", () => {
  const priced = { priced: true } as Parameters<typeof newAthleteFieldErrors>[1];

  it("flags the name, email, entry date and modalities by field", () => {
    const form = { ...emptyNewAthleteForm("2026-12-13"), joinedAt: "", email: "a@" };
    const errors = newAthleteFieldErrors(form, priced);
    expect(errors.fullName).toBe("Indica o nome completo.");
    expect(errors.email).toBe("Email inválido. Exemplo: nome@clube.pt.");
    expect(errors.joinedAt).toBe("Indica a data de entrada.");
    expect(errors.modalityIds).toBe("Escolhe pelo menos uma modalidade.");
  });

  it("registration: amount when charged, reason when exempt", () => {
    const base = { ...emptyNewAthleteForm("2026-12-13"), fullName: "Rui", modalityIds: ["m1"] };
    expect(
      newAthleteFieldErrors({ ...base, registrationMode: "EXEMPT", exemptReason: " " }, priced).exemptReason,
    ).toBe("Indica o motivo da isenção.");
    expect(
      newAthleteFieldErrors({ ...base, registrationMode: "CHARGE", registrationEuros: "abc" }, priced)
        .registrationEuros,
    ).toBe("Indica um valor de inscrição válido.");
  });

  it("newAthleteFormError still returns the first of the former checks", () => {
    const form = { ...emptyNewAthleteForm("2026-12-13"), fullName: "Rui" };
    expect(newAthleteFormError(form, priced)).toBe("Escolhe pelo menos uma modalidade.");
  });
});

describe("Pagamentos", () => {
  it("Nova cobrança: member, amount and due date", () => {
    expect(oneOffFieldErrors({ memberId: "", euros: "0", dueDate: "13/12/2026" })).toEqual({
      newMember: "Escolhe o sócio ou atleta.",
      newAmount: expect.stringMatching(/^Indica um valor entre 0,01 € e /),
      newDue: "Indica uma data de vencimento válida.",
    });
    expect(oneOffFieldErrors({ memberId: "m1", euros: "12,50", dueDate: "2026-12-13" })).toEqual({});
  });

  it("Editar pagamento: amount and date", () => {
    expect(paymentUpdateFieldErrors({ euros: "", paidAt: "" })).toEqual({
      editPayAmount: "Indica um valor válido (a partir de 0,01 €).",
      editPayDate: "Indica uma data de pagamento válida.",
    });
    expect(paymentUpdateFieldErrors({ euros: "10", paidAt: "2026-12-01" })).toEqual({});
  });

  it("Gerar quotas: YYYY or YYYY-MM", () => {
    expect(generatePeriodError("2026")).toBeNull();
    expect(generatePeriodError(" 2026-03 ")).toBeNull();
    for (const bad of ["", "26", "2026-13", "2026/03", "março"]) {
      expect(generatePeriodError(bad)).toMatch(/AAAA ou AAAA-MM/);
    }
  });
});

describe("Definições > Pagamentos", () => {
  it("registration fee in euros", () => {
    expect(registrationFeeErrors("25,00")).toEqual({});
    expect(registrationFeeErrors("vinte")).toHaveProperty("registrationFee");
  });

  it("billing days 1–28 and notice days within their limits", () => {
    expect(billingRulesErrors({ monthlyDueDay: 8, monthlyGenerateDay: 1 })).toEqual({});
    expect(billingRulesErrors({ monthlyDueDay: 0, monthlyGenerateDay: 29 })).toEqual({
      monthlyDueDay: "Indica um número inteiro entre 1 e 28.",
      monthlyGenerateDay: "Indica um número inteiro entre 1 e 28.",
    });
    expect(noticesErrors({ graceDays: 3, daysBeforeDue: 0, daysAfterOverdue: 30 })).toEqual({});
    expect(noticesErrors({ graceDays: 16, daysBeforeDue: 1.5, daysAfterOverdue: 31 })).toEqual({
      graceDays: "Indica um número inteiro entre 0 e 15.",
      daysBeforeDue: "Indica um número inteiro entre 0 e 15.",
      daysAfterOverdue: "Indica um número inteiro entre 0 e 30.",
    });
    const ok = { graceDays: 0, daysBeforeDue: 3, daysAfterOverdue: 1 };
    expect(noticesErrors({ ...ok, sendTime: "09:00" })).toEqual({});
    expect(noticesErrors({ ...ok, sendTime: " 23:59 " })).toEqual({});
    for (const bad of ["", "9:00", "24:00", "12:60"]) {
      expect(noticesErrors({ ...ok, sendTime: bad })).toEqual({
        sendTime: "Indica uma hora válida no formato HH:MM (ex.: 09:00).",
      });
    }
  });

  it("price group: name, monthly value and optional add-on", () => {
    expect(priceGroupErrors({ name: "Adultos", monthlyEuros: "30", addOnEuros: "" })).toEqual({});
    expect(priceGroupErrors({ name: " ", monthlyEuros: "", addOnEuros: "x" })).toEqual({
      groupName: "Indica o nome do grupo.",
      groupMonthly: "Indica o valor mensal em euros (por exemplo, 30,00).",
      groupAddOn: "Valor inválido. Indica euros (por exemplo, 15,00) ou deixa vazio.",
    });
  });
});
