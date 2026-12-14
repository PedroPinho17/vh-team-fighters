"use client";

import { createContext, useContext, type ReactNode } from "react";

const SidebarCollapsedContext = createContext(false);

/** Carries the sidebar state read from the cookie on the server down to the client layout. */
export function AdminSidebarPrefProvider({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return <SidebarCollapsedContext.Provider value={collapsed}>{children}</SidebarCollapsedContext.Provider>;
}

export function useInitialSidebarCollapsed(): boolean {
  return useContext(SidebarCollapsedContext);
}
