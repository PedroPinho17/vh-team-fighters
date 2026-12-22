import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_BRAND_CONFIG, resolveBrandConfig } from "@vh/shared";
import { brandAccentStyle, brandText } from "./brand-text";
import { t } from "./i18n";
import { ASSOCIATION_COPY } from "./i18n/association";
import { BACKOFFICE_COPY } from "./i18n/backoffice";
import { CONTACT_HOME_COPY } from "./i18n/contact-home";
import { ENROLLMENT_COPY } from "./i18n/enrollment";
import { FORM_FIELDS_COPY } from "./i18n/form-fields";
import { localize } from "./i18n/pack";
import { PUSH_COPY } from "./i18n/push";
import { CLUB_COPY } from "./i18n/club";

const CUSTOM = resolveBrandConfig({
  CLUB_NAME: "Dragões do Norte",
  CLUB_ASSOCIATION_NAME: "Clube Recreativo Dragões",
  CLUB_LOCATION: "Braga",
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("brandText", () => {
  it("returns the text unchanged with the default brand", () => {
    const text = "Associação VH Team Fighters em Lobão — VH Team Fighters";
    expect(brandText(text, DEFAULT_BRAND_CONFIG)).toBe(text);
  });

  it("swaps the association, the club and the location", () => {
    expect(brandText("Associação VH Team Fighters em Lobão — VH Team Fighters", CUSTOM)).toBe(
      "Clube Recreativo Dragões em Braga — Dragões do Norte",
    );
  });
});

describe("brandAccentStyle", () => {
  it("sets nothing with the default colours, so globals.css applies", () => {
    expect(brandAccentStyle(DEFAULT_BRAND_CONFIG)).toEqual({});
  });

  it("sets the accent variables for a custom accent", () => {
    const style = brandAccentStyle(resolveBrandConfig({ CLUB_ACCENT: "#1d4ed8", CLUB_ACCENT_STRONG: "#1e3a8a" }));
    expect(style).toEqual({
      "--accent": "#1d4ed8",
      "--accent-soft": "rgba(29, 78, 216, 0.12)",
      "--accent-bright": "color-mix(in srgb, #1d4ed8 70%, #ffffff)",
      "--accent-strong": "#1e3a8a",
    });
  });

  it("never passes an invalid colour through", () => {
    expect(brandAccentStyle(resolveBrandConfig({ CLUB_ACCENT: "red;}body{x" }))).toEqual({});
  });
});

describe("localize / t with a brand", () => {
  it("keeps the default copy without CLUB_* variables", () => {
    vi.stubEnv("CLUB_NAME", "");
    expect(t("pt").contact.metaDescription).toBe(
      "Morada, horários e inscrição na VH Team Fighters em Lobão.",
    );
  });

  it("reads CLUB_* at call time on the server", () => {
    vi.stubEnv("CLUB_NAME", "Dragões do Norte");
    vi.stubEnv("CLUB_LOCATION", "Braga");
    expect(t("pt").contact.metaDescription).toBe("Morada, horários e inscrição na Dragões do Norte em Braga.");
    expect(t("en").contact.mapTitle).toBe("Dragões do Norte map");
  });

  it("uses an explicit brand over the environment", () => {
    vi.stubEnv("CLUB_NAME", "Outro Clube");
    expect(localize(CLUB_COPY.gallery, "pt", CUSTOM).photoAlt).toBe("Foto Dragões do Norte");
    expect(localize(ASSOCIATION_COPY.association, "pt", CUSTOM).fallbackTitle).toBe("Clube Recreativo Dragões");
  });

  // Client components localize these areas without useBrand(); they must not name the club,
  // or the browser (default brand) and the server (CLUB_*) would render different text.
  it.each([
    ["PUSH_COPY", PUSH_COPY],
    ["ENROLLMENT_COPY", ENROLLMENT_COPY],
    ["FORM_FIELDS_COPY", FORM_FIELDS_COPY],
    ["BACKOFFICE_COPY", BACKOFFICE_COPY],
    ["CLUB_COPY.gallery.close", CLUB_COPY.gallery.close],
  ])("%s does not name the default club", (_name, tree) => {
    const json = JSON.stringify(tree);
    expect(json).not.toContain(DEFAULT_BRAND_CONFIG.clubName);
    expect(json).not.toContain(DEFAULT_BRAND_CONFIG.location);
  });

  it("CONTACT_HOME_COPY names the club, so horarios-schedule passes useBrand()", () => {
    expect(JSON.stringify(CONTACT_HOME_COPY.contact)).toContain(DEFAULT_BRAND_CONFIG.clubName);
  });
});
