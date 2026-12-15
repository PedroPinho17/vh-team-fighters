"use client";

import { Button } from "@/components/ui/button";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { MemberAvatar } from "@/components/admin/member-avatar";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { MemberStatusBadge, OverdueBadge } from "@/components/admin/billing-access";
import type { MemberListItem } from "@/lib/billing";
import { Pager } from "@/components/admin/pager";
import { RegistrationDebtBadge } from "@/components/admin/registration-badge";
import { memberEstadoEmptyTitle } from "@/lib/members-list";
import { PAGE_SIZE } from "./types";
import type { MembersGridState } from "./use-members-grid";

/** The list (table or cards) and its pager. */
export function MembersTable({ grid }: { grid: MembersGridState }) {
  const {
    items,
    total,
    statusFilter,
    page,
    setPage,
    listLoading,
    pinned,
    setPinned,
    flashId,
    rows,
    openDetail,
    openEdit,
    mode,
    title,
    canPermanentDelete,
    setPermanentDelete,
    busy,
    archiveMember,
  } = grid;
  const paymentLabel: Record<NonNullable<MemberListItem["periodPaymentStatus"]>, string> = {
    PAID: "Pago",
    UNPAID: "Em falta",
    PARTIAL: "Parcial",
    WAIVED: "Isento",
    NONE: "Sem cobrança",
  };

  const listColumns: ResponsiveColumn<MemberListItem>[] = [
    ...(mode === "member"
      ? [
          {
            key: "number",
            header: "N.º Sócio",
            className: "font-mono text-xs",
            cell: (m: MemberListItem) => m.memberNumber ?? "—",
          },
        ]
      : []),
    {
      key: "name",
      header: "Nome",
      card: "title",
      className: "font-medium",
      cell: (m) => (
        <div className="flex items-center gap-3">
          <MemberAvatar fullName={m.fullName} photoKey={m.photoKey} />
          <div className="min-w-0">
            {m.fullName}
            <RegistrationDebtBadge
              registrationDebt={m.registrationDebt}
              registrationDebtCents={m.registrationDebtCents}
            />
            {pinned?.created && pinned.row.id === m.id && (
              <span className="ml-2 rounded-sm bg-accent/25 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-cream/85">
                Novo
              </span>
            )}
            {!!m.modalities?.length && (
              <p className="mt-0.5 text-xs font-normal text-muted">
                {m.modalities.map((mod) => mod.name).join(", ")}
              </p>
            )}
          </div>
        </div>
      ),
    },
    { key: "status", header: "Estado", card: "badge", cell: (m) => <MemberStatusBadge status={m.status} /> },
    ...(mode === "member"
      ? [
          {
            key: "plan",
            header: "Plano de quota",
            cell: (m: MemberListItem) => m.membershipPlan?.name ?? "—",
          },
        ]
      : []),
    {
      key: "payment",
      header: "Pagamento",
      className: "text-xs",
      cell: (m) => (m.periodPaymentStatus ? paymentLabel[m.periodPaymentStatus] : "—"),
    },
    { key: "overdue", header: "Em atraso", cell: (m) => <OverdueBadge count={m.overdueCount} /> },
    { key: "contact", header: "Contacto", cell: (m) => contactCell(m) },
  ];
  return (
    <>
      <AdminListBody
        loading={listLoading}
        empty={!listLoading && !rows.length}
        emptyTitle={
          mode === "athlete" ? memberEstadoEmptyTitle(statusFilter, "atletas") : "Sem registos."
        }
        skeletonRows={8}
        skeletonCols={mode === "member" ? 8 : 6}
      >
      <ResponsiveTable
        breakpoint="xl"
        label={title}
        rows={rows}
        rowKey={(m) => m.id}
        columns={listColumns}
        minTableWidth={720}
        rowProps={(m) => ({
          "data-highlighted": flashId === m.id || undefined,
          title: "Duplo clique para editar",
          onDoubleClick: (e: { target: EventTarget | null; currentTarget: EventTarget }) => {
            if (shouldHandleRowDoubleClick(e)) void openEdit(m);
          },
        })}
        // duration-700 on every row (as before) so the highlight also fades out slowly.
        rowClassName={(m) =>
          flashId === m.id
            ? "cursor-pointer bg-amber-400/15 duration-700"
            : "cursor-pointer duration-700"
        }
        actions={(m) => (
          <>
            <Button size="sm" variant="outline" onClick={() => openDetail(m.id)}>
              Detalhe
            </Button>
            <Button size="sm" variant="outline" onClick={() => openEdit(m)}>
              Editar
            </Button>
            {m.status !== "LEFT" && (
              <Button size="sm" variant="destructive" onClick={() => archiveMember(m)}>
                Arquivar
              </Button>
            )}
            {canPermanentDelete && m.status === "LEFT" && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setPermanentDelete({ id: m.id, fullName: m.fullName })}
              >
                Eliminar definitivamente
              </Button>
            )}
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
        onPageChange={(next) => {
          setPinned(null);
          setPage(next);
        }}
      />
    </>
  );
}

function contactCell(m: MemberListItem) {
  const parts = [m.phone, m.email].filter(Boolean);
  if (!parts.length) return <span className="text-muted">—</span>;
  return (
    <div className="space-y-0.5 text-xs">
      {m.phone && <p>{m.phone}</p>}
      {m.email && (
        <p>
          <a className="text-accent-bright underline" href={`mailto:${m.email}`}>
            {m.email}
          </a>
        </p>
      )}
    </div>
  );
}
