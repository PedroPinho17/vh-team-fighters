import { INVALID_PHONE_MESSAGE } from "@vh/shared";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/admin-api";
import { routeApiErrors } from "@/hooks/use-field-errors";
import {
  ASSISTANT_QUESTION_MAX,
  ENROLLMENT_API_FIELDS,
  assistantQuestionError,
  HOME_API_FIELDS,
  enrollmentEditErrors,
  homeFieldErrors,
  pageContentErrors,
  planFormErrors,
} from "@/lib/admin-form-errors";

/** Validators behind aria-invalid + FieldError on Planos, Pedidos, Páginas and Página inicial. */

const plan = { name: "Mensal", description: "", priceEuros: "25,00", dueDay: "8", sortOrder: "1" };

describe("Planos: planFormErrors", () => {
  it("accepts a valid plan (order may be blank)", () => {
    expect(planFormErrors(plan)).toEqual({});
    expect(planFormErrors({ ...plan, sortOrder: "" })).toEqual({});
  });

  it("flags every invalid field in page order with its own message", () => {
    const errors = planFormErrors({
      name: "  ",
      description: "x".repeat(2001),
      priceEuros: "vinte",
      dueDay: "31",
      sortOrder: "-1",
    });
    expect(Object.keys(errors)).toEqual(["name", "description", "priceEuros", "dueDay", "sortOrder"]);
    expect(errors.name).toBe("Indica o nome do plano.");
    expect(errors.priceEuros).toMatch(/25,00/);
    expect(errors.dueDay).toMatch(/1 e 28/);
  });

  it("checks blank and too high prices, and the name length", () => {
    expect(planFormErrors({ ...plan, priceEuros: "" }).priceEuros).toBe("Indica o preço.");
    expect(planFormErrors({ ...plan, priceEuros: "100000,01" }).priceEuros).toMatch(/máximo/);
    expect(planFormErrors({ ...plan, priceEuros: "100000,00" })).toEqual({});
    expect(planFormErrors({ ...plan, name: "a".repeat(121) }).name).toMatch(/120/);
    expect(planFormErrors({ ...plan, dueDay: "" }).dueDay).toBeDefined();
    expect(planFormErrors({ ...plan, dueDay: "2.5" }).dueDay).toBeDefined();
    expect(planFormErrors({ ...plan, sortOrder: "100001" }).sortOrder).toBeDefined();
  });
});

const enrollment = { name: "Ana Silva", email: "ana@clube.pt", phone: "", message: "" };

describe("Pedidos de inscrição: enrollmentEditErrors", () => {
  it("accepts a valid contact (phone optional)", () => {
    expect(enrollmentEditErrors(enrollment)).toEqual({});
    expect(enrollmentEditErrors({ ...enrollment, phone: "912345678" })).toEqual({});
  });

  it("flags name, email, phone and message", () => {
    const errors = enrollmentEditErrors({
      name: "A",
      email: "ana@clube",
      phone: "12",
      message: "x".repeat(2001),
    });
    expect(Object.keys(errors)).toEqual(["name", "email", "phone", "message"]);
    expect(errors.name).toMatch(/2 caracteres/);
    expect(errors.email).toMatch(/nome@clube\.pt/);
    expect(errors.phone).toBe(INVALID_PHONE_MESSAGE);
    expect(enrollmentEditErrors({ ...enrollment, name: "", email: "" })).toEqual({
      name: "Indica o nome.",
      email: "Indica o email.",
    });
  });

  it("routes API messages about the email or phone to those fields", () => {
    const err = new ApiError(400, "Email inválido.", { message: ["Email inválido.", "Outro erro."] });
    const routed = routeApiErrors(err, ENROLLMENT_API_FIELDS, "Erro ao guardar.");
    expect(routed.fields).toEqual({ email: "Email inválido." });
    expect(routed.form).toBe("Outro erro.");
  });
});

describe("Páginas: pageContentErrors", () => {
  const page = { title: "Sobre", intro: "", seoTitle: "", seoDescription: "" };

  it("requires the title and checks the API limits", () => {
    expect(pageContentErrors(page)).toEqual({});
    expect(pageContentErrors({ ...page, title: " " })).toEqual({ title: "Indica o título da página." });
    const errors = pageContentErrors({
      title: "t".repeat(201),
      intro: "i".repeat(2001),
      seoTitle: "s".repeat(201),
      seoDescription: "d".repeat(501),
    });
    expect(Object.keys(errors)).toEqual(["title", "intro", "seoTitle", "seoDescription"]);
  });
});

describe("Assistente: assistantQuestionError", () => {
  it("matches the API limits (2 to 500 characters)", () => {
    expect(assistantQuestionError("Quem tem quotas em atraso?")).toBeNull();
    expect(assistantQuestionError("  ")).toBe("Escreve a tua pergunta.");
    expect(assistantQuestionError(" x ")).toMatch(/pelo menos 2/);
    expect(assistantQuestionError("x".repeat(ASSISTANT_QUESTION_MAX))).toBeNull();
    expect(assistantQuestionError("x".repeat(ASSISTANT_QUESTION_MAX + 1))).toMatch(/500/);
  });
});

describe("Página inicial: homeFieldErrors", () => {
  const home = { ctaPrimaryHref: "/contactos", ctaSecondaryLabel: "", ctaSecondaryHref: "" };

  it("accepts site paths and http(s) links; the secondary button is optional", () => {
    expect(homeFieldErrors(home)).toEqual({});
    expect(
      homeFieldErrors({ ...home, ctaSecondaryLabel: "Horários", ctaSecondaryHref: "https://clube.pt/h" }),
    ).toEqual({});
  });

  it("requires a safe primary link", () => {
    expect(homeFieldErrors({ ...home, ctaPrimaryHref: "" }).ctaPrimaryHref).toMatch(/botão principal/);
    for (const bad of ["javascript:alert(1)", "//evil.example", "contactos"]) {
      expect(homeFieldErrors({ ...home, ctaPrimaryHref: bad }).ctaPrimaryHref).toMatch(/Link inválido/);
    }
  });

  it("flags an unsafe secondary link, or button text without a link", () => {
    expect(homeFieldErrors({ ...home, ctaSecondaryHref: "data:x" }).ctaSecondaryHref).toMatch(
      /Link inválido/,
    );
    expect(homeFieldErrors({ ...home, ctaSecondaryLabel: "Horários" }).ctaSecondaryHref).toMatch(
      /botão secundário/,
    );
  });

  it("routes the API link messages to the link fields", () => {
    const message =
      "O link do botão secundário tem de ser um caminho do site começado por / ou um endereço http(s).";
    const err = new ApiError(400, message, { message: [message] });
    const routed = routeApiErrors(err, HOME_API_FIELDS, "Não foi possível guardar.");
    expect(routed.fields).toEqual({ ctaSecondaryHref: message });
    expect(routed.form).toBe("");
  });
});
