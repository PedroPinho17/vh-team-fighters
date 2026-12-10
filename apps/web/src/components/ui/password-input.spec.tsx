import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "./password-input";

describe("PasswordInput", () => {
  it("renders a password field with an accessible show/hide control", () => {
    const html = renderToStaticMarkup(
      <PasswordInput id="pwd" name="password" autoComplete="current-password" />,
    );
    expect(html).toContain('type="password"');
    expect(html).toMatch(/autoComplete="current-password"|autocomplete="current-password"/);
    expect(html).toContain('aria-label="Mostrar palavra-passe"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('type="button"');
  });

  it("keeps toggle as type=button so Enter still submits the form", () => {
    const src = readFileSync(join(process.cwd(), "src/components/ui/password-input.tsx"), "utf8");
    expect(src).toContain('type="button"');
    expect(src).toContain("Esconder palavra-passe");
    expect(src).toContain("Caps Lock está ativo");
    expect(src).toContain("getModifierState");
    expect(src).toContain("setSelectionRange");
    expect(src).toContain("hideSignal");
  });

  it("is used on login, change-password and profile forms", () => {
    const login = readFileSync(join(process.cwd(), "src/components/login-form.tsx"), "utf8");
    const change = readFileSync(
      join(process.cwd(), "src/app/admin/change-password/page.tsx"),
      "utf8",
    );
    const perfil = readFileSync(join(process.cwd(), "src/app/admin/(panel)/perfil/page.tsx"), "utf8");
    expect(login).toContain("PasswordInput");
    expect(login).toContain("Esqueci-me da palavra-passe");
    expect(change).toContain("PasswordInput");
    expect(perfil).toContain("PasswordInput");
  });
});
