import { request as httpRequest, type IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { mediaUpstream, type MediaUpstream } from "@/lib/media-dev-proxy";

/**
 * Development only: serves local Garage files from the site itself (see media-dev-proxy).
 * Returns 404 in production builds or when the media host is not local Garage.
 */
export const dynamic = "force-dynamic";

const FORWARDED_HEADERS = [
  "content-type",
  "content-length",
  "etag",
  "last-modified",
  // Videos: the browser asks for byte ranges to seek (Safari will not play without them).
  "accept-ranges",
  "content-range",
] as const;

/** A single `bytes=…` range, forwarded as is; anything else is dropped. */
function rangeHeader(request: Request): string | null {
  const range = request.headers.get("range");
  return range && /^bytes=\d*-\d*$/.test(range.trim()) ? range.trim() : null;
}

function fetchUpstream(
  target: MediaUpstream,
  signal: AbortSignal,
  range: string | null = null,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: target.hostname,
        port: target.port,
        path: target.path,
        method: "GET",
        headers: range ? { host: target.hostHeader, range } : { host: target.hostHeader },
        signal,
        timeout: 15_000,
      },
      resolve,
    );
    req.on("timeout", () => req.destroy(new Error("Garage não respondeu a tempo.")));
    req.on("error", reject);
    req.end();
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string[] }> },
): Promise<Response> {
  const { key } = await params;
  const target = mediaUpstream(key);
  if (!target) return new Response("Não encontrado.", { status: 404 });

  let upstream: IncomingMessage;
  try {
    upstream = await fetchUpstream(target, request.signal, rangeHeader(request));
  } catch {
    return new Response(
      "Armazenamento local indisponível. Confirma que o Garage está a correr (pnpm docker:up).",
      { status: 502 },
    );
  }

  const headers = new Headers({ "cache-control": "no-cache" });
  for (const name of FORWARDED_HEADERS) {
    const value = upstream.headers[name];
    if (typeof value === "string") headers.set(name, value);
  }
  const status = upstream.statusCode ?? 502;
  if (status >= 400) {
    upstream.resume();
    return new Response(null, { status, headers: { "cache-control": "no-cache" } });
  }
  return new Response(Readable.toWeb(upstream) as ReadableStream<Uint8Array>, { status, headers });
}
