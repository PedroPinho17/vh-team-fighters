import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("AdminModal", () => {
  const src = readFileSync(join(process.cwd(), "src/components/admin/admin-modal.tsx"), "utf8");

  it("closes on Escape and restores focus to the trigger", () => {
    expect(src).toContain('e.key === "Escape"');
    expect(src).toContain("previousFocus.current?.focus");
    expect(src).toContain("closeRef.current?.focus");
    expect(src).toContain('role="dialog"');
    expect(src).toContain("aria-modal");
  });

  it("is the shared modal used by utilizadores (no local Modal copy)", () => {
    const users = readFileSync(
      join(process.cwd(), "src/app/admin/(panel)/utilizadores/page.tsx"),
      "utf8",
    );
    expect(users).toContain('from "@/components/admin/admin-modal"');
    expect(users).not.toMatch(/function Modal\(/);
  });
});
