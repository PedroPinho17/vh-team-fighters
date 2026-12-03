import { describe, expect, it } from "vitest";
import {
  apiErrorMessage,
  formatCentsAsEuros,
  isSafeHref,
  normalizeInstagram,
  normalizeWhatsapp,
  parseEurosToCents,
  parseNonNegativeInt,
  SLUG_PATTERN,
  slugify,
} from "@vh/shared";
import { SLUG_PATTERN as API_SLUG_PATTERN } from "../modalities/modalities.dto";

describe("parseEurosToCents", () => {
  it.each([
    ["250", 25000],
    ["250,00", 25000],
    ["250,5", 25050],
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["1234.56", 123456],
    ["1 234,56", 123456],
    ["€ 12,30", 1230],
    ["1.234", 123400],
    ["1.234.567,89", 123456789],
    ["1,234.56", 123456],
    ["0,01", 1],
    ["21474836,47", 2147483647],
  ])("%j → %i cents", (input, cents) => {
    expect(parseEurosToCents(input)).toEqual({ ok: true, value: cents });
  });

  it("empty input clears the amount (null)", () => {
    expect(parseEurosToCents("")).toEqual({ ok: true, value: null });
    expect(parseEurosToCents("   ")).toEqual({ ok: true, value: null });
  });

  it.each(["-5", "abc", "12,345", "1,2,3", "12.5.0", "1e3", "21474836,48", "12,3x"])(
    "rejects %j instead of silently clearing",
    (input) => {
      expect(parseEurosToCents(input)).toEqual({ ok: false });
    },
  );

  it("round-trips with formatCentsAsEuros", () => {
    for (const cents of [0, 1, 99, 100, 123456, 2147483647]) {
      expect(parseEurosToCents(formatCentsAsEuros(cents))).toEqual({ ok: true, value: cents });
    }
    expect(formatCentsAsEuros(null)).toBe("");
  });
});

describe("parseNonNegativeInt", () => {
  it("accepts whole numbers and treats empty as 0", () => {
    expect(parseNonNegativeInt("3")).toEqual({ ok: true, value: 3 });
    expect(parseNonNegativeInt(" ")).toEqual({ ok: true, value: 0 });
  });

  it.each(["1.5", "-1", "abc", "2147483648"])("rejects %j", (input) => {
    expect(parseNonNegativeInt(input)).toEqual({ ok: false });
  });
});

describe("slugify", () => {
  it.each([
    ["Muay Thai", "muay-thai"],
    ["Defesa Pessoal — Avançado", "defesa-pessoal-avancado"],
    ["  K1 / Full-Contact  ", "k1-full-contact"],
    ["Ação & Reação!!", "acao-reacao"],
  ])("%j → %j (valid for the API)", (name, slug) => {
    expect(slugify(name)).toBe(slug);
    expect(API_SLUG_PATTERN.test(slugify(name))).toBe(true);
  });

  it("uses the same pattern as the API DTO", () => {
    expect(SLUG_PATTERN.source).toBe(API_SLUG_PATTERN.source);
  });
});

describe("normalizeInstagram / normalizeWhatsapp", () => {
  it.each([
    ["@associacao_vhteamfighters", "https://www.instagram.com/associacao_vhteamfighters"],
    ["vh.team", "https://www.instagram.com/vh.team"],
    ["instagram.com/vhteam", "https://www.instagram.com/vhteam"],
    ["https://www.instagram.com/vhteam", "https://www.instagram.com/vhteam"],
    ["", null],
  ])("instagram %j → %j", (input, out) => {
    expect(normalizeInstagram(input)).toBe(out);
  });

  it.each([
    ["351912345678", "https://wa.me/351912345678"],
    ["+351 912 345 678", "https://wa.me/351912345678"],
    ["(351) 912-345-678", "https://wa.me/351912345678"],
    ["https://wa.me/351912345678", "https://wa.me/351912345678"],
    ["", null],
  ])("whatsapp %j → %j", (input, out) => {
    expect(normalizeWhatsapp(input)).toBe(out);
  });

  it("leaves unrecognisable input unchanged so the API rejects it", () => {
    expect(normalizeWhatsapp("liga-me")).toBe("liga-me");
    expect(normalizeInstagram("javascript:alert(1)")).toBe("javascript:alert(1)");
  });
});

describe("isSafeHref", () => {
  it.each(["/", "/eventos", "/a?b=1#c", "https://loja.example.pt", "http://localhost:3000/x"])(
    "accepts %j",
    (href) => expect(isSafeHref(href)).toBe(true),
  );

  it.each([
    "javascript:alert(1)",
    "data:text/html,hi",
    "//evil.example",
    "mailto:a@b.pt",
    "eventos",
    "/a b",
    '/a"b',
    "",
    null,
  ])("rejects %j", (href) => expect(isSafeHref(href)).toBe(false));
});

describe("apiErrorMessage", () => {
  it("uses Nest's message (string or joined array)", () => {
    expect(apiErrorMessage(409, '{"statusCode":409,"message":"Slug já existe."}')).toBe(
      "Slug já existe.",
    );
    expect(
      apiErrorMessage(400, '{"message":["logoUrl inválido.","tier inválido."],"error":"Bad Request"}'),
    ).toBe("logoUrl inválido. tier inválido.");
  });

  it("falls back to a pt-PT message per status for non-JSON bodies", () => {
    expect(apiErrorMessage(403, "Forbidden")).toBe("Sem permissão para esta ação.");
    expect(apiErrorMessage(404, "")).toBe("Não encontrado.");
    expect(apiErrorMessage(502, "<html>Bad gateway</html>")).toBe(
      "Erro no servidor. Tenta novamente.",
    );
  });
});
