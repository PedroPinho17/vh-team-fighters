import type { NextConfig } from "next";
import { IMAGE_LOCAL_PATTERNS } from "./src/lib/image-local-patterns";
import { securityHeaders } from "./src/lib/security-headers";

const apiOrigin = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
const isProd = process.env.NODE_ENV === "production";

type RemotePattern = {
  protocol?: "http" | "https";
  hostname: string;
  port?: string;
  pathname?: string;
};

function remotePatternFromUrl(raw: string | undefined): RemotePattern | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw);
    const protocol = url.protocol === "http:" ? "http" : "https";
    const pattern: RemotePattern = {
      protocol,
      hostname: url.hostname,
      pathname: "/**",
    };
    if (url.port) pattern.port = url.port;
    return pattern;
  } catch {
    return null;
  }
}

function buildRemotePatterns(): RemotePattern[] {
  const patterns: RemotePattern[] = [];
  const seen = new Set<string>();

  const push = (p: RemotePattern | null) => {
    if (!p) return;
    const key = `${p.protocol}://${p.hostname}:${p.port ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    patterns.push(p);
  };

  push(remotePatternFromUrl(process.env.NEXT_PUBLIC_S3_PUBLIC_URL));
  push(remotePatternFromUrl(process.env.S3_PUBLIC_URL));

  if (!isProd) {
    // Garage / local object storage only outside production.
    push({ protocol: "http", hostname: "127.0.0.1", port: "3900", pathname: "/**" });
    push({ protocol: "http", hostname: "127.0.0.1", port: "3902", pathname: "/**" });
    push({
      protocol: "http",
      hostname: "vh-media.web.garage.localhost",
      port: "3902",
      pathname: "/**",
    });
  }

  // Safe fallback so local builds without env still work; never a wildcard host.
  if (patterns.length === 0) {
    push({ protocol: "http", hostname: "127.0.0.1", port: "3902", pathname: "/**" });
  }

  return patterns;
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders(isProd) },
      // The service worker must always be revalidated, or clients could keep an old one.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  // Standalone precisa de symlinks (CI/Linux/Docker). No Windows local: NEXT_STANDALONE=false
  ...(process.env.NEXT_STANDALONE === "false" ? {} : { output: "standalone" as const }),
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },
  images: {
    remotePatterns: buildRemotePatterns(),
    // Local sources; media URLs keep their ?v= cache-busting (required from Next.js 16).
    localPatterns: IMAGE_LOCAL_PATTERNS,
    // AVIF first (smaller), WebP for browsers without it; the original is never sent.
    formats: ["image/avif", "image/webp"],
    // Media URLs carry ?v=<updatedAt>, so a replaced image gets a new URL: optimized variants
    // can be kept for 30 days instead of being re-encoded every 60 s (the Next.js default).
    minimumCacheTTL: 2_592_000,
    // Dev: skip sharp /_next/image re-encoding so local media loads instantly.
    // Prod: keep full Next.js image optimization.
    unoptimized: !isProd,
  },
};

export default nextConfig;
