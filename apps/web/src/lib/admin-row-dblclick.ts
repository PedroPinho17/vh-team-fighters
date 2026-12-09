/** Interactive targets where a row double-click must not open Edit. */
const INTERACTIVE_SELECTOR = [
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "label",
  '[role="button"]',
  "[data-no-row-dblclick]",
].join(",");

/**
 * True when a table/list row double-click should open the Edit modal.
 * Ignores clicks that started on buttons, links, form controls, or marked nodes.
 */
export function shouldHandleRowDoubleClick(event: {
  target: EventTarget | null;
  currentTarget?: EventTarget | null;
}): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const interactive = target.closest(INTERACTIVE_SELECTOR);
  if (!interactive) return true;
  const row = event.currentTarget;
  if (row instanceof Element && !row.contains(interactive)) return true;
  return false;
}
