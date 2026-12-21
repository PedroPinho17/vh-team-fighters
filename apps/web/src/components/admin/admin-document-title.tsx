"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ADMIN_SECTIONS, adminNavTitle } from "@/lib/admin-nav";
import { PROFILE_PATH } from "@/lib/admin-profile";

const EXTRA_TITLES: Record<string, string> = {
  [PROFILE_PATH]: "Perfil",
  "/admin/definicoes/pagamentos": "Definições de pagamentos",
  "/admin/login": "Início de sessão",
  "/admin/change-password": "Alterar palavra-passe",
  "/admin/segundo-fator": "Segundo fator",
  "/admin/forgot-password": "Repor palavra-passe",
  "/admin/reset-password": "Nova palavra-passe",
};

function titleForPath(pathname: string): string {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const exact = ADMIN_SECTIONS.find((s) => s.href === pathname);
  if (exact) return adminNavTitle(exact);
  const prefix = ADMIN_SECTIONS.filter((s) => pathname.startsWith(`${s.href}/`)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
  if (prefix) return adminNavTitle(prefix);
  if (pathname === "/admin" || pathname === "/admin/") return "Painel";
  return "Admin";
}

/** Sets `document.title` to «Página | VH Admin» for client admin routes. */
export function AdminDocumentTitle() {
  const pathname = usePathname() ?? "/admin";
  useEffect(() => {
    document.title = `${titleForPath(pathname)} | VH Admin`;
  }, [pathname]);
  return null;
}
