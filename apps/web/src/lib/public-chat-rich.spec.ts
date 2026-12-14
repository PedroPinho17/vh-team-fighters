import { describe, expect, it } from "vitest";
import {
  groupModalities,
  isModalityOnlyItem,
  isTrialTopic,
  mentionedModalities,
  safeChatHref,
  type ChatModality,
} from "./public-chat-rich";

const MODALITIES: ChatModality[] = [
  { slug: "kickboxing", name: "Kickboxing", category: "MARTIAL_ARTS" },
  { slug: "boxe", name: "Boxe", category: "MARTIAL_ARTS" },
  { slug: "musculacao", name: "Musculação", category: "FITNESS" },
  { slug: "cycling", name: "Cycling", category: "FITNESS" },
  { slug: "yoga", name: "Yoga", category: null },
];

describe("mentionedModalities", () => {
  it("finds whole names, ignoring case and accents, in the club's order", () => {
    const found = mentionedModalities("Temos **musculacao**, boxe e KICKBOXING.", MODALITIES);
    expect(found.map((m) => m.slug)).toEqual(["kickboxing", "boxe", "musculacao"]);
  });

  it("needs at least two names and does not match inside other words", () => {
    expect(mentionedModalities("O Boxe é às 19h.", MODALITIES)).toEqual([]);
    expect(mentionedModalities("Kickboxing e boxers", MODALITIES).map((m) => m.slug)).toEqual([]);
  });
});

describe("groupModalities", () => {
  it("groups by category in the given order, the rest last", () => {
    const groups = groupModalities(
      [MODALITIES[4], MODALITIES[2], MODALITIES[0]],
      ["MARTIAL_ARTS", "FITNESS"],
      { MARTIAL_ARTS: "Artes marciais", FITNESS: "Fitness" },
      "Outras",
    );
    expect(groups.map((g) => [g.label, g.items.map((m) => m.slug)])).toEqual([
      ["Artes marciais", ["kickboxing"]],
      ["Fitness", ["musculacao"]],
      ["Outras", ["yoga"]],
    ]);
  });
});

describe("isModalityOnlyItem", () => {
  it("is true for a list item that only names a modality", () => {
    expect(isModalityOnlyItem("**Boxe**", MODALITIES)).toBe(true);
    expect(isModalityOnlyItem("Musculação - sala livre", MODALITIES)).toBe(true);
    expect(isModalityOnlyItem("Cycling (40 min)", MODALITIES)).toBe(true);
    expect(isModalityOnlyItem("Primeira aula grátis", MODALITIES)).toBe(false);
  });
});

describe("isTrialTopic", () => {
  it("recognises schedule, modality and price questions in the 4 languages", () => {
    expect(isTrialTopic("Quanto custa?", "")).toBe(true);
    expect(isTrialTopic("Que treinos há hoje?", "")).toBe(true);
    expect(isTrialTopic("What's the schedule?", "")).toBe(true);
    expect(isTrialTopic("¿Cuánto cuesta?", "")).toBe(true);
    expect(isTrialTopic("Quels sont les horaires ?", "")).toBe(true);
    expect(isTrialTopic("Onde fica o ginásio?", "Na Rua X, 10.")).toBe(false);
  });
});

describe("safeChatHref", () => {
  it("allows site paths, https, mailto and tel only", () => {
    expect(safeChatHref("/horarios")).toBe("/horarios");
    expect(safeChatHref("https://wa.me/351900000000")).toBe("https://wa.me/351900000000");
    expect(safeChatHref("mailto:geral@clube.pt")).toBe("mailto:geral@clube.pt");
    expect(safeChatHref("//evil.example")).toBeNull();
    expect(safeChatHref("javascript:alert(1)")).toBeNull();
    expect(safeChatHref("http://insecure.example")).toBeNull();
    expect(safeChatHref("data:text/html,<b>")).toBeNull();
  });
});
