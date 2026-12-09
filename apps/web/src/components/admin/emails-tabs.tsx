"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";

/** «Emails» is for SUPER_ADMIN / ADMIN (same as the API); others go back to the panel. */
export function useEmailsAccess() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = isAdminOrAbove(role);
  useEffect(() => {
    if (!isPending && session && !allowed) router.replace("/admin");
  }, [isPending, session, allowed, router]);
  return { ready: !isPending && Boolean(session) && allowed, pending: isPending, email: session?.user?.email ?? "" };
}

export function EmailsHeader({ active }: { active: "templates" | "layout" }) {
  const tab = (href: string, label: string, current: boolean) => (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`inline-flex h-11 items-center border-b-2 px-3 text-sm font-semibold ${
        current ? "border-accent text-cream" : "border-transparent text-muted hover:text-cream"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl">Emails</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Edita o texto de cada email que a app envia e a aparência comum a todos (logótipo, cor e rodapé).
        </p>
      </div>
      <nav aria-label="Secções de Emails" className="flex gap-2 border-b border-line">
        {tab("/admin/emails", "Modelos", active === "templates")}
        {tab("/admin/emails/aparencia", "Aparência", active === "layout")}
      </nav>
    </div>
  );
}
