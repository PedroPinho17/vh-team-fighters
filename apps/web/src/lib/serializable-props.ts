/**
 * Recursively assert a props bag has no functions (RSC Server → Client boundary).
 * Throws with a path when a function is found; returns true when clean.
 */
export function assertNoFunctions(
  value: unknown,
  path = "props",
  seen = new WeakSet<object>(),
): true {
  if (typeof value === "function") {
    throw new Error(`Non-serializable function at ${path}`);
  }
  if (value === null || typeof value !== "object") return true;
  if (seen.has(value as object)) return true;
  seen.add(value as object);
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertNoFunctions(item, `${path}[${i}]`, seen));
    return true;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    assertNoFunctions(child, `${path}.${key}`, seen);
  }
  return true;
}

/** Expand `+{n}` (or any `{n}`) overflow template for modality tags. */
export function formatMoreLabel(template: string, n: number): string {
  return template.replaceAll("{n}", String(n));
}
