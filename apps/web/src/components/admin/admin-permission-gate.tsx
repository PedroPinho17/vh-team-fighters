"use client";

import { usePathname } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin-permission";
import { AdminForbidden } from "@/components/admin/admin-forbidden";

/** Blocks panel content when the signed-in role cannot access the current path. */
export function AdminPermissionGate({
  role,
  children,
}: {
  role: unknown;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  if (!requireAdminPermission(role, pathname)) {
    return <AdminForbidden />;
  }
  return <>{children}</>;
}