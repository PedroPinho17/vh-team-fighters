"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import { BADGE_CLASS, TONE_CLASS, chargeStatusTone, memberStatusTone } from "@/lib/tones";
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
  paymentReceipts: boolean;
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
    paymentReceipts: modules.payment_receipts,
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
    return <p className="text-sm text-muted">A carregar...</p>;
  }
  if (!access.roleOk) {
    return (
      <div className="space-y-2">
        <h1 className="font-display text-5xl">{title}</h1>
        <p className="rounded-md border border-line bg-panel p-4 text-sm text-cream/70">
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
  return <span className={`${BADGE_CLASS} ${TONE_CLASS[memberStatusTone(status)]}`}>{label}</span>;
}

const CHARGE_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendente",
  PARTIAL: "Parcial",
  PAID: "Pago",
  WAIVED: "Isento",
};

export function ChargeStatusBadge({
  status,
  isOverdue,
}: {
  status: string;
  isOverdue?: boolean;
}) {
  const overdue = Boolean(isOverdue) && (status === "PENDING" || status === "PARTIAL");
  const label = overdue ? "Em atraso" : (CHARGE_STATUS_LABEL[status] ?? status);
  return (
    <span className={`${BADGE_CLASS} ${TONE_CLASS[chargeStatusTone(status, overdue)]}${overdue ? " font-semibold" : ""}`}>
      {label}
    </span>
  );
}

export function OverdueBadge({ count }: { count: number }) {
  if (count <= 0) return <span className="text-muted">—</span>;
  return (
    <span className={`${BADGE_CLASS} ${TONE_CLASS.danger} font-semibold`}>{count} em atraso</span>
  );
}
