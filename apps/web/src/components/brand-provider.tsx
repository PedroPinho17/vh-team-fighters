"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_BRAND_CONFIG, type BrandConfig } from "@vh/shared";

const BrandContext = createContext<BrandConfig>(DEFAULT_BRAND_CONFIG);

/**
 * Brand read on the server (CLUB_* variables) by the root layout. Client components read it
 * here instead of calling getBrandConfig(), which has no environment in the browser: the server
 * HTML and the hydrated page then use the same values.
 */
export function BrandProvider({ brand, children }: { brand: BrandConfig; children: ReactNode }) {
  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}

/** Brand of the page; the VH Team Fighters defaults outside a BrandProvider (e.g. unit tests). */
export function useBrand(): BrandConfig {
  return useContext(BrandContext);
}
