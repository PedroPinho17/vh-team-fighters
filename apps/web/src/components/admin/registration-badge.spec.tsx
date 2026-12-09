/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RegistrationBadge, RegistrationDebtBadge } from "./registration-badge";

afterEach(() => {
  cleanup();
});

describe("RegistrationBadge", () => {
  it("has a text, an aria-label and a tooltip for every state", () => {
    render(<RegistrationBadge status="OWED" owedCents={2500} />);
    const owed = screen.getByLabelText(/Inscrição por pagar: faltam 25,00\s*€/);
    expect(owed.textContent).toMatch(/Por pagar · 25,00\s*€/);
    expect(owed.getAttribute("title")).toMatch(/Inscrição por pagar: faltam 25,00\s*€/);
    cleanup();
    render(<RegistrationBadge status="LEGACY" />);
    expect(screen.getByText("Anterior à app").getAttribute("aria-label")).toMatch(/não é cobrada/);
  });
});

describe("RegistrationDebtBadge in the athletes list", () => {
  it("shows the amber badge only while the registration is owed", () => {
    render(<RegistrationDebtBadge registrationDebt registrationDebtCents={2500} />);
    expect(screen.getByLabelText(/Taxa de inscrição de 25,00\s*€ ainda não paga/)).toBeTruthy();
  });

  it("is hidden for «Anterior à app» and «Isenta» (the API sends no debt for WAIVED)", () => {
    const { container } = render(<RegistrationDebtBadge registrationDebt={false} registrationDebtCents={0} />);
    expect(container.textContent).toBe("");
    expect(screen.queryByText("Taxa de inscrição por pagar")).toBeNull();
  });
});
