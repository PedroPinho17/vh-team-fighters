/** localStorage key: ISO timestamp of the last dismiss of the install dialog. */
export const PWA_DISMISS_KEY = "vh-pwa-dismissed";

/** Re-show the auto dialog after this many milliseconds (30 days). */
export const PWA_DISMISS_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const PWA_INSTALL_EVENT = "vh:pwa-install";

/** Trigger the install dialog from the menu / footer (CustomEvent on window). */
export function requestPwaInstall() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(PWA_INSTALL_EVENT));
}

export function isStandaloneDisplay(opts: {
  displayModeStandalone?: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return Boolean(opts.displayModeStandalone || opts.navigatorStandalone);
}

export function isDismissedRecently(dismissedAt: string | null | undefined, nowMs: number): boolean {
  if (!dismissedAt) return false;
  const ts = Date.parse(dismissedAt);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts < PWA_DISMISS_TTL_MS;
}

/** iOS Safari (not Chrome/Firefox/Edge on iOS) — needs Share → Add to Home Screen. */
export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent;
  const iOSDevice =
    /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && maxTouchPoints > 1);
  if (!iOSDevice) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)) return false;
  return true;
}

/**
 * «Instalar aplicação» in the back office: shown whenever it is not already running as the
 * installed app. beforeinstallprompt is not needed: iOS and Safari never fire it, and the
 * dialog then explains how to install from the browser menu.
 * `installAvailable` is kept for callers; it no longer hides the button.
 */
export function shouldShowInstallCta(opts: { standalone: boolean; installAvailable?: boolean }): boolean {
  return !opts.standalone;
}

export type InstallPlatform = "prompt" | "ios-safari" | "ios-other" | "chromium" | "mac-safari" | "firefox" | "other";

/** Which install instructions the dialog shows. `canPrompt` = beforeinstallprompt fired. */
export function installPlatform(userAgent: string, maxTouchPoints = 0, canPrompt = false): InstallPlatform {
  const ua = userAgent;
  const iOSDevice = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && maxTouchPoints > 1);
  if (iOSDevice) return isIosSafari(ua, maxTouchPoints) ? "ios-safari" : "ios-other";
  if (canPrompt) return "prompt";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Edg\/|Chrome\/|Chromium\//.test(ua)) return "chromium";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua)) return "mac-safari";
  return "other";
}

/** Register SW in production builds on a real host, or anywhere when NEXT_PUBLIC_ENABLE_SW_DEV=true. */
export function shouldRegisterServiceWorker(opts: {
  nodeEnv: string;
  hostname: string;
  /** NEXT_PUBLIC_ENABLE_SW_DEV ("true"); the older NEXT_PUBLIC_PWA_DEV=1 still works. */
  pwaDevFlag?: string | undefined;
}): boolean {
  const host = opts.hostname.toLowerCase();
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  const flag = opts.pwaDevFlag?.trim().toLowerCase();
  const devOverride = flag === "true" || flag === "1";
  if (isLocal && !devOverride) return false;
  if (opts.nodeEnv === "production") return true;
  return devOverride;
}
