/** @vitest-environment jsdom */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AdminModal, MODAL_SIZE_CLASS, ModalActions, splitModalChildren } from "./admin-modal";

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

  it("is full screen on phones and limited to 90dvh from sm up", () => {
    render(
      <AdminModal title="Teste" onClose={() => undefined} size="xl">
        <p>Corpo</p>
      </AdminModal>,
    );
    const cls = screen.getByRole("dialog").className;
    expect(cls).toMatch(/(^|\s)h-dvh(\s|$)/);
    expect(cls).toMatch(/(^|\s)w-full(\s|$)/);
    expect(cls).toContain("sm:h-auto");
    expect(cls).toContain("sm:max-h-[min(90dvh,900px)]");
  });

  it("scrolls the body inside the dialog; ModalActions sit in a pinned footer outside the scroll", () => {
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
    expect(body.className).toContain("flex-1");
    expect(body.className).toContain("[overflow-wrap:anywhere]");
    expect(body.className).not.toMatch(/(^|\s)h-\d/);
    expect(body.querySelector("[data-modal-actions]")).toBeNull();

    const footer = document.querySelector<HTMLElement>("[data-modal-actions-bar]")!;
    expect(footer.className).toContain("shrink-0");
    expect(footer.querySelector("[data-modal-actions]")).toBeTruthy();
  });

  it("keeps chrome above the scroll body", () => {
    render(
      <AdminModal
        title="Teste"
        onClose={() => undefined}
        chrome={<p data-testid="chrome">Passos</p>}
      >
        <p>Corpo</p>
        <ModalActions>
          <button type="button">OK</button>
        </ModalActions>
      </AdminModal>,
    );
    const chrome = document.querySelector("[data-modal-chrome]");
    const body = document.querySelector("[data-modal-body]");
    expect(chrome?.textContent).toBe("Passos");
    expect(body?.contains(chrome!)).toBe(false);
  });

  it("splitModalChildren lifts ModalActions out of the body list", () => {
    const { body, actions } = splitModalChildren([
      <p key="a">A</p>,
      <ModalActions key="b">
        <button type="button">OK</button>
      </ModalActions>,
    ]);
    expect(body).toHaveLength(1);
    expect(actions).toBeTruthy();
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
      const re = /<AdminModal\b((?:=>|[^>])*)>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        if (!/\bsize=/.test(m[1])) offenders.push(`${file}: ${m[0].slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
