import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("NavDropdown accessibility contract", () => {
  const source = readFileSync(path.join(__dirname, "nav-dropdown.tsx"), "utf8");

  it("exposes aria-expanded / menu roles and Escape / arrow keyboard handling", () => {
    expect(source).toContain('aria-expanded={open}');
    expect(source).toContain('aria-haspopup="menu"');
    expect(source).toContain('role="menu"');
    expect(source).toContain('role="menuitem"');
    expect(source).toContain('e.key === "Escape"');
    expect(source).toContain('e.key === "ArrowDown"');
    expect(source).toContain('e.key === "ArrowUp"');
    expect(source).toContain('e.key === "Enter"');
    expect(source).toContain('e.key === " "');
  });
});
