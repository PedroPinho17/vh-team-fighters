// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HomeFeaturedToggle } from "./home-featured-toggle";

afterEach(cleanup);

describe("HomeFeaturedToggle", () => {
  it("is a toggle button named after the item, reflecting its state", () => {
    render(<HomeFeaturedToggle name="Boxe" featured onToggle={vi.fn()} />);
    const button = screen.getByRole("button", { name: "Mostrar Boxe na página inicial" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("type")).toBe("button");
    expect(button.className).toContain("h-11");
  });

  it("asks for the opposite state on click", () => {
    const onToggle = vi.fn();
    render(<HomeFeaturedToggle name="Boxe" featured={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("explains why it is disabled", () => {
    const onToggle = vi.fn();
    render(
      <HomeFeaturedToggle
        name="Boxe"
        featured={false}
        disabled
        disabledReason="Altera no formulário acima e guarda."
        onToggle={onToggle}
      />,
    );
    const button = screen.getByRole("button") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toBe("Altera no formulário acima e guarda.");
    fireEvent.click(button);
    expect(onToggle).not.toHaveBeenCalled();
  });
});
