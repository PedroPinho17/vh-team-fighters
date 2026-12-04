import { describe, expect, it } from "vitest";
import {
  DISCLOSURE_CLOSED,
  disclosureTransition,
  focusLeftRoot,
  isHoverPointer,
  type DisclosureEvent,
  type DisclosureState,
} from "./nav-disclosure";

function run(events: DisclosureEvent[], from: DisclosureState = DISCLOSURE_CLOSED): DisclosureState {
  return events.reduce((state, event) => disclosureTransition(state, event).state, from);
}

describe("hover", () => {
  it("only a mouse pointer opens by hover (touch and pen use the button)", () => {
    expect(isHoverPointer("mouse")).toBe(true);
    expect(isHoverPointer("touch")).toBe(false);
    expect(isHoverPointer("pen")).toBe(false);
    expect(isHoverPointer(undefined)).toBe(false);
  });

  it("opens on hover intent and closes when the pointer leaves", () => {
    expect(run(["hover-open"])).toEqual({ open: true, openedByHover: true });
    expect(run(["hover-open", "hover-close"])).toEqual(DISCLOSURE_CLOSED);
  });

  it("clicking after a hover-open does not close the menu; it pins it open", () => {
    const afterClick = run(["hover-open", "click"]);
    expect(afterClick).toEqual({ open: true, openedByHover: false });
    // The pointer leaving no longer closes a pinned menu.
    expect(run(["hover-open", "click", "hover-close"]).open).toBe(true);
    // A second click toggles it shut.
    expect(run(["hover-open", "click", "click"])).toEqual(DISCLOSURE_CLOSED);
  });

  it("hovering a menu opened by click does not hand it over to hover-close", () => {
    expect(run(["click", "hover-open", "hover-close"])).toEqual({ open: true, openedByHover: false });
  });

  it("hover-close on a closed menu is a no-op", () => {
    expect(run(["hover-close"])).toEqual(DISCLOSURE_CLOSED);
  });
});

describe("click / keyboard", () => {
  it("toggles with the button", () => {
    expect(run(["click"])).toEqual({ open: true, openedByHover: false });
    expect(run(["click", "click"])).toEqual(DISCLOSURE_CLOSED);
  });

  it("ArrowDown opens and asks to focus the first link", () => {
    const result = disclosureTransition(DISCLOSURE_CLOSED, "arrow-down");
    expect(result.state.open).toBe(true);
    expect(result.focusFirstLink).toBe(true);
    expect(result.focusButton).toBeUndefined();
  });

  it("Escape closes and returns focus to the button", () => {
    const open = { open: true, openedByHover: false };
    expect(disclosureTransition(open, "escape")).toEqual({ state: DISCLOSURE_CLOSED, focusButton: true });
    const hovered = { open: true, openedByHover: true };
    expect(disclosureTransition(hovered, "escape")).toEqual({ state: DISCLOSURE_CLOSED, focusButton: true });
  });

  it("Escape on a closed menu does nothing (no focus theft)", () => {
    expect(disclosureTransition(DISCLOSURE_CLOSED, "escape")).toEqual({ state: DISCLOSURE_CLOSED });
  });
});

describe("leaving", () => {
  const pinned = { open: true, openedByHover: false };

  it("closes on focus-out, outside press and following a link", () => {
    for (const event of ["focus-out", "outside", "link-click"] as const) {
      expect(run([event], pinned)).toEqual(DISCLOSURE_CLOSED);
      expect(run([event], { open: true, openedByHover: true })).toEqual(DISCLOSURE_CLOSED);
    }
  });

  it("does not ask for focus when closing that way", () => {
    expect(disclosureTransition(pinned, "focus-out").focusButton).toBeUndefined();
  });
});

describe("focusLeftRoot", () => {
  const inside = {};
  const root = { contains: (node: unknown) => node === inside };

  it("keeps the menu open while focus moves between its own links", () => {
    expect(focusLeftRoot(root, inside)).toBe(false);
  });

  it("closes when focus goes elsewhere or nowhere", () => {
    expect(focusLeftRoot(root, {})).toBe(true);
    expect(focusLeftRoot(root, null)).toBe(true);
    expect(focusLeftRoot(null, inside)).toBe(true);
  });
});
