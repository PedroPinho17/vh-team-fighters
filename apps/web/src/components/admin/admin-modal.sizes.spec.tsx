/** @vitest-environment jsdom */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AdminModal, MODAL_SIZE_CLASS, ModalActions } from "./admin-modal";

afterEach(() => cleanup());

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx$/.test(name) && !/\.spec\.tsx$/.test(name) ? [full] : [];
  });
}

describe("AdminModal sizes", () => {
  it.each([
    ["sm", "sm:max-w-[420px]"],
    ["md", "sm:max-w-[560px]"],
    ["lg", "sm:max-w-[720px]"],
    ["xl", "sm:max-w-[920px]"],
  ] as const)("size %s caps the width at %s from the sm breakpoint", (size, cls) => {
    render(
      <AdminModal title="Teste" onClose={() => undefined} size={size}>
        <p>Corpo</p>
      </AdminModal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Teste" });
    expect(dialog.className).toContain(cls);
    expect(dialog.getAttribute("data-size")).toBe(size);
    expect(MODAL_SIZE_CLASS[size]).toBe(cls);
  });

  it("defaults to md", () => {
    render(
      <AdminModal title="Teste" onClose={() => undefined}>
        <p>Corpo</p>
      </AdminModal>,
    );
    expect(screen.getByRole("dialog").getAttribute("data-size")).toBe("md");
  });

  it("is full screen on phones and limited to 85% of the height from sm up", () => {
    render(
      <AdminModal title="Teste" onClose={() => undefined} size="xl">
        <p>Corpo</p>
      </AdminModal>,
    );
    const cls = screen.getByRole("dialog").className;
    // Phones: full width and full dynamic viewport height (a sheet).
    expect(cls).toMatch(/(^|\s)h-dvh(\s|$)/);
    expect(cls).toMatch(/(^|\s)w-full(\s|$)/);
    // From sm: auto height, capped.
    expect(cls).toContain("sm:h-auto");
    expect(cls).toContain("sm:max-h-[85dvh]");
  });

  it("scrolls the body inside the dialog, never with a fixed height, and wraps long words", () => {
    render(
      <AdminModal title="Teste" onClose={() => undefined}>
        <p>{"x".repeat(400)}</p>
        <ModalActions>
          <button type="button">OK</button>
        </ModalActions>
      </AdminModal>,
    );
    const body = document.querySelector<HTMLElement>("[data-modal-body]")!;
    expect(body.className).toContain("overflow-y-auto");
    expect(body.className).toContain("min-h-0");
    expect(body.className).toContain("[overflow-wrap:anywhere]");
    expect(body.className).not.toMatch(/(^|\s)h-\d/);
    expect(body.className).toContain("pb-safe");
    // Footer stays pinned at the bottom of the scroll area.
    const actions = document.querySelector<HTMLElement>("[data-modal-actions]")!;
    expect(actions.className).toContain("sticky");
    expect(actions.className).toContain("bottom-0");
  });

  it("links the description through aria-describedby", () => {
    render(
      <AdminModal title="Confirmar" description="Nada é enviado sem confirmação." onClose={() => undefined}>
        <p>Corpo</p>
      </AdminModal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Confirmar" });
    const describedBy = dialog.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)?.textContent).toBe("Nada é enviado sem confirmação.");
  });

  it("has no aria-describedby without a description", () => {
    render(
      <AdminModal title="Teste" onClose={() => undefined}>
        <p>Corpo</p>
      </AdminModal>,
    );
    expect(screen.getByRole("dialog").hasAttribute("aria-describedby")).toBe(false);
  });

  it("every AdminModal in the app picks a size explicitly", () => {
    const root = join(process.cwd(), "src");
    const offenders: string[] = [];
    for (const file of sourceFiles(root)) {
      const text = readFileSync(file, "utf8");
      // Props of each opening tag: up to the first ">" that is not part of an arrow "=>".
      const re = /<AdminModal\b((?:=>|[^>])*)>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        if (!/\bsize=/.test(m[1])) offenders.push(`${file}: ${m[0].slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
