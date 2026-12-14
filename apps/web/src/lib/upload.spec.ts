import { describe, expect, it } from "vitest";
import {
  CV_ACCEPT,
  CV_MAX_BYTES,
  UPLOAD_ACCEPT,
  UPLOAD_MAX_BYTES,
  imageUploadError,
  pdfUploadError,
  VIDEO_ACCEPT,
  VIDEO_MAX_BYTES,
  videoUploadError,
} from "./upload";

describe("videoUploadError", () => {
  it.each(["video/mp4", "video/webm"])("accepts %s up to 100 MB", (type) => {
    expect(videoUploadError({ type, size: VIDEO_MAX_BYTES })).toBeNull();
  });

  it("rejects other formats, empty and oversized files", () => {
    expect(videoUploadError({ type: "video/quicktime", size: 10 })).toMatch(/MP4 ou WebM/);
    expect(videoUploadError({ type: "text/html", size: 10 })).toMatch(/MP4 ou WebM/);
    expect(videoUploadError({ type: "video/mp4", size: 0 })).toMatch(/vazio/);
    expect(videoUploadError({ type: "video/mp4", size: VIDEO_MAX_BYTES + 1 })).toMatch(/100 MB/);
  });

  it("file picker offers only mp4 and webm", () => {
    expect(VIDEO_ACCEPT).toBe("video/mp4,video/webm");
  });
});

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

describe("pdfUploadError", () => {
  it("accepts application/pdf within the limit", () => {
    expect(pdfUploadError({ type: "application/pdf", size: 1024 })).toBeNull();
    expect(pdfUploadError({ type: "application/pdf", size: CV_MAX_BYTES })).toBeNull();
  });

  it.each(["image/png", "application/msword", "text/plain", ""])("rejects %j", (type) => {
    expect(pdfUploadError({ type, size: 1024 })).toMatch(/PDF/);
  });

  it("rejects empty and oversized PDFs", () => {
    expect(pdfUploadError({ type: "application/pdf", size: 0 })).toMatch(/vazio/);
    expect(pdfUploadError({ type: "application/pdf", size: CV_MAX_BYTES + 1 })).toMatch(/10 MB/);
  });

  it("file picker accept is PDF only", () => {
    expect(CV_ACCEPT).toBe("application/pdf");
  });
});
