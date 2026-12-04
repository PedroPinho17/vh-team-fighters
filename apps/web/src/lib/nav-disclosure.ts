/**
 * State machine of a header dropdown built as a disclosure (button + list of links),
 * not an ARIA menu: links stay in the Tab order and nothing needs arrow-key roving.
 *
 * `openedByHover` records how it was opened, because a pointer that hovered it open and
 * then clicks the button means "keep it open" — it must not toggle shut.
 */
export type DisclosureState = { open: boolean; openedByHover: boolean };

export type DisclosureEvent =
  /** Hover intent elapsed (mouse only). */
  | "hover-open"
  /** Mouse left the dropdown and the close delay elapsed. */
  | "hover-close"
  /** The toggle button was activated (click, Enter or Space). */
  | "click"
  /** ArrowDown on the closed button: open and move into the links. */
  | "arrow-down"
  | "escape"
  /** Focus moved to something outside the dropdown. */
  | "focus-out"
  /** Pointer pressed outside the dropdown. */
  | "outside"
  /** A link in the list was followed. */
  | "link-click";

export type DisclosureTransition = {
  state: DisclosureState;
  /** Escape: the button takes focus back. */
  focusButton?: boolean;
  /** ArrowDown: focus goes to the first link. */
  focusFirstLink?: boolean;
};

export const DISCLOSURE_CLOSED: DisclosureState = { open: false, openedByHover: false };

export function disclosureTransition(
  state: DisclosureState,
  event: DisclosureEvent,
): DisclosureTransition {
  switch (event) {
    case "hover-open":
      // Already open (by click or key): hovering must not turn it into a hover-open menu.
      return { state: state.open ? state : { open: true, openedByHover: true } };
    case "hover-close":
      // Only a hover-opened menu closes when the pointer leaves; a pinned one stays.
      return { state: state.open && state.openedByHover ? DISCLOSURE_CLOSED : state };
    case "click":
      if (!state.open) return { state: { open: true, openedByHover: false } };
      // Open from hover: the click pins it open. Open from click/key: it toggles shut.
      return { state: state.openedByHover ? { open: true, openedByHover: false } : DISCLOSURE_CLOSED };
    case "arrow-down":
      return { state: { open: true, openedByHover: false }, focusFirstLink: true };
    case "escape":
      return state.open ? { state: DISCLOSURE_CLOSED, focusButton: true } : { state };
    case "focus-out":
    case "outside":
    case "link-click":
      return { state: state.open ? DISCLOSURE_CLOSED : state };
  }
}

/** Hover opens the menu for a mouse only; touch and pen use the button. */
export function isHoverPointer(pointerType: string | undefined): boolean {
  return pointerType === "mouse";
}

/** True when focus moved to something outside `root` (or to nothing). */
export function focusLeftRoot(
  root: { contains: (node: never) => boolean } | null | undefined,
  relatedTarget: unknown,
): boolean {
  if (!root) return true;
  if (!relatedTarget) return true;
  return !root.contains(relatedTarget as never);
}
