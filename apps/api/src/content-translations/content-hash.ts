import { createHash } from "node:crypto";
import { normalizeSourceText } from "@vh/shared";

/**
 * SHA-256 hex of the normalized (NFC, trimmed) Portuguese text. A translation row stores
 * the hash it was made from; when the Portuguese changes, the hash no longer matches and
 * the row is "desatualizada".
 */
export function hashSourceText(pt: string): string {
  return createHash("sha256").update(normalizeSourceText(pt), "utf8").digest("hex");
}
