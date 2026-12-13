import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("admin root layout inline script", () => {
  const src = readFileSync(resolve(__dirname, "layout.tsx"), "utf8");

  it("keeps the per-request CSP nonce", () => {
    expect(src).toMatch(/<script[\s\S]*?nonce=\{nonce\}/);
  });

  it("does not report the hidden nonce as a hydration mismatch", () => {
    // Browsers hide the nonce attribute after load, so the client always sees nonce="".
    expect(src).toMatch(/<script[\s\S]*?suppressHydrationWarning[\s\S]*?\/>/);
  });
});
