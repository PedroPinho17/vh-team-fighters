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

/** Auto-open only on the public site, never admin/auth, never when already installed. */
export function shouldAutoOpenInstall(opts: {
  pathname: string;
  standalone: boolean;
  dismissedRecently: boolean;
}): boolean {
  if (opts.standalone) return false;
  if (opts.dismissedRecently) return false;
  const path = opts.pathname.split("?")[0] || "/";
  if (path === "/admin" || path.startsWith("/admin/")) return false;
  if (path === "/offline" || path.startsWith("/offline/")) return false;
  return true;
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
 * Floating / menu install CTA: when Chromium can install, or on iOS Safari
 * (instructions), and never in standalone.
 */
export function shouldShowInstallCta(opts: {
  standalone: boolean;
  installAvailable: boolean;
  iosSafari: boolean;
}): boolean {
  if (opts.standalone) return false;
  return opts.installAvailable || opts.iosSafari;
}

/** Register SW in production (and non-local hosts), or locally when NEXT_PUBLIC_PWA_DEV=1. */
export function shouldRegisterServiceWorker(opts: {
  nodeEnv: string;
  hostname: string;
  pwaDevFlag?: string | undefined;
}): boolean {
  const host = opts.hostname.toLowerCase();
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  const devOverride = opts.pwaDevFlag === "1";
  if (isLocal && !devOverride) return false;
  if (opts.nodeEnv === "production") return true;
  return devOverride;
}
