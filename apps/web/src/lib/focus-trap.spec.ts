import { describe, expect, it } from "vitest";
import { FOCUSABLE_SELECTOR, getFocusableElements, getNextFocus, type FocusRoot } from "./focus-trap";

type Fake = { name: string; hidden?: boolean; getClientRects?: () => { length: number } };

function el(name: string, hidden = false): Fake {
  return { name, getClientRects: () => ({ length: hidden ? 0 : 1 }) };
}

function root(children: Fake[], self?: { focusable: boolean }): FocusRoot & Fake {
  return {
    name: "root",
    getClientRects: () => ({ length: 1 }),
    matches: (selector) => Boolean(self?.focusable) && selector === FOCUSABLE_SELECTOR,
    querySelectorAll: (selector) => (selector === FOCUSABLE_SELECTOR ? children : []),
  };
}

describe("getFocusableElements", () => {
  it("selects links, buttons and form controls but not tabindex=-1", () => {
    expect(FOCUSABLE_SELECTOR).toContain("a[href]");
    expect(FOCUSABLE_SELECTOR).toContain("button:not([disabled])");
    expect(FOCUSABLE_SELECTOR).toContain("[tabindex]:not([tabindex='-1'])");
  });

  it("returns the roots' descendants in root order, skipping missing roots", () => {
    const a = el("a");
    const b = el("b");
    const c = el("c");
    const result = getFocusableElements<Fake>([root([a, b]), null, undefined, root([c])]);
    expect(result.map((r) => r.name)).toEqual(["a", "b", "c"]);
  });

  it("includes a focusable root (the toggle button) before its descendants", () => {
    const toggle = root([], { focusable: true });
    const link = el("link");
    const drawer = root([link]);
    const result = getFocusableElements<Fake>([toggle, drawer]);
    expect(result.map((r) => r.name)).toEqual(["root", "link"]);
  });

  it("drops elements without a layout box", () => {
    const shown = el("shown");
    const hidden = el("hidden", true);
    expect(getFocusableElements<Fake>([root([hidden, shown])]).map((r) => r.name)).toEqual(["shown"]);
  });

  it("accepts a custom visibility check", () => {
    const a = el("a");
    const b = el("b");
    expect(getFocusableElements<Fake>([root([a, b])], (x) => x.name !== "a").map((r) => r.name)).toEqual(["b"]);
  });
});

describe("getNextFocus", () => {
  const items = ["toggle", "lang", "home", "contact"];

  it("lets the browser move inside the trap", () => {
    expect(getNextFocus(items, "lang", false)).toBeNull();
    expect(getNextFocus(items, "home", true)).toBeNull();
    expect(getNextFocus(items, "toggle", false)).toBeNull();
    expect(getNextFocus(items, "contact", true)).toBeNull();
  });

  it("wraps Tab from the last element to the first", () => {
    expect(getNextFocus(items, "contact", false)).toBe("toggle");
  });

  it("wraps Shift+Tab from the first element to the last", () => {
    expect(getNextFocus(items, "toggle", true)).toBe("contact");
  });

  it("pulls escaped focus back into the trap", () => {
    expect(getNextFocus(items, null, false)).toBe("toggle");
    expect(getNextFocus(items, "outside", false)).toBe("toggle");
    expect(getNextFocus(items, "outside", true)).toBe("contact");
  });

  it("does nothing without focusable elements; a single element traps itself", () => {
    expect(getNextFocus([], null, false)).toBeNull();
    expect(getNextFocus(["only"], "only", false)).toBe("only");
    expect(getNextFocus(["only"], "only", true)).toBe("only");
  });
});
