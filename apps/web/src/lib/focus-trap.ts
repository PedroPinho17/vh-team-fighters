/** Elements the keyboard can reach with Tab. */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** The slice of the DOM the helpers need, so they can be tested without a browser. */
export type FocusRoot = {
  matches?: (selector: string) => boolean;
  querySelectorAll: (selector: string) => ArrayLike<unknown>;
};

type FocusableLike = {
  getClientRects?: () => { length: number };
};

function defaultVisible(el: FocusableLike): boolean {
  // Elements in a display:none ancestor have no layout boxes and cannot take focus.
  return typeof el.getClientRects !== "function" || el.getClientRects().length > 0;
}

/**
 * Tabbable elements of the given roots, in the order given. A root that is itself
 * focusable (like the menu toggle button) is included before its descendants.
 */
export function getFocusableElements<T = HTMLElement>(
  roots: Array<FocusRoot | null | undefined>,
  isVisible: (el: T) => boolean = defaultVisible as (el: T) => boolean,
): T[] {
  const out: T[] = [];
  for (const root of roots) {
    if (!root) continue;
    if (root.matches?.(FOCUSABLE_SELECTOR) && isVisible(root as unknown as T)) {
      out.push(root as unknown as T);
    }
    for (const el of Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)) as T[]) {
      if (isVisible(el)) out.push(el);
    }
  }
  return out;
}

/**
 * Where Tab (or Shift+Tab) must send focus to keep it inside the trap, or null when the
 * browser's own movement stays inside. Tabbing past either end wraps; focus that has
 * escaped the trap is pulled back to the first (or, with Shift, the last) element.
 */
export function getNextFocus<T>(items: readonly T[], active: T | null, shift: boolean): T | null {
  if (items.length === 0) return null;
  const first = items[0];
  const last = items[items.length - 1];
  const index = active === null ? -1 : items.indexOf(active);
  if (index === -1) return shift ? last : first;
  if (!shift && index === items.length - 1) return first;
  if (shift && index === 0) return last;
  return null;
}
