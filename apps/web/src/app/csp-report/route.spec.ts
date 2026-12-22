import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const URL_ = "http://127.0.0.1:3000/csp-report";
const REPORT = JSON.stringify({
  "csp-report": {
    "document-uri": "https://example.test/page",
    "effective-directive": "script-src",
    "blocked-uri": "https://evil.test/x.js",
  },
});

function streamOf(chunks: Uint8Array[]) {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = chunks.shift();
      if (next) controller.enqueue(next);
      else controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  return { body, wasCancelled: () => cancelled };
}

describe("POST /csp-report", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs a valid report and answers 204", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const res = await POST(new Request(URL_, { method: "POST", body: REPORT }));
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("[csp]");
  });

  it("answers 204 to an empty body", async () => {
    const res = await POST(new Request(URL_, { method: "POST" }));
    expect(res.status).toBe(204);
  });

  it("rejects a Content-Length over 16 KB with 413 without reading the body", async () => {
    const { body, wasCancelled } = streamOf([new Uint8Array(10)]);
    const req = new Request(URL_, {
      method: "POST",
      body,
      headers: { "content-length": String(16 * 1024 + 1) },
      duplex: "half",
    } as RequestInit);
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(wasCancelled()).toBe(false);
  });

  it("rejects a streamed body over 16 KB without Content-Length and cancels the stream", async () => {
    const chunk = new Uint8Array(8 * 1024).fill(97);
    const { body, wasCancelled } = streamOf([chunk, chunk, chunk, chunk, chunk]);
    const req = new Request(URL_, { method: "POST", body, duplex: "half" } as RequestInit);
    expect(req.headers.get("content-length")).toBeNull();
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(wasCancelled()).toBe(true);
  });
});
