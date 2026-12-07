import { describe, expect, it } from "vitest";
import {
  isDismissedRecently,
  isIosSafari,
  isStandaloneDisplay,
  shouldAutoOpenInstall,
  shouldRegisterServiceWorker,
  shouldShowInstallCta,
  PWA_DISMISS_TTL_MS,
} from "./install-visibility";

describe("PWA install visibility", () => {
  it("hides everything in standalone mode", () => {
    expect(isStandaloneDisplay({ displayModeStandalone: true })).toBe(true);
    expect(isStandaloneDisplay({ navigatorStandalone: true })).toBe(true);
    expect(
      shouldShowInstallCta({ standalone: true, installAvailable: true, iosSafari: true }),
    ).toBe(false);
    expect(
      shouldAutoOpenInstall({ pathname: "/", standalone: true, dismissedRecently: false }),
    ).toBe(false);
  });

  it("hides auto-open when dismissed within 30 days", () => {
    const now = Date.parse("2026-06-01T12:00:00.000Z");
    expect(isDismissedRecently(new Date(now - 1000).toISOString(), now)).toBe(true);
    expect(
      isDismissedRecently(new Date(now - PWA_DISMISS_TTL_MS - 1000).toISOString(), now),
    ).toBe(false);
    expect(
      shouldAutoOpenInstall({ pathname: "/", standalone: false, dismissedRecently: true }),
    ).toBe(false);
  });

  it("never auto-opens on admin routes", () => {
    expect(
      shouldAutoOpenInstall({
        pathname: "/admin/atletas",
        standalone: false,
        dismissedRecently: false,
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenInstall({
        pathname: "/admin",
        standalone: false,
        dismissedRecently: false,
      }),
    ).toBe(false);
  });

  it("auto-opens on the public site when not dismissed", () => {
    expect(
      shouldAutoOpenInstall({ pathname: "/", standalone: false, dismissedRecently: false }),
    ).toBe(true);
    expect(
      shouldAutoOpenInstall({
        pathname: "/horarios",
        standalone: false,
        dismissedRecently: false,
      }),
    ).toBe(true);
  });

  it("detects iOS Safari for instruction UI", () => {
    expect(
      isIosSafari(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(true);
    expect(
      isIosSafari(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(false);
    expect(
      shouldShowInstallCta({ standalone: false, installAvailable: false, iosSafari: true }),
    ).toBe(true);
  });

  it("registers the service worker only off localhost unless PWA_DEV=1", () => {
    expect(
      shouldRegisterServiceWorker({
        nodeEnv: "production",
        hostname: "127.0.0.1",
        pwaDevFlag: undefined,
      }),
    ).toBe(false);
    expect(
      shouldRegisterServiceWorker({
        nodeEnv: "production",
        hostname: "127.0.0.1",
        pwaDevFlag: "1",
      }),
    ).toBe(true);
    expect(
      shouldRegisterServiceWorker({
        nodeEnv: "production",
        hostname: "vhteamfighters.example",
      }),
    ).toBe(true);
    expect(
      shouldRegisterServiceWorker({
        nodeEnv: "development",
        hostname: "localhost",
        pwaDevFlag: "1",
      }),
    ).toBe(true);
  });
});
