import { describe, expect, it, vi } from "vitest";
import {
  beginSubmit,
  focusFirstInvalidField,
  normalizeTextInput,
  parseApiValidationMessages,
} from "./form-ux";

describe("normalizeTextInput", () => {
  it("trims text and lowercases emails", () => {
    expect(normalizeTextInput("  Ana  ")).toBe("Ana");
    expect(normalizeTextInput("  Admin@Example.COM ", "email")).toBe("admin@example.com");
  });
});

describe("focusFirstInvalidField", () => {
  it("focuses the first aria-invalid control", () => {
    const focus = vi.fn();
    const root = {
      querySelectorAll: () => [
        { type: "hidden", focus: vi.fn() },
        { focus },
      ],
    } as unknown as ParentNode;
    expect(focusFirstInvalidField(root)).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("returns null when there is no root or no invalid field", () => {
    expect(focusFirstInvalidField(null)).toBeNull();
    const empty = { querySelectorAll: () => [] } as unknown as ParentNode;
    expect(focusFirstInvalidField(empty)).toBeNull();
  });
});

describe("parseApiValidationMessages", () => {
  it("maps known field names and keeps leftovers as form error", () => {
    const result = parseApiValidationMessages(
      ["email já existe", "nome obrigatório", "outro erro"],
      ["email", "name"],
    );
    expect(result.fields.email).toMatch(/email/i);
    expect(result.form).toMatch(/outro erro/);
  });
});

describe("beginSubmit", () => {
  it("guards against double submit", () => {
    const setBusy = vi.fn();
    expect(beginSubmit(true, setBusy)).toBe(false);
    expect(setBusy).not.toHaveBeenCalled();
    expect(beginSubmit(false, setBusy)).toBe(true);
    expect(setBusy).toHaveBeenCalledWith(true);
  });
});
