import { describe, expect, it } from "vitest";
import { safeLocation, summarizeCspReports } from "./csp-report";

describe("CSP report summaries", () => {
  it("reads the legacy csp-report body without query strings", () => {
    const body = JSON.stringify({
      "csp-report": {
        "document-uri": "https://vh.pt/admin/atletas?q=Ana%20Silva",
        "effective-directive": "img-src",
        "blocked-uri": "https://evil.example/pixel.gif?u=ana@vh.pt",
        disposition: "report",
      },
    });
    expect(summarizeCspReports(body)).toEqual([
      "report img-src blocked=https://evil.example/pixel.gif page=/admin/atletas",
    ]);
  });

  it("reads Reporting API arrays and keeps keywords", () => {
    const body = JSON.stringify([
      {
        type: "csp-violation",
        body: {
          documentURL: "https://vh.pt/",
          effectiveDirective: "script-src-elem",
          blockedURL: "inline",
          disposition: "enforce",
        },
      },
    ]);
    expect(summarizeCspReports(body)).toEqual(["enforce script-src-elem blocked=inline page=/"]);
  });

  it("ignores junk", () => {
    expect(summarizeCspReports("not json")).toEqual([]);
    expect(summarizeCspReports("{}")).toEqual([]);
    expect(safeLocation(undefined)).toBe("-");
    expect(safeLocation("data:image/png;base64,AAAA")).toBe("data:");
  });
});
