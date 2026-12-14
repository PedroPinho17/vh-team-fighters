import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { BEFORE_INSTALL_CAPTURE_SCRIPT } from "@/components/pwa/before-install-capture";
import { PwaInstallLoader } from "@/components/pwa/pwa-install-loader";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { ADMIN_MANIFEST_PATH } from "@/lib/pwa/manifest";
import { ADMIN_SIDEBAR_COOKIE, parseSidebarCollapsed } from "@/lib/admin-sidebar-prefs";
import { AdminSidebarPrefProvider } from "@/components/admin/admin-sidebar-pref";

/** The installable app is the back office only: the manifest is linked here, not on the public site. */
export const metadata: Metadata = {
  manifest: ADMIN_MANIFEST_PATH,
  appleWebApp: {
    capable: true,
    title: "VHTF",
    statusBarStyle: "black-translucent",
  },
};

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  // The CSP only lets this inline script run with the per-request nonce from middleware.ts.
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;
  // Sidebar width chosen last time: rendered straight away, so nothing jumps on load.
  const sidebarCollapsed = parseSidebarCollapsed((await cookies()).get(ADMIN_SIDEBAR_COOKIE)?.value);
  return (
    <>
      {/* Browsers hide the nonce attribute after load (nonce hiding), so the client sees
          nonce="" and React reports a hydration mismatch that is expected and harmless. */}
      <script
        nonce={nonce}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: BEFORE_INSTALL_CAPTURE_SCRIPT }}
      />
      <AdminSidebarPrefProvider collapsed={sidebarCollapsed}>{children}</AdminSidebarPrefProvider>
      <PwaInstallLoader />
    </>
  );
}
