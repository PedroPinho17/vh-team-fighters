// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { HomeQuickInfo } from "./home-quick-info";

afterEach(cleanup);

const slot = {
  id: "s1",
  day: "MONDAY",
  startTime: "19:00",
  endTime: "20:30",
  modality: "Muay Thai",
};

function renderStrip(overrides: Partial<Parameters<typeof HomeQuickInfo>[0]> = {}) {
  return render(
    <HomeQuickInfo
      locale="pt"
      today="MONDAY"
      nextSlot={slot}
      address="Rua do Ginásio 1, Viana"
      phone="912 345 678"
      waDigits="351912345678"
      trialLabel="Aula experimental grátis"
      {...overrides}
    />,
  );
}

function columns() {
  return screen.getAllByTestId("quick-info-column");
}

describe("HomeQuickInfo", () => {
  it("renders every column as label, value, then secondary line", () => {
    renderStrip();
    const [training, address, phone] = columns();

    const lines = (col: HTMLElement) => Array.from(col.children).map((el) => el.textContent);
    expect(lines(training)).toEqual(["Hoje · Próximo treino", "Segunda 19:00–20:30", "Muay Thai"]);
    expect(lines(address)).toEqual(["Morada do ginásio", "Rua do Ginásio 1, Viana", "Como chegar"]);
    expect(lines(phone)).toEqual(["Telefone", "912 345 678", "WhatsApp"]);
  });

  it("puts WhatsApp under the phone number, on its own line", () => {
    renderStrip();
    const phone = columns()[2];
    const [, value, secondary] = Array.from(phone.children) as HTMLElement[];
    expect(within(value).getByRole("link", { name: "912 345 678" })).toHaveProperty(
      "href",
      "tel:912345678",
    );
    expect(within(value).queryByRole("link", { name: "WhatsApp" })).toBeNull();
    const wa = within(secondary).getByRole("link", { name: "WhatsApp" });
    expect(wa.getAttribute("href")).toBe("https://wa.me/351912345678");
    expect(wa.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("uses WhatsApp as the value when there is no phone number", () => {
    renderStrip({ phone: null });
    const phone = columns()[2];
    // Third line stays reserved (empty) so columns still align with Morada / treino.
    expect(phone.children).toHaveLength(3);
    expect(within(phone).getByRole("link", { name: "WhatsApp" })).toBeTruthy();
    expect(phone.children[2].textContent).toBe("");
  });

  it("gives secondary links and the CTA a 44 px tap target", () => {
    renderStrip();
    expect(screen.getByRole("link", { name: "Como chegar" }).className).toContain("min-h-11");
    expect(screen.getByRole("link", { name: "WhatsApp" }).className).toContain("min-h-11");
    const cta = screen.getByRole("link", { name: "Aula experimental grátis" });
    expect(cta.getAttribute("href")).toBe("/contactos");
    expect(cta.className).toContain("min-h-11");
    // Vertically centred with the columns on desktop, full width on small phones.
    expect(cta.parentElement?.className).toContain("lg:self-center");
    expect(cta.className).toContain("w-full");
  });

  it("omits columns that have no data", () => {
    renderStrip({ nextSlot: null, address: null });
    expect(columns()).toHaveLength(1);
    expect(screen.queryByText("Como chegar")).toBeNull();
  });
});
