/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useSession = vi.hoisted(() => vi.fn());
const adminFetch = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession },
}));
vi.mock("@/lib/admin-api", () => ({ adminFetch }));

const baseView = {
  id: "club",
  enabled: false,
  host: null,
  port: 587,
  secure: false,
  username: null,
  fromName: null,
  fromAddress: null,
  passwordSet: false,
  passwordUnreadable: false,
  updatedAt: null,
  unsafeProductionSmtp: false,
  effectiveSource: "env" as const,
};

describe("Admin Email de envio", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    adminFetch.mockReset();
    useSession.mockReset();
  });

  it("blocks non-super-admin roles", async () => {
    useSession.mockReturnValue({
      data: { user: { id: "a1", role: "ADMIN", email: "admin@vh.pt" } },
      isPending: false,
    });
    const { default: Page } = await import("./page");
    render(<Page />);
    expect(screen.getByTestId("smtp-forbidden")).toBeTruthy();
    expect(screen.queryByTestId("smtp-settings-form")).toBeNull();
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it("loads the form for Super Admin and can send a test", async () => {
    useSession.mockReturnValue({
      data: { user: { id: "sa1", role: "SUPER_ADMIN", email: "sa@vh.pt" } },
      isPending: false,
    });
    adminFetch
      .mockResolvedValueOnce(baseView)
      .mockResolvedValueOnce({ ok: true, message: "Email de teste enviado." });
    const { default: Page } = await import("./page");
    render(<Page />);
    await waitFor(() => expect(screen.getByTestId("smtp-settings-form")).toBeTruthy());
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/smtp-settings");

    await userEvent.click(screen.getByTestId("smtp-test-button"));
    await waitFor(() =>
      expect(screen.getByTestId("smtp-test-result").textContent).toMatch(/teste enviado/i),
    );
  });

  it("shows the unread password warning", async () => {
    useSession.mockReturnValue({
      data: { user: { id: "sa1", role: "SUPER_ADMIN", email: "sa@vh.pt" } },
      isPending: false,
    });
    adminFetch.mockResolvedValue({
      ...baseView,
      passwordSet: true,
      passwordUnreadable: true,
    });
    const { default: Page } = await import("./page");
    render(<Page />);
    await waitFor(() => expect(screen.getByTestId("smtp-password-unreadable")).toBeTruthy());
    expect(screen.getByTestId("smtp-password-unreadable").textContent).toMatch(
      /não pode ser lida/i,
    );
  });
});
