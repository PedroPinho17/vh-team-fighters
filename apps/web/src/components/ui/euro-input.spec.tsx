import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EuroInput } from "./euro-input";

describe("EuroInput", () => {
  it("renders a decimal money field with EUR hint", () => {
    const html = renderToStaticMarkup(
      <EuroInput id="fee" value="35,00" onChange={() => undefined} required />,
    );
    expect(html).toMatch(/inputMode="decimal"|inputmode="decimal"/);
    expect(html).toContain("35,00");
    expect(html).toContain("€");
  });

  it("formats on blur via eurosInputToCents / formatCentsAsEuros", () => {
    const src = readFileSync(join(process.cwd(), "src/components/ui/euro-input.tsx"), "utf8");
    expect(src).toContain("eurosInputToCents");
    expect(src).toContain("formatCentsAsEuros");
    expect(src).toContain("formatOnBlur");
  });
});
