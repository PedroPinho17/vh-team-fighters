import type { ReactNode } from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/admin/member-avatar";
import { MemberStatusBadge, OverdueBadge } from "@/components/admin/billing-access";
import { PAYMENT_METHOD_LABEL, formatDatePt } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";
import { RegistrationBadge } from "@/components/admin/registration-badge";
import { type MemberRegistration, canMarkLegacy, canUndoLegacy } from "@/lib/registrations";
import {
  type MemberHistoryEntry,
  formatHistoryDateTime,
  historyAmountLabel,
  historyBadgeClass,
  historyTypeLabel,
} from "@/lib/member-history";
import { type MembersGridMode, asDetailList } from "@/lib/members-list";
import type { RawPayment, MemberDetail } from "./types";

/** Exported for tests: drawer must tolerate a non-array recentPayments payload. */
export function MemberDetailRecentPayments({ recentPayments }: { recentPayments?: unknown }) {
  const payments = asDetailList<RawPayment>(recentPayments);
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
        Pagamentos recentes
      </p>
      <ul className="space-y-2">
        {payments.map((p) => (
          <li key={p.id} className="rounded-md border border-line bg-ink p-3">
            <p className="font-medium">
              {formatCentsAsEuros(p.amountCents)} € · {PAYMENT_METHOD_LABEL[p.method]}
            </p>
            <p className="text-xs text-muted">
              {formatDatePt(p.paidAt.slice(0, 10))}
              {p.reference ? ` · ref. ${p.reference}` : ""}
            </p>
          </li>
        ))}
        {!payments.length && <li className="text-muted">Sem pagamentos.</li>}
      </ul>
    </div>
  );
}

export function DetailMeta({
  detail,
  mode,
  debtCents,
  missingPriceGroup,
}: {
  detail: MemberDetail;
  mode: MembersGridMode;
  debtCents: number;
  missingPriceGroup: boolean;
}) {
  return (
    <DetailBlock>
      {(mode === "athlete" || detail.photoKey) && (
        <MemberAvatar fullName={detail.fullName} photoKey={detail.photoKey} size={96} />
      )}
      <MemberStatusBadge status={detail.status} />
      {!!detail.modalities?.length && (
        <p className="text-cream/70">
          Modalidades: {detail.modalities.map((mod) => mod.name).join(", ")}
        </p>
      )}
      {missingPriceGroup && (
        <p className="text-sm text-amber-200/90">
          Uma ou mais modalidades deste atleta não têm grupo de preços definido. As mensalidades
          automáticas podem ficar incorrectas até configurar em Definições → Pagamentos.
        </p>
      )}
      {debtCents > 0 && (
        <p className="text-cream">
          Em dívida: <strong>{formatEuroDisplay(debtCents)}</strong>
        </p>
      )}
      {detail.periodPaymentStatus && (
        <p className="text-cream/70">
          Pagamento {detail.period ?? ""}:{" "}
          {{
            PAID: "Pago",
            UNPAID: "Em falta",
            PARTIAL: "Parcial",
            WAIVED: "Isento",
            NONE: "Sem cobrança",
          }[detail.periodPaymentStatus]}
        </p>
      )}
      {mode === "member" && detail.memberNumber && (
        <p className="text-cream/70">N.º sócio: {detail.memberNumber}</p>
      )}
      {mode === "athlete" && detail.monthlyFeeCents != null && (
        <p className="text-cream/70">
          Mensalidade definida à mão: {formatEuroDisplay(detail.monthlyFeeCents)}
        </p>
      )}
      {detail.isMember && (
        <p className="text-cream/70">Quota: {detail.membershipPlan?.name ?? "—"}</p>
      )}
      <OverdueBadge count={detail.overdueCount} />
      {detail.email && (
        <p>
          <a className="text-accent-bright underline" href={`mailto:${detail.email}`}>
            {detail.email}
          </a>
        </p>
      )}
      {detail.phone && <p>{detail.phone}</p>}
      {detail.nif && <p className="text-muted">NIF: {detail.nif}</p>}
      {detail.address && <p className="text-muted">Morada: {detail.address}</p>}
      {detail.citizenCardNumber && (
        <p className="text-muted">
          N.º Cartão de Cidadão: {detail.citizenCardNumber}{" "}
          <span className="text-xs">(Opcional)</span>
        </p>
      )}
      {detail.joinedAt && (
        <p className="text-muted">Entrada: {formatDatePt(detail.joinedAt.slice(0, 10))}</p>
      )}
      {detail.notes && (
        <p className="whitespace-pre-wrap rounded-md border border-line bg-ink p-2 text-cream/80">
          {detail.notes}
        </p>
      )}
    </DetailBlock>
  );
}

/** Registration (inscrição) block of the detail drawer: badge plus its actions. */
export function DetailRegistration({
  registration,
  busy,
  onMarkLegacy,
  onUndo,
}: {
  registration: MemberRegistration;
  busy: boolean;
  onMarkLegacy: () => void;
  onUndo: () => void;
}) {
  const markable = canMarkLegacy(registration.status, registration.owedCents, registration.amountCents);
  return (
    <div className="space-y-2 rounded-md border border-line bg-ink p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Inscrição</p>
        <RegistrationBadge
          status={registration.status}
          owedCents={registration.owedCents}
          note={registration.waiverNote}
        />
      </div>
      {registration.status === "PAID" && registration.paidAt && (
        <p className="text-xs text-muted">Paga a {formatDatePt(registration.paidAt.slice(0, 10))}.</p>
      )}
      {registration.status === "EXEMPT" && registration.waiverNote && (
        <p className="text-xs text-muted">Motivo: {registration.waiverNote}</p>
      )}
      {(markable || canUndoLegacy(registration.status)) && (
        <div className="flex flex-wrap gap-2">
          {markable && (
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={onMarkLegacy}>
              Marcar como anterior à app
            </Button>
          )}
          {canUndoLegacy(registration.status) && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onUndo}>
              Anular
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function HistoryTimeline({
  entries,
  loading,
  error,
  onRetry,
}: {
  entries: MemberHistoryEntry[] | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <div role="alert" className="space-y-2 rounded-md border border-red-400/40 bg-red-500/10 p-3 text-red-200">
        <p>{error}</p>
        <Button size="sm" variant="outline" className="border-line-strong text-cream" onClick={onRetry}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (loading && !entries) {
    return <p className="text-muted">A carregar o histórico…</p>;
  }
  if (!entries || entries.length === 0) {
    return <p className="text-muted">Sem eventos registados para este registo.</p>;
  }
  return (
    <ol aria-label="Histórico completo" className="relative space-y-3 border-l border-line pl-4">
      {entries.map((e) => {
        const amount = historyAmountLabel(e);
        return (
          <li key={e.id} className="relative">
            <span
              aria-hidden
              className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-cream/30 bg-panel"
            />
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <time dateTime={e.timestamp}>{formatHistoryDateTime(e.timestamp)}</time>
              <span
                className={`rounded-sm border px-1.5 py-0.5 font-semibold uppercase tracking-wider ${historyBadgeClass(e.type)}`}
              >
                {historyTypeLabel(e.type)}
              </span>
            </div>
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className="font-medium text-cream/90">{e.title}</p>
              {amount && (
                <span
                  className={`shrink-0 font-mono text-xs ${
                    e.type === "PAYMENT_VOIDED" ? "text-red-300" : "text-cream/80"
                  }`}
                >
                  {amount}
                </span>
              )}
            </div>
            {e.detail && <p className="text-xs text-muted">{e.detail}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function DetailBlock({ children }: { children: ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}
