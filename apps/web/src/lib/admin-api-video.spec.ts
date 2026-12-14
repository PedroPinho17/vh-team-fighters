/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uploadVideo } from "./admin-api";

type Listener = (() => void) | null;

/** XMLHttpRequest stand-in: records the PUT and lets the test finish it. */
class FakeXhr {
  static last: FakeXhr | null = null;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown = null;
  status = 0;
  onload: Listener = null;
  onerror: Listener = null;
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = {
    onprogress: null,
  };
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
}

const fetchMock = vi.fn();
const video = (type = "video/mp4", size = 2048) => {
  const f = new File(["x"], "comp.mp4", { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

beforeEach(() => {
  FakeXhr.last = null;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () =>
    new Response(JSON.stringify({ key: "gallery/v.mp4", uploadUrl: "https://s3.example/put", publicUrl: "https://cdn/v.mp4" }), {
      status: 200,
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});
afterEach(() => vi.unstubAllGlobals());

async function settle() {
  await vi.waitFor(() => expect(FakeXhr.last).not.toBeNull());
  return FakeXhr.last!;
}

describe("uploadVideo", () => {
  it("presigns with type and size, PUTs the file and reports progress", async () => {
    const onProgress = vi.fn();
    const file = video();
    const pending = uploadVideo(file, onProgress);
    const xhr = await settle();
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toContain("/api/admin/media/presign");
    expect(JSON.parse(String(init.body))).toEqual({ contentType: "video/mp4", folder: "gallery", contentLength: 2048 });
    expect(xhr.method).toBe("PUT");
    expect(xhr.url).toBe("https://s3.example/put");
    expect(xhr.headers["Content-Type"]).toBe("video/mp4");
    expect(xhr.body).toBe(file);
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 512, total: 2048 });
    xhr.status = 200;
    xhr.onload?.();
    await expect(pending).resolves.toEqual({ key: "gallery/v.mp4", publicUrl: "https://cdn/v.mp4" });
    expect(onProgress.mock.calls.map(([n]) => n)).toEqual([0.25, 1]);
  });

  it("fails on a storage error or a dropped connection", async () => {
    const refused = uploadVideo(video());
    const xhr = await settle();
    xhr.status = 403;
    xhr.onload?.();
    await expect(refused).rejects.toThrow(/Não foi possível enviar o vídeo/);

    FakeXhr.last = null;
    const dropped = uploadVideo(video("video/webm"));
    (await settle()).onerror?.();
    await expect(dropped).rejects.toThrow(/ligação/);
  });

  it("refuses a file the API would refuse, without asking it", async () => {
    await expect(uploadVideo(video("video/quicktime"))).rejects.toThrow(/MP4 ou WebM/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
