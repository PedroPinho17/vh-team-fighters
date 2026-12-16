// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    expect((screen.getByRole("button", { name: /nova conversa/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("resets the conversation and restores suggestions", async () => {
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));

    await waitFor(() =>
      expect((screen.getByRole("button", { name: /nova conversa/i }) as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: /nova conversa/i }));
    expect(screen.getByRole("button", { name: "Que modalidades existem?" })).toBeTruthy();
    expect((screen.getByRole("button", { name: /nova conversa/i }) as HTMLButtonElement).disabled).toBe(true);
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
    expect(screen.getByTestId("chat-messages").querySelector("ul")).toBeNull();
    expect(container.textContent).not.toContain("- Na quarta");

    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "E mais?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText("Kickboxing");
    expect(screen.getByTestId("chat-messages").querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("<b>x</b>");
  });

  describe("launcher on phones: icon only, text for screen readers", () => {
    const launcherText = t("pt").chat.launcher;

    it("is named by the launcher text from UI_COPY", () => {
      render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
      expect(launcherText).toBe("Dúvidas? Pergunta aqui");
      const launcher = screen.getByRole("button", { name: launcherText });
      expect(launcher.getAttribute("aria-haspopup")).toBe("dialog");
      expect(launcher.getAttribute("aria-expanded")).toBe("false");
      expect(launcher.getAttribute("type")).toBe("button");
    });

    it("keeps the text in an sr-only (until sm) label, with no other aria-label and the icon hidden", () => {
      render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
      const launcher = screen.getByRole("button", { name: launcherText });
      const label = within(launcher).getByText(launcherText);
      expect(label.tagName).toBe("SPAN");
      expect(label.className.split(" ")).toEqual(expect.arrayContaining(["sr-only", "sm:not-sr-only"]));
      const ariaLabel = launcher.getAttribute("aria-label");
      expect(ariaLabel === null || ariaLabel === launcherText).toBe(true);
      const icon = launcher.querySelector("svg");
      expect(icon?.closest("[aria-hidden]")).not.toBeNull();
      // Round red button on phones; the pill comes back from sm.
      for (const cls of ["h-14", "w-14", "justify-center", "bg-accent", "sm:w-auto", "sm:bg-panel", "sm:pr-5"]) {
        expect(launcher.className.split(" ")).toContain(cls);
      }
      expect(icon?.getAttribute("class")).toContain("h-6 w-6 sm:h-5 sm:w-5");
    });

    it("gives focus back to the launcher after the close button", async () => {
      render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
      fireEvent.click(screen.getByRole("button", { name: launcherText }));
      fireEvent.click(await screen.findByRole("button", { name: "Fechar chat" }));
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: launcherText })));
    });

    it("gives focus back to the launcher after Escape", async () => {
      render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
      fireEvent.click(screen.getByRole("button", { name: launcherText }));
      await screen.findByRole("dialog");
      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: launcherText })));
    });
  });

  it("opens a labelled dialog with the welcome message, focuses the input and closes with Esc", async () => {
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    const launcher = screen.getByRole("button", { name: "Dúvidas? Pergunta aqui" });
    fireEvent.click(launcher);
    const dialog = screen.getByRole("dialog", { name: "Assistente VH Team Fighters" });
    expect(document.activeElement).toBe(screen.getByLabelText("Mensagem"));
    expect(dialog.textContent).toContain("Olá! Sou o assistente do clube.");
    expect(dialog.querySelector("strong")?.textContent).toBe("horários");
    expect(screen.getByTestId("chat-messages").getAttribute("aria-live")).toBe("polite");
    expect(screen.getByRole("button", { name: "Fechar chat" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toContain("Dúvidas? Pergunta aqui"));
  });

  it("each quick question pill sends that question", async () => {
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    expect(screen.getByText("Perguntas rápidas")).toBeTruthy();
    const pills = t("pt").chatQuestions;
    expect(pills).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Quanto custa?" }));
    await waitFor(() =>
      expect(postPublicChat).toHaveBeenCalledWith({ message: "Quanto custa?", history: [], locale: "pt" }),
    );
  });

  it("keeps the send button disabled without text and enables it when there is text", () => {
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "   " } });
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "Quanto custa?" } });
    expect(send.disabled).toBe(false);
    expect(send.className).toContain("bg-accent");
  });

  it("shows the typing dots while waiting for the reply", async () => {
    let resolve!: (v: { ok: true; reply: string }) => void;
    vi.mocked(postPublicChat).mockReturnValueOnce(new Promise((r) => (resolve = r)));
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));
    const dots = await screen.findByTestId("chat-typing");
    expect(dots.querySelectorAll("span")[0].className).toContain("motion-reduce:animate-none");
    resolve({ ok: true, reply: "Na Rua X." });
    await waitFor(() => expect(screen.queryByTestId("chat-typing")).toBeNull());
  });

  it("renders markdown links safely: site paths and https only", async () => {
    vi.mocked(postPublicChat).mockResolvedValueOnce({
      ok: true,
      reply: "Vê os [horários](/horarios), o [mapa](https://maps.example/x) ou [isto](javascript:alert(1)).",
    });
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));
    const internal = await screen.findByRole("link", { name: "horários" });
    expect(internal.getAttribute("href")).toBe("/horarios");
    const external = screen.getByRole("link", { name: "mapa" });
    expect(external.getAttribute("target")).toBe("_blank");
    expect(screen.queryByRole("link", { name: "isto" })).toBeNull();
    expect(screen.getByText("isto")).toBeTruthy();
  });

  it("shows the modalities a reply lists as links grouped by category, with the trial actions", async () => {
    vi.mocked(postPublicChat).mockResolvedValueOnce({
      ok: true,
      reply: "Temos:\n- Kickboxing\n- Boxe\n- Musculação\n\nTodas têm a **primeira aula grátis**.",
    });
    const copy = publicChatCopy(t("pt"));
    render(
      <PublicChatWidget
        enabled
        locale="pt"
        copy={copy}
        modalities={[
          { slug: "kickboxing", name: "Kickboxing", category: "MARTIAL_ARTS" },
          { slug: "boxe", name: "Boxe", category: "MARTIAL_ARTS" },
          { slug: "musculacao", name: "Musculação", category: "FITNESS" },
          { slug: "yoga", name: "Yoga", category: null },
        ]}
        modalityCategories={["MARTIAL_ARTS", "FITNESS"]}
        whatsappHref="https://wa.me/351900000000"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Que modalidades existem?" }));
    const pills = await screen.findByTestId("chat-modalities");
    expect(pills.textContent).toContain("Artes marciais");
    expect(pills.textContent).toContain("Fitness");
    expect(screen.getByRole("link", { name: "Musculação" }).getAttribute("href")).toBe("/modalidades/musculacao");
    expect(screen.queryByRole("link", { name: "Yoga" })).toBeNull();
    // The plain list would repeat the pills.
    expect(screen.getByTestId("chat-messages").querySelector("ul.list-disc")).toBeNull();
    const actions = screen.getByTestId("chat-actions");
    expect(within(actions).getByRole("link", { name: "Ver horários" }).getAttribute("href")).toBe("/horarios");
    expect(within(actions).getByRole("link", { name: "Marcar aula grátis" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "fala connosco no WhatsApp" }).getAttribute("href")).toBe(
      "https://wa.me/351900000000",
    );
  });

  it("leaves the trial actions out of replies on other subjects", async () => {
    vi.mocked(postPublicChat).mockResolvedValueOnce({ ok: true, reply: "Ficamos na Rua X, 10." });
    render(<PublicChatWidget enabled locale="pt" copy={publicChatCopy(t("pt"))} />);
    fireEvent.click(screen.getByRole("button", { name: /dúvidas/i }));
    fireEvent.click(screen.getByRole("button", { name: "Onde fica o ginásio?" }));
    await screen.findByText("Ficamos na Rua X, 10.");
    expect(screen.queryByTestId("chat-actions")).toBeNull();
  });
});
