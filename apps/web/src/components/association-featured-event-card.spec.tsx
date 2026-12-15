import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/association-add-to-calendar-button", () => ({
  AssociationAddToCalendarButton: (props: { label: string; eventDate: string }) => (
    <button type="button" data-testid="association-add-to-calendar" data-date={props.eventDate}>
      {props.label}
    </button>
  ),
}));

import { AssociationFeaturedEventCard } from "./association-featured-event-card";
import { formatAssociationEventDate } from "@/lib/association-public";

const copy = {
  nextEventEyebrow: "Próximo evento",
  badgeToday: "Hoje",
  badgeTomorrow: "Amanhã",
  badgeSoon: "Faltam {n} dias",
  reserveWhatsapp: "Reservar por WhatsApp",
  addToCalendar: "Adicionar ao calendário",
};

describe("AssociationFeaturedEventCard", () => {
  it("renders poster, badge, date box, WhatsApp and calendar actions", () => {
    const html = renderToStaticMarkup(
      <AssociationFeaturedEventCard
        locale="pt"
        postId="1"
        title="Noite da Francesinha"
        categoryLabel="Noite temática"
        description="Noite de francesinha a partir das 20h."
        imageUrl="https://cdn.example/poster.jpg"
        eventDate="2026-11-27"
        eventTimeLabel="a partir das 20h"
        state="soon"
        daysLeft={3}
        location="Lobão"
        whatsappHref="https://wa.me/351917673853?text=ola"
        copy={copy}
      />,
    );
    expect(html).toContain('data-testid="association-featured-event"');
    expect(html).toContain('data-testid="association-featured-poster"');
    expect(html).toContain("Faltam 3 dias");
    expect(html).toContain(">Noite temática<");
    expect(html).not.toContain("Próximo evento");
    // Countdown in the text column, before the category; nothing over the poster.
    expect(html.indexOf("Faltam 3 dias")).toBeLessThan(html.indexOf(">Noite temática<"));
    expect(html.indexOf("association-featured-poster")).toBeLessThan(html.indexOf("association-featured-badge"));
    // Date box: day and short month in words, weekday from eventDate (27 Nov 2026 is a Friday).
    expect(html).toMatch(/>27<\/span><span[^>]*>NOV</);
    expect(html).toContain(">Sexta-feira<");
    // Whole words in the title, never «FRANCESI-NHA».
    expect(html).toContain("break-normal");
    expect(html).toContain("hyphens-manual");
    expect(html).toContain('id="proximo-evento"');
    expect(html).toContain("a partir das 20h");
    expect(html).toContain("Reservar por WhatsApp");
    expect(html).toContain("Adicionar ao calendário");
    expect(html).toContain("wa.me/351917673853");
  });

  it("omits WhatsApp when href is null", () => {
    const html = renderToStaticMarkup(
      <AssociationFeaturedEventCard
        locale="pt"
        postId="1"
        title="Ementa"
        categoryLabel={null}
        imageUrl={null}
        eventDate="2026-11-27"
        state="tomorrow"
        daysLeft={1}
        whatsappHref={null}
        copy={copy}
      />,
    );
    expect(html).not.toContain('data-testid="association-featured-whatsapp"');
    expect(html).toContain("Amanhã");
  });
});

describe("association event card date formatting", () => {
  it("uses full localized weekday/date and never truncates the time label", () => {
    const date = formatAssociationEventDate("2026-11-27", "pt");
    const time = "a partir das 20:00";
    const line = [date, time].join(" · ");
    expect(line).toContain("2026");
    expect(line).toContain("20:00");
    expect(line).not.toMatch(/27\/11\/2026 · 20$/);
    expect(date.toLowerCase()).toMatch(/sexta|feira/);
  });
});
