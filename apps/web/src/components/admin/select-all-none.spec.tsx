// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_PLAIN_PT_RULES } from "@/lib/admin-plain-pt.spec";
import { SelectAllNone } from "./select-all-none";

afterEach(cleanup);

describe("SelectAllNone", () => {
  it("renders two type=button buttons in a labelled group and calls the right handler", () => {
    const onSelectAll = vi.fn();
    const onSelectNone = vi.fn();
    render(<SelectAllNone noun="modalidades" onSelectAll={onSelectAll} onSelectNone={onSelectNone} />);
    expect(screen.getByRole("group", { name: "Atalhos para modalidades" })).toBeTruthy();
    const all = screen.getByRole("button", { name: "Selecionar todas" });
    const none = screen.getByRole("button", { name: "Nenhuma" });
    expect(all.getAttribute("type")).toBe("button");
    expect(none.getAttribute("type")).toBe("button");
    fireEvent.click(all);
    fireEvent.click(none);
    expect(onSelectAll).toHaveBeenCalledTimes(1);
    expect(onSelectNone).toHaveBeenCalledTimes(1);
  });

  it("never submits a surrounding form", () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <SelectAllNone noun="modalidades" onSelectAll={() => undefined} onSelectNone={() => undefined} />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Selecionar todas" }));
    fireEvent.click(screen.getByRole("button", { name: "Nenhuma" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("disables each button when it would change nothing", () => {
    const { rerender } = render(
      <SelectAllNone noun="modalidades" allSelected noneSelected={false} onSelectAll={vi.fn()} onSelectNone={vi.fn()} />,
    );
    expect((screen.getByRole("button", { name: "Selecionar todas" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Nenhuma" }) as HTMLButtonElement).disabled).toBe(false);
    rerender(
      <SelectAllNone noun="modalidades" allSelected={false} noneSelected onSelectAll={vi.fn()} onSelectNone={vi.fn()} />,
    );
    expect((screen.getByRole("button", { name: "Selecionar todas" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Nenhuma" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("uses the masculine wording for groups like athletes", () => {
    render(<SelectAllNone noun="atletas" gender="m" onSelectAll={vi.fn()} onSelectNone={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Selecionar todos" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nenhum" })).toBeTruthy();
  });

  it("its copy passes the admin-plain-pt rules", () => {
    const source = readFileSync(join(process.cwd(), "src/components/admin/select-all-none.tsx"), "utf8");
    const hits = ADMIN_PLAIN_PT_RULES.filter((rule) => {
      rule.re.lastIndex = 0;
      return rule.re.test(source);
    }).map((rule) => rule.name);
    expect(hits).toEqual([]);
  });
});