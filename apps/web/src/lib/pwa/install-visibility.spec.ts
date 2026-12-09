import { describe, expect, it } from "vitest";
import {
  isDismissedRecently,
  isIosSafari,
  isStandaloneDisplay,
  shouldRegisterServiceWorker,
  shouldShowInstallCta,
  PWA_DISMISS_TTL_MS,
} from "./install-visibility";

describe("PWA install visibility", () => {
  it("hides the CTA in standalone mode even when install is otherwise possible", () => {
    expect(isStandaloneDisplay({ displayModeStandalone: true })).toBe(true);
    expect(isStandaloneDisplay({ navigatorStandalone: true })).toBe(true);
    expect(shouldShowInstallCta({ standalone: true, installAvailable: true })).toBe(false);
  });

  it("shows the CTA when beforeinstallprompt was captured", () => {
    expect(shouldShowInstallCta({ standalone: false, installAvailable: true })).toBe(true);
  });

  it("detects iOS Safari, but without beforeinstallprompt there is no CTA", () => {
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
    expect(shouldShowInstallCta({ standalone: false, installAvailable: false })).toBe(false);
  });

  it("keeps dismiss helpers for local storage (no auto-open)", () => {
    const now = Date.parse("2026-06-01T12:00:00.000Z");
    expect(isDismissedRecently(new Date(now - 1000).toISOString(), now)).toBe(true);
    expect(
      isDismissedRecently(new Date(now - PWA_DISMISS_TTL_MS - 1000).toISOString(), now),
    ).toBe(false);
  });

  it("NEXT_PUBLIC_ENABLE_SW_DEV=true registers it locally and in development", () => {
    expect(shouldRegisterServiceWorker({ nodeEnv: "development", hostname: "127.0.0.1", pwaDevFlag: "true" })).toBe(true);
    expect(shouldRegisterServiceWorker({ nodeEnv: "development", hostname: "127.0.0.1", pwaDevFlag: "TRUE " })).toBe(true);
    expect(shouldRegisterServiceWorker({ nodeEnv: "development", hostname: "127.0.0.1", pwaDevFlag: "false" })).toBe(false);
    expect(shouldRegisterServiceWorker({ nodeEnv: "development", hostname: "127.0.0.1" })).toBe(false);
    expect(shouldRegisterServiceWorker({ nodeEnv: "development", hostname: "vh.example" })).toBe(false);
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
