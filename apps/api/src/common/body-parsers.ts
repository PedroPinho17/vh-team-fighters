import type { Express } from "express";
import { json, urlencoded } from "express";

/** Larger JSON body only for the custom-pages admin editor (block trees). */
export const CUSTOM_PAGES_JSON_LIMIT = "1mb";
export const GLOBAL_JSON_LIMIT = "100kb";

/**
 * Mount route-scoped 1mb JSON for `/api/admin/custom-pages` before the global
 * 100kb parsers so large block pages save without relaxing every endpoint.
 */
export function configureBodyParsers(expressApp: Express): void {
  expressApp.use("/api/admin/custom-pages", json({ limit: CUSTOM_PAGES_JSON_LIMIT }));
  expressApp.use(json({ limit: GLOBAL_JSON_LIMIT }));
  expressApp.use(urlencoded({ extended: true, limit: GLOBAL_JSON_LIMIT }));
}
