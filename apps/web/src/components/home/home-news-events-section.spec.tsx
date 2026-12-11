import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeNewsEventsSection } from "./home-news-events-section";

const events = Array.from({ length: 6 }, (_, i) => ({
  id: `e${i}`,
  title: `Evento ${i}`,
  date: `2027-01-0${i + 1}T10:00:00.000Z`,
}));
const posts = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, title: `Notícia ${i}`, slug: `n-${i}` }));

function count(html: string, prefix: string) {
  return (html.match(new RegExp(`href="/${prefix}/`, "g")) ?? []).length;
}

describe("HomeNewsEventsSection limits", () => {
  it("shows 3 news and 3 events by default", () => {
    const html = renderToStaticMarkup(
      <HomeNewsEventsSection locale="pt" showEvents showNews events={events} posts={posts} />,
    );
    expect(count(html, "eventos")).toBe(3);
    expect(count(html, "noticias")).toBe(3);
  });

  it("follows homeNewsCount / homeEventsCount", () => {
    const html = renderToStaticMarkup(
      <HomeNewsEventsSection
        locale="pt"
        showEvents
        showNews
        events={events}
        posts={posts}
        newsCount={5}
        eventsCount={2}
      />,
    );
    expect(count(html, "eventos")).toBe(2);
    expect(count(html, "noticias")).toBe(5);
    // Soonest first: the order received from the API is kept.
    expect(html.indexOf("Evento 0")).toBeLessThan(html.indexOf("Evento 1"));
  });
});
