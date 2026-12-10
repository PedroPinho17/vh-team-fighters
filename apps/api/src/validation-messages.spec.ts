import { describe, expect, it } from "vitest";
import { mapValidationMessage } from "./validation-messages";

describe("mapValidationMessage", () => {
  it("maps common class-validator English to pt-PT", () => {
    expect(mapValidationMessage("Validation failed (uuid is expected)")).toBe("Identificador inválido.");
    expect(mapValidationMessage("memberId must be a UUID")).toBe("Identificador inválido.");
    expect(mapValidationMessage("daysBeforeDue must be an integer number")).toBe(
      "Indique um número inteiro.",
    );
  });

  it("keeps already-translated messages", () => {
    expect(mapValidationMessage("Período inválido.")).toBe("Período inválido.");
  });
});