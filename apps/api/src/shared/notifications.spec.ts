import { describe, expect, it } from "vitest";
import {
  NOTIFICATION_TEMPLATES,
  notificationTemplate,
  perAthleteVariablesIn,
  periodLabelPt,
  periodsLabelPt,
  renderNotificationTemplate,
  templateVariables,
  toE164,
  unknownVariablesIn,
  waMeLink,
  waMeShareLink,
} from "@vh/shared";

const vars = {
  nome: "Ana Silva",
  valor_em_falta: "35,00 €",
  periodo: "dezembro de 2026",
  vencimento: "08/12/2026",
  clube: "VH Team Fighters",
  instrucoes: "",
};

describe("renderNotificationTemplate", () => {
  it("replaces every known variable, repeated ones too", () => {
    expect(renderNotificationTemplate("Olá {nome}, {nome}! {valor_em_falta} de {periodo} até {vencimento}. {clube}", vars)).toBe(
      "Olá Ana Silva, Ana Silva! 35,00 € de dezembro de 2026 até 08/12/2026. VH Team Fighters",
    );
  });

  it("keeps unknown or missing variables as typed", () => {
    expect(renderNotificationTemplate("Olá {nome} {apelido}", { clube: "X" })).toBe("Olá {nome} {apelido}");
  });

  it("renders the payment templates without leftovers", () => {
    for (const t of NOTIFICATION_TEMPLATES.filter((x) => x.payment)) {
      expect(renderNotificationTemplate(t.body, vars)).not.toMatch(/\{[a-z_]+\}/);
      expect(renderNotificationTemplate(t.subject, vars)).toContain("VH Team Fighters");
    }
  });
});

describe("variables", () => {
  it("lists variables once, in order", () => {
    expect(templateVariables("{clube} {nome} {clube} {x_y}")).toEqual(["clube", "nome", "x_y"]);
  });

  it("finds per-athlete variables (forbidden in the group)", () => {
    expect(perAthleteVariablesIn("Treino amanhã. {clube}")).toEqual([]);
    expect(perAthleteVariablesIn("Olá {nome}", null, "Deve {valor_em_falta}")).toEqual(["nome", "valor_em_falta"]);
    expect(perAthleteVariablesIn("{periodo} {vencimento}")).toEqual(["periodo", "vencimento"]);
  });

  it("flags unknown variables", () => {
    expect(unknownVariablesIn("Olá {nom} {clube}")).toEqual(["nom"]);
  });

  it("knows the three templates; only «Aviso geral» has no per-athlete data", () => {
    expect(NOTIFICATION_TEMPLATES.map((t) => t.key)).toEqual(["payment_reminder", "payment_overdue", "general"]);
    expect(notificationTemplate("general")?.label).toBe("Aviso geral");
    expect(notificationTemplate("nope")).toBeUndefined();
    const general = notificationTemplate("general")!;
    expect(perAthleteVariablesIn(general.subject, general.body)).toEqual([]);
  });
});

describe("periods", () => {
  it("formats months, years and special periods in pt-PT", () => {
    expect(periodLabelPt("2026-12")).toBe("dezembro de 2026");
    expect(periodLabelPt("2026-03")).toBe("março de 2026");
    expect(periodLabelPt("2026")).toBe("2026");
    expect(periodLabelPt("INSCRICAO")).toBe("inscrição");
    expect(periodLabelPt("AVULSA-abc")).toBe("cobrança avulsa");
    expect(periodLabelPt("2026-13")).toBe("2026-13");
  });

  it("joins several periods naturally", () => {
    expect(periodsLabelPt([])).toBe("");
    expect(periodsLabelPt(["2026-12", "2026-11", "2026-12"])).toBe("novembro de 2026 e dezembro de 2026");
    expect(periodsLabelPt(["2026-10", "2026-11", "2026-12"])).toBe(
      "outubro de 2026, novembro de 2026 e dezembro de 2026",
    );
  });
});

describe("phones and wa.me links", () => {
  it("normalises to E.164 with Portugal as default", () => {
    expect(toE164("912 345 678")).toBe("+351912345678");
    expect(toE164("+351 912 345 678")).toBe("+351912345678");
    expect(toE164("00351912345678")).toBe("+351912345678");
    expect(toE164("+44 7700 900123")).toBe("+447700900123");
  });

  it("invalid phones count as no phone", () => {
    expect(toE164(null)).toBeNull();
    expect(toE164("")).toBeNull();
    expect(toE164("12345")).toBeNull();
    expect(toE164("0912345678")).toBeNull();
    expect(toE164("abc")).toBeNull();
  });

  it("builds individual links with digits only and the text encoded", () => {
    expect(waMeLink("+351912345678", "Olá Ana & cª\nlinha 2")).toBe(
      "https://wa.me/351912345678?text=Ol%C3%A1%20Ana%20%26%20c%C2%AA%0Alinha%202",
    );
  });

  it("builds a share link without a number (the admin picks the group)", () => {
    expect(waMeShareLink("Treino cancelado")).toBe("https://wa.me/?text=Treino%20cancelado");
  });
});
