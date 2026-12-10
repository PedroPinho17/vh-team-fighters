import { describe, expect, it, vi } from "vitest";
import {
  CUSTOM_PAGES_JSON_LIMIT,
  GLOBAL_JSON_LIMIT,
  configureBodyParsers,
} from "./body-parsers";

describe("configureBodyParsers", () => {
  it("mounts 1mb JSON on custom-pages before the global 100kb parsers", () => {
    const use = vi.fn();
    configureBodyParsers({ use } as never);

    expect(use.mock.calls[0]?.[0]).toBe("/api/admin/custom-pages");
    expect(CUSTOM_PAGES_JSON_LIMIT).toBe("1mb");
    expect(GLOBAL_JSON_LIMIT).toBe("100kb");
    expect(use).toHaveBeenCalledTimes(3);
    // First mount is path-scoped; the next two are global json + urlencoded.
    expect(typeof use.mock.calls[1]?.[0]).toBe("function");
    expect(typeof use.mock.calls[2]?.[0]).toBe("function");
  });
});
