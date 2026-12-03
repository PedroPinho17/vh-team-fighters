import { describe, expect, it } from "vitest";
import { UPLOAD_ACCEPT, UPLOAD_MAX_BYTES, imageUploadError } from "./upload";

describe("imageUploadError", () => {
  it.each(["image/jpeg", "image/png", "image/webp", "image/avif"])("accepts %s", (type) => {
    expect(imageUploadError({ type, size: 1024 })).toBeNull();
  });

  it.each(["image/svg+xml", "text/html", "image/gif", ""])("rejects %j", (type) => {
    expect(imageUploadError({ type, size: 1024 })).toMatch(/Formato não suportado/);
  });

  it("rejects empty and oversized files", () => {
    expect(imageUploadError({ type: "image/png", size: 0 })).toMatch(/vazio/);
    expect(imageUploadError({ type: "image/png", size: UPLOAD_MAX_BYTES + 1 })).toMatch(/10 MB/);
    expect(imageUploadError({ type: "image/png", size: UPLOAD_MAX_BYTES })).toBeNull();
  });

  it("file picker never offers SVG or GIF", () => {
    expect(UPLOAD_ACCEPT).not.toMatch(/svg|gif/);
  });
});
