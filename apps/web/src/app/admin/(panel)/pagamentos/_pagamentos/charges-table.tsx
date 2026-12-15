"use client";

import type { MouseEvent } from "react";
import { BellRing } from "lucide-react";
import { formatCentsAsEuros } from "@vh/shared";
import { lastNotifiedLabel, rowNotifyDisabledReason } from "@/lib/notifications";
import { RowIconAction } from "@/components/admin/row-icon-action";
import { MemberAvatar } from "@/components/admin/member-avatar";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { Button } from "@/components/ui/button";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { ChargeStatusBadge } from "@/components/admin/billing-access";
import { formatDatePt, type ChargeRow, CHARGE_KIND_LABEL } from "@/lib/billing";
import { canDeleteCharge, canDownloadPaymentReceipt, chargePeriodLabel } from "@/lib/billing-ui";
import { Pager } from "@/components/admin/pager";
import { NotificationHistory } from "@/components/admin/notification-history";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { PAGE_SIZE } from "./types";
import type { PagamentosState } from "./use-pagamentos";

/** Charges (table or cards) with the row actions, pager and notification history. */
export function ChargesTable({ screen }: { screen: PagamentosState }) {
  const {
    items,
    total,
    page,
    setPage,
    listLoading,
    setWaiveCharge,
    setWaiveReason,
    openPay,
    openVoid,
    openEdit,
    deleteCharge,
    access,
    setNotifyCharge,
    historyKey,
    busy,
    setModalError,
    downloadReceipt,
  } = screen;
  const chargeColumns: ResponsiveColumn<ChargeRow>[] = [
    {
      key: "name",
      header: "Nome",
      card: "title",
      cell: (c) => (
        <div className="flex items-center gap-3">
          <MemberAvatar fullName={c.member?.fullName ?? "—"} photoKey={c.member?.photoKey} />
          <div className="min-w-0">
            <p className="font-medium">{c.member?.fullName ?? "—"}</p>
            {c.kind === "MEMBERSHIP" && c.member?.memberNumber && (
              <p className="text-xs font-normal text-muted">N.º {c.member.memberNumber}</p>
            )}
            {c.kind !== "MEMBERSHIP" && !!c.member?.modalities?.length && (
              <p className="mt-0.5 text-xs font-normal text-muted">{c.member.modalities.join(", ")}</p>
            )}
          </div>
        </div>
      ),
    },
    { key: "kind", header: "Tipo", cell: (c) => CHARGE_KIND_LABEL[c.kind] },
    { key: "period", header: "Período", className: "whitespace-nowrap", cell: (c) => chargePeriodLabel(c.period) },
    { key: "due", header: "Vencimento", className: "whitespace-nowrap", cell: (c) => formatDatePt(c.dueDate) },
    {
      key: "amounts",
      header: "Valor / Pago / Em falta",
      cardLabel: "Valor / pago / em falta",
      className: "whitespace-nowrap text-xs",
      cell: (c) => (
        <>
          {formatCentsAsEuros(c.amountCents)} € / {formatCentsAsEuros(c.paidCents)} € /{" "}
          <span className="font-semibold">{formatCentsAsEuros(c.remainingCents)} €</span>
        </>
      ),
    },
    {
      key: "status",
      header: "Estado",
      card: "badge",
      cell: (c) => {
        const last = lastNotifiedLabel(c.lastNotifiedAt);
        return (
          <>
            <ChargeStatusBadge status={c.status} isOverdue={c.isOverdue} />
            {last && <p className="mt-1 whitespace-nowrap text-xs font-normal text-muted">{last}</p>}
          </>
        );
      },
    },
  ];
  return (
    <>
      <AdminListBody
        loading={listLoading}
        empty={!listLoading && !items.length}
        emptyTitle="Sem cobranças para estes filtros."
        emptyDescription={total > 0 ? `${total} no total com outros filtros.` : undefined}
        skeletonRows={8}
        skeletonCols={7}
      >
      <ResponsiveTable
        breakpoint="xl"
        label="Cobranças"
        rows={items}
        rowKey={(c) => c.id}
        columns={chargeColumns}
        minTableWidth={960}
        rowClassName={() => "cursor-pointer"}
        rowProps={(c) => ({
          onDoubleClick: (e: MouseEvent) => {
            if (shouldHandleRowDoubleClick(e)) openEdit(c);
          },
          title: "Duplo clique para editar",
        })}
        actions={(c) => (
          <>
            {(c.status === "PENDING" || c.status === "PARTIAL") && (
              <Button type="button" size="sm" onClick={() => openPay(c)}>
                Pagar
              </Button>
            )}
            <RowIconAction
              label={`Enviar notificação a ${c.member?.fullName?.trim() || "atleta"}`}
              visibleLabel="Avisar"
              icon={<BellRing className="h-4 w-4" aria-hidden />}
              disabledReason={rowNotifyDisabledReason(c.member, access.emailReminders)}
              onClick={() => setNotifyCharge(c)}
            />
            <details className="relative" data-no-row-dblclick>
              <summary className="flex h-9 cursor-pointer list-none items-center rounded-md border border-line-strong bg-field px-2 text-xs font-semibold text-cream/90 marker:content-none hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                Mais
              </summary>
              <div className="absolute right-0 z-20 mt-1 flex min-w-[9.5rem] flex-col gap-1 rounded-md border border-line bg-panel p-1.5 shadow-lg">
                {c.paidCents === 0 && c.status !== "WAIVED" && c.status !== "PAID" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="justify-start"
                    onClick={() => {
                      setModalError("");
                      setWaiveCharge(c);
                      setWaiveReason("");
                    }}
                  >
                    Isentar
                  </Button>
                )}
                {(c.status === "PAID" || c.status === "PARTIAL") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="justify-start"
                    onClick={() => openVoid(c)}
                    aria-label="Editar ou anular pagamentos"
                    title="Editar ou anular pagamentos"
                  >
                    Pagamentos
                  </Button>
                )}
                {canDownloadPaymentReceipt({
                  moduleEnabled: access.paymentReceipts,
                  paidCents: c.paidCents,
                }) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="justify-start"
                    disabled={busy}
                    onClick={() => void downloadReceipt(c)}
                  >
                    Descarregar comprovativo (PDF)
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="justify-start"
                  onClick={() => openEdit(c)}
                  aria-label="Editar cobrança"
                  title="Editar cobrança"
                >
                  Editar
                </Button>
                {canDeleteCharge(c) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="justify-start"
                    disabled={busy}
                    onClick={() => deleteCharge(c)}
                    aria-label="Eliminar cobrança"
                    title="Eliminar cobrança"
                  >
                    Eliminar
                  </Button>
                )}
              </div>
            </details>
          </>
        )}
      />
      </AdminListBody>
      <Pager
        page={page}
        limit={PAGE_SIZE}
        total={total}
        shown={items.length}
        busy={busy}
        onPageChange={setPage}
      />

      <NotificationHistory refreshKey={historyKey} />
    </>
  );
}
