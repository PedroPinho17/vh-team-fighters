/** @vitest-environment jsdom */

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { FieldError } from "@/components/ui/field";
import { ApiError } from "@/lib/admin-api";
import { apiErrorMessages, fieldA11y, routeApiErrors, useFieldErrors } from "./use-field-errors";

describe("fieldA11y", () => {
  it("marks the field invalid and points at the error first, then the hints", () => {
    expect(fieldA11y({ email: "Email inválido." }, "email", "u-email-err", "u-email-hint")).toEqual({
      "aria-invalid": true,
      "aria-describedby": "u-email-err u-email-hint",
    });
  });

  it("keeps only the hints when the field is valid", () => {
    expect(fieldA11y({}, "email", "u-email-err", "u-email-hint", null, false)).toEqual({
      "aria-invalid": undefined,
      "aria-describedby": "u-email-hint",
    });
    expect(fieldA11y({}, "name", "u-name-err")).toEqual({
      "aria-invalid": undefined,
      "aria-describedby": undefined,
    });
  });
});

describe("routeApiErrors", () => {
  const rules = [
    ["email", /email/i],
    ["role", /função|papel|presidente/i],
  ] as const;

  it("sends each Nest message to its field and the rest to the form", () => {
    const err = new ApiError(400, "x", {
      message: ["Já existe um utilizador com este email.", "Nome demasiado longo."],
    });
    expect(routeApiErrors(err, rules, "Falhou.")).toEqual({
      fields: { email: "Já existe um utilizador com este email." },
      form: "Nome demasiado longo.",
    });
  });

  it("a single string message can be a field error", () => {
    const err = new ApiError(409, "Já existe um Presidente (Rui).", {
      message: "Já existe um Presidente (Rui). Altere primeiro a função dessa pessoa.",
    });
    expect(routeApiErrors(err, rules, "Falhou.").fields.role).toMatch(/Presidente/);
  });

  it("unmatched errors keep the prepared message; no message uses the fallback", () => {
    expect(routeApiErrors(new ApiError(500, "Erro no servidor.", null), rules, "Falhou.")).toEqual({
      fields: {},
      form: "Erro no servidor.",
    });
    expect(routeApiErrors(new Error(""), rules, "Falhou.")).toEqual({ fields: {}, form: "Falhou." });
    expect(apiErrorMessages("nope")).toEqual([]);
  });
});

function Demo() {
  const ref = useRef<HTMLFormElement>(null);
  const fe = useFieldErrors("demo");
  return (
    <form ref={ref}>
      <input aria-label="Nome" {...fe.field("name")} />
      <FieldError id={fe.errorId("name")}>{fe.errors.name}</FieldError>
      <input aria-label="Email" {...fe.field("email", "demo-email-hint")} onChange={() => fe.clear("email")} />
      <p id="demo-email-hint">Usado para entrar.</p>
      <FieldError id={fe.errorId("email")}>{fe.errors.email}</FieldError>
      <button type="button" onClick={() => fe.show({ email: "Email inválido." }, ref.current)}>
        Validar
      </button>
      <button type="button" onClick={() => fe.clear("email")}>
        Limpar
      </button>
    </form>
  );
}

describe("useFieldErrors", () => {
  afterEach(cleanup);

  it("shows the error under the field, marks it invalid and focuses it", async () => {
    render(<Demo />);
    const email = screen.getByLabelText("Email");
    expect(email.getAttribute("aria-invalid")).toBeNull();
    act(() => screen.getByText("Validar").click());
    expect(screen.getByRole("alert").textContent).toBe("Email inválido.");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(email.getAttribute("aria-describedby")).toBe("demo-email-err demo-email-hint");
    expect(screen.getByLabelText("Nome").getAttribute("aria-invalid")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(email));
  });

  it("clear removes only that field's error", () => {
    render(<Demo />);
    act(() => screen.getByText("Validar").click());
    act(() => screen.getByText("Limpar").click());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Email").getAttribute("aria-describedby")).toBe("demo-email-hint");
  });
});
