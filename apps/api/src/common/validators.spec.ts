import { describe, expect, it } from "vitest";
import { isSafeUrl, URL_MAX_LENGTH } from "./validators";

const tab = String.fromCharCode(9);
const nul = String.fromCharCode(0);
const backslash = String.fromCharCode(92);

describe("isSafeUrl", () => {
  it.each([
    "https://example.pt",
    "https://cdn.example.pt/a/b.png?x=1#y",
    "http://localhost:3902/vh-media/logo.png",
    "https://wa.me/351912345678",
  ])("accepts absolute http(s) URL %s", (url) => {
    expect(isSafeUrl(url)).toBe(true);
    expect(isSafeUrl(url, { allowRelative: true })).toBe(true);
  });

  it.each(["/eventos", "/media/sponsors/a.png", "/a?b=1#c"])(
    "accepts site path %s only when allowRelative",
    (path) => {
      expect(isSafeUrl(path, { allowRelative: true })).toBe(true);
      expect(isSafeUrl(path)).toBe(false);
    },
  );

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "mailto:a@b.pt",
    "ftp://example.pt",
    "//evil.example",
    "/" + backslash + "evil.example",
    "https:" + backslash + backslash + "evil.example",
    "java" + tab + "script:alert(1)",
    "https://exa mple.pt",
    "/eventos" + nul,
    "https://",
    "not a url",
    "",
  ])("rejects %j", (value) => {
    expect(isSafeUrl(value, { allowRelative: true })).toBe(false);
  });

  it("rejects non-strings and over-long values", () => {
    expect(isSafeUrl(null)).toBe(false);
    expect(isSafeUrl(42)).toBe(false);
    expect(isSafeUrl("https://a.pt/" + "x".repeat(URL_MAX_LENGTH))).toBe(false);
  });
});

describe("isSafeUrl({ allowMediaKey })", () => {
  it.each([
    "sponsors/3f2b8c1e-9d4a-4c7e-8b1f-2a6d5e7c9f01.png",
    "associacao/abc.webp",
    "modalities/kick_boxing-1.jpg",
    "members/passport.webp",
    "gallery/x.jpeg",
  ])("accepts presign key %j only when allowMediaKey is set", (key) => {
    expect(isSafeUrl(key, { allowRelative: true, allowMediaKey: true })).toBe(true);
    expect(isSafeUrl(key, { allowRelative: true })).toBe(false);
  });

  it.each([
    "sponsors/../x.png",
    "secret/x.png",
    "sponsors/sub/x.png",
    "sponsors/x y.png",
    "Sponsors/x.png",
    "sponsors/",
  ])("rejects malformed key %j", (key) => {
    expect(isSafeUrl(key, { allowRelative: true, allowMediaKey: true })).toBe(false);
  });
});
