"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";

export type BillingAccess = {
  ready: boolean;
  roleOk: boolean;
  modules: PublicModules;
  payments: boolean;
  membership: boolean;
  emailReminders: boolean;
  billing: boolean;
};

/** Role (ADMIN+) + module flags for billing screens. */
export function useBillingAccess(opts?: {
  requirePayments?: boolean;
  requireMembership?: boolean;
  requireEither?: boolean;
}): BillingAccess {
  const { data: session, isPending } = authClient.useSession();
  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getPublicModules()
      .then((m) => {
        setModules(m);
        setLoaded(true);
      })
      .catch(() => {
        setModules(PUBLIC_MODULE_DEFAULTS);
        setLoaded(true);
      });
  }, []);

  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const roleOk = isAdminOrAbove(role);
  const payments = modules.payments;
  const membership = modules.membership;
  const billing = payments || membership;

  let moduleOk = true;
  if (opts?.requirePayments) moduleOk = payments;
  else if (opts?.requireMembership) moduleOk = membership;
  else if (opts?.requireEither !== false) moduleOk = billing;

  return {
    ready: !isPending && loaded && Boolean(session),
    roleOk: roleOk && moduleOk,
    modules,
    payments,
    membership,
    emailReminders: modules.email_reminders,
    billing,
  };
}

export function BillingAccessGate({
  access,
  title,
  children,
}: {
  access: BillingAccess;
  title: string;
  children: React.ReactNode;
}) {
  if (!access.ready) {
    return <p className="text-sm text-cream/50">A carregar...</p>;
  }
  if (!access.roleOk) {
    return (
      <div className="space-y-2">
        <h1 className="font-display text-5xl">{title}</h1>
        <p className="rounded-md border border-white/10 bg-[#171b21] p-4 text-sm text-cream/70">
          Não tens permissão para aceder a esta área, ou o módulo correspondente está desativado.
          Contacta um administrador se precisares de acesso.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

export function MemberStatusBadge({ status }: { status: string }) {
  const label =
    status === "ACTIVE" ? "Ativo" : status === "PAUSED" ? "Em pausa" : status === "LEFT" ? "Saiu" : status;
  const tone =
    status === "ACTIVE"
      ? "bg-emerald-900/40 text-emerald-200 border-emerald-700/40"
      : status === "PAUSED"
        ? "bg-amber-900/40 text-amber-100 border-amber-700/40"
        : "bg-white/5 text-cream/55 border-white/10";
  return (
    <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${tone}`}>
      {label}
    </span>
  );
}

export function ChargeStatusBadge({
  status,
  isOverdue,
}: {
  status: string;
  isOverdue?: boolean;
}) {
  if (isOverdue && (status === "PENDING" || status === "PARTIAL")) {
    return (
      <span className="inline-flex rounded border border-accent/50 bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
        Em atraso
      </span>
    );
  }
  const map: Record<string, { label: string; className: string }> = {
    PENDING: {
      label: "Pendente",
      className: "bg-amber-900/40 text-amber-100 border-amber-700/40",
    },
    PARTIAL: {
      label: "Parcial",
      className: "bg-sky-900/40 text-sky-100 border-sky-700/40",
    },
    PAID: {
      label: "Pago",
      className: "bg-emerald-900/40 text-emerald-200 border-emerald-700/40",
    },
    WAIVED: {
      label: "Isento",
      className: "bg-white/5 text-cream/55 border-white/10",
    },
  };
  const entry = map[status] ?? { label: status, className: "bg-white/5 text-cream/55 border-white/10" };
  return (
    <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${entry.className}`}>
      {entry.label}
    </span>
  );
}

export function OverdueBadge({ count }: { count: number }) {
  if (count <= 0) return <span className="text-cream/35">—</span>;
  return (
    <span className="inline-flex rounded border border-accent/50 bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
      {count} em atraso
    </span>
  );
}
