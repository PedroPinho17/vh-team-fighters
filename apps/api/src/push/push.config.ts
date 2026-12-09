/**
 * Web Push (VAPID) settings. All three variables are needed; with any of them missing the
 * feature is off: the API answers `enabled: false`, the web hides «Notificações no
 * dispositivo» and «Notificação na app», and everything else keeps working.
 *
 * Generate keys with `pnpm vapid:generate` (prints them; nothing is written to disk).
 */
export type VapidConfig = { publicKey: string; privateKey: string; subject: string };

/** base64url of an uncompressed P-256 point (65 bytes → 87 chars) / a 32-byte scalar (43). */
const PUBLIC_KEY_RE = /^[A-Za-z0-9_-]{86,88}$/;
const PRIVATE_KEY_RE = /^[A-Za-z0-9_-]{42,44}$/;

export function vapidConfig(env: NodeJS.ProcessEnv = process.env): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject = env.VAPID_SUBJECT?.trim() ?? "";
  if (!publicKey || !privateKey || !subject) return null;
  if (!PUBLIC_KEY_RE.test(publicKey) || !PRIVATE_KEY_RE.test(privateKey)) return null;
  if (!/^mailto:[^@\s]+@[^@\s]+$/.test(subject) && !/^https:\/\/\S+$/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

/** Why push is off, for one startup log line (never logs the keys). */
export function vapidProblem(env: NodeJS.ProcessEnv = process.env): string | null {
  const set = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"].filter((k) => env[k]?.trim());
  if (set.length === 0) return "VAPID_* not set: device notifications are off.";
  if (set.length < 3) return "VAPID_* partly set (need all three): device notifications are off.";
  if (!vapidConfig(env)) {
    return "VAPID_* invalid (keys must be base64url; VAPID_SUBJECT mailto: or https:): device notifications are off.";
  }
  return null;
}

/**
 * Push services the browsers use. The API only ever POSTs to these hosts, so a signed-in
 * user cannot make the server call an arbitrary URL with a forged subscription.
 */
const PUSH_HOSTS: ReadonlyArray<string | RegExp> = [
  "fcm.googleapis.com", // Chrome, Edge (Chromium), Opera, Samsung Internet, Android
  "android.googleapis.com",
  "updates.push.services.mozilla.com", // Firefox
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  "web.push.apple.com", // Safari (macOS 13+, iOS 16.4+ home-screen apps)
  /^[a-z0-9-]+\.push\.apple\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/, // legacy Edge / Windows
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.some((h) => (typeof h === "string" ? h === host : h.test(host)));
}
