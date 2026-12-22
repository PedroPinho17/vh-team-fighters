import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveBrandConfig } from "@vh/shared";
import { buildAssociationEventIcs } from "../association-public";
import { PWA_THEME_COLOR, adminManifest, manifestShortName } from "./manifest";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("adminManifest with a brand", () => {
  it("keeps the VH Team Fighters values without CLUB_* variables", () => {
    vi.stubEnv("CLUB_NAME", "");
    vi.stubEnv("CLUB_SHORT_NAME", "");
    const m = adminManifest();
    expect(m.name).toBe("VH Team Fighters");
    expect(m.short_name).toBe("VHTF");
    expect(m.description).toContain("Gestão da VH Team Fighters");
    expect(m.theme_color).toBe(PWA_THEME_COLOR);
  });

  it("reads CLUB_NAME, CLUB_SHORT_NAME and CLUB_ACCENT at call time", () => {
    vi.stubEnv("CLUB_NAME", "Dragões do Norte");
    vi.stubEnv("CLUB_SHORT_NAME", "Dragões");
    vi.stubEnv("CLUB_ACCENT", "#1d4ed8");
    const m = adminManifest();
    expect(m.name).toBe("Dragões do Norte");
    expect(m.short_name).toBe("Dragões");
    expect(m.description).toBe(
      "Gestão da Dragões do Norte: atletas, pagamentos e notificações, com acesso rápido a partir do ecrã principal.",
    );
    // The accent colours the site, not the browser bar: the theme stays the site ink.
    expect(m.theme_color).toBe(PWA_THEME_COLOR);
  });

  it("prefers the «Nome curto da app» setting over CLUB_SHORT_NAME", () => {
    const brand = resolveBrandConfig({ CLUB_SHORT_NAME: "Dragões" });
    expect(adminManifest("Clube VH", brand).short_name).toBe("Clube VH");
    expect(manifestShortName("  ", brand)).toBe("Dragões");
    expect(manifestShortName(null, resolveBrandConfig({ CLUB_SHORT_NAME: "Um nome muito comprido" }))).toBe(
      "Um nome muit",
    );
    expect(manifestShortName(null, resolveBrandConfig({}))).toBe("VHTF");
  });
});

describe("buildAssociationEventIcs PRODID", () => {
  const base = { id: "e1", title: "Jantar", eventDate: "2026-12-31", now: new Date("2026-12-01T10:00:00Z") };

  it("names the default club when omitted", () => {
    expect(buildAssociationEventIcs(base)).toContain("PRODID:-//VH Team Fighters//Association//PT");
  });

  it("uses the brand club name on one line without separators", () => {
    expect(buildAssociationEventIcs({ ...base, clubName: "Dragões // do\r\nNorte" })).toContain(
      "PRODID:-//Dragões do Norte//Association//PT",
    );
    expect(buildAssociationEventIcs({ ...base, clubName: "  " })).toContain(
      "PRODID:-//VH Team Fighters//Association//PT",
    );
  });
});
