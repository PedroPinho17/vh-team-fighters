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
import { t } from "@/lib/i18n";
import { publicChatCopy } from "@/lib/public-ui-labels";
import { PublicChatWidget } from "./public-chat-widget";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PublicChatWidget", () => {
  it("shows starter suggestions only before the first message", async () => {
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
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
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /nova conversa/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /nova conversa/i }));
    expect(screen.getByRole("button", { name: "Que modalidades existem?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /nova conversa/i })).toBeNull();
  });

  it("shows a friendly alert with «Tentar outra vez» and resends the same question without duplicating it", async () => {
    const mocked = vi.mocked(postPublicChat);
    mocked.mockResolvedValueOnce({
      ok: false,
      status: 502,
      message: "x",
      kind: "generic",
      retryable: true,
    });
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "Quanto custa kickboxing?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Não consegui responder agora. Tenta outra vez daqui a pouco.");
    expect(screen.getAllByText("Quanto custa kickboxing?")).toHaveLength(1);

    mocked.mockResolvedValueOnce({ ok: true, reply: "O plano **Striking** custa 35,00 €." });
    fireEvent.click(screen.getByRole("button", { name: "Tentar outra vez" }));

    await screen.findByText("Striking");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByText("Quanto custa kickboxing?")).toHaveLength(1);
    expect(mocked).toHaveBeenNthCalledWith(2, {
      message: "Quanto custa kickboxing?",
      history: [],
      locale: "pt",
    });
  });

  it("uses the specific copy for too many requests, and no retry for the daily limit", async () => {
    const mocked = vi.mocked(postPublicChat);
    mocked.mockResolvedValueOnce({ ok: false, status: 429, message: "x", kind: "busy", retryable: true });
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));
    expect((await screen.findByRole("alert")).textContent).toContain("demasiados pedidos");
    expect(screen.getByRole("button", { name: "Tentar outra vez" })).toBeTruthy();

    cleanup();
    mocked.mockResolvedValueOnce({ ok: false, status: 429, message: "x", kind: "daily", retryable: false });
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));
    expect((await screen.findByRole("alert")).textContent).toContain("limite de hoje");
    expect(screen.queryByRole("button", { name: "Tentar outra vez" })).toBeNull();
  });

  it("localises the error copy and falls back to it when the request throws", async () => {
    vi.mocked(postPublicChat).mockRejectedValueOnce(new Error("boom"));
    render(<PublicChatWidget enabled locale="en" copy={publicChatCopy(t("en"))} />);
    fireEvent.click(screen.getByRole("button", { name: /questions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Where is the gym?" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("I couldn't answer just now");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("renders replies as paragraphs, lists and bold, never raw HTML or a lone dash", async () => {
    vi.mocked(postPublicChat)
      .mockResolvedValueOnce({ ok: true, reply: "- Na quarta-feira, o **Muay Thai** começa às 18:30." })
      .mockResolvedValueOnce({ ok: true, reply: "Temos:\n- Boxe\n- Kickboxing\n\n<b>x</b>" });
    const { container } = render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Que modalidades existem?" }));
    await screen.findByText("Muay Thai");
    expect(container.querySelector("ul")).toBeNull();
    expect(container.textContent).not.toContain("- Na quarta");

    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "E mais?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText("Kickboxing");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("<b>x</b>");
  });

  it("exposes a labelled close control with ×", () => {
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    const close = screen.getByRole("button", { name: /fechar chat/i });
    expect(close.textContent).toBe("×");
  });
});
