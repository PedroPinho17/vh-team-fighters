import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
import { HistoryLeadership, type HistoryLeadershipData } from "./history-leadership";

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    mediaUrl: (key?: string | null) => (key ? `https://cdn.example/${key}` : null),
  };
});

const copy = t("pt").history;

const full: HistoryLeadershipData = {
  id: "settings-1",
  leadershipTitle: null,
  leadershipIntro: null,
  presidentName: "Ana Silva",
  presidentRoleLabel: "Presidente da VH Team Fighters",
  presidentQuote: "Treinar juntos é crescer juntos.",
  presidentPhotoKey: "people/ana.jpg",
  showFounder: true,
  founderBlurb: "Abriu as portas do clube.",
};

const founder = { id: "coach-1", name: "Vítor Hugo", photoKey: "people/vh.jpg" };

function html(leadership: HistoryLeadershipData | null, extra: { founder?: typeof founder | null; foundedYear?: number | null } = {}) {
  return renderToStaticMarkup(
    <HistoryLeadership
      leadership={leadership}
      founder={"founder" in extra ? extra.founder : founder}
      foundedYear={"foundedYear" in extra ? extra.foundedYear : 2010}
      clubName="VH Team Fighters"
      copy={copy}
    />,
  );
}

describe("HistoryLeadership", () => {
  it("renders nothing when the section is off (no leadership payload)", () => {
    expect(html(null)).toBe("");
  });

  it("renders nothing when neither card has content", () => {
    expect(html({ ...full, presidentName: null, showFounder: false })).toBe("");
    expect(html({ ...full, presidentName: "  " }, { founder: null })).toBe("");
  });

  it("shows both cards, president first, with the default title and intro", () => {
    const out = html(full);
    expect(out).toContain('data-testid="history-leadership"');
    expect(out).toContain(copy.leadershipTitle);
    expect(out).toContain(copy.leadershipIntro);
    expect(out).toContain('data-count="2"');
    expect(out).toContain("lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]");
    expect(out.indexOf('data-testid="history-president"')).toBeLessThan(out.indexOf('data-testid="history-founder"'));
    expect(out).toContain("Treinar juntos é crescer juntos.");
    expect(out).toContain("text-accent");
    expect(out).toMatch(/cdn\.example(%2F|\/)people(%2F|\/)ana\.jpg/);
    expect(out).toContain(copy.founderSince.replace("{year}", "2010"));
    expect(out).toContain("Vítor Hugo");
    expect(out).toContain("Abriu as portas do clube.");
    expect(out).toContain('href="/coaches#');
    expect(out).toContain(copy.viewProfile);
  });

  it("uses the backoffice title and intro when set", () => {
    const out = html({ ...full, leadershipTitle: "A direção", leadershipIntro: "Quem decide." });
    expect(out).toContain("A direção");
    expect(out).toContain("Quem decide.");
    expect(out).not.toContain(copy.leadershipTitle);
  });

  it("only the president: one full-width card", () => {
    const out = html({ ...full, showFounder: false });
    expect(out).toContain('data-testid="history-president"');
    expect(out).not.toContain('data-testid="history-founder"');
    expect(out).toContain('data-count="1"');
    expect(out).not.toContain("lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]");
  });

  it("only the founder: one full-width card, «Fundador» without a year", () => {
    const out = html({ ...full, presidentName: null }, { foundedYear: null });
    expect(out).not.toContain('data-testid="history-president"');
    expect(out).toContain('data-testid="history-founder"');
    expect(out).toContain('data-count="1"');
    expect(out).toContain(`>${copy.founderLabel}<`);
  });

  it("hides the founder card when no public coach is linked", () => {
    const out = html(full, { founder: null });
    expect(out).not.toContain('data-testid="history-founder"');
    expect(out).toContain('data-count="1"');
  });

  it("president without photo shows initials, without quote only name and role", () => {
    const out = html({ ...full, presidentPhotoKey: null, presidentQuote: null, presidentRoleLabel: null });
    expect(out).toContain('data-testid="history-president-initials"');
    expect(out).toContain(">AS<");
    expect(out).not.toContain('data-testid="history-president-quote"');
    expect(out).toContain("Ana Silva");
    expect(out).toContain(copy.presidentFallbackRole);
  });
});
