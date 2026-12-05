import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("useDebouncedValue", () => {
  it("defaults to 300ms and is used by utilizadores search", () => {
    const hook = readFileSync(join(process.cwd(), "src/hooks/use-debounced-value.ts"), "utf8");
    const page = readFileSync(
      join(process.cwd(), "src/app/admin/(panel)/utilizadores/page.tsx"),
      "utf8",
    );
    expect(hook).toContain("delayMs = 300");
    expect(page).toContain("useDebouncedValue");
  });
});
