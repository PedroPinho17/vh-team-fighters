/** @vitest-environment jsdom */

import { useRef, useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FighterProfileModal, type FighterProfileCopy } from "./fighter-profile-modal";
import type { PublicPerson, PublicPersonMilestone } from "@/lib/people-public";

vi.mock("next/image", () => ({
  default: (props: { alt: string; className?: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} className={props.className} src={props.src} />
  ),
}));

vi.mock("@/lib/markdown", () => ({
  markdownToHtml: (text: string) => `<p>${text}</p>`,
}));

beforeEach(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute("open");
    };
  }
});
afterEach(cleanup);

const copy: FighterProfileCopy = {
  titlesHeading: "Títulos",
  modalitiesHeading: "Modalidades",
  modalitiesLabel: "Modalidades",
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

const ms = (id: string, year: number, title: string, extra: Partial<PublicPersonMilestone> = {}) => ({
  id,
  year,
  title,
  detail: null,
  highlight: false,
  ...extra,
});

const NINE = [
  ms("a", 2016, "Estreia em competição", { detail: "Torneio de Iniciados, Ovar" }),
  ms("b", 2017, "Entrada na equipa de competição"),
  ms("c", 2018, "Campeão regional de juniores"),
  ms("d", 2019, "Primeiro combate de Muay Thai"),
  ms("e", 2021, "Cinto negro, 1.º dan"),
  ms("f", 2023, "Campeão nacional de Muay Thai", { highlight: true }),
  ms("g", 2024, "Europeu de Muay Thai", { highlight: true }),
  ms("h", 2025, "Bicampeão nacional"),
  ms("i", 2025, "Cinto negro, 2.º dan"),
];

const LONG_BIO = "Chegou à VH Team Fighters em 2015. ".repeat(12);

const athlete = (id: string, name: string, extra: Partial<PublicPerson> = {}): PublicPerson => ({
  id,
  name,
  role: "FIGHTER",
  bio: `${name} treina no clube.`,
  weightKg: 67,
  modalities: [{ id: "1", name: "Muay Thai", slug: "muay-thai" }],
  ...extra,
});

function Harness({ people, start = 0 }: { people: PublicPerson[]; start?: number }) {
  const [index, setIndex] = useState(start);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} type="button">
        abrir
      </button>
      <FighterProfileModal
        people={people}
        index={index}
        open
        onClose={() => undefined}
        onNavigate={setIndex}
        copy={copy}
        returnFocusRef={ref}
      />
    </>
  );
}

const items = () => screen.queryAllByTestId("fighter-percurso-item");
const itemTitles = () => items().map((li) => li.querySelector("span.font-semibold")?.textContent);

describe("FighterProfileModal: Percurso", () => {
  it("renders nothing for an athlete without milestones", () => {
    render(<Harness people={[athlete("r", "Rui Fonseca", { milestones: [] })]} />);
    expect(screen.queryByTestId("fighter-percurso")).toBeNull();
    expect(screen.queryByText("Percurso")).toBeNull();
  });

  it("2 milestones: all shown, oldest first, no toggle and no counter", () => {
    render(
      <Harness
        people={[
          athlete("t", "Tiago Moreira", {
            milestones: [
              ms("2", 2026, "Estreia em competição", { detail: "2.º lugar", highlight: true }),
              ms("1", 2025, "Graduação: cinto azul"),
            ],
          }),
        ]}
      />,
    );
    const section = screen.getByTestId("fighter-percurso");
    expect(within(section).getByText("Percurso")).toBeTruthy();
    expect(itemTitles()).toEqual(["Graduação: cinto azul", "Estreia em competição"]);
    expect(items()[1].dataset.highlight).toBe("true");
    expect(within(section).getByText("2.º lugar").className).toContain("text-muted");
    expect(screen.queryByTestId("fighter-percurso-earlier")).toBeNull();
    expect(screen.queryByTestId("fighter-percurso-count")).toBeNull();
  });

  it("places the Percurso between the biography and the modalities", () => {
    render(<Harness people={[athlete("t", "Tiago", { milestones: NINE.slice(0, 2) })]} />);
    const bio = screen.getByTestId("fighter-profile-bio");
    const percurso = screen.getByTestId("fighter-percurso");
    const modalities = screen.getByRole("list", { name: "Modalidades" });
    expect(bio.compareDocumentPosition(percurso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      percurso.compareDocumentPosition(modalities) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("9 milestones: collapsed shows the 4 most recent, expands to 9 and collapses back", () => {
    render(<Harness people={[athlete("a", "André Carvalho", { milestones: NINE })]} />);
    expect(items()).toHaveLength(4);
    expect(itemTitles()[0]).toBe("Campeão nacional de Muay Thai");
    expect(screen.getByTestId("fighter-percurso-count").textContent).toBe(
      "Os 4 mais recentes de 9",
    );
    const earlier = screen.getByTestId("fighter-percurso-earlier");
    expect(earlier.textContent).toBe("Ver 5 marcos anteriores · desde 2016");
    expect(earlier.getAttribute("aria-expanded")).toBe("false");
    const list = screen.getByTestId("fighter-percurso-list");
    expect(earlier.getAttribute("aria-controls")).toBe(list.id);

    fireEvent.click(earlier);
    expect(items()).toHaveLength(9);
    expect(itemTitles()[0]).toBe("Estreia em competição");
    expect(screen.getByTestId("fighter-percurso-count").textContent).toBe("9 marcos");
    expect(screen.queryByTestId("fighter-percurso-earlier")).toBeNull();
    const recent = screen.getByTestId("fighter-percurso-recent");
    expect(recent.textContent).toBe("Mostrar só os mais recentes");
    expect(recent.getAttribute("aria-expanded")).toBe("true");
    expect(recent.getAttribute("aria-controls")).toBe(list.id);

    fireEvent.click(recent);
    expect(items()).toHaveLength(4);
    expect(screen.getByTestId("fighter-percurso-earlier")).toBeTruthy();
  });

  it("consecutive milestones in the same year show the year once", () => {
    render(<Harness people={[athlete("a", "André", { milestones: NINE })]} />);
    const years = screen.getAllByTestId("fighter-percurso-year").map((el) => el.textContent);
    expect(years).toEqual(["2023", "2024", "2025"]);
    // The repeated year is still read by screen readers.
    const last = items().at(-1)!;
    expect(last.querySelector(".sr-only")?.textContent).toBe("2025");
  });
});

describe("FighterProfileModal: biography", () => {
  it("a short biography is not clamped and has no toggle", () => {
    render(<Harness people={[athlete("t", "Tiago")]} />);
    expect(screen.getByTestId("fighter-profile-bio").dataset.clamped).toBeUndefined();
    expect(screen.queryByTestId("fighter-profile-bio-toggle")).toBeNull();
  });

  it("a long biography starts clamped to 4 lines and toggles", () => {
    render(<Harness people={[athlete("a", "André", { bio: LONG_BIO })]} />);
    const bio = screen.getByTestId("fighter-profile-bio");
    expect(bio.className).toContain("line-clamp-4");
    const toggle = screen.getByTestId("fighter-profile-bio-toggle");
    expect(toggle.textContent).toBe("Ler biografia completa");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe(bio.id);

    fireEvent.click(toggle);
    expect(screen.getByTestId("fighter-profile-bio").className).not.toContain("line-clamp-4");
    expect(toggle.textContent).toBe("Mostrar menos");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("FighterProfileModal: switching athlete", () => {
  it("resets the biography and the Percurso to collapsed", () => {
    const people = [
      athlete("a", "André Carvalho", { bio: LONG_BIO, milestones: NINE }),
      athlete("b", "Beatriz Lopes", { bio: LONG_BIO, milestones: NINE }),
    ];
    render(<Harness people={people} />);
    fireEvent.click(screen.getByTestId("fighter-profile-bio-toggle"));
    fireEvent.click(screen.getByTestId("fighter-percurso-earlier"));
    expect(items()).toHaveLength(9);
    expect(screen.getByTestId("fighter-profile-bio-toggle").textContent).toBe("Mostrar menos");

    fireEvent.click(screen.getByTestId("fighter-profile-next"));
    expect(screen.getByRole("heading", { name: "Beatriz Lopes" })).toBeTruthy();
    expect(items()).toHaveLength(4);
    expect(screen.getByTestId("fighter-profile-bio-toggle").textContent).toBe(
      "Ler biografia completa",
    );
    expect(screen.getByTestId("fighter-profile-bio").className).toContain("line-clamp-4");

    // Back with the keyboard arrow: also collapsed.
    fireEvent.click(screen.getByTestId("fighter-percurso-earlier"));
    fireEvent.keyDown(screen.getByTestId("fighter-profile-modal"), { key: "ArrowLeft" });
    expect(screen.getByRole("heading", { name: "André Carvalho" })).toBeTruthy();
    expect(items()).toHaveLength(4);
  });
});

describe("FighterProfileModal: layout", () => {
  it("mobile sheet scrolls as one page with sticky header and footer; desktop scrolls the text", () => {
    render(<Harness people={[athlete("a", "André", { milestones: NINE })]} />);
    const card = screen.getByTestId("fighter-profile-card");
    expect(card.className).toMatch(/(^|\s)overflow-y-auto(\s|$)/);
    expect(card.className).toContain("md:overflow-hidden");
    expect(screen.getByTestId("fighter-profile-header").className).toMatch(/(^|\s)sticky top-0/);
    const footer = screen.getByTestId("fighter-profile-footer");
    expect(footer.className).toMatch(/(^|\s)sticky bottom-0/);
    expect(footer.className).toContain("env(safe-area-inset-bottom)");
    expect(screen.getByTestId("fighter-profile-scroll").className).toContain("md:overflow-y-auto");
  });

  it("shows the bottom fade only while there is more text below", () => {
    render(<Harness people={[athlete("a", "André", { milestones: NINE })]} />);
    const scroll = screen.getByTestId("fighter-profile-scroll");
    expect(screen.queryByTestId("fighter-profile-fade")).toBeNull();
    Object.defineProperty(scroll, "scrollHeight", { configurable: true, value: 1200 });
    Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 500 });
    fireEvent.scroll(scroll);
    const fade = screen.getByTestId("fighter-profile-fade");
    expect(fade.className).toContain("md:block");
    expect(fade.getAttribute("aria-hidden")).toBe("true");
    scroll.scrollTop = 700;
    fireEvent.scroll(scroll);
    expect(screen.queryByTestId("fighter-profile-fade")).toBeNull();
  });
});
