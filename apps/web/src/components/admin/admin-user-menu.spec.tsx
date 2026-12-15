// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let pathname = "/admin";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { AdminUserMenu, UserAvatar } from "./admin-user-menu";

afterEach(() => {
  cleanup();
  pathname = "/admin";
});

function renderMenu(onSignOut = vi.fn()) {
  const view = render(
    <div>
      <AdminUserMenu
        name="Admin VH"
        email="admin@vhteamfighters.pt"
        role="SUPER_ADMIN"
        profileHref="/admin/perfil"
        onSignOut={onSignOut}
      />
      <p>fora</p>
    </div>,
  );
  return { ...view, onSignOut, button: screen.getByRole("button", { name: /Menu da conta: Admin VH/ }) };
}

describe("AdminUserMenu", () => {
  it("shows initials, name and role on the button, without «Olá»", () => {
    const { button } = renderMenu();
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.textContent).toContain("AV");
    expect(button.textContent).toContain("Admin VH");
    expect(button.textContent).toContain("Super administrador");
    expect(screen.queryByText(/Olá/)).toBeNull();
  });

  it("opens with the account header, the items and «Terminar sessão»", () => {
    const { button, onSignOut } = renderMenu();
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("menu");
    expect(menu.textContent).toContain("admin@vhteamfighters.pt");
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["O meu perfil", "Segurança e palavra-passe", "Terminar sessão"]);
    expect(items[0].getAttribute("href")).toBe("/admin/perfil");
    expect(items[1].getAttribute("href")).toBe("/admin/perfil#palavra-passe");
    expect(document.activeElement).toBe(items[0]);
    fireEvent.click(items[2]);
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("moves with the arrows and closes with Esc, giving the focus back", () => {
    const { button } = renderMenu();
    fireEvent.keyDown(button, { key: "ArrowDown" });
    const items = screen.getAllByRole("menuitem");
    const menu = screen.getByRole("menu");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("closes on a click outside, on Tab and after navigating", () => {
    const { button, rerender } = renderMenu();
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByText("fora"));
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByRole("menu"));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Tab" });
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(button);
    pathname = "/admin/perfil";
    rerender(
      <AdminUserMenu name="Admin VH" role="SUPER_ADMIN" profileHref="/admin/perfil" onSignOut={vi.fn()} />,
    );
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("toggles with a second click and ignores other keys", () => {
    const { button } = renderMenu();
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "x" });
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(button, { key: "ArrowDown" });
    fireEvent.click(button);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("UserAvatar", () => {
  it("shows the photo when there is one, else the initials", () => {
    const { container, rerender } = render(<UserAvatar name="Admin VH" image="avatars/a.jpg" size={44} />);
    expect(container.querySelector("img")).toBeTruthy();
    rerender(<UserAvatar name="Admin VH" size={44} />);
    expect(screen.getByTestId("user-initials").textContent).toBe("AV");
  });
});
