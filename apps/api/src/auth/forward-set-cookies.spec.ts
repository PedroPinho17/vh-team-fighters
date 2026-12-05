import { describe, expect, it, vi } from "vitest";
import { forwardSetCookies } from "./forward-set-cookies";

describe("forwardSetCookies", () => {
  it("appends every cookie from getSetCookie()", () => {
    const append = vi.fn();
    const headers = {
      getSetCookie: () => ["a=1; Path=/", "b=2; Path=/"],
      get: () => null,
    };
    forwardSetCookies({ append } as never, headers);
    expect(append).toHaveBeenCalledWith("Set-Cookie", "a=1; Path=/");
    expect(append).toHaveBeenCalledWith("Set-Cookie", "b=2; Path=/");
  });

  it("falls back to a single set-cookie header", () => {
    const append = vi.fn();
    forwardSetCookies(
      { append } as never,
      { get: (name: string) => (name.toLowerCase() === "set-cookie" ? "sid=xyz" : null) },
    );
    expect(append).toHaveBeenCalledWith("Set-Cookie", "sid=xyz");
  });

  it("does nothing when headers are missing", () => {
    const append = vi.fn();
    forwardSetCookies({ append } as never, null);
    forwardSetCookies({ append } as never, undefined);
    expect(append).not.toHaveBeenCalled();
  });
});
