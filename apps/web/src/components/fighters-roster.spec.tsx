/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FightersRoster } from "./fighters-roster";
import type { PublicPerson } from "@/lib/people-public";

const replace = vi.fn();

const stableParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/lutadores",
  useSearchParams: () => stableParams,
}));

vi.mock("next/image", () => ({
  default: (props: { alt: string; className?: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} className={props.className} src={props.src} />
  ),
}));

vi.mock("@/lib/markdown", () => ({
  markdownToHtml: (text: string) => `<p>${text}</p>`,
}));

afterEach(() => {
  cleanup();
  replace.mockReset();
});

beforeEach(() => {
  // jsdom dialog polyfill
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute("open");
    };
  }
});

const copy = {
  modalitiesLabel: "Modalidades",
  modalitiesHeading: "Modalidades",
  titlesHeading: "Títulos",
  alsoTrains: "Também treina",
  viewProfile: "Ver perfil completo",
  competeTitle: "Queres competir?",
  competeBody: "Começa nos treinos.",
  competeCta: "Marcar aula grátis",
  closeProfile: "Fechar perfil",
  previous: "Anterior",
  next: "Seguinte",
  of: "{n} de {m}",
  bioMore: "Ler biografia completa",
  bioLess: "Mostrar menos",
  percursoHeading: "Percurso",
  percursoCount: "{n} marcos",
  percursoRecent: "Os {k} mais recentes de {n}",
  percursoEarlier: "Ver {n} marcos anteriores · desde {year}",
  percursoShowRecent: "Mostrar só os mais recentes",
};

const person = (id: string, name: string, extras: Partial<PublicPerson> = {}): PublicPerson => ({
  id,
  name,
  bio: `**${name}** treina no clube. Segunda frase.`,
  weightKg: 65,
  titles: [`Título de ${name}`],
  modalities: [
    { id: "1", name: "Muay Thai", slug: "muay" },
    { id: "2", name: "Boxe", slug: "boxe" },
    { id: "3", name: "Kick", slug: "kick" },
    { id: "4", name: "MMA", slug: "mma" },
    { id: "5", name: "BJJ", slug: "bjj" },
  ],
  ...extras,
});

describe("FightersRoster", () => {
  it("never makes a card column wider than the screen (320 px phones)", () => {
    render(<FightersRoster people={[person("1", "Ricardo")]} copy={copy} />);
    const grid = screen.getByTestId("person-card").parentElement!;
    expect(grid.getAttribute("style") ?? "").toContain("minmax(min(340px, 100%), 1fr)");
  });

  it("renders fighter cards with first title, first sentence and all secondary tags", () => {
    render(
      <FightersRoster
        people={[person("1", "Ricardo"), person("2", "Inês")]}
        copy={copy}
      />,
    );
    expect(screen.getByTestId("person-roster").getAttribute("data-layout")).toBe("fighters");
    expect(screen.getAllByTestId("person-card")).toHaveLength(2);
    expect(screen.getAllByTestId("fighter-card-title")[0].textContent).toContain("Título de Ricardo");
    expect(screen.getByTestId("fighters-compete-cta")).toBeTruthy();
    // First sentence only (markdown stripped)
    expect(screen.getAllByTestId("fighter-card-summary")[0].textContent).toBe(
      "Ricardo treina no clube.",
    );
    // No +N truncation on secondary modalities
    expect(screen.queryByText(/\+\d/)).toBeNull();
    expect(screen.getAllByText("Boxe").length).toBeGreaterThan(0);
    expect(screen.getAllByText("BJJ").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Ver mais" })).toBeNull();
  });

  it("opens the profile modal, restores focus on close, and navigates with arrows", async () => {
    render(
      <FightersRoster
        people={[person("1", "Ricardo"), person("2", "Inês")]}
        copy={copy}
      />,
    );
    const openButtons = screen.getAllByTestId("fighter-open-profile");
    openButtons[0].focus();
    fireEvent.click(openButtons[0]);

    const dialog = await screen.findByTestId("fighter-profile-modal");
    expect(dialog.hasAttribute("open") || dialog.getAttribute("aria-modal")).toBeTruthy();
    expect(screen.getByTestId("fighter-profile-position").textContent).toBe("1 de 2");
    expect(screen.getByTestId("fighter-profile-prev")).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByTestId("fighter-profile-next"));
    await waitFor(() =>
      expect(screen.getByTestId("fighter-profile-position").textContent).toBe("2 de 2"),
    );

    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    await waitFor(() =>
      expect(screen.getByTestId("fighter-profile-position").textContent).toBe("1 de 2"),
    );

    fireEvent.click(screen.getByTestId("fighter-profile-close"));
    await waitFor(() => expect(document.activeElement).toBe(openButtons[0]));
  });
});
