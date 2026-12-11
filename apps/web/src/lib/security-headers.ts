/**
 * Security headers for every web response (wired in next.config.ts → headers()).
 * No relative "@/" imports here: next.config.ts loads this file directly.
 */
export type HeaderPair = { key: string; value: string };

export const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "magnetometer=()",
  "gyroscope=()",
  "accelerometer=()",
  "interest-cohort=()",
].join(", ");

/**
 * Only directives that cannot break Next's inline runtime: nobody may frame the site,
 * no plugins, and <base> cannot redirect relative URLs.
 * No img-src on purpose: OpenStreetMap tiles (https://tile.openstreetmap.org) and media from
 * S3/Garage (plain http in dev, where images are unoptimized) must all load as <img>.
 */
export const CONTENT_SECURITY_POLICY = [
  "frame-ancestors 'none'",
  "frame-src https://www.google.com",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

export function securityHeaders(isProd: boolean): HeaderPair[] {
  const headers: HeaderPair[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (isProd) {
    headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" });
  }
  return headers;
}
