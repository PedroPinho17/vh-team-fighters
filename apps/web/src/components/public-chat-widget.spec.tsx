// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/lib/public-chat", async () => {
  const actual = await vi.importActual<typeof import("@/lib/public-chat")>("@/lib/public-chat");
  return {
    ...actual,
    postPublicChat: vi.fn(async () => ({ ok: true as const, reply: "Temos Muay Thai." })),
  };
});

import { postPublicChat } from "@/lib/public-chat";
import { PublicChatWidget } from "./public-chat-widget";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PublicChatWidget", () => {
  it("shows starter suggestions only before the first message", async () => {
    render(<PublicChatWidget enabled locale="pt" />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));

    const suggestion = screen.getByRole("button", { name: "Que modalidades existem?" });
    expect(suggestion).toBeTruthy();
    fireEvent.click(suggestion);

    await waitFor(() => {
      expect(postPublicChat).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Que modalidades existem?" })).toBeNull();
    });
    expect(screen.getByRole("button", { name: /nova conversa/i })).toBeTruthy();
  });

  it("resets the conversation and restores suggestions", async () => {
    render(<PublicChatWidget enabled locale="pt" />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /nova conversa/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /nova conversa/i }));
    expect(screen.getByRole("button", { name: "Que modalidades existem?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /nova conversa/i })).toBeNull();
  });

  it("exposes a labelled close control with ×", () => {
    render(<PublicChatWidget enabled locale="pt" />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    const close = screen.getByRole("button", { name: /fechar chat/i });
    expect(close.textContent).toBe("×");
  });
});
