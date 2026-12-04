import { describe, expect, it } from "vitest";
import { needsMarkupProtection, protectMarkup, restoreMarkup } from "./deepl-markup";

describe("DeepL markup protection", () => {
  it("leaves plain sentences on the simple path", () => {
    expect(needsMarkupProtection("Treina connosco em Lobão.")).toBe(false);
    expect(needsMarkupProtection("Marca a tua aula experimental")).toBe(false);
  });

  it("shields markdown link targets, URLs, emails, code, HTML and prices", () => {
    const source =
      "Vê os [horários](/horarios \"Horários\") ou escreve para geral@vhteamfighters.pt. " +
      "Mensalidade 35 € (ou €30,50). Usa `npm start`, <b>já</b> em https://vh.pt/inscricao & mais.";
    const { xml, tokens } = protectMarkup(source);
    expect(tokens).toEqual([
      '](/horarios "Horários")',
      "geral@vhteamfighters.pt",
      "35 €",
      "€30,50",
      "`npm start`",
      "<b>",
      "</b>",
      "https://vh.pt/inscricao",
    ]);
    expect(xml).not.toMatch(/horarios|vhteamfighters|35 €|npm|https/);
    expect(xml).toContain("&amp; mais");
    // The closing "]" travels with the shielded link target.
    expect(xml).toContain('[horários<x i="0"/>');
  });

  it("round-trips a translation and keeps every shielded token verbatim", () => {
    const source = "Lê a [política](/privacidade) e paga 35 € por mês & obrigado.";
    const { xml, tokens } = protectMarkup(source);
    // What DeepL returns for fr (placeholders kept, text translated, XML escaped).
    const fromDeepl = xml
      .replace("Lê a", "Lis la")
      .replace("política", "politique")
      .replace("e paga", "et paie")
      .replace("por mês &amp; obrigado", "par mois &amp; merci");
    expect(restoreMarkup(fromDeepl, tokens)).toBe(
      "Lis la [politique](/privacidade) et paie 35 € par mois & merci.",
    );
  });

  it("accepts reordered placeholders but rejects missing, duplicated or invented ones", () => {
    const { tokens } = protectMarkup("A https://a.pt e B https://b.pt");
    expect(restoreMarkup('B <x i="1"/> et A <x i="0"/>', tokens)).toBe("B https://b.pt et A https://a.pt");
    expect(restoreMarkup('A <x i="0"/>', tokens)).toBeNull();
    expect(restoreMarkup('A <x i="0"/> <x i="0"/>', tokens)).toBeNull();
    expect(restoreMarkup('A <x i="0"/> <x i="1"/> <x i="2"/>', tokens)).toBeNull();
  });

  it("keeps fenced code blocks and reference links whole", () => {
    const source = "Exemplo:\n```\nconst a = 1 < 2;\n```\n[site]: https://vh.pt\nFim";
    const { xml, tokens } = protectMarkup(source);
    expect(tokens[0]).toBe("```\nconst a = 1 < 2;\n```");
    expect(tokens[1]).toBe("[site]: https://vh.pt");
    expect(restoreMarkup(xml, tokens)).toBe(source);
  });
});
