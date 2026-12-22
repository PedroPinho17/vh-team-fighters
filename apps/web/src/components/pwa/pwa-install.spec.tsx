/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PwaInstall, PwaInstallDialog } from "./pwa-install";
import { requestPwaInstall } from "@/lib/pwa/install-visibility";

afterEach(() => {
  cleanup();
  window.__vhDeferredPwaPrompt = null;
});

const steps = () => document.querySelector("[data-install-steps]")?.getAttribute("data-install-steps");

describe("PwaInstallDialog", () => {
  it("installs with one click where the browser offers it", async () => {
    const prompt = vi.fn(async () => undefined);
    window.__vhDeferredPwaPrompt = {
      prompt,
      userChoice: Promise.resolve({ outcome: "accepted" as const }),
    } as never;
    const onClose = vi.fn();
    render(<PwaInstallDialog platform="prompt" onClose={onClose} />);
    expect(steps()).toBe("prompt");
    fireEvent.click(screen.getByRole("button", { name: "Instalar" }));
    expect(prompt).toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("guides iOS Safari through Partilhar, even with a stray prompt", () => {
    window.__vhDeferredPwaPrompt = { prompt: vi.fn(), userChoice: new Promise(() => {}) } as never;
    render(<PwaInstallDialog platform="ios-safari" onClose={vi.fn()} />);
    expect(steps()).toBe("ios-safari");
    expect(screen.getByRole("dialog", { name: "Instalar aplicação" }).textContent).toContain(
      "Adicionar ao ecrã principal",
    );
    expect(screen.queryByRole("button", { name: "Instalar" })).toBeNull();
  });

  it.each([
    ["ios-other", "Safari"],
    ["chromium", "ícone de instalação"],
    ["mac-safari", "Adicionar à Dock"],
    ["firefox", "Chrome, no Edge ou no Safari"],
    ["other", "menu do browser"],
  ] as const)("explains %s without a one-click button", (platform, text) => {
    render(<PwaInstallDialog platform={platform} onClose={vi.fn()} />);
    expect(steps()).toBe(platform);
    expect(screen.getByRole("dialog").textContent).toContain(text);
    expect(screen.queryByRole("button", { name: "Instalar" })).toBeNull();
  });

  it("falls back to the menu steps when the prompt is gone", () => {
    render(<PwaInstallDialog platform="prompt" onClose={vi.fn()} />);
    expect(steps()).toBe("other");
  });
});

describe("PwaInstall", () => {
  it("opens on request with the steps for this browser and closes", async () => {
    render(<PwaInstall />);
    expect(screen.queryByRole("dialog")).toBeNull();
    requestPwaInstall();
    const dialog = await screen.findByRole("dialog", { name: "Instalar aplicação" });
    // jsdom's user agent is neither iOS nor Chromium.
    expect(steps()).toBe("other");
    fireEvent.click(dialog.querySelector('button[aria-label="Fechar"]')!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
