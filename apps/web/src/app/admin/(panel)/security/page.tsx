"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { PROFILE_PASSKEYS_PATH } from "@/lib/admin-profile";
import { canManageSecurity, isAdminOrAbove, normalizeRole } from "@/lib/roles";

export default function AdminSecurityPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);

  useEffect(() => {
    if (!isPending && session && !isAdminOrAbove(role)) {
      router.replace("/admin");
    }
  }, [isPending, session, role, router]);

  if (isPending || !session) {
    return <TableSkeleton rows={3} cols={1} />;
  }

  if (!canManageSecurity(role)) {
    return <p className="text-muted">Apenas administradores podem gerir segurança.</p>;
  }

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="font-display text-4xl sm:text-5xl">Segurança</h1>
      <div className="space-y-3 border border-line bg-panel p-5 text-cream">
        <p className="text-muted">
          As chaves de acesso (Windows Hello, Touch ID, Face ID ou chave de segurança) são geridas no teu
          perfil, juntamente com o nome, a foto e a palavra-passe.
        </p>
        <Link
          href={PROFILE_PASSKEYS_PATH}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-bright hover:underline"
        >
          Gerir chaves de acesso no Perfil
        </Link>
      </div>
    </div>
  );
}
